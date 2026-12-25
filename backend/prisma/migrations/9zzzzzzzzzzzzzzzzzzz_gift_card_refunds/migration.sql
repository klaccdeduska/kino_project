ALTER TABLE gift_cards
  ADD COLUMN IF NOT EXISTS refund_blocked BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS refunded_at DATETIME NULL;

-- A cancelled booking may have restored the entire balance.
UPDATE gift_cards g
SET refund_blocked = TRUE
WHERE g.transfer_hash IS NOT NULL OR g.buyer_id <> g.owner_id
   OR g.balance_cents <> g.value_cents
   OR EXISTS (SELECT 1 FROM booking_orders o WHERE o.gift_card_id = g.id);
