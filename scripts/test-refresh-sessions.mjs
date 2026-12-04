import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { refreshSessions as refreshFullSchedule } from './refresh-sessions.mjs';

const refreshSessions = (connection) => refreshFullSchedule(connection, { fillGaps: false });

const require = createRequire(new URL('../backend/package.json', import.meta.url));
const config = require('dotenv').config({ path: new URL('../backend/.env', import.meta.url), quiet: true }).parsed;
const mysql = require('mysql2/promise');
const connection = await mysql.createConnection({
  host: config.DB_HOST, port: Number(config.DB_PORT), user: config.DB_USER,
  password: config.DB_PASSWORD, database: config.DB_NAME, multipleStatements: true,
});
try {
  // Temporary tables shadow real tables only on this connection. Production
  // movies, sessions and halls are never modified by this test.
  for (const table of ['movies', 'halls']) {
    await connection.query(`CREATE TEMPORARY TABLE test_${table} LIKE ${table}`);
    await connection.query(`INSERT INTO test_${table} SELECT * FROM ${table}`);
    await connection.query(`CREATE TEMPORARY TABLE ${table} LIKE test_${table}`);
    await connection.query(`INSERT INTO ${table} SELECT * FROM test_${table}`);
  }
  await connection.query('CREATE TEMPORARY TABLE test_sessions LIKE sessions');
  await connection.query('CREATE TEMPORARY TABLE sessions LIKE test_sessions');
  await connection.query('CREATE TEMPORARY TABLE test_removed_sessions LIKE removed_sessions');
  await connection.query('CREATE TEMPORARY TABLE removed_sessions LIKE test_removed_sessions');
  await connection.query(`INSERT INTO sessions (id, movie_id, hall_id, starts_at)
    VALUES (5000, 1, 1, '2026-01-01 14:30:00')`);
  const first = await refreshSessions(connection);
  assert.ok(first.added >= 2852 && first.added <= 2856);
  assert.equal(first.skipped, 0);
  const second = await refreshSessions(connection);
  assert.equal(second.added, 0);
  const [[counts]] = await connection.query(`SELECT COUNT(*) AS total,
    SUM(starts_at > NOW()) AS upcoming,
    COUNT(DISTINCT CASE WHEN starts_at > NOW() THEN DATE(starts_at) END) AS days,
    COUNT(DISTINCT CASE WHEN starts_at > NOW() THEN movie_id END) AS movies,
    MIN(CASE WHEN starts_at > NOW() THEN DATEDIFF(starts_at, CURDATE()) END) AS first_day,
    MAX(DATEDIFF(starts_at, CURDATE())) AS last_day FROM sessions`);
  assert.equal(Number(counts.total), first.added + 1);
  assert.equal(Number(counts.upcoming), first.added);
  assert.equal(Number(counts.days), 70);
  assert.equal(Number(counts.movies), 126);
  assert.equal(Number(counts.first_day), 1);
  assert.equal(Number(counts.last_day), 70);
  const [cinemaHalls] = await connection.query(`
    SELECT cinema_id, COUNT(*) AS halls, SUM(supports_3d) AS halls3d
    FROM halls WHERE cinema_id IS NOT NULL GROUP BY cinema_id ORDER BY cinema_id
  `);
  assert.equal(cinemaHalls.length, 3);
  assert.ok(cinemaHalls.every((cinema) => Number(cinema.halls) === 5 && Number(cinema.halls3d) === 1));
  const [[specialty]] = await connection.query(`
    SELECT COUNT(*) AS screenings, COUNT(DISTINCT h.id) AS halls
    FROM sessions s JOIN halls h ON h.id = s.hall_id
    WHERE h.display_name IN ('Panorama', 'Cosmos')
  `);
  assert.equal(Number(specialty.screenings), 1044);
  assert.equal(Number(specialty.halls), 6);
  const [[wrongFormat]] = await connection.query(`
    SELECT COUNT(*) AS screenings
    FROM sessions s JOIN halls h ON h.id = s.hall_id
    WHERE h.supports_3d = TRUE AND s.format <> '3D'
  `);
  assert.equal(Number(wrongFormat.screenings), 0);
  const [coverage] = await connection.query(`SELECT movie_id, COUNT(DISTINCT DATE(starts_at)) AS days
    FROM sessions WHERE starts_at > NOW() GROUP BY movie_id ORDER BY movie_id`);
  assert.equal(coverage.length, 126);
  assert.ok(coverage.slice(0, 12).every((movie) => Number(movie.days) === 30));
  assert.ok(coverage.slice(12, 27).every((movie) =>
    movie.movie_id >= 1013 && Number(movie.days) >= 58 && Number(movie.days) <= 70,
  ));
  const [expansion] = await connection.query(`
    SELECT s.movie_id, h.cinema_id, COUNT(*) AS screenings
    FROM sessions s JOIN halls h ON h.id = s.hall_id
    WHERE s.movie_id BETWEEN 1028 AND 1126 AND s.starts_at > NOW()
    GROUP BY s.movie_id, h.cinema_id
  `);
  assert.equal(expansion.length, 99 * 3);
  assert.ok(expansion.every((film) => Number(film.screenings) === 2 && film.cinema_id !== null));
  const [daily] = await connection.query(`SELECT movie_id, DATE(starts_at), COUNT(DISTINCT TIME(starts_at)) AS times
    FROM sessions WHERE movie_id BETWEEN 1 AND 12 AND starts_at > NOW()
    GROUP BY movie_id, DATE(starts_at)`);
  assert.equal(daily.length, 12 * 30);
  assert.ok(daily.every((day) => Number(day.times) >= 2));
  const [variety] = await connection.query(`SELECT s.movie_id, COUNT(DISTINCT TIME(s.starts_at)) AS times
    FROM sessions s JOIN halls h ON h.id = s.hall_id
    WHERE h.name IN ('Hall 6', 'Hall 7', 'Hall 8') AND s.movie_id BETWEEN 1 AND 12
    GROUP BY s.movie_id`);
  assert.equal(variety.length, 12);
  assert.ok(variety.every((movie) => Number(movie.times) >= 4));
  const [interstellar] = await connection.query(`SELECT COUNT(*) AS screenings
    FROM sessions WHERE movie_id = 2 AND starts_at > NOW() GROUP BY DATE(starts_at)`);
  assert.equal(interstellar.length, 30);
  assert.ok(interstellar.every((day) => Number(day.screenings) >= 2));
  const [[old]] = await connection.query('SELECT movie_id FROM sessions WHERE id = 5000');
  assert.equal(old.movie_id, 1);
  const [[overlaps]] = await connection.query(`SELECT COUNT(*) AS count FROM sessions a
    JOIN movies ma ON ma.id = a.movie_id
    JOIN sessions b ON a.id < b.id AND a.hall_id = b.hall_id
    JOIN movies mb ON mb.id = b.movie_id
    WHERE a.starts_at < DATE_ADD(b.starts_at, INTERVAL mb.duration MINUTE)
      AND b.starts_at < DATE_ADD(a.starts_at, INTERVAL ma.duration MINUTE)`);
  assert.equal(Number(overlaps.count), 0);

  const [[slot]] = await connection.query('SELECT id FROM sessions ORDER BY starts_at LIMIT 1 OFFSET 1');
  await connection.execute('DELETE FROM sessions WHERE id <> 5000 AND id <> ?', [slot.id]);
  await connection.execute('UPDATE sessions SET starts_at = starts_at - INTERVAL 1 MINUTE WHERE id = ?', [slot.id]);
  const [[before]] = await connection.execute('SELECT CAST(starts_at AS CHAR) AS starts_at FROM sessions WHERE id = ?', [slot.id]);
  const custom = await refreshSessions(connection);
  assert.equal(custom.added, first.added - 1);
  assert.equal(custom.skipped, 1);
  const [[preserved]] = await connection.execute('SELECT CAST(starts_at AS CHAR) AS starts_at FROM sessions WHERE id = ?', [slot.id]);
  assert.deepEqual(preserved, before);

  const [[removed]] = await connection.execute(`
    SELECT s.id, s.movie_id, h.name AS hall_name, CAST(s.starts_at AS CHAR) AS starts_at
    FROM sessions s JOIN halls h ON h.id = s.hall_id
    WHERE s.starts_at > NOW() AND s.id <> ?
    ORDER BY s.id LIMIT 1
  `, [slot.id]);
  await connection.execute(
    'INSERT INTO removed_sessions (movie_id, hall_name, starts_at) VALUES (?, ?, ?)',
    [removed.movie_id, removed.hall_name, removed.starts_at],
  );
  await connection.execute('DELETE FROM sessions WHERE id = ?', [removed.id]);
  assert.equal((await refreshSessions(connection)).added, 0);
  const [[resurfaced]] = await connection.execute(`
    SELECT COUNT(*) AS count FROM sessions s JOIN halls h ON h.id = s.hall_id
    WHERE s.movie_id = ? AND h.name = ? AND s.starts_at = ?
  `, [removed.movie_id, removed.hall_name, removed.starts_at]);
  assert.equal(Number(resurfaced.count), 0);
  const filled = await refreshFullSchedule(connection);
  assert.ok(filled.filled > 0);
  assert.equal((await refreshFullSchedule(connection)).added, 0);
  const [[overlapsAfterFilling]] = await connection.query(`SELECT COUNT(*) AS count FROM sessions a
    JOIN movies ma ON ma.id = a.movie_id
    JOIN sessions b ON a.id < b.id AND a.hall_id = b.hall_id
    JOIN movies mb ON mb.id = b.movie_id
    WHERE a.starts_at < DATE_ADD(b.starts_at, INTERVAL mb.duration MINUTE)
      AND b.starts_at < DATE_ADD(a.starts_at, INTERVAL ma.duration MINUTE)`);
  assert.equal(Number(overlapsAfterFilling.count), 0);
  console.log('Refresh passed: upcoming shows, reruns, preserved history, custom-show conflicts and removed-screening exclusions.');
} finally {
  await connection.end();
}
