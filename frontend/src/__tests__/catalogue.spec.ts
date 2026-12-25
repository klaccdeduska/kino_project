import { expect, it, vi } from 'vitest'
import { getCinemas } from '../api'
import { cinemaList } from '../stores/catalogue'

vi.mock('../api', () => ({ getCinemas: vi.fn(), getMovies: vi.fn() }))

it('keeps the previous directory visible while concurrent visits share a refresh', async () => {
  const initial = [{ id: 1, name: 'Poppy', city: 'Tallinn', halls: [] }]
  const updated = [...initial, { id: 2, name: 'Sesame', city: 'Tartu', halls: [] }]
  vi.mocked(getCinemas).mockResolvedValueOnce(initial).mockResolvedValueOnce(updated)

  expect(cinemaList.snapshot()).toEqual([])
  await cinemaList.refresh()
  const refresh = cinemaList.refresh()
  expect(cinemaList.refresh()).toBe(refresh)
  expect(cinemaList.snapshot()).toEqual(initial)
  await refresh
  expect(cinemaList.snapshot()).toEqual(updated)
  expect(getCinemas).toHaveBeenCalledTimes(2)

  vi.mocked(getCinemas).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([])
  await expect(cinemaList.refresh()).rejects.toThrow('offline')
  expect(cinemaList.snapshot()).toEqual(updated)
  await cinemaList.refresh()
  expect(cinemaList.snapshot()).toEqual([])
})
