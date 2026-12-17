import { randomUUID } from 'node:crypto';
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
      'CREATE TABLE sessions (id INT PRIMARY KEY, movie_id INT, hall_id INT, starts_at DATETIME)',
      'CREATE TABLE movies (id INT, title TEXT, duration INT)',
      'CREATE TABLE halls (id INT, display_name TEXT, name TEXT, cinema_id INT)',
      'CREATE TABLE cinemas (id INT, name TEXT, city TEXT)',
      'CREATE TABLE booking_orders (session_id INT, order_id CHAR(36), user_id INT, cancellation_token_hash TEXT, cancelled_at DATETIME, ticket_snapshot JSON)',
      'CREATE TABLE booked_seats (session_id INT, order_id CHAR(36), seat TEXT, ticket_code CHAR(36), admitted_at DATETIME)',
      "INSERT INTO movies VALUES (1,'Demo',90)",
      "INSERT INTO halls VALUES (1,NULL,'Hall',NULL)",
      'INSERT INTO sessions VALUES (1,1,1,NOW())',
    ])
      await pool.query(sql);
  });
  afterAll(async () => {
    await pool.end();
  });

  beforeEach(async () => {
    await pool.query('DELETE FROM booking_orders');
    await pool.query('DELETE FROM booked_seats');
    await pool.execute(
      'INSERT INTO booking_orders VALUES (1,?,7,NULL,NULL,?)',
      [
        order,
        JSON.stringify([
          { code, seat: 'A-1', category: 'student', seatType: 'vip' },
        ]),
      ],
    );
    await pool.execute("INSERT INTO booked_seats VALUES (1,?,'A-1',?,NULL)", [
      order,
      code,
    ]);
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
