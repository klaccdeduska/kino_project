import { readFileSync } from 'node:fs';
import { fillSessionGaps } from './fill-session-gaps.mjs';

// Reuse the fresh-install schedule rather than maintaining a second movie list.
const seed = readFileSync(new URL('../database/sessions.sql', import.meta.url), 'utf8');
const seedStart = seed.indexOf('SET @demo_start');
if (seedStart < 0) throw new Error('Demo schedule is missing its relative start date.');

export async function refreshSessions(connection, { fillGaps = true } = {}) {
  const [[lock]] = await connection.query(
    "SELECT GET_LOCK(CONCAT(DATABASE(), ':demo-sessions'), 10) AS acquired",
  );
  if (Number(lock.acquired) !== 1) throw new Error('Another schedule update is running. Try again.');
  let added = 0;
  try {
    await connection.query('DROP TEMPORARY TABLE IF EXISTS demo_session_candidates');
    await connection.query('CREATE TEMPORARY TABLE demo_session_candidates LIKE sessions');
    await connection.beginTransaction();
    await connection.query(`
      INSERT INTO halls (name)
      SELECT demo.name FROM (
        SELECT 'Hall 3' AS name UNION ALL SELECT 'Hall 4' UNION ALL SELECT 'Hall 5'
        UNION ALL SELECT 'Hall 6' UNION ALL SELECT 'Hall 7' UNION ALL SELECT 'Hall 8'
      ) demo
      WHERE NOT EXISTS (SELECT 1 FROM halls h WHERE h.name = demo.name)
    `);
    await connection.query(seed.slice(seedStart).replaceAll('INSERT INTO sessions', 'INSERT INTO demo_session_candidates'));
    const [candidates] = await connection.query(`
      SELECT c.movie_id, c.hall_id, CAST(c.starts_at AS CHAR) AS starts_at, c.language, c.subtitles,
             CASE WHEN h.supports_3d THEN '3D' ELSE c.format END AS format
      FROM demo_session_candidates c
      JOIN halls h ON h.id = c.hall_id
      WHERE h.id = (SELECT MIN(same.id) FROM halls same WHERE same.name = h.name)
      ORDER BY c.starts_at, c.hall_id, c.id`);
    for (const candidate of candidates) {
      // Preserve existing IDs, tickets and custom shows. Check the full duration,
      // including overlaps across midnight, before adding each new showing.
      const [result] = await connection.execute(`
        INSERT INTO sessions (movie_id, starts_at, hall_id, language, subtitles, format)
        SELECT m.id, ?, h.id, ?, ?, ? FROM movies m JOIN halls h ON h.id = ?
        WHERE m.id = ?
          AND NOT EXISTS (
            SELECT 1 FROM removed_sessions r
            WHERE r.movie_id = m.id AND r.hall_name = h.name AND r.starts_at = ?
          )
          AND NOT EXISTS (
          SELECT 1 FROM sessions s JOIN movies existing ON existing.id = s.movie_id
          JOIN halls occupied ON occupied.id = s.hall_id
          WHERE occupied.name = h.name AND (
            s.starts_at = ? OR (
              s.starts_at < DATE_ADD(?, INTERVAL m.duration MINUTE)
              AND DATE_ADD(s.starts_at, INTERVAL existing.duration MINUTE) > ?
            )
          )
        )`, [candidate.starts_at, candidate.language, candidate.subtitles, candidate.format,
        candidate.hall_id, candidate.movie_id, candidate.starts_at, candidate.starts_at, candidate.starts_at, candidate.starts_at]);
      added += result.affectedRows;
    }
    const filled = fillGaps ? await fillSessionGaps(connection) : 0;
    await connection.commit();
    return { added: added + filled, skipped: candidates.length - added, filled };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.query('DROP TEMPORARY TABLE IF EXISTS demo_session_candidates');
    await connection.query("SELECT RELEASE_LOCK(CONCAT(DATABASE(), ':demo-sessions'))");
  }
}
