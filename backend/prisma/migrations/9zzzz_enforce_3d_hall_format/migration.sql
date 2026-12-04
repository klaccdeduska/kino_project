CREATE TRIGGER IF NOT EXISTS sessions_3d_format_before_insert
BEFORE INSERT ON sessions FOR EACH ROW
SET NEW.format = CASE
  WHEN EXISTS (SELECT 1 FROM halls WHERE id = NEW.hall_id AND supports_3d = TRUE) THEN '3D'
  ELSE NEW.format
END;

CREATE TRIGGER IF NOT EXISTS sessions_3d_format_before_update
BEFORE UPDATE ON sessions FOR EACH ROW
SET NEW.format = CASE
  WHEN EXISTS (SELECT 1 FROM halls WHERE id = NEW.hall_id AND supports_3d = TRUE) THEN '3D'
  ELSE NEW.format
END;

UPDATE sessions s
JOIN halls h ON h.id = s.hall_id
SET s.format = '3D'
WHERE h.supports_3d = TRUE AND s.starts_at > NOW() AND BINARY s.format <> '3D';
