import type { RowDataPacket } from 'mysql2';

export interface ScreeningStatisticsRow extends RowDataPacket {
  movieId: number;
  movieTitle: string;
  hallId: number;
  hallName: string;
  cinemaName: string | null;
  startHour: number;
  capacity: number;
  booked: number;
}

export interface StatisticsEntry {
  id: number;
  name: string;
  cinema?: string;
  screenings: number;
  booked: number;
  capacity: number;
}

function add(entry: StatisticsEntry, row: ScreeningStatisticsRow) {
  entry.screenings++;
  entry.booked += Number(row.booked);
  entry.capacity += Number(row.capacity);
}

function accumulate(
  entries: Map<number, StatisticsEntry>, id: number, name: string,
  row: ScreeningStatisticsRow, cinema?: string,
) {
  const entry = entries.get(id) ?? { id, name, cinema, screenings: 0, booked: 0, capacity: 0 };
  add(entry, row);
  entries.set(id, entry);
}

function rank(entries: Map<number, StatisticsEntry>) {
  return [...entries.values()].filter(entry => entry.booked > 0)
    .sort((a, b) => b.booked - a.booked || a.id - b.id);
}

export function summarizeScreenings(rows: ScreeningStatisticsRow[]) {
  const movies = new Map<number, StatisticsEntry>();
  const halls = new Map<number, StatisticsEntry>();
  const hours = new Map<number, StatisticsEntry>();
  for (const row of rows) {
    accumulate(movies, row.movieId, row.movieTitle, row);
    accumulate(halls, row.hallId, row.hallName, row, row.cinemaName ?? undefined);
    accumulate(hours, row.startHour, String(row.startHour).padStart(2, '0') + ':00', row);
  }
  return {
    movies: rank(movies).slice(0, 5),
    halls: rank(halls).slice(0, 5),
    hours: rank(hours).slice(0, 5),
  };
}
