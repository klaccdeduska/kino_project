<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import FavoriteButton from '../components/FavoriteButton.vue'
import { getCinemas, getMovies, getProgramme, type CatalogMovie, type CinemaLocation, type Session } from '../api'
import { translateGenres } from '../data/genreTranslations'
import { movieBackdrop } from '../data/moviePresentation'
import { formatCinemaLocation, getCinemaDate, isUpcomingSession } from '../utils/session'

const props = defineProps<{ schedule?: boolean }>()
const { t, locale } = useI18n()
const movies = ref<CatalogMovie[]>([])
const cinemas = ref<CinemaLocation[]>([])
const sessions = ref<Session[]>([])
const now = ref(new Date())
let clock: ReturnType<typeof setInterval> | undefined

function updateClock() {
  now.value = new Date()
}
const cinema = ref('')
const genre = ref('')
const search = ref('')
const loading = ref(true)
const failed = ref(false)
const programmeLoading = ref(false)
const programmeFailed = ref(false)
const visibleCount = ref(24)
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
    ...(weekday ? { weekday: 'short' } as const : { day: 'numeric', month: 'short' } as const),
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
watch([genre, search], () => { visibleCount.value = 24 })

onMounted(async () => {
  try {
    if (props.schedule) {
      updateClock()
      clock = setInterval(updateClock, 1000)
      document.addEventListener('visibilitychange', updateClock)
      const [catalogue, locations] = await Promise.all([getMovies(), getCinemas()])
      movies.value = catalogue
      cinemas.value = locations
    } else {
      movies.value = await getMovies()
    }
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
})

onUnmounted(() => {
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
  <main class="programme">
    <h1>{{ t(schedule ? 'nav.showtimes' : 'nav.movies') }}</h1>

    <div v-if="schedule" class="calendar">
      <button type="button" :disabled="week === 0" :aria-label="t('showtimes.previousWeek')" @click="changeWeek(-1)">&#8249;</button>
      <div class="days" role="group" :aria-label="t('showtimes.dates')">
        <button v-for="date in dates" :key="date" type="button" :aria-pressed="selectedDate === date" @click="selectedDate = date">
          <strong>{{ dayLabel(date, true) }}</strong>
          <small>{{ dayLabel(date, false) }}</small>
        </button>
      </div>
      <button type="button" :disabled="week === 6" :aria-label="t('showtimes.nextWeek')" @click="changeWeek(1)">&#8250;</button>
    </div>

    <div class="filters">
      <label v-if="schedule">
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
        <input id="programme-search" v-model="search" type="search" :placeholder="t('catalog.searchPlaceholder')" />
      </label>
    </div>

    <p v-if="failed || programmeFailed" role="alert">{{ t(schedule ? 'showtimes.error' : 'programme.catalogueError') }}</p>
    <p v-else-if="loading || programmeLoading" role="status">{{ t(schedule ? 'showtimes.loading' : 'programme.loadingMovies') }}</p>
    <template v-else-if="schedule">
      <p v-if="!screenings.length" class="empty">{{ t('programme.noScreenings') }}</p>
      <ul v-else class="screenings">
        <li v-for="{ movie, session, artwork, position } in screenings" :key="session.id">
          <RouterLink class="screening-film" :to="{ name: 'movie', params: { movieId: movie.id } }"
            :aria-label="movie.title">
            <div v-if="artwork" class="screening-art">
              <img :src="artwork"
                :style="{ objectPosition: position }"
                alt="" loading="lazy" decoding="async" />
            </div>
            <div class="screening-info">
              <time :datetime="session.date + 'T' + session.time">{{ session.time }}</time>
              <h2>{{ movie.title }}</h2>
              <p>{{ formatCinemaLocation(session) }}</p>
              <small>{{ t('screeningFormat', { format: session.format }) }} · {{ t('showtimes.language', { value: session.language }) }}</small>
            </div>
          </RouterLink>
          <RouterLink class="action" :to="{ name: 'booking', params: { movieId: movie.id }, query: { sessionId: session.id } }">{{ t('showtimes.chooseSeats') }}</RouterLink>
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
              <img v-if="movieBackdrop(movie) || movie.poster" :src="movieBackdrop(movie)?.src ?? movie.poster ?? undefined" alt="" loading="lazy" />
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
      <button v-if="visibleCount < matched.length" class="more" type="button" @click="visibleCount += 24">{{ t('programme.more') }}</button>
    </template>
  </main>
</template>

<style scoped>
.programme { max-width: 1200px; margin: auto; padding: 28px clamp(16px, 4vw, 36px) 56px; }
h1 { margin: 0 0 24px; font-size: clamp(30px, 5vw, 48px); }
.calendar, .filters { border: 1px solid #44364f; border-radius: 14px; background: #19141f; }
.calendar { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: stretch; overflow: hidden; margin-bottom: 12px; }
.days { display: grid; grid-template-columns: repeat(7, minmax(62px, 1fr)); overflow-x: auto; }
button, select, input { font: inherit; color: inherit; background: #211a29; border: 1px solid #615472; border-radius: 8px; padding: 8px 12px; }
button { cursor: pointer; }
.calendar button { min-width: 38px; border: 0; border-radius: 0; }
.days button { display: grid; place-content: center; gap: 5px; background: transparent; padding: 12px 4px; white-space: nowrap; }
.calendar button:hover:not(:disabled) { background: #342640; }
.calendar button[aria-pressed='true'], .action { background: #c4b5fd; color: #20152f; }
.calendar button[aria-pressed='true']:hover { background: #ded5ff; }
button:disabled { opacity: .4; cursor: default; }
.filters { display: flex; flex-wrap: wrap; gap: 12px; padding: 14px; margin-bottom: 22px; }
.filters label { display: grid; min-width: 0; gap: 6px; font-size: 14px; color: #d7ccdf; }
.filters select, .filters input { width: 100%; }
.search { flex: 1 1 180px; }
a { color: inherit; }
:focus-visible { outline: 2px solid #c4b5fd; outline-offset: -3px; }
.film-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
.film-item { position: relative; }
.film { display: block; height: 100%; }
.film { overflow: hidden; border: 1px solid #44364f; border-radius: 14px; background: #19141f; text-decoration: none; }
.film:hover { border-color: #b6a0ff; }
.film-art { position: relative; aspect-ratio: 16 / 9; background: #2a2035; }
img { width: 100%; height: 100%; object-fit: cover; display: block; }
.rating { position: absolute; right: 8px; bottom: 8px; background: #0d0a11df; border-radius: 5px; padding: 4px 7px; }
.film-copy { padding: 14px; }
h2 { font-size: 17px; margin: 0; overflow-wrap: anywhere; }
p { margin: 6px 0; }
.film-copy p, small { color: #c4b9ce; }
[aria-pressed='true'] small { color: inherit; }
.more { display: block; margin: 20px auto 0; }
.screenings { list-style: none; padding: 0; display: grid; gap: 10px; }
.screenings li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 16px; border-radius: 12px; background: #19141f; border: 1px solid #44364f; padding: 10px; }
.screening-film { display: grid; grid-template-columns: clamp(180px, 20vw, 240px) minmax(0, 1fr); align-items: center; gap: 16px; border-radius: 8px; text-decoration: none; }
.screening-art { overflow: hidden; border-radius: 8px; }
.screenings img { aspect-ratio: 16 / 9; height: auto; border-radius: 8px; }
.screening-art img {
  transform: scale(var(--artwork-scale, 1.035));
  transition: transform 320ms ease-out;
}
.screening-film:focus-visible, .screening-film:hover {
  --artwork-scale: 1.105;
}
.screening-film:focus-visible h2, .screening-film:hover h2 { text-decoration: underline; }
.screening-info { grid-column: 2; }
time { display: block; font-size: 23px; font-weight: 700; margin-bottom: 4px; }
.action { border-radius: 8px; padding: 10px 14px; text-align: center; text-decoration: none; font-weight: 700; }
.empty { padding: 18px; border: 1px dashed #615472; border-radius: 12px; }
@media (max-width: 900px) { .film-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 650px) {
  .film-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .screenings li { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .screening-film { grid-template-columns: minmax(80px, 28%) minmax(0, 1fr); gap: 10px; }
  .action { justify-self: start; margin-inline-start: calc(max(80px, 28%) + 10px); }
}
@media (prefers-reduced-motion: reduce) {
  .screening-art img { transform: none; transition: none; }
}
</style>
