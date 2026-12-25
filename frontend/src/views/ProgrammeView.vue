<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import FavoriteButton from '../components/FavoriteButton.vue'
import { getProgramme, type CatalogMovie, type CinemaLocation, type Session } from '../api'
import { cinemaList, movieList } from '../stores/catalogue'
import { translateGenres } from '../data/genreTranslations'
import { movieBackdrop } from '../data/moviePresentation'
import { formatCinemaLocation, getCinemaDate, isUpcomingSession } from '../utils/session'

const props = defineProps<{ schedule?: boolean }>()
const { t, locale } = useI18n()
const movies = ref<CatalogMovie[]>(movieList.snapshot())
const cinemas = ref<CinemaLocation[]>(cinemaList.snapshot())
const sessions = ref<Session[]>([])
const now = ref(new Date())
let clock: ReturnType<typeof setInterval> | undefined

function updateClock() {
  now.value = new Date()
}
const cinema = ref('')
const genre = ref('')
const search = ref('')
const loading = ref(props.schedule || !movies.value.length)
const failed = ref(false)
const programmeLoading = ref(false)
const programmeFailed = ref(false)
const catalogue = ref<HTMLElement | null>(null)
const columns = ref(1)
const batchSize = 24
const requestedCount = ref(batchSize)

function readColumns() {
  if (catalogue.value) {
    columns.value = Number(getComputedStyle(catalogue.value).getPropertyValue('--columns')) || 1
  }
}
const today = getCinemaDate()
const week = ref(0)
const selectedDate = ref(today)
const dates = computed(() => Array.from({ length: 7 }, (_, index) => {
  const date = new Date(today + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + week.value * 7 + index)
  return date.toISOString().slice(0, 10)
}))

function dayLabel(day: string, weekday: boolean) {
  return new Intl.DateTimeFormat(locale.value, {
    ...(weekday ? { weekday: 'short' } as const : { month: 'short' } as const),
    timeZone: 'UTC',
  }).format(new Date(day + 'T00:00:00Z'))
}

function changeWeek(offset: number) {
  week.value += offset
  selectedDate.value = dates.value[0] ?? today
}

function genresOf(movie: CatalogMovie) {
  return movie.genre.split(/[\/,]/).map((part) => part.trim()).filter(Boolean)
}

const genres = computed(() => [...new Set(movies.value.flatMap(genresOf))].sort())
const matched = computed(() => {
  const query = search.value.trim().toLowerCase()
  return movies.value.filter((movie) =>
    (!genre.value || genresOf(movie).includes(genre.value)) &&
    [movie.title, movie.genre, translateGenres(movie.genre)].some((value) => value.toLowerCase().includes(query)),
  )
})
const movieMap = computed(() => new Map(matched.value.map((movie) => [movie.id, movie])))
const screenings = computed(() => sessions.value.flatMap((session) => {
  if (!isUpcomingSession(session.date, session.time, now.value)) return []
  const movie = movieMap.value.get(session.movieId)
  if (!movie || (cinema.value && String(session.cinemaId) !== cinema.value)) return []
  const backdrop = movieBackdrop(movie)
  return [{ session, movie, artwork: backdrop?.src ?? movie.poster, position: backdrop?.position }]
}))
const visibleCount = computed(() => {
  const fullRows = Math.ceil(requestedCount.value / columns.value) * columns.value
  // Don't leave a separate "Show more" click for less than a row.
  return matched.value.length - fullRows < columns.value ? matched.value.length : fullRows
})
watch([genre, search], () => { requestedCount.value = batchSize })

onMounted(async () => {
  try {
    if (props.schedule) {
      updateClock()
      clock = setInterval(updateClock, 1000)
      document.addEventListener('visibilitychange', updateClock)
      const [catalogue, locations] = await Promise.all([movieList.refresh(), cinemaList.refresh()])
      movies.value = catalogue
      cinemas.value = locations
    } else {
      readColumns()
      window.addEventListener('resize', readColumns)
      movies.value = await movieList.refresh()
    }
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
})

onUnmounted(() => {
  window.removeEventListener('resize', readColumns)
  clearInterval(clock)
  document.removeEventListener('visibilitychange', updateClock)
})

watch(selectedDate, async (date, _, onCleanup) => {
  if (!props.schedule) return
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  programmeLoading.value = true
  programmeFailed.value = false
  try {
    const result = await getProgramme(date, controller.signal)
    if (!controller.signal.aborted) sessions.value = result
  } catch {
    if (!controller.signal.aborted) programmeFailed.value = true
  } finally {
    if (!controller.signal.aborted) programmeLoading.value = false
  }
}, { immediate: true })
</script>

<template>
  <main ref="catalogue" class="programme cinema-surface">
    <header class="marquee"><h1>{{ t(schedule ? 'nav.showtimes' : 'nav.movies') }}</h1></header>

    <div v-if="schedule" class="calendar">
      <button type="button" :disabled="week === 0" :aria-label="t('showtimes.previousWeek')" @click="changeWeek(-1)">&#8249;</button>
      <div class="days" role="group" :aria-label="t('showtimes.dates')">
        <button v-for="date in dates" :key="date" type="button" :aria-pressed="selectedDate === date" @click="selectedDate = date">
          <small>{{ dayLabel(date, true) }}</small>
          <strong>{{ Number(date.slice(-2)) }} <span>{{ dayLabel(date, false) }}</span></strong>
        </button>
      </div>
      <button type="button" :disabled="week === 6" :aria-label="t('showtimes.nextWeek')" @click="changeWeek(1)">&#8250;</button>
    </div>

    <div class="filters">
      <label v-if="schedule" class="cinema">
        {{ t('showtimes.cinema') }}
        <select v-model="cinema">
          <option value="">{{ t('showtimes.allCinemas') }}</option>
          <option v-for="location in cinemas" :key="location.id" :value="String(location.id)">{{ location.name }} · {{ location.city }}</option>
        </select>
      </label>
      <label>
        {{ t('moviePage.genre') }}
        <select v-model="genre">
          <option value="">{{ t('catalog.allGenres') }}</option>
          <option v-for="option in genres" :key="option" :value="option">{{ translateGenres(option) }}</option>
        </select>
      </label>
      <label class="search">
        {{ t('nav.searchMovies') }}
        <span class="search-box">
          <svg class="search-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5" stroke-linecap="round"/></svg>
          <input id="programme-search" v-model="search" type="search" :placeholder="t('catalog.searchPlaceholder')" />
        </span>
      </label>
    </div>

    <p v-if="failed || programmeFailed" role="alert">{{ t(schedule ? 'showtimes.error' : 'programme.catalogueError') }}</p>
    <div v-else-if="loading && !schedule" role="status">
      <span class="visually-hidden">{{ t('programme.loadingMovies') }}</span>
      <div class="film-grid film-placeholder" aria-hidden="true">
        <div v-for="index in columns * 2" :key="index" class="film-art"></div>
      </div>
    </div>
    <p v-else-if="loading || programmeLoading" class="loading-schedule" role="status">{{ t('showtimes.loading') }}</p>
    <template v-else-if="schedule">
      <p v-if="!screenings.length" class="empty">{{ t('programme.noScreenings') }}</p>
      <ul v-else class="screenings">
        <li v-for="{ movie, session, artwork, position } in screenings" :key="session.id">
          <RouterLink class="screening-film" :to="{ name: 'movie', params: { movieId: movie.id } }"
            :aria-label="movie.title">
            <div class="screening-art">
              <img v-if="artwork" :src="artwork"
                :style="{ objectPosition: position }"
                alt="" loading="lazy" decoding="async" />
            </div>
            <div class="screening-time">
              <time :datetime="session.date + 'T' + session.time">{{ session.time }}</time>
              <small>{{ t('featured.duration', { count: movie.duration }) }}</small>
            </div>
            <div class="screening-info">
              <h2>{{ movie.title }}</h2>
              <p>{{ formatCinemaLocation(session) }}</p>
              <small><b :title="t('screeningFormat', { format: session.format })">{{ session.format }}</b> {{ t('showtimes.language', { value: session.language }) }}</small>
            </div>
          </RouterLink>
          <div class="stub"><RouterLink class="action" :to="{ name: 'booking', params: { movieId: movie.id }, query: { sessionId: session.id } }">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4zM15 5v3m0 2v4m0 2v3"/></svg>
            {{ t('showtimes.chooseSeats') }}
          </RouterLink></div>
        </li>
      </ul>
    </template>
    <template v-else>
      <p v-if="!matched.length" class="empty">{{ t('programme.noMovies') }}</p>
      <div v-else class="film-grid">
        <article v-for="movie in matched.slice(0, visibleCount)" :key="movie.id" class="film-item">
          <FavoriteButton :movie-key="movie.id" :title="movie.title" overlay />
          <RouterLink class="film"
            :to="{ name: 'movie', params: { movieId: movie.id } }">
            <div class="film-art">
              <img v-if="movieBackdrop(movie) || movie.poster" :src="movie.poster || movieBackdrop(movie)?.src" alt="" loading="lazy" />
              <span class="rating">{{ movie.ageRating }}</span>
            </div>
            <div class="film-copy">
              <h2>{{ movie.title }}</h2>
              <p>{{ translateGenres(movie.genre) }}</p>
              <small>{{ movie.releaseYear }} · {{ t('featured.duration', { count: movie.duration }) }}</small>
            </div>
          </RouterLink>
        </article>
      </div>
      <button v-if="visibleCount < matched.length" class="more" type="button" @click="requestedCount = visibleCount + batchSize">{{ t('programme.more') }}</button>
    </template>
  </main>
</template>

<style scoped>
h2, p { margin: 0; }
a { color: inherit; text-decoration: none; }
button, select, input { font: inherit; color: inherit; border: 0; background: transparent; padding: 0; }
button, select { cursor: pointer; }
button:disabled { opacity: .35; cursor: default; }
.calendar {
  padding: 8px;
  margin-bottom: 22px;
  display: grid;
  align-items: center;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 12px;
  background: #1b1823ee;
  border: 1px solid var(--line);
  border-radius: 22px;
}
.calendar > button {
  width: 40px;
  height: 40px;
  font: 26px/1 Arial, sans-serif;
  border: 1px solid var(--line);
  border-radius: 50%;
  padding-bottom: 3px;
  margin: 0 6px;
}
.days { display: grid; grid-template-columns: repeat(7,minmax(0,1fr)); gap: 6px; }
.days button {
  display: grid;
  justify-items: center;
  gap: 5px;
  color: var(--quiet);
  border-radius: 15px;
  padding: 12px 0;
  font-weight: 700;
}
.days strong { color: var(--ink); font-size: 19px; font-weight: 800; }
.days small { font-size: 12px; text-transform: uppercase; letter-spacing: .1em; }
.calendar button:hover:enabled { background: #332b44; }
.days button[aria-pressed=true], .days button[aria-pressed=true]:hover {
  background: var(--accent-ink);
  color: #281941;
  box-shadow: 0 4px 22px #ac85ff21;
}
.days button[aria-pressed=true] strong { color: inherit; }
.filters { display: flex; gap: 14px; margin-bottom: 30px; flex-wrap: wrap; align-items: end; }
.filters label {
  display: grid;
  gap: 8px;
  min-width: 0;
  flex: 1 1 165px;
  color: #cbc4d9;
  font-size: 13px;
  font-weight: 700;
}
.filters .search { flex: 2 1 260px; }
.filters .cinema { flex: 1.6 1 220px; }
.filters select, .search-box {
  background: var(--panel);
  border: 1px solid #ffffff27;
  color: var(--ink);
  border-radius: 13px;
  width: 100%;
  min-width: 0;
  font-size: 15px;
  font-weight: 550;
  padding-inline: 14px;
  height: 48px;
}
.search-box { display: flex; align-items: center; gap: 12px; }
.search-box input { width: 100%; min-width: 0; outline: none; height: 100%; }
.search-box input::placeholder { color: #a39bb1; }
.filters select:hover, .search-box:focus-within { border-color: var(--accent-ink); }
.programme { --columns: 5; }
.film-grid { display: grid; grid-template-columns: repeat(var(--columns), minmax(0,1fr)); gap: 34px 20px; }
.film-placeholder { row-gap: 132px; opacity: .6; }
.loading-schedule { min-height: 60vh; }
.film-item { position: relative; }
.film { display: block; height: 100%; border-radius: 16px; }
.film-art, .screening-art {
  position: relative;
  aspect-ratio: 2 / 3;
  overflow: hidden;
  border-radius: 16px;
  background: linear-gradient(125deg,#2c2340,#19171f);
}
img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform .42s ease; }
.rating {
  position: absolute;
  left: 10px;
  bottom: 10px;
  background: #100e19cb;
  border: 1px solid #ffffff36;
  backdrop-filter: blur(8px);
  border-radius: 7px;
  font-size: 12px;
  font-weight: 750;
  padding: 4px 8px;
}
.film-copy { padding-top: 14px; }
.film-copy h2 { font-size: 19px; }
.film-copy p, .film-copy small { font-size: 13px; color: var(--quiet); margin-block: 6px; }
.film-copy small { color: #ded8eb; font-variant-numeric: tabular-nums; }
.more { display: block; margin: 36px auto 0; padding: 12px 26px; border: 1px solid #78679c; border-radius: 30px; color: #d3c3ff; font-weight: 750; }
.more:hover { background: #292436; }
.screenings { list-style: none; padding: 0; display: grid; gap: 14px; }
.screenings li {
  --stub: 212px;
  display: grid;
  grid-template-columns: minmax(0,1fr) var(--stub);
  position: relative;
  align-items: center;
  border-radius: 18px;
  background: linear-gradient(105deg, #1a1821 65%, #251f32);
  box-shadow: inset 0 0 0 1px var(--line);
}
.screenings li::before, .screenings li::after {
  content: '';
  position: absolute;
  right: calc(var(--stub) - 8px);
  width: 16px;
  height: 8px;
  border-radius: 0 0 12px 12px;
  background: #0d0d0f;
  z-index: 1;
}
.screenings li::before { top: 0; }
.screenings li::after { bottom: 0; transform: rotate(180deg); }
.screening-film {
  display: grid;
  grid-template-columns: clamp(140px, 17vw, 224px) auto minmax(0, 1fr);
  align-items: center;
  gap: clamp(16px, 2.2vw, 36px);
  padding: 12px;
  border-radius: inherit;
}
.screening-art { aspect-ratio: 16 / 9; border-radius: 12px; }
.screening-time { display: grid; text-align: center; gap: 4px; font-variant-numeric: tabular-nums; }
.screening-time time { color: #d3c4ff; font-size: clamp(24px, 2.4vw, 34px); font-weight: 800; letter-spacing: -.04em; }
.screening-info { padding-block: 6px; }
.screening-info h2 { font-size: clamp(18px, 1.65vw, 23px); }
.screening-info p { margin: 8px 0; font-size: 14px; color: #ded9e9; }
.screening-info small, .screening-time small { color: var(--quiet); font-size: 13px; }
.screening-info b { border: 1px solid #ffffff36; color: #dbd3ef; margin-right: 6px; padding: 1px 6px; border-radius: 5px; font-weight: 750; }
.stub { display: grid; align-self: stretch; place-items: center; border-left: 1px dashed #bda3ff55; padding: 14px; }
.action {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  text-align: center;
  font-size: 14px;
  padding: 13px 18px;
  font-weight: 800;
  border-radius: 28px;
  background: var(--accent-ink);
  color: #211732;
}
.action svg { width: 19px; height: 19px; flex: none; }
.action:hover { background: #e0d5ff; }
:is(.film,.screening-film):is(:hover,:focus-visible) img { transform: scale(1.055); }
:is(.film,.screening-film):is(:hover,:focus-visible) h2 { color: var(--accent-ink); }
.empty { padding: 24px; border: 1px dashed #615472; border-radius: 16px; }
@media(max-width: 1050px) {
  .programme { --columns: 4; }
  .screenings li { --stub: 172px; }
  .action { padding: 12px 16px; }
  .action svg { display: none; }
}
@media(max-width: 850px) {
  .programme { --columns: 3; }
  .calendar { gap: 4px; }
  .calendar > button { margin: 0; width: 32px; height: 32px; }
  .days strong { font-size: 15px; }
  .days { gap: 2px; }
}
@media(max-width: 720px) {
  .screenings li { grid-template-columns: minmax(0,1fr); --stub: 69px; }
  .screening-film { grid-template-columns: 35% minmax(0,1fr); gap: 6px 12px; align-items: start; padding: 14px; }
  .screening-art { grid-row: 1 / 3; aspect-ratio: auto; height: 100%; min-height: 100px; }
  .screening-art img { position: absolute; }
  .screening-time { display: flex; align-items: baseline; gap: 10px; }
  .screening-info { padding: 0; }
  .screening-info p, .screening-info small { font-size: 12px; }
  .stub { border: none; border-top: 1px dashed #bda3ff55; padding: 12px 16px; height: var(--stub); }
  .action { width: 100%; justify-content: center; }
  .action svg { display: block; }
  .screenings li::before, .screenings li::after { top: auto; bottom: calc(var(--stub) - 4px); }
  .screenings li::before { left: -4px; transform: rotate(-90deg); }
  .screenings li::after { right: -4px; transform: rotate(90deg); }
  .filters { gap: 12px; margin-bottom: 22px; }
  .filters .cinema, .filters label { flex: 1 1 40%; }
  .filters .search { flex-basis: 100%; }
  .filters select { font-size: 14px; padding-inline: 8px; }
}
@media(max-width: 580px) {
  .programme { --columns: 2; }
  .film-grid { gap: 24px 12px; }
  .film-copy h2 { font-size: 17px; }
  .calendar { margin-bottom: 15px; padding: 6px 3px; border-radius: 16px; }
  .calendar > button { width: 25px; height: 40px; border: 0; }
  .days button { border-radius: 9px; gap: 2px; padding-block: 7px; }
  .days small { font-size: 10px; letter-spacing: 0; }
  .days strong { display: grid; font-size: 16px; }
  .days strong span { font-size: 10px; font-weight: 600; }
}
</style>
