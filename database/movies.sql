-- BUBLIKI Cinema - demo movie catalog
-- Age ratings are illustrative, not official Estonian age classifications.
CREATE DATABASE IF NOT EXISTS kino CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE kino;

CREATE TABLE IF NOT EXISTS movies (
  id INT NOT NULL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  genre VARCHAR(255) NOT NULL,
  duration INT UNSIGNED NOT NULL,
  description TEXT NOT NULL,
  release_year SMALLINT UNSIGNED NOT NULL,
  director VARCHAR(255) NOT NULL,
  age_rating VARCHAR(20) NOT NULL,
  poster_url VARCHAR(1000) NULL,
  trailer_url VARCHAR(1000) NULL
);

INSERT INTO movies (id, title, genre, duration, description, release_year, director, age_rating, poster_url, trailer_url)
VALUES
(1, 'Dune: Part Two', 'Science fiction / Adventure', 166, 'Paul Atreides joins the Fremen and faces a choice between love and the fate of the universe.', 2024, 'Denis Villeneuve', '12+', 'https://s3.amazonaws.com/nightjarprod/content/uploads/sites/189/2024/05/29150236/czembW0Rk1Ke7lCJGahbOhdCuhV-scaled.jpg', NULL),
(2, 'Interstellar', 'Science fiction / Drama', 169, 'A team of astronauts travels beyond Earth in search of a new home for humanity.', 2014, 'Christopher Nolan', '12+', 'https://m.media-amazon.com/images/M/MV5BYzdjMDAxZGItMjI2My00ODA1LTlkNzItOWFjMDU5ZDJlYWY3XkEyXkFqcGc@._V1_.jpg', NULL),
(3, 'Oppenheimer', 'Biography / Drama', 180, 'The story of physicist J. Robert Oppenheimer and the development of the atomic bomb.', 2023, 'Christopher Nolan', '15+', 'https://upload.wikimedia.org/wikipedia/en/4/4a/Oppenheimer_%28film%29.jpg', NULL),
(4, 'Inception', 'Science fiction / Thriller', 148, 'A skilled thief enters dreams to steal secrets and attempts an impossible new mission.', 2010, 'Christopher Nolan', '12+', 'https://m.media-amazon.com/images/M/MV5BZjhkNjM0ZTMtNGM5MC00ZTQ3LTk3YmYtZTkzYzdiNWE0ZTA2XkEyXkFqcGc@._V1_.jpg', NULL),
(5, 'The Dark Knight', 'Action / Crime', 152, 'Batman faces the Joker, whose crimes push Gotham City toward chaos.', 2008, 'Christopher Nolan', '12+', 'https://m.media-amazon.com/images/M/MV5BMTMxNTMwODM0NF5BMl5BanBnXkFtZTcwODAyMTk2Mw@@._V1_FMjpg_UX1000_.jpg', NULL),
(6, 'The Matrix', 'Science fiction / Action', 136, 'A hacker discovers that the world around him is a simulation.', 1999, 'Lana Wachowski, Lilly Wachowski', '15+', 'https://upload.wikimedia.org/wikipedia/en/d/db/The_Matrix.png', NULL),
(7, 'Avatar: The Way of Water', 'Science fiction / Adventure', 192, 'Jake Sully and his family seek refuge among the ocean clans of Pandora.', 2022, 'James Cameron', '12+', 'https://lumiere-a.akamaihd.net/v1/images/p_disneyplusoriginals_avatar_thewayofwater_poster_rebra_fa08636d.jpeg', NULL),
(8, 'Spider-Man: Across the Spider-Verse', 'Animation / Adventure', 140, 'Miles Morales travels across the multiverse and meets a team of Spider-People.', 2023, 'Joaquim Dos Santos, Kemp Powers, Justin K. Thompson', '9+', 'https://m.media-amazon.com/images/M/MV5BNThiZjA3MjItZGY5Ni00ZmJhLWEwN2EtOTBlYTA4Y2E0M2ZmXkEyXkFqcGc@._V1_.jpg', NULL),
(9, 'Barbie', 'Comedy / Fantasy', 114, 'Barbie leaves Barbieland and explores the real world in search of answers.', 2023, 'Greta Gerwig', '12+', 'https://play-lh.googleusercontent.com/PhI5HgXUMHOIkvwvR7Ul2NvdbbTOHxSMprz9RTUxNOgYmNbm8t4JSLrM6bVBDNxP5Ijd4HFPo6pHZCSgwQo', NULL),
(10, 'The Batman', 'Action / Crime', 176,
'Batman investigates a serial killer targeting prominent figures in Gotham.',
2022, 'Matt Reeves', '15+',
'https://upload.wikimedia.org/wikipedia/ru/archive/b/b2/20250325133255%21The_Batman_Poster.jpg',
NULL),
(11, 'Everything Everywhere All at Once', 'Science fiction / Comedy', 139, 'A laundromat owner becomes involved in a conflict spanning many universes.', 2022, 'Daniel Kwan, Daniel Scheinert', '15+', 'https://m.media-amazon.com/images/M/MV5BOWNmMzAzZmQtNDQ1NC00Nzk5LTkyMmUtNGI2N2NkOWM4MzEyXkEyXkFqcGc@._V1_FMjpg_UX1000_.jpg', NULL),
(12, 'Whiplash', 'Drama / Music', 106, 'An ambitious young drummer trains under a demanding music instructor.', 2014, 'Damien Chazelle', '15+', 'https://resizing.flixster.com/-XZAfHZM39UwaGJIFWKAE8fS0ak=/v3/t/assets/p10488558_p_v12_ai.jpg', NULL),
(1013, 'Parasite', 'Thriller / Drama', 132, 'A tutoring job gives the cash-strapped Kim family a way into the wealthy Parks'' home.', 2019, 'Bong Joon Ho', '15+', '/images/posters/1013.png', 'https://www.youtube.com/watch?v=5xH0HfJHsaY'),
(1014, 'Arrival', 'Science fiction / Drama', 116, 'A linguist races to establish contact after alien spacecraft appear around the world.', 2016, 'Denis Villeneuve', '12+', '/images/posters/1014.jpg', 'https://www.youtube.com/watch?v=tFMo3UJ4B4g'),
(1015, 'Mad Max: Fury Road', 'Action / Adventure', 120, 'Max joins Furiosa and a group of fugitives fleeing a warlord across the desert.', 2015, 'George Miller', '15+', '/images/posters/1015.jpg', 'https://www.youtube.com/watch?v=hEJnMQG9ev8'),
(1016, 'Blade Runner 2049', 'Science fiction / Mystery', 163, 'A blade runner uncovers evidence that sends him looking for a detective missing for decades.', 2017, 'Denis Villeneuve', '15+', '/images/posters/1016.png', 'https://www.youtube.com/watch?v=gCcx85zbxz4'),
(1017, 'The Grand Budapest Hotel', 'Comedy / Adventure', 99, 'A hotel concierge and his young lobby boy become entangled in a dispute over a valuable painting.', 2014, 'Wes Anderson', '12+', '/images/posters/1017.webp', 'https://www.youtube.com/watch?v=1Fg5iWmQjwk'),
(1018, 'Coco', 'Animation / Music', 105, 'A young musician crosses into the Land of the Dead and searches for the truth about his family.', 2017, 'Lee Unkrich', '6+', '/images/posters/1018.webp', 'https://www.youtube.com/watch?v=Ga6RYejo6Hk'),
(1019, 'Inside Out', 'Animation / Comedy', 95, 'A family move upends eleven-year-old Riley''s life and sends her emotions scrambling.', 2015, 'Pete Docter', '6+', '/images/posters/1019.webp', 'https://www.youtube.com/watch?v=yRUAzGQ3nSY'),
(1020, 'Puss in Boots: The Last Wish', 'Animation / Adventure', 102, 'Down to his last life, Puss in Boots sets out to find a legendary wish.', 2022, 'Joel Crawford', '6+', '/images/posters/1020.webp', 'https://www.youtube.com/watch?v=RqrXhwS33yc'),
(1021, 'The Wild Robot', 'Animation / Adventure', 102, 'A shipwrecked robot learns to live on a wild island and raises an orphaned gosling.', 2024, 'Chris Sanders', '6+', '/images/posters/1021.webp', 'https://www.youtube.com/watch?v=67vbA5ZJdKQ'),
(1022, 'Spirited Away', 'Animation / Fantasy', 125, 'A girl takes a job in a bathhouse for spirits while looking for a way to save her parents.', 2001, 'Hayao Miyazaki', '6+', '/images/posters/1022.webp', 'https://www.youtube.com/watch?v=ByXuk9QqQkk'),
(1023, 'Knives Out', 'Mystery / Comedy', 130, 'Detective Benoit Blanc investigates the death of a mystery writer after a family gathering.', 2019, 'Rian Johnson', '12+', '/images/posters/1023.webp', 'https://www.youtube.com/watch?v=qGqiHJTsRkQ'),
(1024, 'The Martian', 'Science fiction / Adventure', 144, 'An astronaut left behind on Mars has to stay alive long enough for Earth to mount a rescue.', 2015, 'Ridley Scott', '12+', '/images/posters/1024.webp', 'https://www.youtube.com/watch?v=ej3ioOneTy8'),
(1025, 'Hidden Figures', 'Biography / Drama', 127, 'Three Black women at NASA use mathematics and engineering to help put an astronaut into orbit.', 2016, 'Theodore Melfi', '6+', '/images/posters/1025.webp', 'https://www.youtube.com/watch?v=RK8xHq6dfAo'),
(1026, 'La La Land', 'Romance / Music', 128, 'An aspiring actress and a jazz pianist fall in love while pursuing their ambitions in Los Angeles.', 2016, 'Damien Chazelle', '12+', '/images/posters/1026.webp', 'https://www.youtube.com/watch?v=0pdqf4P9MB8'),
(1027, 'Top Gun: Maverick', 'Action / Drama', 130, 'A veteran pilot trains a group of graduates for a demanding naval aviation mission.', 2022, 'Joseph Kosinski', '12+', '/images/posters/1027.webp', 'https://www.youtube.com/watch?v=giXco2jaZ_4')

ON DUPLICATE KEY UPDATE
  title = VALUES(title),
  genre = VALUES(genre),
  duration = VALUES(duration),
  description = VALUES(description),
  release_year = VALUES(release_year),
  director = VALUES(director),
  age_rating = VALUES(age_rating),
  poster_url = VALUES(poster_url),
  trailer_url = VALUES(trailer_url);
