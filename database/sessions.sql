USE kino;

CREATE TABLE IF NOT EXISTS sessions (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  movie_id INT NOT NULL,
  starts_at DATETIME NOT NULL, -- Cinema local time: Europe/Tallinn
  hall_id INT NOT NULL,
  language VARCHAR(50) NOT NULL DEFAULT 'English',
  subtitles VARCHAR(100) NULL,
  format VARCHAR(20) NOT NULL DEFAULT '2D',
  UNIQUE KEY uq_sessions_hall_start (hall_id, starts_at),

  FOREIGN KEY (movie_id) REFERENCES movies(id),
  FOREIGN KEY (hall_id) REFERENCES halls(id)
);

SET @demo_start = CURDATE() + INTERVAL 1 DAY;
-- Keep the same slots on each weekday so a later refresh can extend the schedule.
SET @demo_monday = DATE_SUB(@demo_start, INTERVAL WEEKDAY(@demo_start) DAY);

INSERT INTO sessions (movie_id, starts_at, hall_id, language, subtitles, format)
SELECT slot.movie_id, TIMESTAMP(DATE_ADD(@demo_monday, INTERVAL (weeks.week_offset * 7 + slot.day_offset) DAY), slot.start_time),
       slot.hall_id, 'English', 'Estonian, Russian', '2D'
FROM (
  SELECT 0 AS day_offset, '14:30:00' AS start_time, 1 AS movie_id, 1 AS hall_id
  UNION ALL SELECT 0, '17:45:00', 1, 1
  UNION ALL SELECT 0, '15:00:00', 2, 2
  UNION ALL SELECT 1, '20:15:00', 2, 2
  UNION ALL SELECT 1, '18:00:00', 3, 1
  UNION ALL SELECT 1, '23:20:00', 3, 2
  UNION ALL SELECT 2, '16:45:00', 4, 1
  UNION ALL SELECT 2, '19:15:00', 4, 2
  UNION ALL SELECT 2, '19:30:00', 5, 1
  UNION ALL SELECT 2, '22:00:00', 5, 2
  UNION ALL SELECT 3, '16:30:00', 6, 2
  UNION ALL SELECT 3, '19:30:00', 7, 1
  UNION ALL SELECT 3, '23:00:00', 7, 1
  UNION ALL SELECT 4, '14:00:00', 8, 2
  UNION ALL SELECT 4, '16:30:00', 8, 2
  UNION ALL SELECT 4, '18:15:00', 9, 1
  UNION ALL SELECT 4, '20:45:00', 9, 2
  UNION ALL SELECT 5, '15:30:00', 10, 1
  UNION ALL SELECT 5, '18:00:00', 10, 2
  UNION ALL SELECT 5, '19:45:00', 11, 1
  UNION ALL SELECT 5, '22:15:00', 11, 2
  UNION ALL SELECT 6, '14:15:00', 12, 1
  UNION ALL SELECT 6, '16:45:00', 12, 2
  -- Additional Interstellar showtimes vary by weekday.
  UNION ALL SELECT 0, '18:15:00', 2, 2
  UNION ALL SELECT 1, '14:30:00', 2, 1
  UNION ALL SELECT 2, '15:45:00', 2, 2
  UNION ALL SELECT 3, '20:00:00', 2, 2
  UNION ALL SELECT 4, '15:00:00', 2, 1
  UNION ALL SELECT 5, '12:15:00', 2, 1
  UNION ALL SELECT 6, '18:10:00', 2, 1
) AS slot
CROSS JOIN (
  SELECT 0 AS week_offset UNION ALL SELECT 1 UNION ALL SELECT 2
  UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5
) AS weeks
WHERE weeks.week_offset * 7 + slot.day_offset >= WEEKDAY(@demo_start)
  AND weeks.week_offset * 7 + slot.day_offset < WEEKDAY(@demo_start) + 30
ORDER BY weeks.week_offset, slot.day_offset, slot.start_time, slot.hall_id;

-- One daily screening per film, with time between screenings in each hall.
INSERT INTO sessions (movie_id, starts_at, hall_id, language, subtitles, format)
SELECT slot.movie_id, TIMESTAMP(DATE_ADD(@demo_start, INTERVAL days.day_offset DAY), slot.start_time),
       h.id, 'English', 'Estonian, Russian', '2D'
FROM (
  SELECT 1 AS movie_id, '12:00:00' AS start_time, 'Hall 3' AS hall_name
  UNION ALL SELECT 2, '15:15:00', 'Hall 3'
  UNION ALL SELECT 3, '18:30:00', 'Hall 3'
  UNION ALL SELECT 4, '22:00:00', 'Hall 3'
  UNION ALL SELECT 5, '12:00:00', 'Hall 4'
  UNION ALL SELECT 6, '15:00:00', 'Hall 4'
  UNION ALL SELECT 7, '17:45:00', 'Hall 4'
  UNION ALL SELECT 8, '21:30:00', 'Hall 4'
  UNION ALL SELECT 9, '12:00:00', 'Hall 5'
  UNION ALL SELECT 10, '14:30:00', 'Hall 5'
  UNION ALL SELECT 11, '18:00:00', 'Hall 5'
  UNION ALL SELECT 12, '20:45:00', 'Hall 5'
) AS slot
JOIN halls h ON h.name = slot.hall_name
CROSS JOIN (
  SELECT tens.n * 10 + units.n AS day_offset
  FROM (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2) AS tens
  CROSS JOIN (
    SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3
    UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6
    UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9
  ) AS units
) AS days
ORDER BY days.day_offset, h.id, slot.start_time;

-- A second daily screening rotates by weekday. Each hall has four slots
-- 205 minutes apart, leaving a gap after even the longest demo film.
INSERT INTO sessions (movie_id, starts_at, hall_id, language, subtitles, format)
SELECT slot.movie_id,
       DATE_ADD(days.screening_date, INTERVAL (
         672 + 205 * MOD(slot.rotation + WEEKDAY(days.screening_date), 4)
         + 10 * MOD(WEEKDAY(days.screening_date), 3)
       ) MINUTE),
       h.id, 'English', 'Estonian, Russian', '2D'
FROM (
  SELECT 1 AS movie_id, 'Hall 6' AS hall_name, 0 AS rotation
  UNION ALL SELECT 2, 'Hall 6', 1
  UNION ALL SELECT 3, 'Hall 6', 2
  UNION ALL SELECT 4, 'Hall 6', 3
  UNION ALL SELECT 5, 'Hall 7', 0
  UNION ALL SELECT 6, 'Hall 7', 1
  UNION ALL SELECT 7, 'Hall 7', 2
  UNION ALL SELECT 8, 'Hall 7', 3
  UNION ALL SELECT 9, 'Hall 8', 0
  UNION ALL SELECT 10, 'Hall 8', 1
  UNION ALL SELECT 11, 'Hall 8', 2
  UNION ALL SELECT 12, 'Hall 8', 3
) AS slot
JOIN halls h ON h.name = slot.hall_name
CROSS JOIN (
  SELECT DATE_ADD(@demo_start, INTERVAL (tens.n * 10 + units.n) DAY) AS screening_date
  FROM (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2) AS tens
  CROSS JOIN (
    SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3
    UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6
    UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9
  ) AS units
) AS days;

-- Each new catalogue film gets six screenings in the rolling 30-day schedule.
-- Use morning slots in Halls 3–5 before their existing noon screenings.
INSERT INTO sessions (movie_id, starts_at, hall_id, language, subtitles, format)
SELECT m.id, TIMESTAMP(days.screening_date, '09:00:00'), h.id,
       CASE m.id WHEN 1013 THEN 'Korean' WHEN 1022 THEN 'Japanese' ELSE 'English' END,
       'Estonian, Russian', '2D'
FROM movies m
JOIN halls h ON h.name = CONCAT('Hall ', 3 + MOD(m.id - 1013, 3))
CROSS JOIN (
  SELECT DATE_ADD(@demo_start, INTERVAL (tens.n * 10 + units.n) DAY) AS screening_date
  FROM (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2) AS tens
  CROSS JOIN (
    SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3
    UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6
    UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9
  ) AS units
) AS days
WHERE m.id BETWEEN 1013 AND 1027
  AND FLOOR((m.id - 1013) / 3) = MOD(DATEDIFF(days.screening_date, '2025-01-01'), 5);
