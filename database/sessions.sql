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

-- Give the new catalogue films a 70-day booking window using gaps in the
-- existing weekly programme. Keep the original three daily morning slots.
INSERT INTO sessions (movie_id, starts_at, hall_id, language, subtitles, format)
WITH screening_days AS (
  SELECT DATE_ADD(@demo_start, INTERVAL (tens.n * 10 + units.n) DAY) AS screening_date
  FROM (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3
        UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6) AS tens
  CROSS JOIN (
    SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3
    UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6
    UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9
  ) AS units
), common_slots AS (
  SELECT 'Hall 3' AS hall_name, '09:00:00' AS starts_at, 0 AS morning_index
  UNION ALL SELECT 'Hall 4', '09:00:00', 1
  UNION ALL SELECT 'Hall 5', '09:00:00', 2
  UNION ALL SELECT 'Hall 1', '08:00:00', NULL
  UNION ALL SELECT 'Hall 2', '08:00:00', NULL
  UNION ALL SELECT 'Hall 2', '10:50:00', NULL
  UNION ALL SELECT 'Hall 5', '22:45:00', NULL
  UNION ALL SELECT 'Hall 6', '08:15:00', NULL
  UNION ALL SELECT 'Hall 7', '08:15:00', NULL
  UNION ALL SELECT 'Hall 8', '08:15:00', NULL
), weekday_slots AS (
  SELECT 0 AS weekday_no, 'Hall 1' AS hall_name, '20:40:00' AS starts_at
  UNION ALL SELECT 0, 'Hall 2', '21:10:00'
  UNION ALL SELECT 1, 'Hall 1', '21:05:00'
  UNION ALL SELECT 1, 'Hall 2', '13:40:00'
  UNION ALL SELECT 1, 'Hall 2', '16:30:00'
  UNION ALL SELECT 2, 'Hall 1', '13:40:00'
  UNION ALL SELECT 2, 'Hall 1', '22:10:00'
  UNION ALL SELECT 3, 'Hall 1', '13:40:00'
  UNION ALL SELECT 3, 'Hall 1', '16:30:00'
  UNION ALL SELECT 3, 'Hall 2', '13:40:00'
  UNION ALL SELECT 4, 'Hall 1', '20:15:00'
  UNION ALL SELECT 5, 'Hall 1', '22:10:00'
  UNION ALL SELECT 5, 'Hall 2', '13:40:00'
  UNION ALL SELECT 6, 'Hall 1', '21:05:00'
  UNION ALL SELECT 6, 'Hall 2', '13:40:00'
  UNION ALL SELECT 6, 'Hall 2', '18:40:00'
  UNION ALL SELECT 6, 'Hall 2', '21:30:00'
), slots AS (
  SELECT days.screening_date, slot.hall_name, slot.starts_at, slot.morning_index
  FROM screening_days days CROSS JOIN common_slots slot
  UNION ALL
  SELECT days.screening_date, slot.hall_name, slot.starts_at, NULL
  FROM screening_days days
  JOIN weekday_slots slot ON slot.weekday_no = WEEKDAY(days.screening_date)
  UNION ALL
  SELECT screening_date, 'Hall 1', '10:50:00', NULL
  FROM screening_days WHERE WEEKDAY(screening_date) <> 5
), ranked_slots AS (
  SELECT slots.*,
         ROW_NUMBER() OVER (
           PARTITION BY screening_date
           ORDER BY morning_index IS NULL, morning_index, starts_at, hall_name
         ) - 1 AS slot_index
  FROM slots
)
SELECT m.id, TIMESTAMP(slot.screening_date, slot.starts_at), h.id,
       CASE m.id WHEN 1013 THEN 'Korean' WHEN 1022 THEN 'Japanese' ELSE 'English' END,
       'Estonian, Russian', '2D'
FROM ranked_slots slot
JOIN halls h ON h.name = slot.hall_name
JOIN movies m ON m.id = 1013 + MOD(
  3 * MOD(DATEDIFF(slot.screening_date, '2025-01-01'), 5) + slot.slot_index,
  15
);

-- Schedule the third hall in Narva without moving any existing showtimes.
INSERT INTO sessions (movie_id, starts_at, hall_id, language, subtitles, format)
SELECT m.id, TIMESTAMP(days.screening_date, '17:30:00'), h.id,
       'English', 'Estonian, Russian', '2D'
FROM (
  SELECT DATE_ADD(@demo_start, INTERVAL (tens.n * 10 + units.n) DAY) AS screening_date
  FROM (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2) tens
  CROSS JOIN (
    SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3
    UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6
    UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9
  ) units
) days
JOIN halls h ON h.name = 'Hall 9'
JOIN movies m ON m.id = 1 + MOD(DATEDIFF(days.screening_date, '2025-01-01'), 12);

-- Three daily big-screen showings and two evening showings per cinema.
-- Film rotations depend on the date and cinema, so reruns keep stable slots.
INSERT INTO sessions (movie_id, starts_at, hall_id, language, subtitles, format)
SELECT m.id, TIMESTAMP(days.screening_date, slot.starts_at), h.id,
       CASE m.id WHEN 1013 THEN 'Korean' WHEN 1022 THEN 'Japanese' ELSE 'English' END,
       'Estonian, Russian', '2D'
FROM (
  SELECT 'Panorama' AS hall_type, '13:15:00' AS starts_at, 0 AS rotation
  UNION ALL SELECT 'Panorama', '17:15:00', 1
  UNION ALL SELECT 'Panorama', '21:15:00', 2
  UNION ALL SELECT 'Cosmos', '18:30:00', 0
  UNION ALL SELECT 'Cosmos', '22:00:00', 2
) slot
CROSS JOIN (SELECT 1 AS id UNION ALL SELECT 2 UNION ALL SELECT 3) cinema
JOIN halls h ON h.name = CONCAT('Cinema ', cinema.id, ' ', slot.hall_type)
CROSS JOIN (
  SELECT DATE_ADD(@demo_start, INTERVAL (tens.n * 10 + units.n) DAY) AS screening_date
  FROM (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2) tens
  CROSS JOIN (
    SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3
    UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6
    UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9
  ) units
) days
JOIN movies m ON m.id = CASE slot.hall_type
  WHEN 'Panorama' THEN ELT(
    1 + MOD(DATEDIFF(days.screening_date, '2025-01-01') + cinema.id + slot.rotation, 8),
    1, 2, 4, 7, 1015, 1016, 1024, 1027
  )
  ELSE ELT(
    1 + MOD(DATEDIFF(days.screening_date, '2025-01-01') + cinema.id + slot.rotation, 8),
    1013, 1014, 1017, 1018, 1021, 1022, 1023, 1026
  )
END;

-- Cycle the 99 expansion films twice per cinema over 66 days.
-- Stagger the cities by eleven days so the same film has different dates.
INSERT INTO sessions (movie_id, starts_at, hall_id, language, subtitles, format)
SELECT m.id, TIMESTAMP(days.screening_date, slot.starts_at), h.id,
       CASE WHEN m.id IN (1045, 1075, 1076, 1126) THEN 'Japanese' ELSE 'English' END,
       'Estonian, Russian', '2D'
FROM (
  SELECT 'Panorama' AS hall_type, '09:30:00' AS starts_at, 0 AS rotation
  UNION ALL SELECT 'Cosmos', '10:30:00', 1
  UNION ALL SELECT 'Cosmos', '14:30:00', 2
) slot
CROSS JOIN (SELECT 1 AS id UNION ALL SELECT 2 UNION ALL SELECT 3) cinema
JOIN halls h ON h.name = CONCAT('Cinema ', cinema.id, ' ', slot.hall_type)
CROSS JOIN (
  SELECT DATE_ADD(@demo_start, INTERVAL (tens.n * 10 + units.n) DAY) AS screening_date
  FROM (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3
        UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6) tens
  CROSS JOIN (
    SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3
    UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6
    UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9
  ) units
  WHERE tens.n * 10 + units.n < 66
) days
JOIN movies m ON m.id = 1028 + MOD(
  3 * DATEDIFF(days.screening_date, '2025-01-01') + slot.rotation + 33 * (cinema.id - 1),
  99
);
