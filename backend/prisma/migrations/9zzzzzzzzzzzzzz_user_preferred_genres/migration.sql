CREATE TABLE `user_preferred_genres` (
  `user_id` INT NOT NULL,
  `genre` VARCHAR(100) NOT NULL,

  PRIMARY KEY (`user_id`, `genre`),

  CONSTRAINT `user_preferred_genres_user_id_fkey`
    FOREIGN KEY (`user_id`)
    REFERENCES `users` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
);