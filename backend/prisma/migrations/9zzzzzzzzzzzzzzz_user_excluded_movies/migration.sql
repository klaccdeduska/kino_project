CREATE TABLE `user_excluded_movies` (
  `user_id` INT NOT NULL,
  `movie_id` INT NOT NULL,
  `created_at` TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (`user_id`, `movie_id`),

  INDEX `user_excluded_movies_movie_id_idx` (`movie_id`),

  CONSTRAINT `user_excluded_movies_user_id_fkey`
    FOREIGN KEY (`user_id`)
    REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT `user_excluded_movies_movie_id_fkey`
    FOREIGN KEY (`movie_id`)
    REFERENCES `movies` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
);