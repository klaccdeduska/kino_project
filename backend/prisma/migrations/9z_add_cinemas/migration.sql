CREATE TABLE IF NOT EXISTS cinemas (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  city VARCHAR(100) NOT NULL,
  UNIQUE KEY uq_cinemas_name (name)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO cinemas (id, name, city)
VALUES (1, 'Bubliki', 'Tallinn'), (2, 'Ponchiki', 'Tartu'), (3, 'Krendel', 'Narva')
ON DUPLICATE KEY UPDATE id = id;

ALTER TABLE halls
  ADD COLUMN IF NOT EXISTS cinema_id INT NULL,
  ADD COLUMN IF NOT EXISTS display_name VARCHAR(100) NULL,
  ADD COLUMN IF NOT EXISTS supports_3d BOOLEAN NOT NULL DEFAULT FALSE,
  ADD INDEX IF NOT EXISTS idx_halls_cinema_id (cinema_id),
  ADD CONSTRAINT fk_halls_cinema FOREIGN KEY IF NOT EXISTS (cinema_id) REFERENCES cinemas(id);

-- Keep the existing hall keys used by showtimes and schedule overrides.
INSERT INTO halls (id, name)
SELECT demo.id, demo.name FROM (
  SELECT 1 AS id, 'Hall 1' AS name UNION ALL SELECT 2, 'Hall 2'
  UNION ALL SELECT 3, 'Hall 3' UNION ALL SELECT 4, 'Hall 4'
  UNION ALL SELECT 5, 'Hall 5' UNION ALL SELECT 6, 'Hall 6'
  UNION ALL SELECT 7, 'Hall 7' UNION ALL SELECT 8, 'Hall 8'
) demo
WHERE NOT EXISTS (SELECT 1 FROM halls h WHERE h.id = demo.id OR h.name = demo.name);

INSERT INTO halls (name)
SELECT 'Hall 9' WHERE NOT EXISTS (SELECT 1 FROM halls WHERE name = 'Hall 9');

UPDATE halls
SET cinema_id = CASE name
      WHEN 'Hall 1' THEN 1 WHEN 'Hall 2' THEN 1 WHEN 'Hall 3' THEN 1
      WHEN 'Hall 4' THEN 2 WHEN 'Hall 5' THEN 2 WHEN 'Hall 6' THEN 2
      ELSE 3 END,
    display_name = CASE name
      WHEN 'Hall 1' THEN 'Classic' WHEN 'Hall 4' THEN 'Classic' WHEN 'Hall 7' THEN 'Classic'
      WHEN 'Hall 2' THEN 'Prism 3D' WHEN 'Hall 5' THEN 'Prism 3D' WHEN 'Hall 8' THEN 'Prism 3D'
      ELSE 'Studio' END,
    supports_3d = name IN ('Hall 2', 'Hall 5', 'Hall 8')
WHERE cinema_id IS NULL AND name IN (
  'Hall 1', 'Hall 2', 'Hall 3', 'Hall 4', 'Hall 5', 'Hall 6', 'Hall 7', 'Hall 8', 'Hall 9'
);
