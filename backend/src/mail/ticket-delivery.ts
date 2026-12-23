import {
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { DatabaseService } from '../database/database.service';
import { artworkDirectory, artworkPrefix } from '../admin/movie-artwork';
import {
  bookingConfirmation,
  cancellationConfirmation,
  type Confirmation,
} from './booking-confirmation';
import { MailService, mailMode } from './mail.service';

interface Job extends RowDataPacket {
  orderId: string;
  sessionId: number;
  email: string;
  language: Confirmation['owner']['language'];
  title: string;
  startSeconds: number;
  duration: number;
  venue: string | null;
  city: string | null;
  hall: string;
  format: string;
  ageRating: string;
  poster: string | null;
  cancelled: number;
  snapshot: string | Confirmation['tickets'] | null;
}

async function poster(path: string | null): Promise<Confirmation['poster']> {
  if (!path) return;
  const prefix = path.startsWith(artworkPrefix)
    ? artworkPrefix
    : '/images/posters/';
  if (!path.startsWith(prefix)) return;
  const filename = path.slice(prefix.length);
  if (!/^[\w-]+\.(jpg|jpeg|png|webp)$/i.test(filename)) return;
  const root =
    prefix === artworkPrefix
      ? artworkDirectory
      : resolve('../frontend/public/images/posters');
  try {
    const content = await readFile(resolve(root, filename));
    if (content.length > 5 * 1024 * 1024) return;
    return {
      content,
      contentType: /\.png$/i.test(filename)
        ? 'image/png'
        : /\.webp$/i.test(filename)
          ? 'image/webp'
          : 'image/jpeg',
    };
  } catch {
    // Missing artwork must not prevent delivery.
    return;
  }
}

@Injectable()
export class TicketDelivery implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running = false;
  private readonly log = new Logger(TicketDelivery.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly mail: MailService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.drain(), 3000);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  async resend(sessionId: number, orderId: string, userId: number) {
    const [result] = await this.db.pool.execute<ResultSetHeader>(
      `UPDATE booking_orders o JOIN sessions s ON s.id=o.session_id
       SET o.mail_status='pending', o.mail_mode=?, o.mail_requested=NOW(), o.mail_due=NOW(),
           o.mail_attempts=0, o.mail_claim=NULL
       WHERE o.session_id=? AND o.order_id=? AND o.user_id=?
         AND o.cancelled_at IS NULL AND s.starts_at>NOW() AND o.ticket_snapshot IS NOT NULL
         AND EXISTS (SELECT 1 FROM booked_seats b WHERE b.session_id=o.session_id
           AND b.order_id=o.order_id AND b.admitted_at IS NULL AND b.ticket_code IS NOT NULL)
         AND (o.mail_requested IS NULL OR o.mail_requested <= NOW() - INTERVAL 60 SECOND)
         AND (o.mail_status IS NULL OR o.mail_status <> 'pending' OR o.mail_mode <> ?)`,
      [mailMode(), sessionId, orderId, userId, mailMode()],
    );
    if (result.affectedRows) return;
    const [[order]] = await this.db.pool.execute<RowDataPacket[]>(
      `SELECT 1 FROM booking_orders o JOIN sessions s ON s.id=o.session_id
       WHERE o.session_id=? AND o.order_id=? AND o.user_id=? AND o.cancelled_at IS NULL
       AND s.starts_at>NOW() AND o.ticket_snapshot IS NOT NULL
       AND EXISTS (SELECT 1 FROM booked_seats b WHERE b.session_id=o.session_id
         AND b.order_id=o.order_id AND b.admitted_at IS NULL AND b.ticket_code IS NOT NULL)`,
      [sessionId, orderId, userId],
    );
    if (!order) throw new NotFoundException('Booking unavailable');
    throw new HttpException('Please wait before requesting another email', 429);
  }

  private async drain() {
    if (this.running) return;
    this.running = true;
    try {
      for (let i = 0; i < 10 && this.timer; i++)
        if (!(await this.deliverNext())) break;
    } catch {
      this.log.error(
        'Cannot process ticket mail queue. Check database connection and migrations.',
      );
    } finally {
      this.running = false;
    }
  }

  async deliverNext() {
    const pool = this.db.pool;
    const claim = randomUUID();
    // A timed lease allows recovery after a crash. Cancellation invalidates the old claim.
    const [result] = await pool.execute<ResultSetHeader>(
      `UPDATE booking_orders SET mail_claim=?,mail_attempts=mail_attempts+1,
         mail_due=NOW()+INTERVAL 5 MINUTE
       WHERE mail_mode=? AND mail_status='pending' AND mail_due<=NOW()
       ORDER BY mail_due,session_id,order_id LIMIT 1`,
      [claim, mailMode()],
    );
    if (!result.affectedRows) return false;
    const [[job]] = await pool.execute<Job[]>(
      `SELECT o.order_id AS orderId,o.session_id AS sessionId,o.ticket_snapshot AS snapshot,
       o.cancelled_at IS NOT NULL AS cancelled,u.email,u.language,m.title,m.duration,
       m.age_rating AS ageRating,m.poster_url AS poster,s.format,UNIX_TIMESTAMP(s.starts_at) AS startSeconds,
       COALESCE(h.display_name,h.name) AS hall,c.name AS venue,c.city
       FROM booking_orders o JOIN users u ON u.id=o.user_id
       JOIN sessions s ON s.id=o.session_id JOIN movies m ON m.id=s.movie_id
       JOIN halls h ON h.id=s.hall_id LEFT JOIN cinemas c ON c.id=h.cinema_id
       WHERE o.mail_claim=?`,
      [claim],
    );
    if (
      !job ||
      (!job.cancelled && Number(job.startSeconds) * 1000 <= Date.now())
    ) {
      await pool.execute(
        "UPDATE booking_orders SET mail_status='failed',mail_claim=NULL WHERE mail_claim=?",
        [claim],
      );
      return true;
    }
    try {
      const data: Confirmation = {
        owner: {
          email: job.email,
          language:
            job.language === 'ru' || job.language === 'en'
              ? job.language
              : 'et',
        },
        title: job.title,
        sessionId: job.sessionId,
        orderId: job.orderId,
        startsAt: new Date(Number(job.startSeconds) * 1000),
        duration: job.duration,
        cinema: job.venue ?? '',
        city: job.city ?? '',
        hall: job.hall,
        format: job.format,
        ageRating: job.ageRating,
        tickets: job.cancelled
          ? []
          : typeof job.snapshot === 'string'
            ? JSON.parse(job.snapshot)
            : (job.snapshot ?? []),
        poster: job.cancelled ? undefined : await poster(job.poster),
      };
      if (!job.cancelled) {
        const [available] = await pool.execute<RowDataPacket[]>(
          'SELECT seat, ticket_code FROM booked_seats WHERE session_id=? AND order_id=? AND admitted_at IS NULL',
          [job.sessionId, job.orderId],
        );
        const originalCount = data.tickets.length;
        data.tickets = data.tickets.filter((ticket) =>
          available.some(
            (row) =>
              row.seat === ticket.seat && row.ticket_code === ticket.code,
          ),
        );
        data.partial = data.tickets.length < originalCount;
        if (!data.tickets.length) {
          await pool.execute(
            'UPDATE booking_orders SET mail_status=NULL, mail_due=NULL, mail_claim=NULL WHERE mail_claim=?',
            [claim],
          );
          return true;
        }
      }
      const message = job.cancelled
        ? cancellationConfirmation(data)
        : await bookingConfirmation(data);
      const [[current]] = await pool.execute<RowDataPacket[]>(
        'SELECT 1 FROM booking_orders WHERE mail_claim=?',
        [claim],
      );
      if (!current) return true;
      await this.mail.send(message);
    } catch {
      this.log.warn('Ticket email failed. Check mail settings and order data.');
      await pool.execute(
        `UPDATE booking_orders SET mail_status=IF(mail_attempts>=3,'failed','pending'),
        mail_due=NOW()+INTERVAL 20 SECOND,mail_claim=NULL WHERE mail_claim=?`,
        [claim],
      );
      return true;
    }
    await pool.execute(
      "UPDATE booking_orders SET mail_status='sent',mail_due=NULL,mail_claim=NULL WHERE mail_claim=?",
      [claim],
    );
    return true;
  }
}
