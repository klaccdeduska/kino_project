<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { catalogueRevision, getProgramme, type CatalogMovie, type Session } from '../api'
import { movieBackdrop } from '../data/moviePresentation'
import { formatCinemaLocation, getCinemaDate, isUpcomingSession } from '../utils/session'

const props = defineProps<{ movies: CatalogMovie[] }>()
const { t, locale } = useI18n()
const date = ref(getCinemaDate())
const sessions = ref<Session[]>([])
const loading = ref(true)
const failed = ref(false)
let loadedKey = ''
let requestKey = ''
let request: AbortController | undefined
let clock: ReturnType<typeof setInterval> | undefined

const dateLabel = computed(() => new Intl.DateTimeFormat(locale.value, {
  weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC',
}).format(new Date(date.value + 'T00:00:00Z')))

const screenings = computed(() => {
  const movies = new Map(props.movies.map((movie) => [movie.id, movie]))
  return sessions.value.flatMap((session) => {
    const movie = movies.get(session.movieId)
    if (!movie) return []
    const backdrop = movieBackdrop(movie)
    return [{ session, movie, artwork: backdrop?.src ?? movie.poster, position: backdrop?.position }]
  }).slice(0, 4)
})

async function loadPreview() {
  const today = getCinemaDate()
  const key = `${today}:${catalogueRevision}`
  if (key === loadedKey) {
    const hadScreenings = sessions.value.length > 0
    sessions.value = sessions.value.filter(({ date, time }) => isUpcomingSession(date, time))
    if (sessions.value.length || !hadScreenings) return
    loadedKey = ''
  }
  if (request && requestKey === key) return

  request?.abort()
  const controller = new AbortController()
  request = controller
  requestKey = key
  date.value = today
  loading.value = true
  failed.value = false
  try {
    const day = new Date(today + 'T00:00:00Z')
    for (let offset = 0; offset < 7; offset++, day.setUTCDate(day.getUTCDate() + 1)) {
      const candidate = day.toISOString().slice(0, 10)
      const result = await getProgramme(candidate, controller.signal)
      if (controller.signal.aborted) return
      const upcoming = result.filter(({ date, time }) => isUpcomingSession(date, time))
      if (upcoming.length) {
        date.value = candidate
        sessions.value = upcoming
        loadedKey = key
        return
      }
    }
    sessions.value = []
    loadedKey = key
  } catch {
    if (!controller.signal.aborted) {
      failed.value = true
      loadedKey = key
      sessions.value = []
    }
  } finally {
    if (!controller.signal.aborted) {
      request = undefined
      loading.value = false
    }
  }
}

function startPreview() {
  if (clock !== undefined) return
  if (failed.value) loadedKey = ''
  void loadPreview()
  clock = setInterval(loadPreview, 1000)
  document.addEventListener('visibilitychange', loadPreview)
}

function stopPreview() {
  clearInterval(clock)
  clock = undefined
  document.removeEventListener('visibilitychange', loadPreview)
  request?.abort()
  request = undefined
}

onMounted(startPreview)
onActivated(startPreview)
onDeactivated(stopPreview)
onBeforeUnmount(stopPreview)
</script>

<template>
  <section class="programme-preview" aria-labelledby="programme-preview-title">
    <header>
      <div>
        <h2 class="reel-heading" id="programme-preview-title">{{ t('nav.showtimes') }}</h2>
        <time :datetime="date">{{ dateLabel }}</time>
      </div>
      <RouterLink class="programme-link" :to="{ name: 'showtimes' }">
        {{ t('catalog.fullProgramme') }} <span aria-hidden="true">→</span>
      </RouterLink>
    </header>

    <p v-if="loading" role="status">{{ t('showtimes.loading') }}</p>
    <p v-else-if="failed" role="status">{{ t('showtimes.error') }}</p>
    <p v-else-if="!screenings.length" role="status">{{ t('catalog.noUpcomingShowtimes') }}</p>
    <ul v-else>
      <li v-for="{ session, movie, artwork, position } in screenings" :key="session.id">
        <img v-if="artwork" class="screening-artwork" :src="artwork" alt=""
          :style="{ objectPosition: position }" loading="lazy" decoding="async" />
        <RouterLink class="time-link"
          :to="{ name: 'booking', params: { movieId: movie.id }, query: { sessionId: session.id } }"
          :aria-label="`${t('showtimes.chooseSeats')} · ${movie.title} · ${session.time}`"
        >{{ session.time }}</RouterLink>
        <RouterLink class="film-title" :to="{ name: 'movie', params: { movieId: movie.id } }">
          {{ movie.title }}
        </RouterLink>
        <small>{{ formatCinemaLocation(session) }}</small>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.programme-preview {
  margin: var(--section-gap) 0 0;
}

header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

header div { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px 18px; }
time, small, p { color: #cec3da; }
time, small { font-size: 13px; }
p { margin: 16px 0 0; }

.programme-link, .time-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 8px 12px;
  border: 1px solid #635176;
  border-radius: 8px;
  color: #e2d7ff;
  font-weight: 700;
  text-decoration: none;
}

.programme-link, .time-link { min-height: 38px; font-size: 15px; }
.programme-link { border-radius: 30px; border-color: var(--line); padding-inline: 16px; }
.programme-link:hover, .time-link:hover { background: #352746; }
.time-link { justify-self: start; color: #dacbff; font-variant-numeric: tabular-nums; }

ul {
  list-style: none;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
  padding: 0;
  margin: 20px 0 0;
}

li {
  --card-padding: clamp(12px, 1.5vw, 20px);
  --time-inset: clamp(8px, 1vw, 12px);
  position: relative;
  isolation: isolate;
  overflow: hidden;
  display: grid;
  grid-template-rows: 1fr auto auto;
  align-items: end;
  gap: 7px;
  min-height: clamp(156px, 16vw, 220px);
  padding: var(--card-padding);
  border-radius: 18px;
  background: #241d2d;
  overflow-wrap: anywhere;
}

.screening-artwork, li::before {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.screening-artwork {
  z-index: -2;
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: blur(var(--artwork-blur, 2px));
  transform: scale(var(--artwork-scale, 1.035));
  transition: filter 240ms ease-out, transform 320ms ease-out;
}

li::before {
  content: '';
  z-index: -1;
  background:
    linear-gradient(0deg, #120e18 0%, #120e18a8 42%, #120e1826 100%);
}

.time-link {
  position: relative;
  z-index: 1;
  align-self: start;
  margin-block-start: calc(var(--time-inset) - var(--card-padding));
  margin-inline-start: calc(var(--time-inset) - var(--card-padding));
  background: #d3c4ff;
  border: none;
  color: #201631;
  font-weight: 800;
  font-size: 17px;
}
.time-link:hover { background: white; }

.film-title::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
}

.film-title:focus-visible::after {
  outline: 2px solid #c4b5fd;
  outline-offset: -3px;
}

li:has(.film-title:focus-visible) {
  --artwork-blur: 0px;
  --artwork-scale: 1.105;
}

@media (hover: hover) {
  li:hover {
    --artwork-blur: 0px;
    --artwork-scale: 1.105;
  }
}

.film-title, li small { text-shadow: 0 1px 5px #09070c; }
.film-title { align-self: start; color: #fff; font-size: 18px; line-height: 1.22; font-weight: 800; text-decoration: none; }
.film-title:hover { text-decoration: underline; }
a:focus-visible { outline: 2px solid #c4b5fd; outline-offset: 3px; }

@media (max-width: 700px) {
  ul { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  li { min-height: 196px; }
  .film-title { font-size: 15px; }
  .time-link { font-size: 14px; padding: 5px 9px; min-height: 30px; margin-bottom: 12px; }
  small { font-size: 12px; }
}

@media (prefers-reduced-motion: reduce) {
  .screening-artwork {
    transform: none;
    transition: none;
  }
}
</style>
