<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { getSessions, type Session } from '../api'
import {
  endsNextDay,
  formatCinemaLocation,
  formatSessionDate,
  formatSessionWeek,
  getSessionEndTime,
  getSessionWeekStart,
} from '../utils/session'

const props = defineProps<{ movieId: number; duration: number }>()
const { t } = useI18n({ useScope: 'global' })
const sessions = ref<Session[]>([])
const sessionsLoading = ref(true)
const sessionsError = ref(false)
const selectedWeek = ref('')
const selectedDate = ref('')
const selectedCinema = ref('')

const cinemaOptions = computed(() => {
  const options = new Map<number, string>()
  for (const session of sessions.value) {
    if (session.cinemaId && session.cinemaName) {
      options.set(session.cinemaId, formatCinemaLocation({
        cinemaName: session.cinemaName,
        cinemaCity: session.cinemaCity,
      }))
    }
  }
  return [...options.entries()]
})

const cinemaSessions = computed(() => selectedCinema.value
  ? sessions.value.filter((session) => String(session.cinemaId) === selectedCinema.value)
  : sessions.value,
)

watch(selectedCinema, () => selectWeek(availableWeeks.value[0] ?? ''))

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
  [...new Set(cinemaSessions.value.map((session) => getSessionWeekStart(session.date)))].sort(),
)

const availableDates = computed(() =>
  [...new Set(cinemaSessions.value
    .filter((session) => !selectedWeek.value || getSessionWeekStart(session.date) === selectedWeek.value)
    .map((session) => session.date))].sort(),
)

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

const weekday = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' })

function formatDay(date: string) {
  return weekday.format(new Date(date + 'T00:00:00Z'))
}

const filteredSessions = computed(() => {
  if (selectedDate.value) {
    return cinemaSessions.value.filter((session) => session.date === selectedDate.value)
  }
  return cinemaSessions.value.filter(
    (session) => !selectedWeek.value || getSessionWeekStart(session.date) === selectedWeek.value,
  )
})

watch(
  () => props.movieId,
  async (id, _previous, onCleanup) => {
    let current = true
    onCleanup(() => { current = false })
    sessions.value = []
    selectedCinema.value = ''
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
    <h2 id="movie-sessions-title">Showtimes</h2>

    <div v-if="selectedWeek" class="schedule-toolbar">
      <label v-if="cinemaOptions.length > 1" class="cinema-filter">
        Cinema
        <select v-model="selectedCinema">
          <option value="">All cinemas</option>
          <option v-for="[id, label] in cinemaOptions" :key="id" :value="String(id)">{{ label }}</option>
        </select>
      </label>
      <div class="session-dates" role="group" aria-label="Session weeks">
        <button
          type="button"
          aria-label="Previous week"
          :disabled="selectedWeek === availableWeeks[0]"
          @click="moveWeek(-1)"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="m15 6-6 6 6 6" />
          </svg>
        </button>
        <strong aria-live="polite">{{ formatSessionWeek(selectedWeek) }}</strong>
        <button
          type="button"
          aria-label="Next week"
          :disabled="selectedWeek === availableWeeks[availableWeeks.length - 1]"
          @click="moveWeek(1)"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="m9 6 6 6-6 6" />
          </svg>
        </button>
      </div>

      <div class="session-days" role="group" aria-label="Screening dates">
        <button
          v-for="day in weekDays"
          :key="day.date"
          type="button"
          :disabled="!day.hasSessions"
          :aria-pressed="selectedDate === day.date"
          @click="selectedDate = day.date"
        >
          <strong>{{ formatDay(day.date) }}</strong>
          <span>{{ formatSessionDate(day.date) }}</span>
        </button>
      </div>
    </div>

    <p v-if="sessionsLoading" role="status">Loading sessions...</p>

    <p v-else-if="sessionsError" role="alert">
      Could not load showtimes. Refresh to try again.
    </p>

    <div v-else-if="!sessions.length" class="schedule-empty">
      <h3>No upcoming showtimes</h3>
      <p>There are no screenings scheduled for this film.</p>
      <RouterLink class="session-book" :to="{ name: 'movies' }">
        Browse movies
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
            Until
            {{ getSessionEndTime(session.time, duration) }}
            <small v-if="endsNextDay(session.time, duration)">
              (next day)
            </small>
          </span>
        </div>

        <div class="session-info">
          <span>{{ formatSessionDate(session.date) }}</span>
          <span>{{ formatCinemaLocation(session) }}</span>
          <span>{{ t('screeningFormat', { format: session.format }) }}</span>
          <span>Language: {{ session.language }}</span>
          <span>Subtitles: {{ session.subtitles ?? 'Not specified' }}</span>
        </div>

        <RouterLink
          class="session-book"
          :to="{
            name: 'booking',
            params: { movieId: movieId },
            query: { sessionId: session.id },
          }"
        >
          Choose seats
        </RouterLink>
      </div>
    </template>
  </section>
</template>

<style scoped>
.cinema-filter {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
}

.cinema-filter select {
  max-width: 100%;
  min-height: 40px;
  padding: 6px 10px;
  border: 1px solid #5d5068;
  border-radius: 8px;
  background: #211a29;
  color: inherit;
  font: inherit;
}
.movie-sessions {
  margin-top: 32px;
  padding: clamp(16px, 3vw, 28px);
  border: 1px solid #38313f;
  border-radius: 20px;
  background: #15121a;
  scroll-margin-top: 16px;
}

.movie-sessions h2 {
  margin: 0 0 12px;
  font-size: 24px;
}

.schedule-toolbar {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  margin-bottom: 16px;
  overflow: hidden;
  border: 1px solid #38313f;
  border-radius: 12px;
  background: #19141f;
}

.session-dates {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
}

.session-dates strong {
  font-size: 15px;
  text-align: center;
}

.session-dates button {
  display: grid;
  place-items: center;
  flex: 0 0 36px;
  height: 36px;
  padding: 0;
  border: 1px solid #50505c;
  border-radius: 8px;
  background: #24242b;
}

.session-dates svg {
  width: 20px;
  height: 20px;
}

.session-days {
  display: grid;
  grid-template-columns: repeat(7, minmax(86px, 1fr));
  min-width: 0;
  overflow-x: auto;
  border-left: 1px solid #38313f;
}

.session-days button {
  display: grid;
  place-content: center;
  gap: 4px;
  min-height: 64px;
  padding: 6px 4px;
  border: 0;
  background: transparent;
}

.session-days strong {
  font-size: 16px;
}

.session-days span {
  font-size: 13px;
  white-space: nowrap;
}

.schedule-toolbar button {
  color: inherit;
  font-family: inherit;
  cursor: pointer;
}

.schedule-toolbar button:hover:not(:disabled):not([aria-pressed="true"]) {
  background: #30243c;
}

.schedule-toolbar button[aria-pressed="true"] {
  background: #c4b5fd;
  color: #171320;
}

.schedule-toolbar button:disabled {
  opacity: 0.4;
  cursor: default;
}

.schedule-toolbar button:focus-visible {
  outline: 2px solid #eee6ff;
  outline-offset: -3px;
}

@media (max-width: 900px) {
  .schedule-toolbar {
    grid-template-columns: minmax(0, 1fr);
  }

  .session-dates {
    justify-content: space-between;
  }

  .session-days {
    border-top: 1px solid #38313f;
    border-left: 0;
  }
}

.schedule-empty {
  padding: 24px;
  border: 1px dashed #51425f;
  border-radius: 14px;
}
.schedule-empty h3 { margin: 0; }
.schedule-empty p { color: #c8c0d4; margin: 8px 0 18px; }

.session-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
  margin-top: 12px;
  padding: 16px;
  background: #18181c;
  border: 1px solid #303036;
  border-radius: 10px;
}

.session-time,
.session-info {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.session-time {
  min-width: 150px;
}

.session-time strong {
  font-size: 26px;
}

.session-time > span {
  color: #a1a1ad;
  font-size: 14px;
}

.session-info {
  flex: 1;
}

.session-book {
  display: inline-block;
  padding: 10px 18px;
  border: 1px solid #50505c;
  border-radius: 8px;
  background: #c4b5fd;
  color: #20152f;
  font-weight: 700;
  text-decoration: none;
  text-align: center;
}

.session-book:hover {
  background: #ded5ff;
}

</style>
