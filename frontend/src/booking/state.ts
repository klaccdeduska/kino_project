import { i18n } from '../i18n'
import { ref } from 'vue'
import {
  ApiError,
  bookSeats,
  cancelBookedSeats,
  type CheckoutWindow,
  type GiftPayment,
  type HallRow,
  type TicketPricing,
} from '../api'

export interface Booking {
  poster?: string | null
  movieId: number
  movieTitle: string
  sessionId: number
  hallId: number
  hallName: string
  cinemaName?: string | null
  cinemaCity?: string | null
  date: string
  time: string
  seats: string[]
  seatLayout?: HallRow[]
}

export interface Order extends Booking {
  id: string
  purchasedAt: string
  totalCents: number
  cancellationToken?: string
  cancelledAt?: string
  tickets?: Record<
    string,
    { category: TicketCategory; priceCents: number; code?: string }
  >
}

interface CheckoutDraft extends Booking {
  pricing?: TicketPricing
  expiresAt: number
  checkoutToken?: string
  orderId?: string
  cancellationToken?: string
  categories?: Partial<Record<string, TicketCategory>>
}

export const ticketCategories = {
  adult: true,
  child: true,
  student: true,
  senior: true,
  pregnancy: true,
  parent: true,
  disability: true,
  companion: true,
} as const

type TicketCategory = keyof typeof ticketCategories

export const defaultPricing: TicketPricing = { standard: 800, vip: 1200, child: 200, student: 100, senior: 200,
  superVip: 1600, pregnancy: 200, parent: 100, disability: 300, companion: 300 }

const storageKey = 'cinema-demo-bookings-v2'

interface State {
  draft: CheckoutDraft | null
  orders: Order[]
}

export function getSeatType(
  seatId: string,
  seatLayout?: HallRow[],
): HallRow['category'] {
  const [rowId] = seatId.split('-')
  if (seatLayout) {
    const row = seatLayout.find(({ id }) => id === rowId)
    return row?.specialSeats?.[Number(seatId.split('-')[1])] ?? row?.category ?? 'standard'
  }
  if (rowId === 'E') return 'vip'
  if (rowId === 'D') return 'double'
  return 'standard'
}

export function getSeatPriceCents(
  seatId: string,
  category: TicketCategory = 'adult',
  seatLayout?: HallRow[],
  pricing = defaultPricing,
): number {
  const type = getSeatType(seatId, seatLayout)
  const key = type === 'vip' || type === 'superVip' ? type : 'standard'
  const basePrice = pricing[key] ?? defaultPricing[key]
  return basePrice - (category === 'adult' ? 0 : pricing[category] ?? defaultPricing[category])
}

export function calculateTotalCents(
  seats: string[],
  categories?: CheckoutDraft['categories'],
  seatLayout?: HallRow[],
  pricing = defaultPricing,
): number {
  return seats.reduce(
    (total, seatId) =>
      total + getSeatPriceCents(seatId, categories?.[seatId], seatLayout, pricing),
    0,
  )
}

function readState(): State {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || 'null')

    if (value && Array.isArray(value.orders)) {
      // An older draft may show an ordinary seat where the plan now has a wheelchair space.
      if (value.draft?.pricing && value.draft.pricing.superVip === undefined) value.draft = null
      return value
    }
  } catch {
    // Start fresh if browser storage is unavailable.
  }

  return { draft: null, orders: [] }
}

export const bookingState = ref<State>(readState())

function save(state: State) {
  // Persist before updating the UI so a failed write cannot appear as a purchase.
  localStorage.setItem(storageKey, JSON.stringify(state))
  bookingState.value = state
}


export function startCheckout(booking: Booking, window?: CheckoutWindow) {
  const previous = bookingState.value.draft
  const now = Date.now()
  const active =
    previous?.sessionId === booking.sessionId &&
      previous.movieId === booking.movieId &&
      previous.checkoutToken &&
      previous.expiresAt > now &&
      !window
      ? previous
      : null
  const expiresAt = active?.expiresAt ?? window?.expiresAt
  const checkoutToken = active?.checkoutToken ?? window?.token
  if (!expiresAt || !checkoutToken)
    throw new Error(i18n.global.t('checkout.timeout'))
  const sameSeats =
    active?.seats.length === booking.seats.length &&
    booking.seats.every((seat) => active.seats.includes(seat))

  save({
    ...bookingState.value,
    draft: {
      ...booking,
      seats: [...booking.seats],
      expiresAt,
      checkoutToken,
      pricing: active?.pricing ?? window?.pricing,
      orderId: sameSeats ? active?.orderId : undefined,
      cancellationToken: sameSeats ? active?.cancellationToken : undefined,
      categories: Object.fromEntries(
        booking.seats.map((seat) => [
          seat,
          active?.categories?.[seat] ?? 'adult',
        ]),
      ),
    },
  })
}

export function setTicketCategory(seat: string, value: string) {
  const draft = bookingState.value.draft
  if (!draft || !draft.seats.includes(seat) || !(draft.expiresAt > Date.now()))
    return
  if (!Object.prototype.hasOwnProperty.call(ticketCategories, value)) return

  save({
    ...bookingState.value,
    draft: {
      ...draft,
      categories: { ...draft.categories, [seat]: value as TicketCategory },
    },
  })
}

export async function purchase(gift?: GiftPayment): Promise<Order> {
  const draft = bookingState.value.draft

  if (!draft || draft.seats.length === 0) {
    throw new Error(i18n.global.t('checkout.first'))
  }

  const {
    expiresAt,
    checkoutToken,
    categories,
    orderId,
    cancellationToken,
    ...booking
  } = draft
  if (!checkoutToken || !(expiresAt > Date.now())) {
    throw new Error(i18n.global.t('checkout.timeout'))
  }

  const id = orderId && cancellationToken ? orderId : crypto.randomUUID()
  const token = cancellationToken ?? crypto.randomUUID()
  if (!orderId || !cancellationToken) {
    save({
      ...bookingState.value,
      draft: { ...draft, orderId: id, cancellationToken: token },
    })
  }
  let ticketCodes: Record<string, string>
  try {
    const result = await bookSeats(
      draft.movieId,
      draft.sessionId,
      id,
      draft.seats,
      token,
      checkoutToken,
      categories,
      gift,
    )
    ticketCodes = result.ticketCodes
  } catch (error) {
    if (
      error instanceof ApiError &&
      (error.status === 401 || error.status === 403)
    ) {
      throw error
    }
    if (error instanceof ApiError && error.status === 400) {
      throw new Error(i18n.global.t('checkout.rejected'))
    }
    if (error instanceof ApiError && error.status === 410) {
      const current = bookingState.value.draft
      if (current?.orderId === id) {
        save({ ...bookingState.value, draft: { ...current, expiresAt: 0 } })
      }
      throw new Error(i18n.global.t('checkout.timeout'))
    }
    if (error instanceof ApiError && error.status === 409) {
      if (error.message === 'GIFT_UNAVAILABLE') throw error
      throw new Error(
        i18n.global.t('checkout.taken'),
      )
    }
    if (error instanceof ApiError && error.status === 404) {
      throw new Error(
        i18n.global.t('checkout.ended'),
      )
    }
    if (error instanceof ApiError && error.status >= 500) {
      throw new Error(i18n.global.t('checkout.server'))
    }
    if (error instanceof TypeError) {
      throw new Error(i18n.global.t('checkout.network'))
    }
    throw new Error(i18n.global.t('checkout.failed'))
  }

  const tickets = Object.fromEntries(
    draft.seats.map((seat) => {
      const category = categories?.[seat] ?? 'adult'
      return [
        seat,
        {
          category,
          code: ticketCodes[seat],
          priceCents: getSeatPriceCents(seat, category, draft.seatLayout, draft.pricing),
        },
      ]
    }),
  )
  const order: Order = {
    ...booking,
    seats: [...draft.seats],
    id,
    cancellationToken: token,
    purchasedAt: new Date().toISOString(),
    tickets,
    totalCents: calculateTotalCents(draft.seats, categories, draft.seatLayout, draft.pricing),
  }

  save({
    draft:
      bookingState.value.draft?.orderId === id
        ? null
        : bookingState.value.draft,
    orders: [
      ...bookingState.value.orders.filter((item) => item.id !== id),
      order,
    ],
  })

  return order
}

export async function cancelOrder(order: Order) {
  if (order.cancelledAt) return
  if (!order.cancellationToken)
    throw new Error('Online cancellation is unavailable for this booking.')

  try {
    await cancelBookedSeats(
      order.movieId,
      order.sessionId,
      order.id,
      order.cancellationToken,
    )
  } catch (error) {
    if (error instanceof ApiError && error.status === 422) {
      throw new Error('A ticket from this order has already been used.')
    }
    if (error instanceof ApiError && error.status === 409) {
      throw new Error('This session has already started.')
    }
    throw new Error('Could not cancel the booking. Please try again.')
  }

  const cancelledAt = new Date().toISOString()
  save({
    ...bookingState.value,
    orders: bookingState.value.orders.map((item) =>
      item.id === order.id ? { ...item, cancelledAt } : item,
    ),
  })
}

export function formatPrice(cents: number) {
  return `${(cents / 100).toFixed(2)} €`
}
