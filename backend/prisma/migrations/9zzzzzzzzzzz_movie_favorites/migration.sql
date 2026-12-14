CREATE TABLE favorites (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  movie_id INT NULL,
  upcoming_slug VARCHAR(64) NULL,
  UNIQUE KEY favorites_user_id_movie_id_key (user_id, movie_id),
  UNIQUE KEY favorites_user_id_upcoming_slug_key (user_id, upcoming_slug),
  INDEX favorites_movie_id_idx (movie_id),
  CONSTRAINT favorites_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT favorites_movie_id_fkey FOREIGN KEY (movie_id) REFERENCES movies(id) ON DELETE CASCADE ON UPDATE CASCADE
);
