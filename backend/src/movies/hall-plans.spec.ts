import type { DatabaseService } from '../database/database.service';
import { MoviesService, type HallRow } from './movies.service';

async function load(rows: HallRow[]) {
  const query = jest
    .fn()
    .mockResolvedValueOnce([[{ seatLayout: JSON.stringify(rows) }]])
    .mockResolvedValueOnce([[]]);
  const movies = new MoviesService({
    pool: { query },
  } as unknown as DatabaseService);
  return (await movies.findSession(1, 1))!.seatLayout;
}

it.each([
  ['DV6 CD6 BD6 AV6', 24, 2, 8, 2],
  ['EV8 DD8 CS8 BS8 AS8', 40, 4, 4, 2],
  ['GS8 FS8 EV8 DD8 CS8 BS8 AS8', 56, 6, 6, 2],
  ['HV12 GS14 FS14 ES14 DS14 CS14 BS14 AS14', 110, 8, 12, 4],
] as const)(
  'preserves capacity and centres premium seats in %s',
  async (plan, capacity, premium, vip, accessible) => {
    const rows = await load(
      plan.split(' ').map((item) => ({
        id: item[0],
        category:
          item[1] === 'V' ? 'vip' : item[1] === 'D' ? 'double' : 'standard',
        seatCount: Number(item.slice(2)),
      })),
    );
    const seats = rows.flatMap((row) => {
      const types = Array.from(
        { length: row.seatCount },
        (_, i) => row.specialSeats?.[i + 1] ?? row.category,
      );
      expect(types).toEqual([...types].reverse());
      if (row.category === 'double')
        expect(types.every((t) => t === 'double')).toBe(true);
      if (types.includes('accessible')) {
        expect(types[0]).toBe('accessible');
        expect(types[1]).not.toBe('accessible');
      }
      return types;
    });
    expect(seats).toHaveLength(capacity);
    expect(seats.filter((type) => type === 'superVip')).toHaveLength(premium);
    expect(seats.filter((type) => type === 'vip')).toHaveLength(vip);
    expect(seats.filter((type) => type === 'accessible')).toHaveLength(
      accessible,
    );
  },
);

it('returns the booking seat map in the directory without screening occupancy', async () => {
  const rows: HallRow[] = [
    { id: 'D', category: 'vip', seatCount: 6 },
    { id: 'C', category: 'double', seatCount: 6 },
    { id: 'B', category: 'double', seatCount: 6 },
    { id: 'A', category: 'vip', seatCount: 6 },
  ];
  const query = jest.fn().mockResolvedValue([
    [
      {
        cinemaId: 1,
        cinemaName: 'Demo',
        city: 'Tallinn',
        hallId: 1,
        hallName: 'Hall 1',
        supports3d: false,
        seatLayout: JSON.stringify(rows),
      },
    ],
  ]);
  const service = new MoviesService({
    pool: { query },
  } as unknown as DatabaseService);
  const [cinema] = await service.findCinemas();
  expect(cinema.halls[0].seatLayout).toEqual(await load(rows));
  expect(cinema.halls[0].seats).toBe(24);
  expect(cinema.halls[0]).not.toHaveProperty('occupiedSeats');
});

it('keeps explicit seating assignments', async () => {
  const rows: HallRow[] = [
    {
      id: 'D',
      category: 'vip',
      seatCount: 6,
      specialSeats: { 1: 'accessible' },
    },
    { id: 'C', category: 'double', seatCount: 6 },
    { id: 'B', category: 'double', seatCount: 6 },
    { id: 'A', category: 'vip', seatCount: 6 },
  ];
  expect(await load(rows)).toEqual(rows);
});
