import { createRequire } from 'node:module';

const require = createRequire(new URL('../backend/package.json', import.meta.url));
const env = require('dotenv').config({
  path: new URL('../backend/.env', import.meta.url),
  quiet: true,
}).parsed;
const config = { ...env, ...process.env };
const host = config.DB_HOST || '127.0.0.1';
const port = Number(config.DB_PORT || 3308);
const database = config.DB_NAME || 'kino';
if (!['127.0.0.1', 'localhost', '::1'].includes(host) || port !== 3308 || database !== 'kino') {
  throw new Error('This command schedules the local demo catalogue (localhost:3308/kino).');
}

const mysql = require('mysql2/promise');
const connection = await mysql.createConnection({
  host, port, database, user: config.DB_USER || 'kino_user', password: config.DB_PASSWORD,
});

const insertSession = `
  INSERT INTO sessions (movie_id, starts_at, hall_id, language, subtitles, format)
  WITH RECURSIVE times(half_hour) AS (
    SELECT 0
    UNION ALL SELECT half_hour + 1 FROM times WHERE half_hour < 17
  ), slots AS (
    SELECT TIMESTAMPADD(MINUTE, 720 + 30 * half_hour,
             DATE_ADD(CURDATE(), INTERVAL ? DAY)) AS starts_at
    FROM times
  ), rooms AS (
    SELECT MIN(id) AS id, name FROM halls GROUP BY name
  )
  SELECT m.id, slot.starts_at, room.id, ?, 'Estonian, Russian', '2D'
  FROM movies m CROSS JOIN rooms room CROSS JOIN slots slot
  WHERE m.id = ?
    AND NOT EXISTS (
      SELECT 1 FROM removed_sessions r
      WHERE r.movie_id = m.id AND r.hall_name = room.name AND r.starts_at = slot.starts_at
    )
    AND NOT EXISTS (
      SELECT 1 FROM halls h
      JOIN sessions s ON s.hall_id = h.id
      JOIN movies existing ON existing.id = s.movie_id
      WHERE h.name = room.name
        AND s.starts_at < DATE_ADD(slot.starts_at, INTERVAL (m.duration + 10) MINUTE)
        AND DATE_ADD(s.starts_at, INTERVAL (existing.duration + 10) MINUTE) > slot.starts_at
    )
  ORDER BY ABS(TIME_TO_SEC(TIME(slot.starts_at)) - 64800), room.id, slot.starts_at
  LIMIT 1
`;

try {
  const [[lock]] = await connection.query(
    "SELECT GET_LOCK(CONCAT(DATABASE(), ':demo-sessions'), 10) AS acquired",
  );
  if (Number(lock.acquired) !== 1) throw new Error('Another schedule update is running.');

  await connection.beginTransaction();
  // Take every other title across the expansion so each catalogue batch is represented.
  const [movies] = await connection.query(`
    SELECT m.id, EXISTS (
      SELECT 1 FROM sessions s WHERE s.movie_id = m.id AND s.starts_at > NOW()
    ) AS has_upcoming
    FROM movies m WHERE m.id BETWEEN 1028 AND 1126 AND MOD(m.id, 2) = 0 ORDER BY m.id
  `);
  if (movies.length !== 50) throw new Error('The 50 selected demo films must be imported first.');

  let added = 0;
  for (const [index, movie] of movies.entries()) {
    if (Number(movie.has_upcoming)) continue;
    const language = [1076, 1126].includes(movie.id) ? 'Japanese' : 'English';
    for (let day = 1 + Math.floor(index / 3); day <= 44; day++) {
      const [result] = await connection.execute(insertSession, [day, language, movie.id]);
      if (result.affectedRows > 0) {
        added++;
        break;
      }
    }
  }
  const [[coverage]] = await connection.query(`
    SELECT COUNT(DISTINCT movie_id) AS films FROM sessions
    WHERE movie_id IN (?) AND starts_at > NOW()
  `, [movies.map(({ id }) => id)]);
  if (Number(coverage.films) !== movies.length) {
    throw new Error('Could not find a free slot for every selected film in the next 44 days.');
  }
  await connection.commit();
  console.log(`Expansion schedule: added ${added} screenings; all 50 selected films have an upcoming screening.`);
} catch (error) {
  await connection.rollback();
  throw error;
} finally {
  // Closing the connection also releases the demo schedule lock.
  await connection.end();
}
