UPDATE halls
SET display_name = CASE display_name
  WHEN 'Classic' THEN 'Hall 1'
  WHEN 'Studio' THEN 'Hall 2'
  WHEN 'Prism 3D' THEN '3D Hall'
END
WHERE cinema_id IN (1, 2, 3)
  AND name IN ('Hall 1', 'Hall 2', 'Hall 3', 'Hall 4', 'Hall 5', 'Hall 6', 'Hall 7', 'Hall 8', 'Hall 9')
  AND display_name IN ('Classic', 'Studio', 'Prism 3D');
