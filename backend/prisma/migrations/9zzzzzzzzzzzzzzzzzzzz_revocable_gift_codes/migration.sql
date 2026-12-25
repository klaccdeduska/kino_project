-- Pending codes are already guarded by transfer_hash in the refund query.
-- Clear only the old reservation flag, never a payment (even a cancelled one).
UPDATE gift_cards g
SET refund_blocked = FALSE
WHERE g.refund_blocked = TRUE
  AND g.buyer_id = g.owner_id
  AND g.refunded_at IS NULL
  AND g.balance_cents = g.value_cents
  AND NOT EXISTS (SELECT 1 FROM booking_orders o WHERE o.gift_card_id = g.id);
