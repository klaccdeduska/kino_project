ALTER TABLE reviews
    ADD COLUMN created_at DATETIME NULL,
    ADD COLUMN user_id INTEGER NULL,
    ADD INDEX reviews_user_id_idx (user_id),
    ADD CONSTRAINT reviews_user_id_fkey
        FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE SET NULL ON UPDATE CASCADE;
