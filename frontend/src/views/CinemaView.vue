<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import CinemaCover from '../components/CinemaCover.vue'
import HallPreview from '../components/HallPreview.vue'
import {
  getCinemas,
  getMovies,
  getProgramme,
  type CatalogMovie,
  type CinemaLocation,
  type Session,
} from '../api'
import {
  describeCinemaHall,
  formatCinemaHall,
  getCinemaDate,
  getSessionEndTime,
  endsNextDay,
  isUpcomingSession,
} from '../utils/session'

const { t, te, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const cinema = ref<CinemaLocation>()
const catalogue = ref(new Map<number, CatalogMovie>())
const sessions = ref<Session[]>([])
const state = ref<'loading' | 'ready' | 'missing' | 'error'>('loading')
const schedule = ref<'loading' | 'ready' | 'error'>('loading')
const retry = ref(0)
const retrySchedule = ref(0)
const now = ref(new Date())
const today = ref(getCinemaDate())
const hallList = ref<HTMLElement>()
const preview = ref<HTMLElement>()
const previewHalls = computed(() => cinema.value?.halls.filter(h => h.seatLayout?.length) ?? [])
let clock: number

function refreshTime() {
  now.value = new Date()
  today.value = getCinemaDate()
}
onMounted(() => {
  clock = window.setInterval(refreshTime, 15000)
  document.addEventListener('visibilitychange', refreshTime)
})
onUnmounted(() => {
  window.clearInterval(clock)
  document.removeEventListener('visibilitychange', refreshTime)
})

function offset(day: string, delta: number) {
  const d = new Date(day + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + delta)
  return d.toISOString().slice(0, 10)
}
const selectedDate = computed(() => {
  const day = route.query.date
  if (
    typeof day !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    day < today.value ||
    day > '9999-12-24' ||
    !Number.isFinite(Date.parse(day)) ||
    offset(day, 0) !== day
  )
    return today.value
  return day
})
const dates = computed(() => {
  const days =
    (Date.parse(selectedDate.value) - Date.parse(today.value)) / 86400000
  return Array.from({ length: 7 }, (_, i) =>
    offset(today.value, days - (days % 7) + i),
  )
})
const selectedHall = computed(() =>
  cinema.value?.halls.find((hall) => route.hash === '#hall-' + hall.id),
)
const dateFormat = computed(
  () =>
    new Intl.DateTimeFormat(locale.value, {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    }),
)
const weekday = computed(
  () =>
    new Intl.DateTimeFormat(locale.value, {
      weekday: 'short',
      timeZone: 'UTC',
    }),
)
function dayName(day: string) {
  if (day === today.value) return t('cinemaDirectory.today')
  if (day === offset(today.value, 1)) return t('cinemaDirectory.tomorrow')
  return weekday.value.format(Date.parse(day))
}
function choose(day: string, hall = selectedHall.value?.id) {
  void router.replace({
    name: 'cinema',
    params: { cinemaId: route.params.cinemaId },
    query: { date: day },
    hash: hall ? '#hall-' + hall : '',
  })
}
function pickDate(event: Event) {
  const field = event.target as HTMLInputElement
  if (field.value && field.validity.valid) choose(field.value)
  else field.value = selectedDate.value
}
function languages(value: string) {
  return value
    .split(',')
    .map((part) => {
      const key = 'showtimes.languages.' + part.trim().toLowerCase()
      return te(key) ? t(key) : part.trim()
    })
    .join(', ')
}

watch(
  [() => route.params.cinemaId, retry],
  async ([id], _, onCleanup) => {
    let active = true
    onCleanup(() => {
      active = false
    })
    state.value = 'loading'
    cinema.value = undefined
    try {
      const locations = await getCinemas()
      if (!active) return
      cinema.value = locations.find((c) => String(c.id) === id)
      state.value = cinema.value ? 'ready' : 'missing'
    } catch {
      if (active) state.value = 'error'
    }
  },
  { immediate: true },
)

watch(
  cinema,
  (location) => {
    if (!location) return
    if (route.hash === '#schedule') hallList.value?.scrollIntoView?.()
    else if (selectedHall.value) (preview.value ?? hallList.value)?.scrollIntoView?.()
  },
  { flush: 'post' },
)

watch(
  [cinema, selectedDate, retrySchedule],
  async ([location, date], _, onCleanup) => {
    if (!location) return
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    schedule.value = 'loading'
    sessions.value = []
    try {
      const [programme, movies] = await Promise.all([
        getProgramme(date, controller.signal),
        catalogue.value.size ? null : getMovies(),
      ])
      if (controller.signal.aborted) return
      if (movies)
        catalogue.value = new Map(movies.map((movie) => [movie.id, movie]))
      sessions.value = programme.filter(
        (s) => s.cinemaId === location.id && s.date === date,
      )
      schedule.value = 'ready'
    } catch {
      if (!controller.signal.aborted) schedule.value = 'error'
    }
  },
  { immediate: true },
)

const screenings = computed(() =>
  sessions.value.flatMap((session) => {
    if (
      (selectedHall.value && session.hallId !== selectedHall.value.id) ||
      !isUpcomingSession(session.date, session.time, now.value)
    )
      return []
    const movie = catalogue.value.get(session.movieId)
    return movie ? [{ session, movie }] : []
  }),
)
</script>

<template>
  <main class="cinema-page">
    <RouterLink class="back-link" to="/cinemas"
      >← {{ t('cinemaDirectory.back') }}</RouterLink
    >
    <template v-if="cinema">
      <CinemaCover :cinema="cinema" large />
      <div v-if="previewHalls.length" ref="preview" class="preview">
        <HallPreview
          :halls="previewHalls"
          :selected-id="selectedHall?.id"
          @schedule="choose(selectedDate, $event); hallList?.scrollIntoView?.()"
        />
      </div>
      <section
        id="schedule"
        ref="hallList"
        class="programme"
        aria-labelledby="schedule-title"
      >
        <h2 id="schedule-title">{{ t('showtimes.title') }}</h2>
        <p v-if="!cinema.halls.length">{{ t('cinemaDirectory.noHalls') }}</p>
        <template v-else>
          <div class="dates" role="group" :aria-label="t('showtimes.dates')">
            <button
              type="button"
              class="arrow"
              :disabled="dates[0] === today"
              :aria-label="t('showtimes.previousWeek')"
              @click="choose(offset(dates[0]!, -7))"
            >
              ‹
            </button>
            <div class="days">
              <button
                v-for="day in dates"
                :key="day"
                type="button"
                :aria-pressed="day === selectedDate"
                @click="choose(day)"
              >
                <span>{{ dayName(day) }}</span>
                <strong>{{ dateFormat.format(Date.parse(day)) }}</strong>
              </button>
              <label class="calendar">
                <svg
                  width="21"
                  height="21"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.7"
                  aria-hidden="true"
                >
                  <rect x="3" y="5" width="18" height="16" rx="3" />
                  <path d="M7 2v6m10-6v6M3 11h18M7 15h3m4 0h3" />
                </svg>
                <input
                  type="date"
                  :aria-label="t('checkout.date')"
                  :title="t('checkout.date')"
                  :min="today"
                  max="9999-12-24"
                  :value="selectedDate"
                  @change="pickDate"
                />
              </label>
            </div>
            <button
              type="button"
              class="arrow"
              :aria-label="t('showtimes.nextWeek')"
              @click="choose(offset(dates[0]!, 7))"
            >
              ›
            </button>
          </div>
          <div
            class="halls"
            role="group"
            :aria-label="t('cinemaDirectory.halls')"
          >
            <button
              type="button"
              :aria-pressed="!selectedHall"
              @click="choose(selectedDate, 0)"
            >
              {{ t('showtimes.allHalls') }}
            </button>
            <button
              v-for="hall in cinema.halls"
              :key="hall.id"
              type="button"
              :id="'hall-' + hall.id"
              :aria-pressed="selectedHall?.id === hall.id"
              @click="choose(selectedDate, hall.id)"
            >
              {{ formatCinemaHall(hall.name) }}
            </button>
          </div>
          <div v-if="selectedHall" class="hall-info">
            <b>{{ t('cinemaDirectory.capacity') }}: {{ selectedHall.seats }}</b>
            <b>{{ selectedHall.supports3d ? '3D' : '2D' }}</b>
            <span>{{ describeCinemaHall(selectedHall.name) }}</span>
          </div>

          <p v-if="schedule === 'loading'" class="notice" role="status">
            {{ t('showtimes.loading') }}
          </p>
          <div v-else-if="schedule === 'error'" class="notice">
            <p role="alert">{{ t('showtimes.error') }}</p>
            <button type="button" @click="retrySchedule++">
              {{ t('cinemaDirectory.retry') }}
            </button>
          </div>
          <div v-else-if="!screenings.length" class="notice">
            <p role="status">{{ t('cinemaDirectory.noSessions') }}</p>
            <button type="button" @click="choose(offset(selectedDate, 1))">
              {{ t('cinemaDirectory.next') }} →
            </button>
          </div>
          <ul v-else class="screenings">
            <li v-for="{ session, movie } in screenings" :key="session.id">
              <div class="time">
                <strong>{{ session.time }}</strong>
                <span
                  >{{ getSessionEndTime(session.time, movie.duration)
                  }}<small v-if="endsNextDay(session.time, movie.duration)">
                    +1</small
                  ></span
                >
              </div>
              <RouterLink
                class="film"
                :to="{ name: 'movie', params: { movieId: movie.id } }"
              >
                <img
                  v-if="movie.poster"
                  :src="movie.poster"
                  loading="lazy"
                  width="56"
                  height="82"
                  alt=""
                  @error="($event.target as HTMLImageElement).hidden = true"
                />
                <div>
                  <h3>{{ movie.title }}</h3>
                  <div class="meta">
                    <span>{{ movie.ageRating }}</span
                    ><span>{{ session.format }}</span
                    >{{ t('featured.duration', { count: movie.duration }) }}
                  </div>
                </div>
              </RouterLink>
              <div class="details">
                <strong>{{ formatCinemaHall(session.hallName) }}</strong>
                <span>{{
                  t('showtimes.language', {
                    value: languages(session.language),
                  })
                }}</span>
                <span>{{
                  t('showtimes.subtitles', {
                    value: session.subtitles
                      ? languages(session.subtitles)
                      : t('showtimes.notSpecified'),
                  })
                }}</span>
              </div>
              <RouterLink
                class="book"
                :to="{
                  name: 'booking',
                  params: { movieId: movie.id },
                  query: { sessionId: session.id },
                }"
              >
                {{ t('showtimes.chooseSeats') }}
                <span aria-hidden="true">→</span>
              </RouterLink>
            </li>
          </ul>
        </template>
      </section>
    </template>
    <p v-else-if="state === 'loading'" role="status">
      {{ t('cinemaDirectory.loading') }}
    </p>
    <h1 v-else-if="state === 'missing'">{{ t('cinemaDirectory.missing') }}</h1>
    <div v-else class="notice">
      <p role="alert">{{ t('cinemaDirectory.error') }}</p>
      <button type="button" @click="retry++">
        {{ t('cinemaDirectory.retry') }}
      </button>
    </div>
  </main>
</template>

<style scoped>
.cinema-page {
  max-width: 1200px;
  margin: auto;
  padding: 18px 24px 64px;
}
a {
  color: inherit;
  text-decoration: none;
}
.back-link {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  margin-bottom: 12px;
  color: #d7c7fc;
  font-size: 14px;
}
.back-link:hover,
.film:hover h3 {
  color: #cfbcff;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.preview {
  margin-top: 24px;
  scroll-margin-top: 20px;
}
.programme {
  scroll-margin-top: 20px;
}
h2 {
  font-size: clamp(24px, 3vw, 32px);
  margin: 30px 0 18px;
  letter-spacing: -0.025em;
}
button,
.book {
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 10px 16px;
  border-radius: 12px;
  background: #1b1823;
  border: 1px solid #40364e;
  color: #e4dff3;
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}
button:hover:not(:disabled) {
  border-color: #b499f5;
}
button:disabled {
  opacity: 0.4;
  cursor: default;
}
button[aria-pressed='true'],
.book {
  background: #c4b5fd;
  color: #21152e;
  border-color: transparent;
  font-weight: 700;
}
.book:hover {
  background: #ded4ff;
}
:is(button, a):focus-visible {
  outline: 3px solid #d6bfff;
  outline-offset: 3px;
}
.dates,
.days {
  display: grid;
  gap: 8px;
}
.dates {
  grid-template-columns: 44px minmax(0, 1fr) 44px;
}
.days {
  grid-template-columns: repeat(7, minmax(0, 1fr)) 54px;
}
.calendar {
  position: relative;
  display: grid;
  place-items: center;
  border: 1px solid #514267;
  border-radius: 12px;
  color: #d4c2ff;
  background: #241e31;
}
.calendar:focus-within {
  outline: 3px solid #d6bfff;
  outline-offset: 3px;
}
.calendar input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  min-width: 0;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}
.calendar input::-webkit-calendar-picker-indicator {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  cursor: pointer;
}
.days button {
  flex-direction: column;
  padding: 12px 4px;
}
.days span {
  font-size: 12px;
  text-transform: capitalize;
}
.days strong {
  font-size: 16px;
}
.arrow {
  font-size: 24px;
  padding: 0;
}
.halls,
.hall-info {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 18px 0;
}
.halls button {
  border-radius: 22px;
}
.halls button[aria-pressed='true'] {
  color: #e8dcff;
  background: #352848;
  border: 1px solid #bba3f3;
}
.hall-info {
  gap: 8px 18px;
  color: #c7bfd4;
  font-size: 14px;
  line-height: 1.5;
}
.hall-info b {
  color: #e2d4ff;
}
.screenings {
  margin: 22px 0 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 12px;
}
.screenings li {
  display: grid;
  grid-template-columns: 82px minmax(0, 1.4fr) minmax(0, 1fr) auto;
  gap: 20px;
  align-items: center;
  padding: 16px 22px;
  border-radius: 16px;
  background: linear-gradient(110deg, #211b2c, #17161c 70%);
  border: 1px solid #3b3349;
}
.time,
.details {
  display: grid;
  gap: 5px;
  font-size: 13px;
  color: #bfb6cf;
  line-height: 1.35;
}
.time {
  border-right: 1px solid #ffffff20;
  font-variant-numeric: tabular-nums;
}
.time strong {
  font-size: 22px;
  color: #d6c6ff;
}
.film {
  display: flex;
  align-items: center;
  gap: 16px;
  min-width: 0;
}
.film img {
  flex: none;
  object-fit: cover;
  border-radius: 8px;
}
.film h3 {
  font-size: 18px;
  margin: 0 0 9px;
  overflow-wrap: anywhere;
}
.meta {
  display: flex;
  gap: 6px;
  align-items: center;
  flex-wrap: wrap;
  font-size: 12px;
  color: #bcb3ca;
}
.meta span {
  border-radius: 5px;
  padding: 4px 6px;
  color: #e4d8ff;
  background: #c4b5fd18;
}
.details strong {
  color: white;
  font-size: 15px;
}
.notice {
  padding: 30px 16px;
  background: #19161f;
  border-radius: 16px;
  text-align: center;
  color: #cbc3d9;
}
@media (max-width: 850px) {
  .screenings li {
    grid-template-columns: 74px 1fr auto;
    gap: 12px;
    padding: 16px;
  }
  .time {
    grid-row: span 2;
  }
  .details {
    grid-column: 2;
  }
  .book {
    grid-column: 3;
    grid-row: 1 / span 2;
  }
}
@media (max-width: 700px) {
  .cinema-page {
    padding: 8px 14px 40px;
  }
  .dates {
    grid-template-columns: 1fr 1fr;
  }
  .days {
    grid-column: 1/-1;
    grid-row: 1;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 5px;
  }
  .arrow {
    min-height: 40px;
  }
  .days strong {
    font-size: 13px;
  }
  .days span {
    font-size: 11px;
  }
  .halls button {
    padding: 8px 13px;
  }
  .screenings li {
    grid-template-columns: 62px minmax(0, 1fr);
    gap: 14px 12px;
    padding: 16px 14px;
  }
  .time {
    grid-row: 1;
  }
  .time strong {
    font-size: 18px;
  }
  .film {
    gap: 10px;
  }
  .film h3 {
    font-size: 16px;
  }
  .film img {
    width: 44px;
    height: 66px;
  }
  .details {
    grid-column: 1/-1;
    border-top: 1px solid #ffffff16;
    padding-top: 12px;
  }
  .book {
    grid-column: 1/-1;
    grid-row: auto;
  }
}
</style>
