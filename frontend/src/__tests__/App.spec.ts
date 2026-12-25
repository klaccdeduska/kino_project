import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { i18n, type Locale } from '../i18n'
import App from '../App.vue'
import SiteHeader from '../components/SiteHeader.vue'
import PaymentView from '../views/PaymentView.vue'
import BookingView from '../views/BookingView.vue'
import TicketsView from '../views/TicketsView.vue'
import TicketCheckView from '../views/TicketCheckView.vue'
import SeatPicker from '../components/SeatPicker.vue'
import {
  bookingState,
  startCheckout,
  purchase,
  type Booking,
} from '../booking/state'

const upcomingRoute = { path: '/upcoming', name: 'upcoming', component: { template: '<main />' } }

function occupiedSeats(sessionId: number) {
  return bookingState.value.orders
    .filter((order) => order.sessionId === sessionId && !order.cancelledAt)
    .flatMap((order) => order.seats)
}

function startTestCheckout(booking: Booking) {
  startCheckout(booking, {
    token: 'test-checkout-token',
    expiresAt: Date.now() + 15 * 60_000,
  })
}

afterEach(() => vi.unstubAllGlobals())

beforeEach(() => {
  i18n.global.locale.value = 'et'
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) =>
      Promise.resolve(
        url === '/api/auth/me'
          ? { ok: false }
          : {
              ok: true,
              json: async () => ({
                ...(url.startsWith('/api/tickets/my/')
                  ? bookingState.value.orders.find((order) =>
                      url.endsWith('/' + order.id),
                    )
                  : {}),
                ticketCodes: {
                  'A-1': '4ddce4ea-df74-4054-8bef-71c1dbd53ce2',
                  'A-2': 'fb12deb6-f13f-41a3-9c73-4e1f40efdf33',
                },
              }),
            },
      ),
    ),
  )
  localStorage.clear()
  bookingState.value = { draft: null, orders: [] }
})

describe('Localized site navigation', () => {
  it('restores the film ribbon position through history and earlier tabs', async () => {
    const page = { template: '<main />' }
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        upcomingRoute,
        { path: '/movies', name: 'movie-catalogue', component: page },
        { path: '/gift-cards', name: 'gift-cards', component: page },
      ],
    })
    await router.push('/movies')
    const wrapper = mount(App, { global: { plugins: [router, i18n] } })
    const frame = () => Number(wrapper.get<HTMLElement>('.film-ribbon').element.style.getPropertyValue('--film-step'))
    const movies = frame()
    await router.push('/upcoming')
    const upcoming = frame()
    expect(upcoming).toBeGreaterThan(movies)
    await router.push('/gift-cards')
    const gifts = frame()
    expect(gifts).toBeGreaterThan(upcoming)
    await router.push('/gift-cards#wallet')
    expect(frame()).toBe(gifts)
    router.go(-2)
    await flushPromises()
    expect(frame()).toBe(upcoming)
    router.forward()
    await flushPromises()
    expect(frame()).toBe(gifts)
    await router.push('/movies')
    expect(frame()).toBe(movies)
    wrapper.unmount()
  })

  it('returns from cinemas to the home page after visiting My Tickets', async () => {
    const page = { template: '<main />' }
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        upcomingRoute,
        { path: '/', name: 'movies', component: page },
        { path: '/my-tickets', name: 'my-tickets', component: page },
        { path: '/cinemas', name: 'cinemas', component: page },
      ],
    })
    await router.push('/my-tickets')
    const wrapper = mount(App, { global: { plugins: [router, i18n] } })
    await wrapper.get('.page-navigation a[href="/cinemas"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/cinemas')

    await wrapper.get('.site-back button').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/')
    expect(wrapper.find('.site-back').exists()).toBe(false)
    wrapper.unmount()
  })

  it.each([
    ['et', 'Peamenüü', 'Filmid', 'Logi sisse', 'Loo konto'],
    ['ru', 'Главная навигация', 'Фильмы', 'Войти', 'Регистрация'],
    ['en', 'Main navigation', 'Movies', 'Sign in', 'Sign up'],
  ])('shows %s labels', (locale, navigation, movies, signIn, signUp) => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        upcomingRoute,
        { path: '/', component: { template: '<p>Movies</p>' } },
      ],
    })
    i18n.global.locale.value = locale as Locale

    const wrapper = mount(SiteHeader, { global: { plugins: [router, i18n] } })

    expect(wrapper.get('nav').attributes('aria-label')).toBe(navigation)
    expect(wrapper.text()).toContain(movies)
    expect(wrapper.text()).toContain(signIn)
    expect(wrapper.text()).toContain(signUp)
    wrapper.unmount()
  })

  it('switches the header language and stores the selection', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        upcomingRoute,
        { path: '/', component: { template: '<p>Movies</p>' } },
      ],
    })
    const wrapper = mount(SiteHeader, { global: { plugins: [router, i18n] } })
    await flushPromises()

    await wrapper.get('select').setValue('ru')

    expect(wrapper.get('nav').attributes('aria-label')).toBe(
      'Главная навигация',
    )
    expect(wrapper.text()).toContain('Фильмы')
    expect(localStorage.getItem('kino-locale')).toBe('ru')
    wrapper.unmount()
  })
})

describe('Demo booking', () => {
  beforeEach(() => {
    i18n.global.locale.value = 'en'
  })
  it('submits the ticket to admission and reports a repeated scan', async () => {
    const request = vi.mocked(fetch)
    request
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          movieTitle: 'Test movie',
          hallName: 'Hall 2',
          sessionTime: '01.12.2099 18:00',
          seat: 'A-1',
        }),
      } as Response)
      .mockResolvedValueOnce({ ok: false, status: 409 } as Response)
    const wrapper = mount(TicketCheckView)
    const code = '4ddce4ea-df74-4054-8bef-71c1dbd53ce2'
    await wrapper.get('#ticket-staff-key').setValue('test-staff-key')
    await wrapper.get('#admission-code').setValue(code)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(request).toHaveBeenLastCalledWith(
      '/api/tickets/admit',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'X-Ticket-Staff-Key': 'test-staff-key',
        }),
        body: JSON.stringify({ code }),
      }),
    )
    expect(wrapper.get('[role="status"]').text()).toContain('Seat A-1')
    await wrapper.get('#admission-code').setValue(code)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('already been used')
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('navigates from payment to tickets and restores confirmation after remount', async () => {
    startTestCheckout({
      movieId: 1,
      movieTitle: 'Test movie',
      sessionId: 10,
      hallId: 2,
      hallName: 'Hall 2',
      date: '2099-10-21',
      time: '18:00',
      seats: ['A-1', 'A-2'],
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        upcomingRoute,
        { path: '/', component: { template: '<p>Movies</p>' } },
        { path: '/payment', component: PaymentView },
        {
          path: '/booking/:movieId',
          name: 'booking',
          component: { template: '<p>Seats</p>' },
        },
        { path: '/tickets/:orderId', name: 'tickets', component: TicketsView },
      ],
    })
    await router.push('/payment')
    const wrapper = mount(App, { global: { plugins: [router, i18n] } })
    expect(wrapper.text()).toContain('16.00 €')
    for (const [locale, title, pay, adult, hall] of [
      ['ru', 'Ваш заказ', 'Подтвердить демооплату', 'Взрослый', 'Зал 2'],
      ['et', 'Tellimuse kokkuvõte', 'Kinnita proovimakse', 'Täispilet', 'Saal 2'],
      ['en', 'Order summary', 'Confirm demo payment', 'Adult', 'Hall 2'],
    ] as const) {
      await wrapper.get('.locale-picker select').setValue(locale)
      expect(wrapper.get('#summary-title').text()).toBe(title)
      expect(wrapper.get('.pay-button').text()).toBe(pay)
      expect(wrapper.get('.ticket-category').text()).toContain(adult)
      expect(wrapper.get('.session-line').text()).toContain(hall)
    }
    expect(wrapper.text()).toContain('21.10.2099 — 18:00 · Hall 2')
    await wrapper
      .get('[aria-label="Ticket category for seat A-1"]')
      .setValue('child')
    await wrapper
      .get('[aria-label="Ticket category for seat A-2"]')
      .setValue('student')
    expect(wrapper.get('.total').text()).toContain('13.00 €')
    expect(wrapper.get('.discount').text()).toContain('−3.00 €')
    expect(wrapper.get('.summary-line').text()).toContain('16.00 €')
    await wrapper.get('.pay-button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Tickets purchased!')
    expect(wrapper.findAll('article')).toHaveLength(2)
    expect(wrapper.findAll('article')[0]?.text()).toMatch(/Child ·\s+6\.00 €/)
    expect(wrapper.findAll('article')[1]?.text()).toMatch(/Student ·\s+7\.00 €/)
    expect(bookingState.value.orders[0]?.totalCents).toBe(1300)
    const qrImages = wrapper
      .findAll('article .ticket-qr')
      .map((img) => img.attributes('src'))
    expect(qrImages).toHaveLength(2)
    expect(new Set(qrImages).size).toBe(2)
    for (const ticket of wrapper.findAll('article')) {
      expect(ticket.text()).toContain('Hall 2')
      expect(ticket.text()).toContain('21.10.2099 — 18:00')
    }
    const confirmationPath = router.currentRoute.value.fullPath
    wrapper.unmount()
    await router.push(confirmationPath)
    const reopened = mount(App, { global: { plugins: [router, i18n] } })
    await flushPromises()
    expect(reopened.findAll('article')).toHaveLength(2)
    expect(
      reopened.findAll('article .ticket-qr').map((img) => img.attributes('src')),
    ).toEqual(qrImages)
    expect(reopened.get('article').text()).toContain('Hall 2')
    expect(reopened.get('article').text()).toMatch(/Child ·\s+6\.00 €/)
    reopened.unmount()
    await router.push('/payment')
    const emptyPayment = mount(App, { global: { plugins: [router, i18n] } })
    expect(emptyPayment.text()).toContain('No seats selected')
    emptyPayment.unmount()
  })

  it('refuses payment when the session has started', async () => {
    startTestCheckout({
      movieId: 1,
      movieTitle: 'Test movie',
      sessionId: 10,
      hallId: 2,
      hallName: 'Hall 2',
      date: '2099-10-21',
      time: '18:00',
      seats: ['A-1'],
    })
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({}) }),
    )
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        upcomingRoute,
        { path: '/payment', component: PaymentView },
        {
          path: '/booking/:movieId',
          name: 'booking',
          component: { template: '<p>Seats</p>' },
        },
      ],
    })
    await router.push('/payment')
    const wrapper = mount(PaymentView, { global: { plugins: [router, i18n] } })
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain(
      'Session is no longer available',
    )
    expect(bookingState.value.orders).toHaveLength(0)
    expect(bookingState.value.draft).not.toBeNull()
    wrapper.unmount()
  })

  it('keeps the checkout deadline when editing seats and blocks expired purchases', async () => {
    const booking = {
      movieId: 1,
      movieTitle: 'Test movie',
      sessionId: 10,
      hallId: 2,
      hallName: 'Hall 2',
      date: '2099-10-21',
      time: '18:00',
      seats: ['A-1'],
    }
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        upcomingRoute,
        { path: '/payment', component: PaymentView },
        {
          path: '/booking/:movieId',
          name: 'booking',
          component: { template: '<p>Seats</p>' },
        },
      ],
    })
    await router.push('/payment')
    vi.useFakeTimers()
    const start = Date.now()
    startTestCheckout(booking)
    vi.setSystemTime(start + 14 * 60_000)
    startCheckout({ ...booking, seats: ['A-2'] })
    const wrapper = mount(PaymentView, { global: { plugins: [router, i18n] } })
    try {
      expect(wrapper.get('[role="timer"]').text()).toContain('1:00')
      await vi.advanceTimersByTimeAsync(60_000)
      expect(wrapper.get('[role="alert"]').text()).toContain(
        'Checkout time expired',
      )
      expect(wrapper.get('button').attributes('disabled')).toBeDefined()
      await expect(purchase()).rejects.toThrow('Checkout time expired')
      expect(bookingState.value.orders).toHaveLength(0)
    } finally {
      wrapper.unmount()
      vi.useRealTimers()
    }
  })

  it('starts the timer on seat selection and carries the remaining time to payment', async () => {
    let occupiedSeats = ['A-3']
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/auth/me') return { ok: false }
        if (url.endsWith('/checkout')) {
          const serverNow = Date.now() + 30_000
          return {
            ok: true,
            json: async () => ({
              token: 'server-checkout-token',
              serverNow,
              expiresAt: serverNow + 15 * 60_000,
            }),
          }
        }
        return {
          ok: true,
          json: async () =>
            url === '/api/movies/1'
              ? { title: 'Test movie', duration: 100, ageRating: '12+', poster: '/test.jpg' }
              : {
                  id: 10,
                  movieId: 1,
                  hallId: 2,
                  hallName: 'Hall 2',
                  date: '2026-11-20',
                  time: '18:00',
                  format: '2D',
                  language: 'English',
                  subtitles: null,
                  seatLayout: [{ id: 'A', category: 'standard', seatCount: 6 }],
                  occupiedSeats,
                },
        }
      }),
    )
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        upcomingRoute,
        { path: '/', component: { template: '<p>Movies</p>' } },
        { path: '/booking/:movieId', name: 'booking', component: BookingView },
        { path: '/payment', name: 'payment', component: PaymentView },
      ],
    })
    await router.push('/booking/1?sessionId=10')
    vi.useFakeTimers()
    const wrapper = mount(App, { global: { plugins: [router, i18n] } })
    try {
      await flushPromises()
      expect(wrapper.get('[role="timer"]').text()).toContain('15:00')
      expect(wrapper.get('.session-card img').attributes('src')).toBe('/test.jpg')
      expect(wrapper.get('.session-title').text()).toContain('12+')
      expect(wrapper.get('.showtime').text()).toContain('18:00–19:40')
      expect(wrapper.get('.showtime').text()).toContain('100 min')
      await wrapper.get('.session-card img').trigger('error')
      expect(wrapper.find('.session-card img').exists()).toBe(false)
      expect(
        wrapper.get('[aria-label^="Row A, seat 3,"]').attributes('disabled'),
      ).toBeDefined()
      expect(wrapper.find('[aria-label^="Row A, seat 7,"]').exists()).toBe(
        false,
      )
      await vi.advanceTimersByTimeAsync(60_000)
      await wrapper.get('[aria-label^="Row A, seat 1,"]').trigger('click')
      const checkout = wrapper
        .findAll('button')
        .find((button) => button.text() === i18n.global.t('cancel.next'))!
      occupiedSeats = ['A-1', 'A-3']
      await checkout.trigger('click')
      await flushPromises()
      expect(router.currentRoute.value.name).toBe('booking')
      expect(wrapper.find('.checkout-error').exists()).toBe(true)
      expect(
        wrapper.get('[aria-label^="Row A, seat 1,"]').attributes('disabled'),
      ).toBeDefined()
      expect(checkout.attributes('disabled')).toBeDefined()
      await wrapper.get('[aria-label^="Row A, seat 2,"]').trigger('click')
      await checkout.trigger('click')
      await flushPromises()
      expect(router.currentRoute.value.name).toBe('payment')
      expect(wrapper.get('[role="timer"]').text()).toContain('14:00')
      expect(
        vi
          .mocked(fetch)
          .mock.calls.filter(([url]) => String(url).endsWith('/checkout')),
      ).toHaveLength(1)
    } finally {
      wrapper.unmount()
      vi.useRealTimers()
    }
  })

  it('keeps rows continuous, sofas intact and labels the adjacent seats', async () => {
    i18n.global.locale.value = 'ru'
    const wrapper = mount(SeatPicker, {
      props: {
        hallName: 'Hall 2', occupiedSeats: ['A-7'],
        rows: [
          { id: 'E', category: 'vip', seatCount: 8, specialSeats: { 3: 'superVip', 4: 'superVip', 5: 'superVip', 6: 'superVip' } },
          { id: 'D', category: 'double', seatCount: 8 },
          { id: 'A', category: 'standard', seatCount: 8, specialSeats: { 1: 'accessible', 8: 'accessible' } },
        ],
      },
    })
    try {
      expect(wrapper.find('.cross-aisle, .seat--after-aisle').exists()).toBe(false)
      expect(wrapper.findAll('.seats-grid > .seat-row')).toHaveLength(3)
      expect(wrapper.findAll('.seat--superVip')).toHaveLength(4)
      expect(wrapper.findAll('.seat--double')).toHaveLength(4)
      const neighbours = wrapper.findAll('.seat--nearby')
      expect(neighbours).toHaveLength(2)
      expect(neighbours[0]!.attributes('aria-label')).toContain('Рядом с местом для коляски')
      expect(neighbours[1]!.attributes('disabled')).toBeDefined()
      await wrapper.get('.seat--accessible').trigger('click')
      expect(neighbours[0]!.attributes('aria-pressed')).toBe('false')
      await neighbours[0]!.trigger('click')
      expect(wrapper.get('.summary-heading').text()).toContain('16.00')
    } finally { wrapper.unmount() }
  })

  it('distinguishes wheelchair spaces and Super VIP seats and updates the total', async () => {
    i18n.global.locale.value = 'ru'
    const wrapper = mount(SeatPicker, {
      props: {
        hallName: 'Hall 2', occupiedSeats: [],
        rows: [
          { id: 'B', category: 'standard', seatCount: 4, specialSeats: { 1: 'accessible' } },
          { id: 'E', category: 'vip', seatCount: 4, specialSeats: { 2: 'superVip' } },
        ],
      },
    })
    try {
      expect(wrapper.get('.seat--accessible').attributes('aria-label')).toContain('Место для коляски')
      expect(wrapper.get('.seat--superVip').attributes('aria-label')).toContain('Super VIP')
      await wrapper.get('.seat--accessible').trigger('click')
      await wrapper.get('.seat--superVip').trigger('click')
      expect(wrapper.get('.summary-heading').text()).toContain('24.00')
      expect(wrapper.find('.seat-descriptions').exists()).toBe(false)
      await wrapper.get('.seat-details').trigger('click')
      expect(wrapper.get('.seat-descriptions').text()).toContain('коляски')
      expect(wrapper.text()).toContain('столик')
    } finally { wrapper.unmount() }
  })

  it('requires the matching fare for a parent or companion and recalculates savings', async () => {
    startTestCheckout({
      movieId: 1, movieTitle: 'Demo', sessionId: 10, hallId: 1, hallName: 'Hall 1',
      date: '2099-12-10', time: '13:00', seats: ['B-1', 'B-2'],
    })
    const router = createRouter({ history: createMemoryHistory(), routes: [
      { path: '/payment', component: PaymentView },
      { path: '/booking/:movieId', name: 'booking', component: SeatPicker },
      upcomingRoute,
    ] })
    await router.push('/payment')
    const wrapper = mount(PaymentView, { global: { plugins: [router, i18n] } })
    try {
      const [first, second] = wrapper.findAll('select')
      const button = wrapper.get('.pay-button')
      await first!.setValue('parent')
      expect(button.attributes('disabled')).toBeDefined()
      await second!.setValue('child')
      expect(button.attributes('disabled')).toBeUndefined()
      expect(wrapper.get('.total').text()).toContain('13.00')
      await first!.setValue('companion')
      expect(button.attributes('disabled')).toBeDefined()
      await second!.setValue('disability')
      expect(button.attributes('disabled')).toBeUndefined()
      expect(wrapper.get('.total').text()).toContain('10.00')
    } finally { wrapper.unmount() }
  })

  it('removes one seat or a complete sofa directly from the summary', async () => {
    const wrapper = mount(SeatPicker, {
      props: {
        hallName: 'Hall 2',
        rows: [
          { id: 'B', category: 'standard', seatCount: 2 },
          { id: 'C', category: 'double', seatCount: 2 },
        ],
        initialSeats: ['B-1', 'B-2', 'C-1', 'C-2'],
        occupiedSeats: [],
      },
    })
    await wrapper.get('[aria-label="Remove B-1 from selection"]').trigger('click')
    expect(wrapper.get('.seat').attributes('aria-pressed')).toBe('false')
    expect(wrapper.get('.summary-heading').text()).toContain('24.00 €')
    await wrapper.get('[aria-label="Remove C-1 + C-2 from selection"]').trigger('click')
    expect(wrapper.get('.summary-heading').text()).toContain('8.00 €')
    await wrapper.get('.checkout-button').trigger('click')
    expect(wrapper.emitted('checkout')).toEqual([[['B-2']]])
    wrapper.unmount()
  })

  it('requires seats and emits the selection', async () => {
    const wrapper = mount(SeatPicker, {
      props: {
        hallName: 'Hall 2',
        rows: [{ id: 'A', category: 'standard', seatCount: 6 }],
        occupiedSeats: ['A-3'],
      },
    })
    expect(wrapper.get('h2').text()).toBe('Hall 2')
    const checkout = wrapper
      .findAll('button')
      .find((button) => button.text() === i18n.global.t('cancel.next'))!
    expect(checkout.attributes('disabled')).toBeDefined()
    await wrapper.get('[aria-label^="Row A, seat 1,"]').trigger('click')
    await checkout.trigger('click')
    expect(wrapper.emitted('checkout')).toEqual([[['A-1']]])
    expect(
      wrapper.get('[aria-label^="Row A, seat 3,"]').attributes('disabled'),
    ).toBeDefined()
  })

  it('persists a purchase after the server confirms the seats', async () => {
    startTestCheckout({
      movieId: 1,
      movieTitle: 'Test movie',
      sessionId: 10,
      hallId: 2,
      hallName: 'Hall 2',
      date: '2099-10-21',
      time: '18:00',
      seats: ['A-1', 'A-2'],
    })
    const order = await purchase()
    expect(fetch).toHaveBeenCalledWith(
      '/api/movies/1/sessions/10/bookings',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          categories: { 'A-1': 'adult', 'A-2': 'adult' },
          orderId: order.id,
          seats: ['A-1', 'A-2'],
          cancellationToken: order.cancellationToken,
          checkoutToken: 'test-checkout-token',
        }),
      }),
    )
    expect(order.totalCents).toBe(1600)
    expect(order.tickets?.['A-1']?.code).toBe(
      '4ddce4ea-df74-4054-8bef-71c1dbd53ce2',
    )
    expect(order.seats).toEqual(['A-1', 'A-2'])
    expect(bookingState.value.draft).toBeNull()
    expect(occupiedSeats(10)).toContain('A-1')
    expect(occupiedSeats(11)).not.toContain('A-1')
    const savedOrder = JSON.parse(
      localStorage.getItem('cinema-demo-bookings-v2')!,
    ).orders[0]
    expect(savedOrder.id).toBe(order.id)
    expect(savedOrder.hallId).toBe(2)
    expect(savedOrder.hallName).toBe('Hall 2')
    await expect(purchase()).rejects.toThrow()
    startTestCheckout(order)
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: false,
      status: 409,
      json: async () => ({}),
    } as Response)
    await expect(purchase()).rejects.toThrow('already booked')
    expect(bookingState.value.orders).toHaveLength(1)
  })

  it('keeps tickets after a failed cancellation and hides them after confirmation', async () => {
    startTestCheckout({
      movieId: 1,
      movieTitle: 'Test movie',
      sessionId: 10,
      hallId: 2,
      hallName: 'Hall 2',
      date: '2099-12-01',
      time: '18:00',
      seats: ['A-1'],
    })
    const order = await purchase()
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        upcomingRoute,
        { path: '/tickets/:orderId', name: 'tickets', component: TicketsView },
        { path: '/my-tickets', component: { template: '<p>My tickets</p>' } },
      ],
    })
    await router.push(`/tickets/${order.id}?sessionId=${order.sessionId}`)
    const wrapper = mount(TicketsView, { global: { plugins: [router, i18n] } })
    await flushPromises()
    const request = vi.mocked(fetch)
    request.mockRejectedValueOnce(new Error('Network error'))

    expect(wrapper.get('[aria-labelledby="cancel-title"]').text()).toContain(
      i18n.global.t('cancel.until', { time: '01.12.2099 15:00' }),
    )
    await wrapper.get('button.secondary-button').trigger('click')
    const confirmButton = () =>
      wrapper.findAll('.cancellation-actions button')[1]!
    const cancelledAt = new Date().toISOString()
    await confirmButton().trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Could not cancel')
    expect(occupiedSeats(10)).toEqual(['A-1'])
    expect(wrapper.find('.ticket-qr').exists()).toBe(true)

    request
      .mockResolvedValueOnce({ ok: true } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ ...order, cancelledAt }),
      } as Response)
    await confirmButton().trigger('click')
    await flushPromises()
    expect(request).toHaveBeenCalledWith(
      `/api/tickets/my/10/${order.id}/cancel`,
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
      }),
    )
    expect(wrapper.get('[role="status"]').text()).toContain(i18n.global.t('cancel.done'))
    expect(wrapper.find('.ticket-qr').exists()).toBe(false)
    wrapper.unmount()
  })

  it('ends a locally active checkout if the server rejects the deadline', async () => {
    startTestCheckout({
      movieId: 1,
      movieTitle: 'Test movie',
      sessionId: 10,
      hallId: 2,
      hallName: 'Hall 2',
      date: '2099-12-01',
      time: '18:00',
      seats: ['A-1'],
    })
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: false,
      status: 410,
      json: async () => ({}),
    } as Response)
    await expect(purchase()).rejects.toThrow('Checkout time expired')
    expect(bookingState.value.draft?.expiresAt).toBe(0)
    expect(bookingState.value.orders).toHaveLength(0)
  })
})
