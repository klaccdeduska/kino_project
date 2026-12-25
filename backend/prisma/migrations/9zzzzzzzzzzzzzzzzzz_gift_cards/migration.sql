CREATE TABLE IF NOT EXISTS gift_cards (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  buyer_id INT NOT NULL,
  owner_id INT NOT NULL,
  purchase_id CHAR(36) NOT NULL,
  item_no INT NOT NULL,
  value_cents INT UNSIGNED NOT NULL,
  balance_cents INT UNSIGNED NOT NULL,
  transfer_hash CHAR(64) UNIQUE,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY gift_purchase (buyer_id, purchase_id, item_no),
  INDEX gift_wallet (owner_id),
  FOREIGN KEY (buyer_id) REFERENCES users(id),
  FOREIGN KEY (owner_id) REFERENCES users(id),
  CHECK (value_cents IN (1000, 2000, 5000) AND balance_cents <= value_cents)
);

ALTER TABLE booking_orders
  ADD COLUMN IF NOT EXISTS gift_card_id INT NULL,
  ADD COLUMN IF NOT EXISTS gift_cents INT UNSIGNED NOT NULL DEFAULT 0,
  ADD CONSTRAINT fk_gift_payment FOREIGN KEY (gift_card_id) REFERENCES gift_cards(id);
