<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { getSessions, type Session } from '../api'
import {
  endsNextDay,
  formatCinemaHall,
  formatCinemaLocation,
  formatSessionDate,
  formatSessionWeek,
  getSessionEndTime,
  getSessionWeekStart,
} from '../utils/session'

const props = defineProps<{ movieId: number; duration: number }>()
const { t, te, locale } = useI18n({ useScope: 'global' })
const sessions = ref<Session[]>([])
const sessionsLoading = ref(true)
const sessionsError = ref(false)
const selectedWeek = ref('')
const selectedDate = ref('')
const selectedCinema = ref('')
const selectedHall = ref<number | ''>('')

const cinemaOptions = computed(() => {
  const options = new Map<number, string>()
  for (const session of sessions.value) {
    if (session.cinemaId && session.cinemaName) {
      options.set(
        session.cinemaId,
        formatCinemaLocation({
          cinemaName: session.cinemaName,
          cinemaCity: session.cinemaCity,
        }),
      )
    }
  }
  return [...options.entries()]
})

const cinemaSessions = computed(() =>
  selectedCinema.value
    ? sessions.value.filter(
        (session) => String(session.cinemaId) === selectedCinema.value,
      )
    : sessions.value,
)

const hallOptions = computed(() => {
  const options = new Map<number, string>()
  for (const session of cinemaSessions.value) {
    const name =
      selectedCinema.value || cinemaOptions.value.length <= 1
        ? session.cinemaName
          ? formatCinemaHall(session.hallName)
          : session.hallName
        : formatCinemaLocation({
            cinemaName: session.cinemaName,
            hallName: session.hallName,
          })
    options.set(session.hallId, name)
  }
  return [...options.entries()]
})

const hallSessions = computed(() =>
  selectedHall.value
    ? cinemaSessions.value.filter(
        (session) => session.hallId === selectedHall.value,
      )
    : cinemaSessions.value,
)

function selectWeek(week: string) {
  selectedWeek.value = week
  selectedDate.value = availableDates.value[0] ?? ''
}

function moveWeek(direction: -1 | 1) {
  const index = availableWeeks.value.indexOf(selectedWeek.value)
  const nextWeek = availableWeeks.value[index + direction]

  if (nextWeek) selectWeek(nextWeek)
}

const availableWeeks = computed(() =>
  [
    ...new Set(
      hallSessions.value.map((session) => getSessionWeekStart(session.date)),
    ),
  ].sort(),
)

const availableDates = computed(() =>
  [
    ...new Set(
      hallSessions.value
        .filter(
          (session) =>
            !selectedWeek.value ||
            getSessionWeekStart(session.date) === selectedWeek.value,
        )
        .map((session) => session.date),
    ),
  ].sort(),
)

watch([selectedCinema, selectedHall], () => {
  if (selectedHall.value !== '' && !hallOptions.value.some(([id]) => id === selectedHall.value)) {
    selectedHall.value = ''
  }
  if (!availableWeeks.value.includes(selectedWeek.value)) {
    selectWeek(availableWeeks.value[0] ?? '')
  } else if (!availableDates.value.includes(selectedDate.value)) {
    selectedDate.value = availableDates.value[0] ?? ''
  }
})

const weekDays = computed(() => {
  const monday = selectedWeek.value
  if (!monday) return []

  const datesWithSessions = new Set(availableDates.value)

  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(`${monday}T00:00:00Z`)
    day.setUTCDate(day.getUTCDate() + index)

    const date = day.toISOString().slice(0, 10)

    return {
      date,
      hasSessions: datesWithSessions.has(date),
    }
  })
})

const weekday = computed(
  () =>
    new Intl.DateTimeFormat(locale.value, {
      weekday: 'short',
      timeZone: 'UTC',
    }),
)

function formatDay(date: string) {
  return weekday.value.format(new Date(date + 'T00:00:00Z'))
}

function formatLanguages(value: string) {
  return value
    .split(',')
    .map((item) => {
      const language = item.trim()
      const key = `showtimes.languages.${language.toLowerCase()}`
      return te(key, locale.value) ? t(key) : language
    })
    .join(', ')
}

const filteredSessions = computed(() => {
  if (selectedDate.value) {
    return hallSessions.value.filter(
      (session) => session.date === selectedDate.value,
    )
  }
  return hallSessions.value.filter(
    (session) =>
      !selectedWeek.value ||
      getSessionWeekStart(session.date) === selectedWeek.value,
  )
})

watch(
  () => props.movieId,
  async (id, _previous, onCleanup) => {
    let current = true
    onCleanup(() => {
      current = false
    })
    sessions.value = []
    selectedCinema.value = ''
    selectedHall.value = ''
    selectWeek('')
    sessionsLoading.value = true
    sessionsError.value = false

    try {
      const result = await getSessions(id)
      if (current) {
        sessions.value = result
        selectWeek(availableWeeks.value[0] ?? '')
      }
    } catch {
      if (current) sessionsError.value = true
    } finally {
      if (current) sessionsLoading.value = false
    }
  },
  { immediate: true },
)
</script>

<template>
  <section
    id="sessions"
    tabindex="-1"
    role="region"
    aria-labelledby="movie-sessions-title"
    class="movie-sessions"
  >
    <h2 id="movie-sessions-title" class="reel-heading">{{ t('showtimes.title') }}</h2>

    <div v-if="selectedWeek" class="schedule-toolbar">
      <div v-if="cinemaOptions.length > 1 || hallOptions.length > 1" class="schedule-filters">
        <label v-if="cinemaOptions.length > 1" class="cinema-filter">
          {{ t('showtimes.cinema') }}
          <select v-model="selectedCinema">
            <option value="">{{ t('showtimes.allCinemas') }}</option>
            <option
              v-for="[id, label] in cinemaOptions"
              :key="id"
              :value="String(id)"
            >
              {{ label }}
            </option>
          </select>
        </label>
        <label v-if="hallOptions.length > 1" class="cinema-filter">
          {{ t('showtimes.hall') }}
          <select v-model="selectedHall">
            <option value="">{{ t('showtimes.allHalls') }}</option>
            <option v-for="[id, label] in hallOptions" :key="id" :value="id">
              {{ label }}
            </option>
          </select>
        </label>
      </div>
      <div
        class="session-dates"
        role="group"
        :aria-label="t('showtimes.weeks')"
      >
        <button
          type="button"
          :aria-label="t('showtimes.previousWeek')"
          :disabled="selectedWeek === availableWeeks[0]"
          @click="moveWeek(-1)"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m15 6-6 6 6 6" />
          </svg>
        </button>
        <strong aria-live="polite">{{
          formatSessionWeek(selectedWeek)
        }}</strong>
        <button
          type="button"
          :aria-label="t('showtimes.nextWeek')"
          :disabled="selectedWeek === availableWeeks[availableWeeks.length - 1]"
          @click="moveWeek(1)"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m9 6 6 6-6 6" />
          </svg>
        </button>
      </div>

      <div class="session-days" role="group" :aria-label="t('showtimes.dates')">
        <button
          v-for="day in weekDays"
          :key="day.date"
          type="button"
          :disabled="!day.hasSessions"
          :aria-pressed="selectedDate === day.date"
          @click="selectedDate = day.date"
        >
          <strong>{{ formatDay(day.date) }}</strong>
          <time :datetime="day.date" :aria-label="formatSessionDate(day.date)">{{ Number(day.date.slice(-2)) }}<span>.{{ day.date.slice(5, 7) }}</span></time>
        </button>
      </div>
    </div>

    <p v-if="sessionsLoading" role="status">{{ t('showtimes.loading') }}</p>

    <p v-else-if="sessionsError" role="alert">
      {{ t('showtimes.error') }}
    </p>

    <div v-else-if="!sessions.length" class="schedule-empty">
      <h3>{{ t('showtimes.empty') }}</h3>
      <p>{{ t('showtimes.noFilmScreenings') }}</p>
      <RouterLink class="session-book" :to="{ name: 'movies' }">
        {{ t('showtimes.browseMovies') }}
      </RouterLink>
    </div>

    <template v-else>
      <div
        v-for="session in filteredSessions"
        :key="session.id"
        class="session-item"
      >
        <div class="session-time">
          <strong>{{ session.time }}</strong>

          <span>
            {{
              t('showtimes.until', {
                time: getSessionEndTime(session.time, duration),
              })
            }}
            <small v-if="endsNextDay(session.time, duration)">
              {{ t('showtimes.nextDay') }}
            </small>
          </span>
        </div>

        <div class="session-info">
          <time :datetime="session.date">{{ formatSessionDate(session.date) }}</time>
          <strong>{{ formatCinemaLocation(session) }}</strong>
          <span class="format">{{ t('screeningFormat', { format: session.format }) }}</span>
          <span>{{
            t('showtimes.language', {
              value: formatLanguages(session.language),
            })
          }}</span>
          <span>{{
            t('showtimes.subtitles', {
              value: session.subtitles
                ? formatLanguages(session.subtitles)
                : t('showtimes.notSpecified'),
            })
          }}</span>
        </div>

        <div class="session-stub">
          <RouterLink
            class="session-book"
            :to="{
              name: 'booking',
              params: { movieId: movieId },
              query: { sessionId: session.id },
            }"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
              <path d="M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4zM15 5v3m0 2v4m0 2v3"/>
            </svg>
            {{ t('showtimes.chooseSeats') }}
          </RouterLink>
        </div>
      </div>
    </template>
  </section>
</template>

<style scoped>
.movie-sessions {
  margin-top: var(--section-gap);
  scroll-margin-top: 20px;
}
.movie-sessions:focus { outline: none; }
.movie-sessions h2 { margin-bottom: 24px; }
.schedule-toolbar {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  row-gap: 18px;
  margin-bottom: 24px;
}
.schedule-filters {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
  gap: 14px;
}
.cinema-filter {
  display: grid;
  gap: 8px;
  min-width: 0;
  color: #cbc4d9;
  font-size: 13px;
  font-weight: 700;
}
.cinema-filter select {
  width: 100%;
  min-width: 0;
  height: 48px;
  padding-inline: 14px;
  border: 1px solid #ffffff27;
  border-radius: 13px;
  background: var(--panel);
  font-size: 15px;
  font-weight: 550;
  color: var(--ink);
  cursor: pointer;
}
.cinema-filter select:hover { border-color: var(--accent-ink); }
.session-dates, .session-days {
  display: flex;
  align-items: center;
  font-variant-numeric: tabular-nums;
  background: #1b1823;
  box-shadow: inset 0 0 0 1px var(--line);
  padding: 8px;
  border-radius: 22px;
}
.session-dates {
  justify-content: space-between;
  align-self: stretch;
  gap: 8px;
  font-size: 14px;
  padding-inline: 14px;
}
.schedule-toolbar button {
  display: grid;
  place-items: center;
  color: inherit;
  background: transparent;
  cursor: pointer;
  border: 0;
}
.session-dates button {
  flex: none;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: 1px solid var(--line);
}
.session-dates svg { width: 20px; height: 20px; }
.session-days { gap: 6px; }
.session-days button {
  gap: 5px;
  padding: 12px 0;
  flex: 1;
  min-width: 0;
  border-radius: 15px;
}
.session-days strong {
  font-size: 12px;
  color: var(--quiet);
  text-transform: uppercase;
  letter-spacing: .08em;
}
.session-days time { font-size: 18px; font-weight: 800; }
.schedule-toolbar button:hover:enabled { background: #332b44; }
.session-days button[aria-pressed=true],
.session-days button[aria-pressed=true]:hover {
  background: var(--accent-ink);
  color: #211732;
  box-shadow: 0 4px 22px #ac85ff21;
}
.session-days button[aria-pressed=true] strong { color: inherit; }
.schedule-toolbar button:disabled { opacity: .38; cursor: default; }
.schedule-toolbar button:focus-visible { outline-offset: -3px; }
@media(min-width: 961px) {
  .schedule-toolbar { grid-template-columns: 325px 1fr; column-gap: 10px; }
  .schedule-filters { grid-column: 1 / -1; }
}
@media(max-width: 960px) {
  .schedule-toolbar { row-gap: 10px; }
  .session-dates { justify-content: center; gap: 18px; background: none; box-shadow: none; padding: 0; }
}
@media(max-width: 560px) {
  .session-days { gap: 2px; padding: 5px; border-radius: 16px; }
  .session-days button { border-radius: 12px; }
  .session-days strong { font-size: 10px; letter-spacing: 0; }
  .session-days time { font-size: 16px; }
  .session-days time span { display: none; }
  .session-dates { font-size: 13px; gap: 10px; justify-content: space-between; }
}
.schedule-empty {
  padding: 24px;
  border: 1px dashed #51425f;
  border-radius: 18px;
}
.schedule-empty p { color: var(--quiet); margin: 8px 0 18px; }
.session-item {
  --stub: 212px;
  display: grid;
  grid-template-columns: clamp(120px, 14vw, 178px) minmax(0, 1fr) var(--stub);
  position: relative;
  align-items: center;
  margin-top: 14px;
  border-radius: 18px;
  background: linear-gradient(105deg, #1a1821 65%, #251f32);
  box-shadow: inset 0 0 0 1px var(--line);
}
.session-item::before, .session-item::after {
  content: '';
  position: absolute;
  right: calc(var(--stub) - 8px);
  width: 16px;
  height: 8px;
  border-radius: 0 0 12px 12px;
  background: #0d0d0f;
}
.session-item::before { top: 0; }
.session-item::after { bottom: 0; transform: rotate(180deg); }
.session-time {
  display: grid;
  gap: 4px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.session-time strong {
  color: #d3c4ff;
  font-size: clamp(26px, 2.4vw, 34px);
  font-weight: 800;
  letter-spacing: -.04em;
}
.session-time span, .session-info { font-size: 13px; color: var(--quiet); }
.session-time small { display: block; }
.session-info {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 16px;
  padding: 20px 20px 20px 0;
  overflow-wrap: anywhere;
}
.session-info strong { flex-basis: 100%; color: var(--ink); font-size: clamp(17px, 1.6vw, 21px); }
.session-info time { color: #d2c2f6; font-weight: 700; }
.session-info .format {
  color: #dbd3ef;
  padding: 2px 6px;
  border: 1px solid #ffffff36;
  border-radius: 6px;
}
.session-stub {
  display: grid;
  align-self: stretch;
  place-items: center;
  border-left: 1px dashed #bda3ff55;
  padding: 14px;
}
.session-book {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  font-size: 14px;
  padding: 13px 18px;
  border-radius: 28px;
  background: var(--accent-ink);
  color: #211732;
  font-weight: 800;
  text-decoration: none;
  text-align: center;
}
.session-book svg { width: 19px; height: 19px; flex: none; }
.session-book:hover { background: #e0d5ff; }
@media(max-width: 720px) {
  .session-item { display: flex; flex-direction: column; align-items: stretch; }
  .session-time { display: flex; align-items: baseline; gap: 10px; padding: 16px 18px 0; }
  .session-time small { display: inline; }
  .session-info { padding: 10px 18px 18px; gap: 8px 12px; }
  .session-stub { border-left: 0; border-top: 1px dashed #bda3ff55; padding: 12px 18px; }
  .session-book { width: 100%; line-height: 19px; }
  .session-item::before, .session-item::after { top: auto; bottom: 62px; }
  .session-item::before { left: -4px; transform: rotate(-90deg); }
  .session-item::after { right: -4px; transform: rotate(90deg); }
}
</style>
