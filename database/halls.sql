USE kino;

CREATE TABLE IF NOT EXISTS halls (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  UNIQUE KEY uq_halls_name (name)
);

INSERT INTO halls (id, name)
VALUES
  (1, 'Hall 1'),
  (2, 'Hall 2'),
  (3, 'Hall 3'),
  (4, 'Hall 4'),
  (5, 'Hall 5'),
  (6, 'Hall 6'),
  (7, 'Hall 7'),
  (8, 'Hall 8')
ON DUPLICATE KEY UPDATE id = id;
