CREATE TABLE IF NOT EXISTS removed_sessions (
  movie_id INT NOT NULL,
  hall_name VARCHAR(100) NOT NULL,
  starts_at DATETIME NOT NULL,
  PRIMARY KEY (movie_id, hall_name, starts_at)
);
