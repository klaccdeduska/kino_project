CREATE TABLE IF NOT EXISTS booking_orders (
    session_id INTEGER NOT NULL,
    order_id CHAR(36) NOT NULL,
    cancellation_token_hash CHAR(64) NOT NULL,
    cancelled_at DATETIME NULL,
    PRIMARY KEY (session_id, order_id),
    CONSTRAINT booking_orders_session_id_fkey FOREIGN KEY (session_id)
        REFERENCES sessions(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
