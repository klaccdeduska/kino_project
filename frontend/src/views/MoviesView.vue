<script setup lang="ts">
import { computed, onActivated, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, RouterLink, useRoute } from 'vue-router'
import { catalogueRevision, type CatalogMovie as Movie } from '../api'
import { movieList } from '../stores/catalogue'
import { movieBackdrop, movieTeaser } from '../data/moviePresentation'
import CinemaDirectory from '../components/CinemaDirectory.vue'
import UpcomingMovies from '../components/UpcomingMovies.vue'
import FavoriteButton from '../components/FavoriteButton.vue'
import GiftCards from '../components/GiftCards.vue'
import ProgrammePreview from '../components/ProgrammePreview.vue'
import { useI18n } from 'vue-i18n'
import { translateGenre, translateGenres } from '../data/genreTranslations'

const { t } = useI18n()

let loadedRevision = catalogueRevision
onMounted(() => {
  void loadMovies()
})

function getMovieBackdrop(movie: Movie) {
  return movieBackdrop(movie)?.src ?? movie.poster
}

function getMovieBackdropPosition(movie: Movie) {
  return movieBackdrop(movie)?.position ?? 'center center'
}

const movies = ref<Movie[]>([])
// IMDb Top 250 snapshot, 2026-12-06: https://movies.rankhistory.fyi/250/history/2026/12/6
// Keep the highest-rated films in our catalogue, skipping sequels.
const topMovieIds = [1028, 1032, 5, 1029, 1033, 1035]

const topMovies = computed(() => {
  const moviesById = new Map(movies.value.map((movie) => [movie.id, movie]))

  return topMovieIds
    .map((id) => moviesById.get(id))
    .filter((movie): movie is Movie => movie !== undefined)
})
const search = ref('')
const selectedGenres = ref<string[]>([])
const genresOpen = ref(false)
const catalogMode = ref<'all' | 'now'>('all')
const route = useRoute()
watch(
  () => route.query.showing,
  (showing) => {
    if (showing === 'now' || showing === 'all') catalogMode.value = showing
  },
  { immediate: true },
)
const nowShowingCount = computed(
  () => movies.value.filter((movie) => movie.hasUpcomingSessions).length,
)

function toggleGenre(genre: string) {
  if (selectedGenres.value.includes(genre)) {
    selectedGenres.value = selectedGenres.value.filter((item) => item !== genre)
  } else {
    selectedGenres.value.push(genre)
  }
}
const loading = ref(true)
const error = ref('')
const moviesTrack = ref<HTMLDivElement | null>(null)
const topMoviesTrack = ref<HTMLDivElement | null>(null)
let catalogScrollLeft = 0
let topMoviesScrollLeft = 0

onBeforeRouteLeave(() => {
  catalogScrollLeft = moviesTrack.value?.scrollLeft ?? 0
  topMoviesScrollLeft = topMoviesTrack.value?.scrollLeft ?? 0
})

onActivated(() => {
  if (loadedRevision !== catalogueRevision) void loadMovies()
  moviesTrack.value?.scrollTo({ left: catalogScrollLeft, behavior: 'instant' })
  topMoviesTrack.value?.scrollTo({ left: topMoviesScrollLeft, behavior: 'instant' })
})

function scrollTopMovies(direction: number) {
  const track = topMoviesTrack.value
  const card = track?.querySelector<HTMLElement>('.top-movie-card')
  if (!track || !card) return
  const gap = parseFloat(getComputedStyle(track).columnGap) || 0
  track.scrollBy({
    left: direction * (card.getBoundingClientRect().width + gap),
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'instant'
      : 'smooth',
  })
}
const featuredMovies = ref<Movie[]>([])
const featuredIndex = ref(0)
const featuredDirection = ref(1)
const featuredMoving = ref(false)
const featuredMovie = computed(() => featuredMovies.value[featuredIndex.value])

function selectFeaturedMovies() {
  // Pick once after loading; searching and clicking arrows do not reshuffle.
  const pool = movies.value.filter((movie) => movie.hasUpcomingSessions)
  const selection: Movie[] = []

  while (pool.length > 0 && selection.length < 4) {
    const randomIndex = Math.floor(Math.random() * pool.length)
    const [movie] = pool.splice(randomIndex, 1)
    if (movie) selection.push(movie)
  }

  featuredMovies.value = selection
  featuredIndex.value = 0
}

function changeFeatured(direction: number) {
  const count = featuredMovies.value.length
  if (count < 2 || featuredMoving.value) return
  featuredDirection.value = direction
  featuredMoving.value = true
  featuredIndex.value = (featuredIndex.value + direction + count) % count
}

function goToFeatured(index: number) {
  if (index === featuredIndex.value || featuredMoving.value) return
  featuredDirection.value = index > featuredIndex.value ? 1 : -1
  featuredMoving.value = true
  featuredIndex.value = index
}

function getGenres(genre: string) {
  return genre
    .split(/[\/,]/)
    .map((item) => item.trim())
    .filter(Boolean)
}

const genres = computed(() => {
  const allGenres = movies.value.flatMap((movie) => getGenres(movie.genre))

  return [...new Set(allGenres)].sort()
})

const filteredMovies = computed(() => {
  const query = search.value.trim().toLowerCase()

  return movies.value.filter((movie) => {
    const matchesSearch =
      movie.title.toLowerCase().includes(query) ||
      movie.genre.toLowerCase().includes(query) ||
      translateGenres(movie.genre).toLowerCase().includes(query) ||
      movie.description.toLowerCase().includes(query) ||
      movie.director.toLowerCase().includes(query) ||
      movie.duration.toString().includes(query)

    const matchesCategory =
      selectedGenres.value.length === 0 ||
      getGenres(movie.genre).some((genre) =>
        selectedGenres.value.includes(genre),
      )

    const matchesSchedule =
      catalogMode.value === 'all' || movie.hasUpcomingSessions
    return matchesSearch && matchesCategory && matchesSchedule
  })
})

const moviePages = computed(() => {
  const pages: Movie[][] = []

  for (let i = 0; i < filteredMovies.value.length; i += 4) {
    pages.push(filteredMovies.value.slice(i, i + 4))
  }

  return pages
})

function scrollMovies(direction: number) {
  const track = moviesTrack.value
  if (!track || moviePages.value.length === 0) return

  const pageWidth = track.clientWidth
  if (pageWidth === 0) return

  const currentPage = Math.round(track.scrollLeft / pageWidth)
  const lastPage = moviePages.value.length - 1
  const nextPage = Math.max(0, Math.min(currentPage + direction, lastPage))

  track.scrollTo({
    left: nextPage * pageWidth,
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'instant'
      : 'smooth',
  })
}

async function loadMovies() {
  const revision = catalogueRevision
  loading.value = true
  error.value = ''

  try {
    movies.value = await movieList.refresh()
    loadedRevision = revision
    selectFeaturedMovies()
  } catch (err) {
    error.value = 'Could not load movies from the server.'
    console.error(err)
  } finally {
    loading.value = false
  }
}

</script>

<template>
  <main id="featured" class="cinema-surface">
    <h1 class="visually-hidden">BUBLIKI Cinema</h1>
    <section v-if="featuredMovie" class="featured-movie" :aria-label="t('featured.title')"
      :aria-roledescription="t('featured.carousel')" :style="{ '--slide-direction': featuredDirection }">
      <Transition name="featured-motion" @after-enter="featuredMoving = false"
        @enter-cancelled="featuredMoving = false">
        <div :key="featuredMovie.id" class="featured-slide" role="group" :aria-roledescription="t('featured.slide')"
          :aria-label="t('featured.position', {
            current: featuredIndex + 1,
            total: featuredMovies.length,
          })">
          <img v-if="getMovieBackdrop(featuredMovie)" class="featured-background"
            :src="getMovieBackdrop(featuredMovie) ?? undefined"
            :style="{ objectPosition: getMovieBackdropPosition(featuredMovie) }" alt="" fetchpriority="high" />
          <div class="featured-copy">
            <span class="featured-label">{{ t('featured.label') }}</span>
            <h2 id="featured-title" :class="{ long: featuredMovie.title.length > 26 }">{{ featuredMovie.title }}</h2>
            <p class="featured-meta">
              <span class="rating">{{ featuredMovie.ageRating }}</span>
              <span>{{ featuredMovie.releaseYear }}</span>
              <span class="runtime">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" /><path d="M12 6v6l4 2"/>
                </svg>
                {{ t('featured.duration', { count: featuredMovie.duration }) }}
              </span>
              <span class="genre">{{ translateGenres(featuredMovie.genre) }}</span>
            </p>
            <p class="featured-description">{{ movieTeaser(featuredMovie) }}</p>
            <div class="featured-actions">
              <RouterLink class="featured-action" :to="{ name: 'movie', params: { movieId: featuredMovie.id } }">
                {{ t('featured.viewMovie') }}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>
              </RouterLink>
              <FavoriteButton :movie-key="featuredMovie.id" :title="featuredMovie.title" />
            </div>
          </div>
        </div>
      </Transition>

      <div v-if="featuredMovies.length > 1" class="featured-controls">
        <button type="button" class="featured-arrow featured-arrow--previous" :aria-label="t('featured.previous')"
          @click="changeFeatured(-1)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="m15 6-6 6 6 6" />
          </svg>
        </button>
        <div class="featured-dots" role="group" :aria-label="t('featured.choose')">
          <button v-for="(movie, index) in featuredMovies" :key="movie.id" type="button" class="featured-dot"
            :aria-label="t('featured.show', { title: movie.title })" :aria-pressed="featuredIndex === index"
            @click="goToFeatured(index)">
            <img v-if="getMovieBackdrop(movie)" :src="getMovieBackdrop(movie) ?? undefined" alt="" :style="{ objectPosition: getMovieBackdropPosition(movie) }" />
            <span v-else>{{ index + 1 }}</span>
          </button>
        </div>
        <button type="button" class="featured-arrow featured-arrow--next" :aria-label="t('featured.next')"
          @click="changeFeatured(1)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="m9 6 6 6-6 6" />
          </svg>
        </button>
      </div>
      <p class="featured-status visually-hidden" role="status">
        {{ featuredIndex + 1 }} / {{ featuredMovies.length }} —
        {{ featuredMovie.title }}
      </p>
    </section>
    <section v-if="topMovies.length > 0" class="top-movies" aria-labelledby="top-movies-title">
      <div class="top-movies-heading">
        <h2 id="top-movies-title" class="reel-heading">{{ t('catalog.topMovies') }}</h2>
        <div class="top-movies-controls" role="group" aria-label="Browse top movies">
          <button type="button" aria-label="Previous top movie" aria-controls="top-movies-track"
            @click="scrollTopMovies(-1)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="m15 6-6 6 6 6" />
            </svg>
          </button>
          <button type="button" aria-label="Next top movie" aria-controls="top-movies-track"
            @click="scrollTopMovies(1)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="m9 6 6 6-6 6" />
            </svg>
          </button>
        </div>
      </div>

      <div id="top-movies-track" ref="topMoviesTrack" class="top-movies-track" tabindex="0" role="region"
        aria-label="Top movies">
        <article v-for="(movie, rank) in topMovies" :key="movie.id" class="top-movie-card">
          <FavoriteButton :movie-key="movie.id" :title="movie.title" overlay />
          <div class="top-movie-image">
            <img v-if="getMovieBackdrop(movie)" :src="getMovieBackdrop(movie) ?? undefined"
              :style="{ objectPosition: getMovieBackdropPosition(movie) }" :alt="movie.title + ' scene'"
              loading="lazy" />
            <span v-else class="top-movie-placeholder">No poster</span>
          </div>
          <span aria-hidden="true" class="top-rank">0{{ rank + 1 }}</span>

          <div class="top-movie-info">
            <h3>
              <RouterLink class="top-movie-title" :to="{ name: 'movie', params: { movieId: movie.id } }">
                {{ movie.title }}
              </RouterLink>
            </h3>

            <p class="top-movie-director">{{ movie.director }}</p>
            <p>{{ translateGenres(movie.genre) }} ·
              {{ t('featured.duration', { count: movie.duration }) }}<span class="top-movie-rating">{{ movie.ageRating }}</span></p>
          </div>
        </article>
      </div>
    </section>
    <ProgrammePreview :movies="movies" />

    <section class="catalog-heading" aria-labelledby="movies">
      <h2 class="reel-heading" id="movies" tabindex="-1">{{ t('catalog.title') }}</h2>
      <div class="catalog-heading-actions">
        <div class="catalog-switch" role="group" :aria-label="t('catalog.availability')">
          <button type="button" :aria-pressed="catalogMode === 'all'" @click="catalogMode = 'all'">
            {{ t('catalog.allMovies') }}
            <span>{{ movies.length }}</span>
          </button>

          <button type="button" :aria-pressed="catalogMode === 'now'" @click="catalogMode = 'now'">
            <i class="now-dot" aria-hidden="true"></i>
            {{ t('catalog.nowShowing') }}
            <span>{{ nowShowingCount }}</span>
          </button>
        </div>
        <RouterLink class="catalog-link" :to="{ name: 'movie-catalogue' }" :aria-label="t('catalog.showAllMovies')">
          {{ t('catalog.showAll') }} <span aria-hidden="true">→</span>
        </RouterLink>
      </div>
    </section>

    <div class="catalog-filters">
      <div class="movie-search">
        <svg class="search-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5" stroke-linecap="round"/></svg>
        <label class="visually-hidden" for="movie-search">{{ t('catalog.search') }}</label>
        <input id="movie-search" v-model="search" type="search" :placeholder="t('catalog.searchPlaceholder')" />
      </div>
      <template v-if="!loading && !error && genres.length">
        <button type="button" class="genre-toggle" :aria-expanded="genresOpen" aria-controls="catalog-genres"
          @click="genresOpen = !genresOpen">
          {{ t('catalog.genres') }}
          <span v-if="selectedGenres.length" class="genre-count">{{ selectedGenres.length }}</span>
        </button>
        <div v-show="genresOpen" id="catalog-genres" class="genre-filters" role="group"
          :aria-label="t('catalog.filterGenres')">
          <button type="button" class="genre-button" :aria-pressed="selectedGenres.length === 0"
            @click="selectedGenres = []">
            {{ t('catalog.allGenres') }}
          </button>

          <button v-for="genre in genres" :key="genre" type="button" class="genre-button"
            :aria-pressed="selectedGenres.includes(genre)" @click="toggleGenre(genre)">
            {{ translateGenre(genre) }}
          </button>
        </div>
      </template>
    </div>

    <p v-if="loading" role="status">Loading movies...</p>

    <p v-else-if="error" role="alert">
      {{ error }}
    </p>

    <p v-else-if="filteredMovies.length === 0" class="catalog-empty" role="status">
      {{
        catalogMode === 'now'
          ? 'No upcoming screenings match your selection. Try other genres, clear the search, or choose All movies.'
          : 'No movies match your selection. Try other genres or clear the search.'
      }}
    </p>

    <div v-else class="movies-carousel">
      <button class="carousel-arrow" type="button" aria-label="Previous movies" aria-controls="movies-track"
        :disabled="moviePages.length <= 1" @click="scrollMovies(-1)">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
          stroke-linecap="round" stroke-linejoin="round">
          <path d="m15 6-6 6 6 6" />
        </svg>
      </button>

      <div id="movies-track" :key="JSON.stringify([search, selectedGenres, catalogMode])" ref="moviesTrack"
        class="movies-grid" tabindex="0" role="region" aria-label="Movie catalogue">
        <div v-for="(page, pageIndex) in moviePages" :key="pageIndex" class="movies-page">
          <article v-for="movie in page" :key="movie.id" class="movie-card">
            <FavoriteButton :movie-key="movie.id" :title="movie.title" overlay />
            <img v-if="movie.poster" :src="movie.poster" :alt="movie.title + ' poster'" class="movie-poster" loading="lazy" decoding="async" />

            <div v-else class="movie-poster poster-placeholder">No poster</div>

            <h3>
              <RouterLink class="movie-card-link" :to="{ name: 'movie', params: { movieId: movie.id } }">
                {{ movie.title }}
              </RouterLink>
            </h3>
            <p class="movie-director">{{ movie.director }}</p>
            <p>{{ translateGenres(movie.genre) }} · {{ t('featured.duration', { count: movie.duration }) }}</p>
            <p>{{ movie.releaseYear }} · {{ movie.ageRating }}</p>

          </article>
        </div>
      </div>

      <button class="carousel-arrow" type="button" aria-label="Next movies" aria-controls="movies-track"
        :disabled="moviePages.length <= 1" @click="scrollMovies(1)">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
          stroke-linecap="round" stroke-linejoin="round">
          <path d="m9 6 6 6-6 6" />
        </svg>
      </button>
    </div>
    <UpcomingMovies />
    <GiftCards />
    <CinemaDirectory />
  </main>
</template>

<style scoped>
main {
  --edge: max(var(--gutter), (100% - 1152px) / 2);
  max-width: none;
  padding-inline: 0;
}
main > :not(.featured-movie) {
  width: min(1152px, 100% - var(--gutter) * 2);
  margin-inline: auto;
}
button, input { font: inherit; color: inherit; }
button { cursor: pointer; }
button:disabled { opacity: .4; cursor: default; }
a { color: inherit; text-decoration: none; }
p, h3 { margin: 0; }
.featured-movie {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  height: clamp(525px, 41vw, 660px);
  background: #0d0d0f;
}
.featured-slide, .featured-background, .featured-slide::before {
  position: absolute;
  inset: 0;
}
.featured-slide {
  display: flex;
  align-items: center;
  padding-inline: var(--edge);
  isolation: isolate;
  background: #17141e;
}
.featured-background {
  width: 84%;
  left: auto;
  height: 100%;
  object-fit: cover;
  z-index: -2;
}
.featured-slide::before {
  content: '';
  z-index: -1;
  background:
    linear-gradient(to top, #0d0d0f 2px, #0d0d0f50 23%, transparent 58%),
    linear-gradient(90deg, #100e17 16%, #100e17dc 28%, #100e1744 62%, #100e1708 84%, #100e1740);
}
.featured-copy { width: min(62%, 690px); padding-block: 20px; }
.featured-label {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: #d3bfff;
  text-transform: uppercase;
  letter-spacing: .19em;
  font-size: 12px;
  font-weight: 800;
}
.featured-label::before { height: 14px; width: 14px; }
#featured-title {
  font-size: clamp(46px, 5.3vw, 78px);
  line-height: 1.03;
  letter-spacing: -.055em;
  margin: 18px 0;
  text-shadow: 0 2px 28px #0006;
}
#featured-title.long { font-size: clamp(36px, 4vw, 58px); }
.featured-meta, .featured-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 14px; }
.featured-meta { font-size: 14px; color: #f0edf8; font-weight: 650; }
.featured-meta span { display: inline-flex; gap: 6px; align-items: center; }
.featured-meta .rating { padding: 2px 7px; border: 1px solid #ffffff73; border-radius: 6px; font-size: 13px; }
.runtime svg { width: 16px; height: 16px; color: #d1bcff; }
.featured-meta .genre::before { content: ''; width: 4px; height: 4px; background: var(--accent-ink); border-radius: 50%; margin-right: 6px; }
.featured-description {
  max-width: 485px;
  font-size: 16px;
  color: #e0dfe7;
  line-height: 1.65;
  margin: 20px 0 28px;
  text-shadow: 0 1px 5px #000a;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.featured-action {
  display: inline-flex;
  align-items: center;
  gap: 18px;
  border-radius: 50px;
  background: #c6b5ff;
  color: #1b1229;
  padding: 0 24px;
  min-height: 50px;
  font-weight: 800;
  box-shadow: 0 6px 32px #ab82ff22;
  transition: background .2s, transform .2s;
}
.featured-action:hover { background: #e0d5ff; transform: translateY(-2px); }
.featured-action svg { width: 20px; height: 20px; }
.featured-actions .heart { width: 50px; height: 50px; }
.featured-controls {
  position: absolute;
  bottom: 36px;
  right: var(--edge);
  display: flex;
  align-items: center;
  gap: 14px;
}
.featured-dots { display: flex; gap: 8px; }
.featured-dot {
  padding: 0;
  width: clamp(56px, 6vw, 82px);
  aspect-ratio: 1.55;
  background: #211a2d;
  border-radius: 10px;
  border: 1px solid #ffffff45;
  overflow: hidden;
  transition: transform .25s, opacity .25s;
  opacity: .72;
}
.featured-dot img { width: 100%; height: 100%; object-fit: cover; display: block; }
.featured-dot:hover, .featured-dot[aria-pressed=true] { opacity: 1; transform: translateY(-3px); }
.featured-dot[aria-pressed=true] { outline: 2px solid #c8afff; outline-offset: 2px; border-color: #120f19; }
.featured-arrow, .top-movies-controls button, .carousel-arrow {
  width: 42px;
  height: 42px;
  border: 1px solid #ffffff36;
  background: #19171fbd;
  backdrop-filter: blur(12px);
  padding: 9px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  transition: background .2s, border-color .2s;
}
:is(.featured-arrow, .top-movies-controls button, .carousel-arrow):hover:enabled {
  background: #403354;
  border-color: var(--accent-ink);
}
.featured-arrow svg, .top-movies-controls svg, .carousel-arrow svg { width: 22px; height: 22px; }
.featured-motion-enter-active, .featured-motion-leave-active { transition: transform .62s cubic-bezier(.22, 1, .36, 1); }
.featured-motion-leave-active { pointer-events: none; }
.featured-motion-enter-from { transform: translateX(calc(var(--slide-direction) * 100%)); }
.featured-motion-leave-to { transform: translateX(calc(var(--slide-direction) * -100%)); }

.top-movies { margin-top: 26px; }
.top-movies-heading, .catalog-heading, .catalog-heading-actions, .top-movies-controls, .catalog-filters {
  display: flex;
  align-items: center;
  gap: 12px;
}
.top-movies-heading, .catalog-heading {
  justify-content: space-between;
  flex-wrap: wrap;
  margin-bottom: 20px;
}
.top-movies-track, .movies-grid {
  display: flex;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
}
.top-movies-track { gap: 18px; }
.top-movie-card {
  position: relative;
  flex: 0 0 calc((100% - 36px) / 3);
  scroll-snap-align: start;
  border-radius: 18px;
  overflow: hidden;
  background: var(--panel);
  display: flex;
  align-items: end;
  min-height: clamp(218px, 19vw, 268px);
  isolation: isolate;
}
.top-movie-image, .top-movie-image::after {
  position: absolute;
  inset: 0;
  z-index: -1;
}
.top-movie-image img {
  width: 100%; height: 100%;
  object-fit: cover;
  transition: transform .45s;
}
.top-movie-image::after {
  content: '';
  z-index: 0;
  background: linear-gradient(0deg,#121018 0%, #100e17c2 30%, #100e1708 76%);
}
.top-movie-card:hover img { transform: scale(1.05); }
.top-movie-info { padding: 78px 18px 18px; width: 100%; }
.top-movie-info h3 { font-size: clamp(19px, 1.6vw, 23px); }
.top-movie-info p, .movie-card p { color: #c8c4d2; font-size: 13px; margin-top: 6px; }
.top-movie-info .top-movie-director { color: #f4f1fb; font-weight: 600; }
.top-rank {
  position: absolute; top: 0; left: 18px;
  background: #cbbaff;
  color: #211731;
  font-size: 20px;
  font-weight: 800;
  letter-spacing: -.05em;
  padding: 8px 9px 14px;
  clip-path: polygon(0 0,100% 0,100% 100%,50% 85%,0 100%);
}
.top-movie-rating { font-size: 12px; margin-left: 8px; color: #dbd3ed; white-space: nowrap; }
.movie-card-link::after, .top-movie-title::after { content: ''; position: absolute; inset: 0; border-radius: 16px; }
.movie-card-link:focus-visible::after, .top-movie-title:focus-visible::after { outline: 2px solid var(--accent-ink); outline-offset: -2px; }
.movie-card:hover h3, .top-movie-card:hover h3 { color: #d6c6ff; }

.catalog-heading { margin-top: var(--section-gap); }
.catalog-heading-actions, .catalog-filters { flex-wrap: wrap; }
.catalog-switch {
  display: flex; gap: 3px; padding: 4px;
  background: #1b1821; border-radius: 30px;
}
.catalog-switch button, .genre-button, .catalog-link, .genre-toggle {
  border-radius: 30px;
  border: 1px solid transparent;
  background: none;
  font-size: 14px;
  font-weight: 700;
  padding: 10px 15px;
  display: inline-flex;
  gap: 7px;
  align-items: center;
}
.catalog-switch span, .genre-count { font-size: 12px; font-variant-numeric: tabular-nums; opacity: .8; }
.now-dot { width: 7px; height: 7px; background: #72dfbf; border-radius: 50%; }
.catalog-switch button[aria-pressed=true] .now-dot { background: #126449; }
.catalog-link { color: var(--accent-ink); padding-inline: 8px; }
.catalog-link:hover { color: white; }
.catalog-filters { margin-bottom: 24px; }
.movie-search, .genre-toggle, .genre-button { background: var(--panel); border: 1px solid var(--line); }
.movie-search {
  flex: 1;
  display: flex;
  padding-inline: 16px;
  align-items: center;
  gap: 10px;
  min-width: 0;
  border-radius: 14px;
}
.movie-search input { min-width: 0; width: 100%; height: 46px; background: transparent; border: 0; outline: 0; }
.movie-search:focus-within { border-color: var(--accent-ink); }
.genre-toggle { min-height: 48px; border-radius: 14px; }
.genre-toggle::after { content: ''; width: 7px; height: 7px; border: solid; border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); margin: 0 3px 4px 8px; }
.genre-toggle[aria-expanded=true]::after { transform: rotate(225deg); margin-block: 4px 0; }
.genre-filters { display: flex; flex-wrap: wrap; gap: 8px; flex-basis: 100%; }
.genre-button:hover, .genre-toggle:hover { border-color: var(--accent-ink); }
.genre-button[aria-pressed=true], .catalog-switch button[aria-pressed=true] { color: #1d142a; background: var(--accent-ink); }
.movies-carousel { position: relative; }
.movies-page {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  align-content: start;
  gap: 20px;
  flex: 0 0 100%;
  scroll-snap-align: start;
}
.movie-card { position: relative; }
.movie-poster {
  display: block;
  width: 100%;
  aspect-ratio: 2 / 3;
  object-fit: cover;
  border-radius: 16px;
  background: var(--panel);
  transition: filter .2s;
}
.movie-card:hover .movie-poster { filter: brightness(1.12); }
.movie-card h3 { font-size: 20px; margin: 14px 0 6px; }
.movie-card .movie-director { color: #eee9fb; }
.carousel-arrow { position: absolute; top: 36%; z-index: 2; background: #201a2aeb; }
.carousel-arrow:first-child { left: -12px; }
.carousel-arrow:last-child { right: -12px; }
@media(min-width: 1270px) {
  .carousel-arrow:first-child { left: -54px; }
  .carousel-arrow:last-child { right: -54px; }
}
main :deep(.gifts) { margin-top: var(--section-gap); }
main :deep(.directory-title) { font-size: clamp(23px, 2.45vw, 32px); }
main :deep(.cinema-card) { border-radius: 18px; border-color: var(--line); background: var(--panel); }
main :deep(.directory) { padding-block: var(--section-gap) 0; }
main :deep(.cinema-card .schedule) { border-radius: 30px; }
@media(max-width: 950px) {
  .featured-slide { padding-bottom: 64px; }
  .featured-controls { bottom: 24px; }
  .featured-copy { width: 78%; }
  .top-movie-card { flex-basis: calc(50% - 9px); }
  .movies-page { gap: 14px; }
  .movie-card h3 { font-size: 17px; }
}
@media(max-width: 700px) {
  .top-movies-heading { flex-wrap: nowrap; gap: 6px; }
  .top-movies-controls button { width: 36px; height: 36px; padding: 6px; }
  .featured-movie { height: 600px; }
  .featured-background { width: 100%; height: 50%; mask-image: linear-gradient(black 55%, transparent); }
  .featured-slide::before {
    background: linear-gradient(0deg,#0d0d0f 0%,#100e17 48%,#100e1766 65%, transparent 82%);
  }
  .featured-slide { align-items: end; padding-bottom: 86px; }
  .featured-copy { width: 100%; padding: 0; }
  #featured-title { font-size: clamp(36px, 8.5vw, 48px); margin-block: 12px; }
  #featured-title.long { font-size: clamp(27px, 6.9vw, 38px); }
  .featured-label { font-size: 10px; text-shadow: 0 1px 5px #000; color: #e9ddff; }
  .featured-meta { gap: 6px 10px; font-size: 12px; }
  .featured-meta .genre::before { display: none; }
  .featured-description { font-size: 14px; margin-block: 14px 18px; }
  .featured-controls { right: var(--gutter); left: var(--gutter); justify-content: center; gap: 8px; bottom: 12px; }
  .featured-dot { width: clamp(37px, 12vw, 64px); min-height: 36px; }
  .featured-arrow { width: 36px; height: 36px; padding: 6px; }
  .featured-action, .featured-actions .heart { min-height: 46px; height: 46px; }
  .top-movie-card { flex-basis: 86%; }
  .top-movies-controls { gap: 6px; }
  .movies-page { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 22px 12px; }
  .carousel-arrow { top: calc((100vw - var(--gutter) * 2 - 12px) * .375 - 20px); }
  .catalog-heading-actions { gap: 6px; }
  .catalog-switch button, .genre-toggle, .catalog-link { font-size: 12px; padding-inline: 9px; }
  .catalog-filters { gap: 6px; }
  .movie-search { padding-inline: 10px; gap: 6px; font-size: 14px; }
}
@media(max-width: 360px) {
  .top-movies-heading .reel-heading { font-size: 20px; gap: 8px; }
}
</style>
