ALTER TABLE halls ADD COLUMN IF NOT EXISTS seat_layout JSON NOT NULL DEFAULT
    ('[{"id":"E","category":"vip","seatCount":8},{"id":"D","category":"double","seatCount":8},{"id":"C","category":"standard","seatCount":8},{"id":"B","category":"standard","seatCount":8},{"id":"A","category":"standard","seatCount":8}]');

CREATE TABLE IF NOT EXISTS booked_seats (
    session_id INTEGER NOT NULL,
    seat VARCHAR(16) NOT NULL,
    order_id CHAR(36) NOT NULL,
    PRIMARY KEY (session_id, seat),
    CONSTRAINT booked_seats_session_id_fkey FOREIGN KEY (session_id)
        REFERENCES sessions(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
