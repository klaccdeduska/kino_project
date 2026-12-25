import { TicketDelivery } from '../src/mail/ticket-delivery';
import { MailService } from '../src/mail/mail.service';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import mysql from 'mysql2/promise';
import type { DatabaseService } from '../src/database/database.service';
import type { Request } from 'express';
import type { AuthService } from '../src/auth/auth.service';
import { GiftCardsController } from '../src/movies/gift-cards.controller';
import { MoviesService } from '../src/movies/movies.service';
import { issueCheckoutWindow } from '../src/movies/checkout-window';
import { defaultPricing } from '../src/movies/ticket-pricing';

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
  const gifts = new GiftCardsController(
    { me: async (req: Request) => ({ id: Number(req.params.user) }) } as unknown as AuthService,
    { pool } as DatabaseService,
  );
  const buyer = { params: { user: '7' } } as Request;
  const other = { params: { user: '8' } } as Request;
  const restoreRevokedCodes = () =>
    pool.query(readFileSync(
      resolve(__dirname, '../prisma/migrations/9zzzzzzzzzzzzzzzzzzzz_revocable_gift_codes/migration.sql'),
      'utf8',
    ));
  const order = randomUUID();
  const code = randomUUID();
  const cancel = () => service.cancelBooking(1, 1, order, undefined, 7);
  const scan = () => service.admitTicket(code);
  const previousSecret = process.env.JWT_SECRET;

  beforeAll(async () => {
    process.env.JWT_SECRET = randomUUID();
    for (const sql of [
      'CREATE TABLE sessions (id INT PRIMARY KEY, movie_id INT, hall_id INT, starts_at DATETIME, format VARCHAR(10) DEFAULT "2D")',
      'CREATE TABLE movies (id INT, title TEXT, duration INT, age_rating TEXT, poster_url TEXT)',
      'CREATE TABLE users (id INT PRIMARY KEY, email TEXT, language TEXT)',
      "INSERT INTO users VALUES (7,'demo@bubliki.test','ru')",
      'CREATE TABLE halls (id INT, display_name TEXT, name TEXT, cinema_id INT)',
      'CREATE TABLE cinemas (id INT, name TEXT, city TEXT)',
      'CREATE TABLE booking_orders (session_id INT, order_id CHAR(36), user_id INT, cancellation_token_hash TEXT, cancelled_at DATETIME, ticket_snapshot JSON)',
      'CREATE TABLE booked_seats (session_id INT, order_id CHAR(36), seat TEXT, ticket_code CHAR(36), admitted_at DATETIME)',
      'ALTER TABLE booking_orders ADD created_at DATETIME DEFAULT CURRENT_TIMESTAMP, ADD total_cents INT',
      ...readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/9zzzzzzzzzzzzzzzzzz_gift_cards/migration.sql',
        ),
        'utf8',
      ).split(';').filter((sql) => sql.trim()),
      ...readFileSync(
        resolve(
          __dirname,
          '../prisma/migrations/9zzzzzzzzzzzzzzzzzzz_gift_card_refunds/migration.sql',
        ),
        'utf8',
      ).split(';').filter((sql) => sql.trim()),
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
      'ALTER TABLE sessions ADD language TEXT, ADD subtitles TEXT',
      'ALTER TABLE users ADD date_of_birth DATE',
      "INSERT INTO users VALUES (8,'second@bubliki.test','et','1990-01-01')",
      "UPDATE users SET date_of_birth='1990-01-01'",
      'ALTER TABLE halls ADD seat_layout JSON',
      `UPDATE halls SET seat_layout='[{"id":"A","seatCount":8,"category":"standard"},{"id":"B","seatCount":4,"category":"double"},{"id":"C","seatCount":4,"category":"vip"}]'`,
      'ALTER TABLE booked_seats ADD UNIQUE (session_id,seat(10)), ADD UNIQUE (ticket_code)',
    ])
      await pool.query(sql);
  });
  afterAll(async () => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
    await pool.end();
  });

  beforeEach(async () => {
    await pool.query('UPDATE sessions SET starts_at=NOW()');
    await pool.query('DELETE FROM booking_orders');
    await pool.query('DELETE FROM gift_cards');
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

  it('keeps new seat prices fixed during checkout and validates linked discounts', async () => {
    const migration = (name: string) =>
      readFileSync(
        resolve(__dirname, '../prisma/migrations', name, 'migration.sql'),
        'utf8',
      );
    for (const statement of migration('9zzzzzzzzzz_ticket_pricing').split(
      ';',
    )) {
      if (statement.trim()) await pool.query(statement);
    }
    await pool.query(migration('9zzzzzzzzzzzzzzzz_special_rates'));
    const [[old]] = await pool.query<mysql.RowDataPacket[]>(
      'SELECT seat_layout FROM halls',
    );
    const rows = ['E', 'D', 'C', 'B', 'A'].map((id) => ({
      id,
      seatCount: 8,
      category: id === 'E' ? 'vip' : id === 'D' ? 'double' : 'standard',
    }));
    try {
      await pool.query('UPDATE sessions SET starts_at=NOW()+INTERVAL 1 DAY');
      await pool.execute('UPDATE halls SET seat_layout=?', [
        JSON.stringify(rows),
      ]);
      const session = await service.findSession(1, 1);
      expect(session?.seatLayout[0].specialSeats).toEqual({
        3: 'superVip',
        4: 'superVip',
        5: 'superVip',
        6: 'superVip',
      });
      expect(session?.seatLayout[3].specialSeats).toEqual({});
      expect(session?.seatLayout[4].specialSeats).toEqual({
        1: 'accessible',
        8: 'accessible',
      });
      const checkout = await service.startCheckout(1, 1);
      await pool.query('UPDATE ticket_pricing SET super_vip=1900');
      const orderId = randomUUID();
      const buy = (categories: Record<string, string>) =>
        service.bookSeats(
          1,
          1,
          orderId,
          Object.keys(categories),
          randomUUID(),
          checkout.token,
          7,
          categories,
        );
      await expect(buy({ 'B-1': 'companion' })).rejects.toMatchObject({
        status: 400,
      });
      await expect(
        buy({ 'C-1': 'child', 'C-2': 'parent', 'C-3': 'parent' }),
      ).rejects.toMatchObject({ status: 400 });
      await buy({
        'A-8': 'disability',
        'A-7': 'companion',
        'C-1': 'parent',
        'C-2': 'child',
        'E-3': 'pregnancy',
      });
      const [paid] = await service.findUserOrders(7, { sessionId: 1, orderId });
      expect(paid.tickets['C-1'].priceCents).toBe(700);
      expect(paid.totalCents).toBe(3700);
      expect(paid.tickets['A-8']).toMatchObject({
        seatType: 'accessible',
        priceCents: 500,
      });
      expect(paid.tickets['E-3']).toMatchObject({
        seatType: 'superVip',
        priceCents: 1400,
      });
      const mail = new MailService();
      const send = jest.spyOn(mail, 'send').mockResolvedValue('test');
      await new TicketDelivery({ pool } as DatabaseService, mail).deliverNext();
      expect(send.mock.calls[0][0].text).toContain('Super VIP');
      expect(send.mock.calls[0][0].text).toContain('Льготный');
      expect(send.mock.calls[0][0].text).not.toMatch(/беремен|инвалид/i);
    } finally {
      await pool.execute('UPDATE halls SET seat_layout=?', [
        typeof old.seat_layout === 'string'
          ? old.seat_layout
          : JSON.stringify(old.seat_layout),
      ]);
    }
  }, 20000);

  it('refunds only once to the buyer and retires just that card', async () => {
    await gifts.purchase(buyer, randomUUID(), [10, 20]);
    const [{ id }] = await gifts.list(buyer);
    await expect(gifts.refund(other, id)).rejects.toMatchObject({ status: 409 });
    const attempts = await Promise.allSettled([
      gifts.refund(buyer, id),
      gifts.refund(buyer, id),
    ]);
    expect(attempts.filter((a) => a.status === 'fulfilled')).toHaveLength(1);
    expect(await gifts.list(buyer)).toMatchObject([
      { balanceCents: 1000, refundable: 1 },
    ]);
    const [[returned]] = await pool.execute<mysql.RowDataPacket[]>(
      'SELECT balance_cents, value_cents, refunded_at FROM gift_cards WHERE id = ?',
      [id],
    );
    expect(returned).toMatchObject({ balance_cents: 0, value_cents: 2000 });
    expect(returned.refunded_at).toBeTruthy();
    await expect(gifts.share(buyer, id)).rejects.toMatchObject({ status: 409 });
  });

  it('restores a refund after revoking an unclaimed code', async () => {
    await gifts.purchase(buyer, randomUUID(), [10]);
    const [{ id }] = await gifts.list(buyer);
    const { code: giftCode } = await gifts.share(buyer, id);
    expect((await gifts.list(buyer))[0].refundable).toBe(0);
    await expect(gifts.refund(buyer, id)).rejects.toMatchObject({ status: 409 });
    await gifts.revoke(buyer, id);
    expect((await gifts.list(buyer))[0].refundable).toBe(1);
    await expect(gifts.claim(other, giftCode)).rejects.toMatchObject({ status: 409 });
    await expect(gifts.refund(buyer, id)).resolves.toEqual({ refunded: true });
    expect(await gifts.list(buyer)).toEqual([]);
  });

  it('does not allow either party to refund a claimed gift', async () => {
    await gifts.purchase(buyer, randomUUID(), [10]);
    const [{ id }] = await gifts.list(buyer);
    const { code: giftCode } = await gifts.share(buyer, id);
    await gifts.claim(other, giftCode);
    await expect(gifts.refund(other, id)).rejects.toMatchObject({ status: 409 });
    await expect(gifts.refund(buyer, id)).rejects.toMatchObject({ status: 409 });
  });

  it('repairs old reservations without enabling refunds for active codes', async () => {
    await gifts.purchase(buyer, randomUUID(), [10, 20]);
    const [pending, revoked] = await gifts.list(buyer);
    await gifts.share(buyer, pending.id);
    await gifts.share(buyer, revoked.id);
    await gifts.revoke(buyer, revoked.id);
    await pool.query('UPDATE gift_cards SET refund_blocked = TRUE');
    await restoreRevokedCodes();
    expect((await gifts.list(buyer)).map((c) => c.refundable)).toEqual([0, 1]);
    await gifts.revoke(buyer, pending.id);
    expect((await gifts.list(buyer))[0].refundable).toBe(1);
  });

  it('debits a gift card only once and refunds the original amount only once', async () => {
    await pool.query('UPDATE sessions SET starts_at=NOW()+INTERVAL 1 DAY');
    const [card] = await pool.execute<mysql.ResultSetHeader>(
      `INSERT INTO gift_cards
        (buyer_id, owner_id, purchase_id, item_no, value_cents, balance_cents, expires_at)
       VALUES (7, 7, ?, 0, 1000, 1000, NOW()+INTERVAL 1 MONTH)`,
      [randomUUID()],
    );
    const checkout = issueCheckoutWindow(1, 1, 600000, defaultPricing);
    const orderId = randomUUID();
    const token = randomUUID();
    const buy = (userId: number) =>
      service.bookSeats(
        1, 1, orderId, ['A-2'], token, checkout.token, userId,
        { 'A-2': 'adult' },
        { id: card.insertId, cents: defaultPricing.standard },
      );
    const balance = async () => {
      const [[row]] = await pool.execute<mysql.RowDataPacket[]>(
        'SELECT balance_cents FROM gift_cards WHERE id = ?',
        [card.insertId],
      );
      return row.balance_cents as number;
    };
    await expect(buy(8)).rejects.toMatchObject({ status: 409 });
    expect(await balance()).toBe(1000);
    const result = await buy(7);
    await expect(buy(7)).resolves.toEqual(result);
    expect(await balance()).toBe(1000 - defaultPricing.standard);
    await expect(gifts.refund(buyer, card.insertId)).rejects.toMatchObject({ status: 409 });
    await service.cancelBooking(1, 1, orderId, undefined, 7);
    await service.cancelBooking(1, 1, orderId, undefined, 7);
    expect(await balance()).toBe(1000);
    await gifts.share(buyer, card.insertId);
    await gifts.revoke(buyer, card.insertId);
    await restoreRevokedCodes();
    await expect(gifts.refund(buyer, card.insertId)).rejects.toMatchObject({ status: 409 });
  });

  it('sells the last seat to only one buyer and allows a new sale after cancellation', async () => {
    await pool.query('UPDATE sessions SET starts_at=NOW()+INTERVAL 1 DAY');
    const checkout = issueCheckoutWindow(1, 1, 600000, defaultPricing);
    const buyers = [7, 8].map((id) => ({
      id,
      orderId: randomUUID(),
      token: randomUUID(),
    }));
    const buy = (buyer: (typeof buyers)[number]) =>
      service.bookSeats(
        1,
        1,
        buyer.orderId,
        ['C-1'],
        buyer.token,
        checkout.token,
        buyer.id,
        { 'C-1': 'student' },
      );
    const results = await Promise.allSettled(buyers.map(buy));
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    const winner = results.findIndex((result) => result.status === 'fulfilled');
    expect(results[1 - winner]).toMatchObject({
      status: 'rejected',
      reason: { status: 409 },
    });
    const buyer = buyers[winner];
    const original = await buy(buyer);
    expect(results[winner]).toMatchObject({ value: original });
    const [paid] = await service.findUserOrders(buyer.id, {
      sessionId: 1,
      orderId: buyer.orderId,
    });
    expect(paid.totalCents).toBe(defaultPricing.vip - defaultPricing.student);
    expect(paid.mailStatus).toBe('pending');
    await service.cancelBooking(1, 1, buyer.orderId, undefined, buyer.id);
    await expect(buy(buyer)).rejects.toMatchObject({ status: 409 });
    const next = await buy(buyers[1 - winner]);
    expect(next.ticketCodes['C-1']).not.toBe(original.ticketCodes['C-1']);
    await pool.query('UPDATE sessions SET starts_at=NOW()');
    await expect(
      service.admitTicket(original.ticketCodes['C-1']),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      service.admitTicket(next.ticketCodes['C-1']),
    ).resolves.toMatchObject({ seat: 'C-1' });
  });

  it('keeps sofas together and rejects expired checkouts', async () => {
    await pool.query('UPDATE sessions SET starts_at=NOW()+INTERVAL 1 DAY');
    const buy = (seats: string[], ms = 60000) =>
      service.bookSeats(
        1,
        1,
        randomUUID(),
        seats,
        randomUUID(),
        issueCheckoutWindow(1, 1, ms, defaultPricing).token,
        7,
      );
    await expect(buy(['B-1'])).rejects.toMatchObject({ status: 400 });
    await expect(buy(['B-1', 'B-2'], 0)).rejects.toMatchObject({ status: 410 });
    await expect(buy(['B-1', 'B-2'])).resolves.toHaveProperty('ticketCodes');
  });

  it('only shows and resends unused QR codes from a group order', async () => {
    const second = randomUUID();
    const target = { sessionId: 1, orderId: order };
    await pool.query('UPDATE sessions SET starts_at=NOW()+INTERVAL 15 MINUTE');
    await pool.execute("INSERT INTO booked_seats VALUES (1,?,'A-2',?,NULL)", [
      order,
      second,
    ]);
    const base = { category: 'adult', seatType: 'standard', priceCents: 800 };
    await pool.execute('UPDATE booking_orders SET ticket_snapshot=?', [
      JSON.stringify([
        { ...base, seat: 'A-1', code },
        { ...base, seat: 'A-2', code: second },
      ]),
    ]);
    await scan();
    const mail = new MailService();
    const send = jest.spyOn(mail, 'send').mockResolvedValue('test');
    const worker = new TicketDelivery({ pool } as DatabaseService, mail);
    await worker.resend(1, order, 7);
    const [current] = await service.findUserOrders(7, target);
    expect(current.resendAfter).toBeGreaterThan(0);
    expect(current.tickets['A-1']).toMatchObject({
      admitted: true,
      code: null,
    });
    expect(current.tickets['A-2']).toMatchObject({
      admitted: false,
      code: second,
    });
    expect(await service.findUserOrders(8, target)).toEqual([]);
    await worker.deliverNext();
    expect(send.mock.calls[0][0].text).toContain('A-2');
    expect(send.mock.calls[0][0].subject).toContain('Неиспользованные билеты');
    expect(send.mock.calls[0][0].text).not.toContain('A-1');
    await service.admitTicket(second);
    await expect(worker.resend(1, order, 7)).rejects.toMatchObject({
      status: 404,
    });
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
    const [cancelled] = await service.findUserOrders(7);
    expect(cancelled.tickets['A-1'].code).toBeNull();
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
