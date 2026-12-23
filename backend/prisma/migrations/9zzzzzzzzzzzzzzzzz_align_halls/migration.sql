-- Only change unmodified demo layouts. Never remove a row with issued seats.
UPDATE halls h
SET h.seat_layout = CASE WHEN h.display_name = '3D Hall'
  THEN '[{"id":"G","category":"standard","seatCount":8},{"id":"F","category":"standard","seatCount":8},{"id":"E","category":"vip","seatCount":8},{"id":"D","category":"double","seatCount":8},{"id":"C","category":"standard","seatCount":8},{"id":"B","category":"standard","seatCount":8},{"id":"A","category":"standard","seatCount":8}]'
  ELSE '[{"id":"E","category":"vip","seatCount":8},{"id":"D","category":"double","seatCount":8},{"id":"C","category":"standard","seatCount":8},{"id":"B","category":"standard","seatCount":8},{"id":"A","category":"standard","seatCount":8}]'
END
WHERE h.cinema_id IN (1, 2, 3) AND (
  (h.display_name = '3D Hall' AND h.supports_3d = 1
   AND JSON_EQUALS(h.seat_layout, '[{"id":"E","category":"vip","seatCount":8},{"id":"D","category":"double","seatCount":8},{"id":"C","category":"standard","seatCount":8},{"id":"B","category":"standard","seatCount":8},{"id":"A","category":"standard","seatCount":8}]'))
  OR
  (h.display_name = 'Hall 1' AND h.supports_3d = 0
   AND JSON_EQUALS(h.seat_layout, '[{"id":"G","category":"standard","seatCount":8},{"id":"F","category":"standard","seatCount":8},{"id":"E","category":"vip","seatCount":8},{"id":"D","category":"double","seatCount":8},{"id":"C","category":"standard","seatCount":8},{"id":"B","category":"standard","seatCount":8},{"id":"A","category":"standard","seatCount":8}]')
   AND NOT EXISTS (
     SELECT 1 FROM sessions s JOIN booked_seats b ON b.session_id = s.id
     WHERE s.hall_id = h.id AND LEFT(b.seat, 2) IN ('F-', 'G-')
   ))
);
