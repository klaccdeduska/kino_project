ALTER TABLE booking_orders
    ADD COLUMN ticket_snapshot JSON NULL,
    ADD COLUMN total_cents INT UNSIGNED NULL;