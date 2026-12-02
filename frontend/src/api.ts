export interface Movie {
  id: number
  title: string
  genre: string
  duration: number
  description: string
  releaseYear: number
  director: string
  ageRating: string
  poster: string | null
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
  language: string
  subtitles: string | null
  format: string
}

export interface HallRow {
  id: string
  category: 'standard' | 'double' | 'vip'
  seatCount: number
}

export interface BookingSession extends Session {
  seatLayout: HallRow[]
  occupiedSeats: string[]
}

export class ApiError extends Error {
  constructor(readonly status: number) {
    super('API request failed')
  }
}

async function get<T>(path: string): Promise<T> {
  const response = await fetch('/api' + path)
  if (!response.ok) throw new ApiError(response.status)
  return response.json() as Promise<T>
}

export const getMovies = () => get<CatalogMovie[]>('/movies')
export const getMovie = (id: string) =>
  get<Movie>('/movies/' + encodeURIComponent(id))
export const getSessions = (movieId: number) =>
  get<Session[]>('/movies/' + movieId + '/sessions')
export const getSession = (
  movieId: number | string,
  sessionId: number | string,
) =>
  get<BookingSession>(
    '/movies/' +
      encodeURIComponent(movieId) +
      '/sessions/' +
      encodeURIComponent(sessionId),
  )

function bookingPath(movieId: number, sessionId: number) {
  return `/api/movies/${movieId}/sessions/${sessionId}/bookings`
}

async function postBooking(path: string, body: object): Promise<void> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw new ApiError(response.status)
}

export function bookSeats(
  movieId: number,
  sessionId: number,
  orderId: string,
  seats: string[],
  cancellationToken: string,
): Promise<void> {
  return postBooking(bookingPath(movieId, sessionId), {
    orderId,
    seats,
    cancellationToken,
  })
}

export function cancelBookedSeats(
  movieId: number,
  sessionId: number,
  orderId: string,
  cancellationToken: string,
): Promise<void> {
  return postBooking(
    `${bookingPath(movieId, sessionId)}/${encodeURIComponent(orderId)}/cancel`,
    { cancellationToken },
  )
}
