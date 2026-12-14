CREATE TABLE IF NOT EXISTS ticket_pricing (
  id INT NOT NULL PRIMARY KEY,
  standard INT NOT NULL,
  vip INT NOT NULL,
  child INT NOT NULL,
  student INT NOT NULL,
  senior INT NOT NULL
);

INSERT INTO ticket_pricing (id, standard, vip, child, student, senior)
VALUES (1, 800, 1200, 200, 100, 200)
ON DUPLICATE KEY UPDATE id = id;
