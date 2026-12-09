UPDATE movies
SET genre = CONCAT('Anime / ', genre)
WHERE id IN (1045, 1075, 1076, 1126)
  AND LOWER(genre) NOT REGEXP '(^|[/,])[[:space:]]*anime[[:space:]]*($|[/,])';
