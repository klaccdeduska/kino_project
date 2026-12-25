export interface Movie {
  id: number
  title: string
  genre: string
  duration: number
  description: string
  shortDescription?: string | null
  releaseYear: number
  director: string
  ageRating: string
  poster: string | null
  backdrop?: string | null
  trailer: string | null
}

export interface CatalogMovie extends Movie {
  hasUpcomingSessions: boolean
}

export interface Session {
  id: number
  movieId: number
  date: string
  time: string
  hallId: number
  hallName: string
  cinemaId?: number | null
  cinemaName?: string | null
  cinemaCity?: string | null
  language: string
  subtitles: string | null
  format: string
}

export interface AdminSession extends Session {
  hasBookings: boolean
}

export interface AdminSessionDraft {
  movieId: number
  hallId: number
  date: string
  time: string
  language: string
  subtitles: string
  format: string
}

export interface HallRow {
  id: string
  category: 'standard' | 'double' | 'vip' | 'superVip' | 'accessible'
  specialSeats?: Record<number, 'accessible' | 'superVip' | 'vip'>
  seatCount: number
}

export interface BookingSession extends Session {
  seatLayout: HallRow[]
  occupiedSeats: string[]
}

export interface CinemaLocation {
  id: number
  name: string
  city: string
  halls: {
    id: number
    name: string
    supports3d: boolean
    seats: number
    seatLayout?: HallRow[]
  }[]
}

export interface HallScreening {
  id: number
  movieId: number
  title: string
  date: string
  time: string
  format: string
}

export type TicketPricing = Record<'standard' | 'vip' | 'superVip' | 'child' | 'student' | 'senior' | 'pregnancy' | 'parent' | 'disability' | 'companion', number>

export const getAdminPricing = () => get<TicketPricing>('/admin/pricing')

export async function saveAdminPricing(pricing: TicketPricing) {
  const response = await fetch('/api/admin/pricing', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(pricing),
  })
  if (!response.ok) throw new ApiError(response.status)
  return (await response.json()) as TicketPricing
}

export interface CheckoutWindow {
  pricing?: TicketPricing
  expiresAt: number
  token: string
}

export interface TicketAdmission {
  category?: string
  seatType?: string
  movieTitle: string
  hallName: string
  cinemaName?: string | null
  cinemaCity?: string | null
  sessionTime: string
  seat: string
}

export class ApiError extends Error {
  constructor(readonly status: number, message = 'API request failed', readonly opensAt?: string) {
    super(message)
  }
}

async function get<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch('/api' + path, options)
  if (!response.ok) throw new ApiError(response.status)
  return response.json() as Promise<T>
}

export const getMovies = () => get<CatalogMovie[]>('/movies')
export interface MovieReview {
  id: number
  authorName: string
  text: string
  createdAt: string | null
  rating: number | null
  containsSpoilers: boolean
}

export const getMovieReviews = (movieId: number) =>
  get<MovieReview[]>(`/movies/${movieId}/reviews`)

export async function addMovieReview(
  movieId: number,
  review: { text: string; rating: number; containsSpoilers: boolean },
): Promise<MovieReview> {
  const response = await fetch(`/api/movies/${movieId}/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(review),
  })
  if (!response.ok) throw new ApiError(response.status)
  return response.json()
}
export const getCinemas = () => get<CinemaLocation[]>('/cinemas')
export const getProgramme = (date: string, signal?: AbortSignal) =>
  get<Session[]>('/programme?date=' + encodeURIComponent(date), { signal })
export const getHallSessions = (cinemaId: number, hallId: number) =>
  get<HallScreening[]>(`/cinemas/${cinemaId}/halls/${hallId}/sessions`)
export const getMovie = (id: string) =>
  get<Movie>('/movies/' + encodeURIComponent(id))

export let catalogueRevision = 0

export async function saveAdminMovie(id: number | null, form: FormData): Promise<{ id: number }> {
  const response = await fetch('/api/admin/movies' + (id === null ? '' : '/' + id), {
    method: id === null ? 'POST' : 'PUT',
    credentials: 'include',
    body: form,
  })
  if (!response.ok) throw new ApiError(response.status)
  catalogueRevision++
  return response.json()
}

export const getSessions = (movieId: number) =>
  get<Session[]>('/movies/' + movieId + '/sessions')
export interface AdminHall {
  id: number
  name: string
  supports3d: number | boolean
  cinemaName?: string | null
  cinemaCity?: string | null
  hallName?: string
}

export const getAdminHalls = () => get<AdminHall[]>('/admin/sessions/halls')
export const getAdminSessions = (movieId: number) =>
  get<AdminSession[]>('/admin/sessions?movieId=' + movieId)

export type AdminSessionTableRow = AdminSession & { movieTitle: string; upcoming: boolean }
export const getAdminSessionTable = (page: number) =>
  get<{ rows: AdminSessionTableRow[]; hasNext: boolean }>('/admin/sessions/table?page=' + page)

export async function createAdminSession(draft: AdminSessionDraft) {
  const response = await fetch('/api/admin/sessions', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(draft),
  })
  if (!response.ok) throw new ApiError(response.status)
  catalogueRevision++
}

export async function removeAdminSession(id: number) {
  const response = await fetch('/api/admin/sessions/' + id, {
    method: 'DELETE',
    credentials: 'include',
  })
  if (!response.ok) throw new ApiError(response.status)
  catalogueRevision++
}

export const getSession = (
  movieId: number | string,
  sessionId: number | string,
) =>
  get<BookingSession>(
    '/movies/' +
    encodeURIComponent(movieId) +
    '/sessions/' +
    encodeURIComponent(sessionId),
    { cache: 'no-store' },
  )

function bookingPath(movieId: number, sessionId: number) {
  return `/api/movies/${movieId}/sessions/${sessionId}/bookings`
}

async function postBooking(path: string, body?: object): Promise<Response> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.ok) {
    const data = await response.json().catch(() => null)

    throw new ApiError(
      response.status,
      typeof data?.message === 'string'
        ? data.message
        : 'API request failed',
    )
  }
  return response
}

export async function requestCheckoutWindow(
  movieId: number,
  sessionId: number,
): Promise<CheckoutWindow> {
  const requestedAt = Date.now()
  const response = await postBooking(
    `/api/movies/${movieId}/sessions/${sessionId}/checkout`,
  )
  const window = (await response.json()) as CheckoutWindow & {
    serverNow: number
  }
  return {
    token: window.token,
    pricing: window.pricing,
    expiresAt: requestedAt + window.expiresAt - window.serverNow,
  }
}

export async function bookSeats(
  movieId: number,
  sessionId: number,
  orderId: string,
  seats: string[],
  cancellationToken: string,
  checkoutToken: string,
  categories: Partial<Record<string, string>> = {},
  gift?: GiftPayment,
): Promise<{ ticketCodes: Record<string, string> }> {
  const response = await postBooking(bookingPath(movieId, sessionId), {
    gift,
    categories,
    orderId,
    seats,
    cancellationToken,
    checkoutToken,
  })
  return response.json()
}

export type GiftPayment = { id: number; cents: number }
export interface GiftCard {
  id: number
  valueCents: number
  balanceCents: number
  expiresAt: number
  expired: number
  pending: number
  transferable: number
  refundable: number
}
export const getGiftCards = () => get<GiftCard[]>('/gift-cards', { cache: 'no-store' })
export const buyCards = (purchaseId: string, amounts: number[]) =>
  postBooking('/api/gift-cards', { purchaseId, amounts })
export async function claimCard(code: string): Promise<{ id: number }> {
  return (await postBooking('/api/gift-cards/claim', { code })).json()
}
export const revokeCard = (id: number) => postBooking(`/api/gift-cards/${id}/revoke`)
export const refundCard = (id: number) => postBooking(`/api/gift-cards/${id}/refund`)
export async function shareCard(id: number): Promise<{ code: string }> {
  return (await postBooking(`/api/gift-cards/${id}/share`)).json()
}

export async function admitTicket(
  code: string,
  staffKey?: string,
): Promise<TicketAdmission> {
  const response = await fetch(staffKey === undefined ? '/api/tickets/admit/admin' : '/api/tickets/admit', {
    signal: AbortSignal.timeout?.(15000),
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(staffKey === undefined ? {} : { 'X-Ticket-Staff-Key': staffKey }),
    },
    body: JSON.stringify({ code }),
  })
  if (response.status === 410 || response.status === 404) {
    const body = await response.json().catch(() => null)
    if (
      body?.message === 'Ticket cancelled' ||
      body?.message === 'Admission opens 30 minutes before showtime' ||
      body?.message === 'The screening has ended'
    ) {
      throw new ApiError(response.status, body.message, body.opensAt)
    }
  }
  if (!response.ok) throw new ApiError(response.status)
  return response.json()
}

export async function cancelBookedSeats(
  movieId: number,
  sessionId: number,
  orderId: string,
  cancellationToken: string,
): Promise<void> {
  await postBooking(
    `${bookingPath(movieId, sessionId)}/${encodeURIComponent(orderId)}/cancel`,
    { cancellationToken },
  )
}

export type MailMode = 'smtp' | 'mailpit'
export const getMailMode = () => get<{ mode: MailMode }>('/tickets/mail-mode')
export const resendTickets = (order: UserTicketOrder) =>
  get<{ mailStatus: 'pending', mailMode: MailMode }>(
    `/tickets/my/${order.sessionId}/${encodeURIComponent(order.id)}/resend`,
    { method: 'POST', credentials: 'include' },
  )

export interface UserTicketOrder {
  resendAfter?: number
  mailStatus?: 'pending' | 'sent' | 'failed' | null
  mailMode?: MailMode | null
  poster?: string | null
  cinemaName?: string | null
  cinemaCity?: string | null
  id: string
  sessionId: number
  movieId: number
  movieTitle: string
  hallId: number
  hallName: string
  date: string
  time: string
  purchasedAt: string
  cancelledAt: string | null
  seats: string[]
  totalCents: number | null
  giftCents?: number
  giftBalance?: number | null
  tickets: Record<
    string,
    {
      code: string | null
      admitted?: boolean
      category?: 'adult' | Exclude<keyof TicketPricing, 'standard' | 'vip' | 'superVip'>
      seatType?: HallRow['category']
      priceCents?: number
    }
  >
}

export async function getMyTickets(): Promise<UserTicketOrder[]> {
  const response = await fetch('/api/tickets/my', {
    credentials: 'include',
    cache: 'no-store',
  })

  if (!response.ok) {
    throw new ApiError(response.status)
  }

  return response.json()
}

export async function getMyTicketOrder(
  sessionId: string,
  orderId: string,
): Promise<UserTicketOrder> {
  const response = await fetch(
    `/api/tickets/my/${encodeURIComponent(sessionId)}/${encodeURIComponent(orderId)}`,
    {
      credentials: 'include',
      cache: 'no-store',
    },
  )

  if (!response.ok) {
    throw new ApiError(response.status)
  }

  return response.json()
}

export async function cancelMyTicketOrder(
  sessionId: number,
  orderId: string,
): Promise<void> {
  const response = await fetch(
    `/api/tickets/my/${sessionId}/${encodeURIComponent(orderId)}/cancel`,
    {
      method: 'POST',
      credentials: 'include',
    },
  )

  if (!response.ok) {
    throw new ApiError(response.status)
  }
}
