const minute = 60_000;
const day = 24 * 60 * minute;
const breakTime = 15 * minute;
const openingTime = 8 * 60 * minute;
const daysToFill = 30;

// MariaDB stores Tallinn wall-clock times. Use UTC arithmetic on their
// components so the machine's time zone does not change the chosen slots.
const toTime = (value) => Date.parse(value.replace(' ', 'T') + 'Z');
const toSql = (time) => new Date(time).toISOString().slice(0, 19).replace('T', ' ');
const dateKey = (time) => toSql(time).slice(0, 10);

export async function fillSessionGaps(connection) {
  const [[{ tomorrow }]] = await connection.query(
    "SELECT DATE_FORMAT(CURDATE() + INTERVAL 1 DAY, '%Y-%m-%d 00:00:00') AS tomorrow",
  );
  const firstDay = toTime(tomorrow);
  const end = firstDay + daysToFill * day;
  const [movies] = await connection.query(`
    SELECT m.id, m.duration, COUNT(s.id) AS screenings,
           MAX(s.format = '3D') AS has3d,
           COALESCE(MAX(s.language), 'English') AS language
    FROM movies m LEFT JOIN sessions s ON s.movie_id = m.id AND s.starts_at > NOW()
    WHERE m.duration > 0 AND m.title NOT LIKE '[LOAD]%'
    GROUP BY m.id, m.duration
  `);
  const [halls] = await connection.query(`
    SELECT h.id, h.name, h.supports_3d AS requires3d FROM halls h
    WHERE h.cinema_id IS NOT NULL
      AND h.id = (SELECT MIN(other.id) FROM halls other WHERE other.name = h.name)
    ORDER BY h.id
  `);
  const [screenings] = await connection.execute(`
    SELECT s.movie_id AS movieId, h.name AS hallName, m.duration,
           CAST(s.starts_at AS CHAR) AS startsAt
    FROM sessions s JOIN halls h ON h.id = s.hall_id JOIN movies m ON m.id = s.movie_id
    WHERE s.starts_at < ?
      AND DATE_ADD(s.starts_at, INTERVAL m.duration MINUTE) >= ?
    ORDER BY s.starts_at, s.id
  `, [toSql(end + breakTime), toSql(firstDay - breakTime)]);
  const [removed] = await connection.execute(`
    SELECT movie_id AS movieId, hall_name AS hallName, CAST(starts_at AS CHAR) AS startsAt
    FROM removed_sessions WHERE starts_at >= ? AND starts_at < ?
  `, [tomorrow, toSql(end)]);

  const removedSlots = new Set(removed.map((slot) => JSON.stringify([slot.movieId, slot.hallName, slot.startsAt])));
  const dailyCounts = new Map();
  const sameStarts = new Set();
  const occupiedByHall = new Map(halls.map((hall) => [hall.name, []]));
  for (const screening of screenings) {
    const start = toTime(screening.startsAt);
    occupiedByHall.get(screening.hallName)?.push([start, start + screening.duration * minute]);
    const key = `${screening.movieId}:${dateKey(start)}`;
    dailyCounts.set(key, (dailyCounts.get(key) ?? 0) + 1);
    sameStarts.add(`${screening.movieId}:${screening.startsAt}`);
  }

  const gaps = [];
  for (let date = firstDay; date < end; date += day) {
    const close = date + day;
    for (const hall of halls) {
      let start = date + openingTime;
      for (const [occupiedStart, occupiedEnd] of occupiedByHall.get(hall.name)) {
        const until = Math.min(close, occupiedStart - breakTime);
        if (start < until) gaps.push({ hall, start, end: until });
        start = Math.max(start, occupiedEnd + breakTime);
        if (start >= close) break;
      }
      if (start < close) gaps.push({ hall, start, end: close });
    }
  }
  gaps.sort((a, b) => a.start - b.start || a.hall.id - b.hall.id);

  const shortest = Math.min(...movies.map((movie) => movie.duration)) * minute;
  const additions = [];
  for (const gap of gaps) {
    const date = dateKey(gap.start);
    const daily = (movie) => dailyCounts.get(`${movie.id}:${date}`) ?? 0;
    let start = Math.ceil(gap.start / (5 * minute)) * 5 * minute;
    while (start + shortest <= gap.end) {
      const startsAt = toSql(start);
      movies.sort((a, b) => a.screenings - b.screenings
        || daily(b) - daily(a) || b.duration - a.duration || a.id - b.id);
      const movie = movies.find((candidate) =>
        start + candidate.duration * minute <= gap.end
        && (!gap.hall.requires3d || candidate.has3d)
        && daily(candidate) < 3
        && !sameStarts.has(`${candidate.id}:${startsAt}`)
        && !removedSlots.has(JSON.stringify([candidate.id, gap.hall.name, startsAt])),
      );
      if (!movie) {
        start += 5 * minute;
        continue;
      }
      additions.push([movie.id, startsAt, gap.hall.id, movie.language, 'Estonian, Russian', gap.hall.requires3d ? '3D' : '2D']);
      movie.screenings += 1;
      dailyCounts.set(`${movie.id}:${date}`, daily(movie) + 1);
      sameStarts.add(`${movie.id}:${startsAt}`);
      start += (movie.duration + 15) * minute;
      start = Math.ceil(start / (5 * minute)) * 5 * minute;
    }
  }

  if (!additions.length) return 0;
  const [result] = await connection.query(`
    INSERT INTO sessions (movie_id, starts_at, hall_id, language, subtitles, format)
    VALUES ?
  `, [additions]);
  return result.affectedRows;
}
