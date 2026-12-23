import { TicketDelivery } from '../src/mail/ticket-delivery';
import { MailService } from '../src/mail/mail.service';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import mysql from 'mysql2/promise';
import type { DatabaseService } from '../src/database/database.service';
import { MoviesService } from '../src/movies/movies.service';

// Use an empty disposable MariaDB database named ticket_test on localhost.
const port = Number(process.env.TICKET_TEST_PORT);
(port ? describe : describe.skip)('Ticket transactions', () => {
  const pool = mysql.createPool({
    host: '127.0.0.1',
    port,
    user: 'root',
    database: 'ticket_test',
    password: process.env.TICKET_TEST_PASSWORD,
  });
  const service = new MoviesService({ pool } as DatabaseService);
  const order = randomUUID();
  const code = randomUUID();
  const cancel = () => service.cancelBooking(1, 1, order, undefined, 7);
  const scan = () => service.admitTicket(code);

  beforeAll(async () => {
    for (const sql of [
      'CREATE TABLE sessions (id INT PRIMARY KEY, movie_id INT, hall_id INT, starts_at DATETIME, format VARCHAR(10) DEFAULT "2D")',
      'CREATE TABLE movies (id INT, title TEXT, duration INT, age_rating TEXT, poster_url TEXT)',
      'CREATE TABLE users (id INT, email TEXT, language TEXT)',
      "INSERT INTO users VALUES (7,'demo@bubliki.test','ru')",
      'CREATE TABLE halls (id INT, display_name TEXT, name TEXT, cinema_id INT)',
      'CREATE TABLE cinemas (id INT, name TEXT, city TEXT)',
      'CREATE TABLE booking_orders (session_id INT, order_id CHAR(36), user_id INT, cancellation_token_hash TEXT, cancelled_at DATETIME, ticket_snapshot JSON)',
      'CREATE TABLE booked_seats (session_id INT, order_id CHAR(36), seat TEXT, ticket_code CHAR(36), admitted_at DATETIME)',
      readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/9zzzzzzzzzzzz_ticket_mail/migration.sql',
        ),
        'utf8',
      ),
      "INSERT INTO movies VALUES (1,'Demo',90,'12+',NULL)",
      "INSERT INTO halls VALUES (1,NULL,'Hall',NULL)",
      "INSERT INTO sessions VALUES (1,1,1,NOW(),'2D')",
    ])
      await pool.query(sql);
  });
  afterAll(async () => {
    await pool.end();
  });

  beforeEach(async () => {
    await pool.query('UPDATE sessions SET starts_at=NOW()');
    await pool.query('DELETE FROM booking_orders');
    await pool.query('DELETE FROM booked_seats');
    await pool.execute(
      'INSERT INTO booking_orders (session_id,order_id,user_id,cancellation_token_hash,cancelled_at,ticket_snapshot) VALUES (1,?,7,NULL,NULL,?)',
      [
        order,
        JSON.stringify([
          {
            code,
            seat: 'A-1',
            category: 'student',
            seatType: 'vip',
            priceCents: 700,
          },
        ]),
      ],
    );
    await pool.execute("INSERT INTO booked_seats VALUES (1,?,'A-1',?,NULL)", [
      order,
      code,
    ]);
  });

  it('restricts resend, claims once and sends cancellation without QR', async () => {
    await pool.query('UPDATE sessions SET starts_at=NOW()+INTERVAL 1 DAY');
    const mail = new MailService();
    const send = jest.spyOn(mail, 'send').mockResolvedValue('test');
    const worker = new TicketDelivery({ pool } as DatabaseService, mail);
    await expect(worker.resend(1, order, 8)).rejects.toMatchObject({
      status: 404,
    });
    await worker.resend(1, order, 7);
    await Promise.all([worker.deliverNext(), worker.deliverNext()]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].to).toBe('demo@bubliki.test');
    expect(
      send.mock.calls[0][0].attachments?.some(
        (a) => a.contentType === 'application/pdf',
      ),
    ).toBe(true);
    await expect(worker.resend(1, order, 7)).rejects.toMatchObject({
      status: 429,
    });
    await cancel();
    await worker.deliverNext();
    expect(send.mock.calls[1][0].attachments).toBeUndefined();
    await expect(worker.resend(1, order, 7)).rejects.toMatchObject({
      status: 404,
    });
    await pool.query('UPDATE sessions SET starts_at=NOW()');
  });

  it('rejects every old QR during admission after cancellation and resale', async () => {
    const second = randomUUID();
    const replacement = randomUUID();
    const newOrder = randomUUID();
    await pool.query('UPDATE sessions SET starts_at=NOW()+INTERVAL 1 DAY');
    await pool.execute("INSERT INTO booked_seats VALUES (1,?,'A-2',?,NULL)", [
      order,
      second,
    ]);
    await pool.execute('UPDATE booking_orders SET ticket_snapshot=?', [
      JSON.stringify([
        { seat: 'A-1', code },
        { seat: 'A-2', code: second },
      ]),
    ]);
    await Promise.all([cancel(), cancel()]);
    await pool.execute(
      'INSERT INTO booking_orders (session_id,order_id,user_id,ticket_snapshot) VALUES (1,?,8,?)',
      [newOrder, JSON.stringify([{ seat: 'A-1', code: replacement }])],
    );
    await pool.execute("INSERT INTO booked_seats VALUES (1,?,'A-1',?,NULL)", [
      newOrder,
      replacement,
    ]);
    await pool.query('UPDATE sessions SET starts_at=NOW()');
    for (const old of [code, second]) {
      await expect(service.admitTicket(old)).rejects.toMatchObject({
        status: 404,
        message: 'Ticket cancelled',
      });
    }
    await expect(service.admitTicket(replacement)).resolves.toMatchObject({
      seat: 'A-1',
    });
    await expect(service.admitTicket(replacement)).rejects.toMatchObject({
      status: 409,
    });
  });

  it('requires the QR to match the purchased seat and preserves legacy tickets', async () => {
    await pool.execute('UPDATE booking_orders SET ticket_snapshot=?', [
      JSON.stringify([{ seat: 'A-1', code: randomUUID() }]),
    ]);
    await expect(scan()).rejects.toMatchObject({ status: 404 });
    await pool.query('UPDATE booking_orders SET ticket_snapshot=NULL');
    await expect(scan()).resolves.toMatchObject({ seat: 'A-1' });
  });

  it('rejects stale seat records for cancelled or missing orders', async () => {
    await pool.query('UPDATE booking_orders SET cancelled_at=NOW()');
    await expect(scan()).rejects.toMatchObject({ status: 404 });
    await pool.query('DELETE FROM booking_orders');
    await expect(scan()).rejects.toMatchObject({ status: 404 });
  });

  it('protects ownership and prevents cancellation after admission even if rescheduled', async () => {
    await pool.query('UPDATE sessions SET starts_at=NOW()+INTERVAL 1 DAY');
    await expect(
      service.cancelBooking(1, 1, order, undefined, 8),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      service.cancelBooking(1, 1, order, randomUUID()),
    ).rejects.toMatchObject({ status: 404 });
    await pool.query('UPDATE sessions SET starts_at=NOW()');
    await scan();
    await pool.query('UPDATE sessions SET starts_at=NOW()+INTERVAL 1 DAY');
    await expect(cancel()).rejects.toMatchObject({ status: 422 });
  });

  it('admits exactly once across two simultaneous scanners', async () => {
    const results = await Promise.allSettled([scan(), scan()]);
    expect(results).toContainEqual(
      expect.objectContaining({
        value: expect.objectContaining({
          category: 'student',
          seatType: 'vip',
        }),
      }),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results).toContainEqual(
      expect.objectContaining({
        status: 'rejected',
        reason: expect.objectContaining({ status: 409 }),
      }),
    );
    await expect(scan()).rejects.toMatchObject({ status: 409 });
  });

  it('rejects invalid, unknown, early and expired tickets', async () => {
    await expect(service.admitTicket('bad')).rejects.toMatchObject({
      status: 400,
    });
    await expect(service.admitTicket(randomUUID())).rejects.toMatchObject({
      status: 404,
    });
    await pool.query(
      'UPDATE sessions SET starts_at = NOW() + INTERVAL 31 MINUTE',
    );
    await expect(scan()).rejects.toMatchObject({ status: 410 });
    await pool.query(
      'UPDATE sessions SET starts_at = NOW() - INTERVAL 90 MINUTE',
    );
    await expect(scan()).rejects.toMatchObject({ status: 410 });
  });

  it('keeps seats after cutoff and invalidates QR on allowed cancellation', async () => {
    await pool.query(
      'UPDATE sessions SET starts_at = NOW() + INTERVAL 179 MINUTE',
    );
    await expect(cancel()).rejects.toMatchObject({ status: 409 });
    await expect(scan()).rejects.toMatchObject({ status: 410 });
    await pool.query(
      'UPDATE sessions SET starts_at = NOW() + INTERVAL 181 MINUTE',
    );
    await cancel();
    await expect(scan()).rejects.toMatchObject({
      status: 404,
      message: 'Ticket cancelled',
    });
    expect((await pool.query('SELECT * FROM booked_seats'))[0]).toEqual([]);
    await cancel();
  });
});
