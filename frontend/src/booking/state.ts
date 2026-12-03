import { ref } from 'vue'
import {
  ApiError,
  bookSeats,
  cancelBookedSeats,
  type CheckoutWindow,
  type HallRow,
} from '../api'

export interface Booking {
  movieId: number
  movieTitle: string
  sessionId: number
  hallId: number
  hallName: string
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
  expiresAt: number
  checkoutToken?: string
  orderId?: string
  cancellationToken?: string
  categories?: Partial<Record<string, TicketCategory>>
}

export const ticketCategories = {
  adult: { label: 'Adult', discountCents: 0 },
  child: { label: 'Child', discountCents: 200 },
  student: { label: 'Student', discountCents: 100 },
  senior: { label: 'Senior', discountCents: 200 },
} as const

type TicketCategory = keyof typeof ticketCategories

export const ticketPriceCents = 800
export const vipTicketPriceCents = 1200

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
  if (seatLayout)
    return seatLayout.find(({ id }) => id === rowId)?.category ?? 'standard'
  if (rowId === 'E') return 'vip'
  if (rowId === 'D') return 'double'
  return 'standard'
}

export function getSeatPriceCents(
  seatId: string,
  category: TicketCategory = 'adult',
  seatLayout?: HallRow[],
): number {
  const isVip = getSeatType(seatId, seatLayout) === 'vip'
  const basePrice = isVip ? vipTicketPriceCents : ticketPriceCents
  return basePrice - ticketCategories[category].discountCents
}

export function calculateTotalCents(
  seats: string[],
  categories?: CheckoutDraft['categories'],
  seatLayout?: HallRow[],
): number {
  return seats.reduce(
    (total, seatId) =>
      total + getSeatPriceCents(seatId, categories?.[seatId], seatLayout),
    0,
  )
}

function readState(): State {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || 'null')

    if (value && Array.isArray(value.orders)) {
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

export function occupiedSeats(sessionId: number) {
  const purchasedSeats = bookingState.value.orders
    .filter((order) => order.sessionId === sessionId && !order.cancelledAt)
    .flatMap((order) => order.seats)

  return purchasedSeats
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
    throw new Error('Checkout time expired. Please choose your seats again.')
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

export async function purchase(): Promise<Order> {
  const draft = bookingState.value.draft

  if (!draft || draft.seats.length === 0) {
    throw new Error('Please choose your seats first.')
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
    throw new Error('Checkout time expired. Please choose your seats again.')
  }

  const taken = occupiedSeats(draft.sessionId)

  if (draft.seats.some((seat) => taken.includes(seat))) {
    throw new Error(
      'Some seats are already purchased. Please choose your seats again.',
    )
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
    )
    ticketCodes = result.ticketCodes
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      throw new Error('You need to sign in to confirm your booking. Sign in and try again.')
    }
    if (error instanceof ApiError && error.status === 400) {
      throw new Error('The server rejected this booking. Go back and choose your seats again.')
    }
    if (error instanceof ApiError && error.status === 410) {
      const current = bookingState.value.draft
      if (current?.orderId === id) {
        save({ ...bookingState.value, draft: { ...current, expiresAt: 0 } })
      }
      throw new Error('Checkout time expired. Please choose your seats again.')
    }
    if (error instanceof ApiError && error.status === 409) {
      throw new Error(
        'Some seats are already booked. Go back to choose your seats again.',
      )
    }
    if (error instanceof ApiError && error.status === 404) {
      throw new Error(
        'Session is no longer available. Please choose another session.',
      )
    }
    if (error instanceof ApiError && error.status >= 500) {
      throw new Error('The server could not confirm your booking. Please try again later.')
    }
    if (error instanceof TypeError) {
      throw new Error('Could not connect to the booking server. Check your connection and try again.')
    }
    throw new Error('The booking could not be confirmed. Please try again.')
  }

  const tickets = Object.fromEntries(
    draft.seats.map((seat) => {
      const category = categories?.[seat] ?? 'adult'
      return [
        seat,
        {
          category,
          code: ticketCodes[seat],
          priceCents: getSeatPriceCents(seat, category, draft.seatLayout),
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
    totalCents: calculateTotalCents(draft.seats, categories, draft.seatLayout),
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
