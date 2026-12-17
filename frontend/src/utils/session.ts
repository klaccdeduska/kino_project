import { i18n } from '../i18n'

export function formatSessionDate(date: string) {
  const [year, month, day] = date.split('-')

  return `${day}.${month}.${year}`
}

const cinemaClock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Tallinn',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

export function isUpcomingSession(date: string, time: string, now = new Date()) {
  return `${date}T${time.slice(0, 5)}` > cinemaClock.format(now).replace(' ', 'T')
}

export function cancellationDeadline(date: string, time: string) {
  // Sessions are stored in Tallinn wall time. Subtract elapsed hours in UTC.
  const wall = Date.parse(`${date}T${time.slice(0, 5)}:00Z`)
  let start = wall
  for (let i = 0; i < 2; i++) {
    const local = cinemaClock.format(start).replace(' ', 'T')
    start += wall - Date.parse(`${local}:00Z`)
  }
  const deadline = start - 3 * 3600000
  const [day, clock] = cinemaClock.format(deadline).split(' ')
  return { deadline, label: `${formatSessionDate(day!)} ${clock}` }
}

export function getCinemaDate() {
  return cinemaClock.format(new Date()).slice(0, 10)
}

export function getSessionWeekStart(date: string) {
  const monday = new Date(`${date}T00:00:00Z`)
  const daysSinceMonday = (monday.getUTCDay() + 6) % 7
  monday.setUTCDate(monday.getUTCDate() - daysSinceMonday)
  return monday.toISOString().slice(0, 10)
}

export function formatSessionWeek(start: string) {
  const sunday = new Date(`${start}T00:00:00Z`)
  sunday.setUTCDate(sunday.getUTCDate() + 6)
  return `${formatSessionDate(start)} – ${formatSessionDate(sunday.toISOString().slice(0, 10))}`
}

export function getSessionEndTime(time: string, duration: number) {
  const [hours = 0, minutes = 0] = time.split(':').map(Number)

  const endMinutes = hours * 60 + minutes + duration
  const endHours = Math.floor(endMinutes / 60) % 24
  const remainingMinutes = endMinutes % 60

  return `${String(endHours).padStart(2, '0')}:${String(remainingMinutes).padStart(2, '0')}`
}

export function endsNextDay(time: string, duration: number) {
  const [hours = 0, minutes = 0] = time.split(':').map(Number)

  return hours * 60 + minutes + duration >= 24 * 60
}
export function formatCinemaLocation(location: {
  cinemaName?: string | null
  cinemaCity?: string | null
  hallName?: string
}) {
  const { cinemaName, cinemaCity, hallName } = location
  const { locale, t, te } = i18n.global
  const nameKey = cinemaName ? `cinemaNames.${cinemaName.toLowerCase().replace(/ /g, '-')}` : ''
  const name = nameKey && te(nameKey, locale.value) ? t(nameKey) : cinemaName
  return [
    cinemaName ? t('cinemaName', { name }) : null,
    cinemaCity,
    cinemaName && hallName ? formatCinemaHall(hallName) : hallName,
  ]
    .filter(Boolean)
    .join(' · ')
}

const cinemaHallKeys: Record<string, string> = {
  'Hall 1': 'first',
  'Hall 2': 'second',
  '3D Hall': 'threeD',
  Panorama: 'panorama',
  Cosmos: 'cosmos',
}

export function formatCinemaHall(name: string) {
  const key = cinemaHallKeys[name]
  return key ? i18n.global.t(`cinemaHalls.${key}`) : name
}

export function describeCinemaHall(name: string) {
  const key = cinemaHallKeys[name]
  return key ? i18n.global.t(`cinemaHallDescriptions.${key}`) : ''
}
