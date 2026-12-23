import { afterEach, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { i18n } from '../i18n'
import CinemasView from '../views/CinemasView.vue'
import CinemaView from '../views/CinemaView.vue'
import { getCinemas, getMovies, getProgramme } from '../api'

vi.mock('../api', () => ({
  getCinemas: vi.fn(),
  getMovies: vi.fn(),
  getProgramme: vi.fn(),
}))

const cinemas: Awaited<ReturnType<typeof getCinemas>> = [
  {
    id: 1,
    name: 'Poppy Bagel',
    city: 'Tallinn',
    halls: [
      {
        id: 1,
        name: 'Hall 1',
        supports3d: false,
        seats: 90,
        seatLayout: Array.from('IHGFEDCBA', (id) => ({
          id,
          category: 'standard',
          seatCount: 10,
        })),
      },
      {
        id: 2,
        name: '3D Hall',
        supports3d: true,
        seats: 60,
        seatLayout: [
          {
            id: 'E',
            category: 'vip',
            seatCount: 12,
            specialSeats: { 6: 'superVip', 7: 'superVip' },
          },
          { id: 'D', category: 'double', seatCount: 12 },
          { id: 'C', category: 'standard', seatCount: 12 },
          { id: 'B', category: 'standard', seatCount: 12 },
          {
            id: 'A',
            category: 'standard',
            seatCount: 12,
            specialSeats: { 1: 'accessible', 12: 'accessible' },
          },
        ],
      },
    ],
  },
  { id: 2, name: 'Sesame Bagel', city: 'Tartu', halls: [] },
]

async function setup(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/cinemas', component: CinemasView },
      { path: '/cinemas/:cinemaId', name: 'cinema', component: CinemaView },
      {
        path: '/movies/:movieId',
        name: 'movie',
        component: { template: '<div/>' },
      },
      {
        path: '/booking/:movieId',
        name: 'booking',
        component: { template: '<div/>' },
      },
    ],
  })
  vi.mocked(getCinemas).mockResolvedValue(cinemas)
  i18n.global.locale.value = 'ru'
  await router.push(path)
  const wrapper = mount(
    { template: '<router-view/>' },
    { global: { plugins: [router, i18n] } },
  )
  await flushPromises()
  return wrapper
}

afterEach(() => vi.resetAllMocks())

it('filters by city, sums actual seat counts and links to the hall', async () => {
  const wrapper = await setup('/cinemas')
  try {
    expect(wrapper.findAll('.cinema-card')).toHaveLength(2)
    await wrapper.get('.cities button:nth-child(2)').trigger('click')
    expect(wrapper.findAll('.cinema-card')).toHaveLength(1)
    expect(wrapper.get('.stats').text()).toContain('150')
    expect(wrapper.get('li:last-child a').attributes('href')).toBe(
      '/cinemas/1#hall-2',
    )
    await wrapper.get('.cities button').trigger('click')
    expect(wrapper.findAll('.cinema-card')).toHaveLength(2)
  } finally {
    wrapper.unmount()
  }
})

it('preserves a hall when changing dates and books only screenings in this cinema', async () => {
  vi.mocked(getMovies).mockResolvedValue([
    {
      id: 7,
      title: 'Demo',
      duration: 100,
      ageRating: '12+',
      poster: null,
      genre: 'Drama',
      description: '',
      director: 'Test',
      releaseYear: 2026,
      trailer: null,
      hasUpcomingSessions: true,
    },
  ])
  vi.mocked(getProgramme).mockImplementation(async (date) =>
    [1, 2, 3].map((id) => ({
      date,
      id,
      movieId: 7,
      cinemaId: id === 3 ? 2 : 1,
      hallId: id,
      hallName: 'Hall ' + id,
      time: '18:00',
      language: 'English',
      subtitles: null,
      format: '2D',
    })),
  )
  const wrapper = await setup('/cinemas/1?date=2099-12-01#hall-2')
  try {
    expect(wrapper.findAll('.book')).toHaveLength(1)
    expect(wrapper.get('.book').attributes('href')).toBe(
      '/booking/7?sessionId=2',
    )
    expect(wrapper.get('.hall-info').text()).toContain('60')
    expect(wrapper.findAll('.plan [data-kind="accessible"]')).toHaveLength(2)
    expect(wrapper.findAll('.plan [data-kind="double"]')).toHaveLength(6)
    const premium = wrapper
      .findAll('.legend button')
      .find((button) => button.text().includes('Super VIP'))!
    await premium.trigger('click')
    expect(wrapper.findAll('.plan [data-kind]:not(.dim)')).toHaveLength(2)
    await wrapper.get('.switcher button').trigger('click')
    expect(wrapper.findAll('.plan [data-kind]:not(.dim)')).toHaveLength(90)
    await wrapper.get('.times').trigger('click')
    await flushPromises()
    expect(wrapper.get('.book').attributes('href')).toBe(
      '/booking/7?sessionId=1',
    )
    await wrapper.get('.switcher button:last-child').trigger('click')
    await wrapper.get('.times').trigger('click')
    await flushPromises()
    await wrapper.get('input[type=date]').setValue('2099-12-20')
    await flushPromises()
    expect(getProgramme).toHaveBeenLastCalledWith(
      '2099-12-20',
      expect.anything(),
    )
    expect(wrapper.findAll('.book')).toHaveLength(1)
    await wrapper.get('.halls button').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('.book')).toHaveLength(2)
    expect(getProgramme).toHaveBeenCalledTimes(2)
  } finally {
    wrapper.unmount()
  }
})
