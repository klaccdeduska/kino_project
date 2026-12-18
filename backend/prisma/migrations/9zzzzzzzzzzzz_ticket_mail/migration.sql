ALTER TABLE booking_orders
  ADD COLUMN IF NOT EXISTS mail_status VARCHAR(12) NULL,
  ADD COLUMN IF NOT EXISTS mail_mode VARCHAR(10) NULL,
  ADD COLUMN IF NOT EXISTS mail_requested DATETIME NULL,
  ADD COLUMN IF NOT EXISTS mail_due DATETIME NULL,
  ADD COLUMN IF NOT EXISTS mail_attempts INT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS mail_claim CHAR(36) NULL,
  ADD INDEX IF NOT EXISTS idx_ticket_claim (mail_claim),
  ADD INDEX IF NOT EXISTS idx_ticket_mail (mail_mode, mail_status, mail_due);
