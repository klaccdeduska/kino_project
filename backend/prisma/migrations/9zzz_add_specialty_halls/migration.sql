INSERT INTO halls (name, cinema_id, display_name, seat_layout)
SELECT CONCAT('Cinema ', c.id, ' ', layout.display_name), c.id, layout.display_name, layout.seat_layout
FROM cinemas c
CROSS JOIN (
  SELECT 'Panorama' AS display_name,
    '[{"id":"H","category":"vip","seatCount":12},{"id":"G","category":"standard","seatCount":14},{"id":"F","category":"standard","seatCount":14},{"id":"E","category":"standard","seatCount":14},{"id":"D","category":"standard","seatCount":14},{"id":"C","category":"standard","seatCount":14},{"id":"B","category":"standard","seatCount":14},{"id":"A","category":"standard","seatCount":14}]' AS seat_layout
  UNION ALL SELECT 'Cosmos',
    '[{"id":"D","category":"vip","seatCount":6},{"id":"C","category":"double","seatCount":6},{"id":"B","category":"double","seatCount":6},{"id":"A","category":"vip","seatCount":6}]'
) layout
WHERE c.id IN (1, 2, 3)
  AND NOT EXISTS (
    SELECT 1 FROM halls h WHERE h.name = CONCAT('Cinema ', c.id, ' ', layout.display_name)
  );

-- Expand Hall 1 only when it still has the original demo layout.
-- Keep every existing row and its seat numbers for purchased tickets.
UPDATE halls
SET seat_layout = JSON_ARRAY_INSERT(
  seat_layout, '$[0]', JSON_OBJECT('id', 'F', 'category', 'standard', 'seatCount', 8),
  '$[0]', JSON_OBJECT('id', 'G', 'category', 'standard', 'seatCount', 8)
)
WHERE cinema_id IN (1, 2, 3) AND name IN ('Hall 1', 'Hall 4', 'Hall 7')
  AND JSON_EQUALS(seat_layout,
    '[{"id":"E","category":"vip","seatCount":8},{"id":"D","category":"double","seatCount":8},{"id":"C","category":"standard","seatCount":8},{"id":"B","category":"standard","seatCount":8},{"id":"A","category":"standard","seatCount":8}]');
