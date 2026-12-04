UPDATE cinemas
SET name = CASE id
  WHEN 1 THEN 'Poppy Bagel'
  WHEN 2 THEN 'Sesame Bagel'
  WHEN 3 THEN 'Golden Bagel'
END
WHERE (id = 1 AND name = 'Bubliki')
   OR (id = 2 AND name = 'Ponchiki')
   OR (id = 3 AND name = 'Krendel');
