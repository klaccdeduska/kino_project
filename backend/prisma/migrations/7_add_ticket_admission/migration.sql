ALTER TABLE booked_seats
    ADD COLUMN IF NOT EXISTS ticket_code CHAR(36) NULL,
    ADD COLUMN IF NOT EXISTS admitted_at DATETIME NULL,
    ADD UNIQUE INDEX IF NOT EXISTS uq_booked_seats_ticket_code (ticket_code);
