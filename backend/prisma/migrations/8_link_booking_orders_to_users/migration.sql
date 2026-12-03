ALTER TABLE booking_orders
    ADD COLUMN user_id INTEGER NULL,
    ADD COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD INDEX idx_booking_orders_user (user_id),
    ADD CONSTRAINT booking_orders_user_id_fkey
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT;