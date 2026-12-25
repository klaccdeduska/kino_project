<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import MovieHero from '../components/MovieHero.vue'
import ExcludeMovieButton from '../components/ExcludeMovieButton.vue'
import { ApiError, getMovie, type Movie } from '../api'
import MovieShowtimes from '../components/MovieShowtimes.vue'
import MovieReviews from '../components/MovieReviews.vue'
import movieBanners from '../data/movieBanners.json'
import { legacyMovieTitle, movieBackdrop, movieStills, movieSynopsis, movieTrailer } from '../data/moviePresentation'
import { useI18n } from 'vue-i18n'

const { locale, t } = useI18n()
const props = defineProps<{ movieId: string }>()
const movie = ref<Movie | null>(null)
const averageRating = ref<number | null>(null)
const ratingLabel = computed(() => averageRating.value === null ? '' : t('movieReviews.average', {
  rating: new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }).format(averageRating.value),
}))
const synopsis = computed(() => movie.value ? movieSynopsis(movie.value) : '')
const status = ref<'loading' | 'missing' | 'error' | 'ready'>('loading')
const backdrop = computed(() => movie.value ? movieBackdrop(movie.value) : undefined)
const banners: Record<string, { src: string }> = movieBanners
const banner = computed(() => {
  const film = movie.value
  if (!film) return null
  return film.backdrop || banners[legacyMovieTitle(film)]?.src || backdrop.value?.src || film.poster
})
const media = computed(() => (movie.value ? movieStills(movie.value) : undefined))
const mediaDialog = ref<HTMLDialogElement | null>(null)
const openMedia = ref<'trailer' | number | null>(null)
const trailerLoading = ref(false)
const trailerUrl = computed(() => movie.value ? movieTrailer(movie.value) : null)

const trailerEmbed = computed(() => {
  if (!trailerUrl.value) return null
  const url = new URL(trailerUrl.value)
  const id = url.hostname === 'youtu.be'
    ? url.pathname.slice(1)
    : ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com'].includes(url.hostname)
      ? url.searchParams.get('v') ?? url.pathname.match(/^\/embed\/([^/]+)$/)?.[1]
      : null
  return id && /^[\w-]{11}$/.test(id)
    ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1`
    : null
})

const currentFrame = computed(() =>
  typeof openMedia.value === 'number' ? media.value?.frames[openMedia.value] : undefined,
)
const pictureNumber = computed(() =>
  typeof openMedia.value === 'number' ? openMedia.value + 1 : 0,
)

function movePicture(direction: number) {
  const count = media.value?.frames.length ?? 0
  if (typeof openMedia.value !== 'number' || count < 2) return
  openMedia.value = (openMedia.value + direction + count) % count
}

function handleGalleryKeys(event: KeyboardEvent) {
  if (!currentFrame.value || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
  event.preventDefault()
  movePicture(event.key === 'ArrowLeft' ? -1 : 1)
}

function clickedBackdrop(event: PointerEvent) {
  const dialog = mediaDialog.value
  if (!dialog || event.target !== dialog) return false
  const rect = dialog.getBoundingClientRect()
  return event.clientX < rect.left || event.clientX >= rect.right ||
    event.clientY < rect.top || event.clientY >= rect.bottom
}

let pointerStartedOutside = false
function rememberPointer(event: PointerEvent) {
  pointerStartedOutside = clickedBackdrop(event)
}

function closeFromBackdrop(event: PointerEvent) {
  if (pointerStartedOutside && clickedBackdrop(event)) mediaDialog.value?.close()
  pointerStartedOutside = false
}

function showMedia(item: 'trailer' | number) {
  if (!mediaDialog.value) return
  trailerLoading.value = item === 'trailer' && Boolean(trailerEmbed.value)
  openMedia.value = item
  mediaDialog.value.showModal()
}

watch(
  () => props.movieId,
  async (id, _previous, onCleanup) => {
    let current = true
    onCleanup(() => { current = false })
    mediaDialog.value?.close()
    openMedia.value = null
    movie.value = null
    averageRating.value = null
    status.value = 'loading'

    if (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id)) || Number(id) < 1) {
      status.value = 'missing'
      return
    }

    try {
      const result = await getMovie(id)
      if (!current) return
      movie.value = result
      status.value = 'ready'
    } catch (error) {
      if (!current) return
      status.value = error instanceof ApiError && error.status === 404 ? 'missing' : 'error'
    }
  },
  { immediate: true },
)
</script>

<template>
  <main class="movie-page cinema-surface">
    <div v-if="!movie" class="movie-container notice">
      <p v-if="status === 'loading'" role="status">{{ t('moviePage.loading') }}</p>
      <h1 v-else-if="status === 'missing'">{{ t('upcoming.notFound') }}</h1>
      <p v-else role="alert">{{ t('moviePage.error') }}</p>
    </div>
    <template v-else>
      <MovieHero :movie-key="movie.id" :title="movie.title" :artwork="banner"
        :year="movie.releaseYear" :age-rating="movie.ageRating" :genre="movie.genre"
        :director="movie.director" :duration="movie.duration" :has-trailer="!!trailerUrl"
        @trailer="showMedia('trailer')">
        <template #rating>
          <span v-if="ratingLabel" class="movie-rating"><span aria-hidden="true">★</span> {{ ratingLabel }}</span>
        </template>
      </MovieHero>
      <div class="movie-container">
        <div class="movie-overview">
          <section aria-labelledby="about-title">
            <h2 id="about-title" class="reel-heading">{{ t('moviePage.about') }}</h2>
            <p class="movie-description">{{ synopsis }}</p>
            <ExcludeMovieButton :movie-id="movie.id" />
          </section>
          <section v-if="media?.frames.length" aria-labelledby="gallery-title">
            <h2 id="gallery-title" class="reel-heading">{{ t('moviePage.gallery') }}</h2>
            <div class="movie-frames">
              <button v-for="(frame, index) in media.frames" :key="frame.src" type="button"
                aria-haspopup="dialog" :aria-label="t('moviePage.enlarge', { number: index + 1 })" @click="showMedia(index)">
                <img :src="frame.src" alt="" loading="lazy" width="1280" height="720" />
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/></svg>
              </button>
            </div>
          </section>
        </div>
        <MovieShowtimes :movie-id="movie.id" :duration="movie.duration" />
        <dialog ref="mediaDialog" class="media-dialog" aria-labelledby="media-title" @close="openMedia = null"
          @keydown="handleGalleryKeys" @pointerdown="rememberPointer" @pointerup="closeFromBackdrop">
          <header>
            <h2 id="media-title">{{ openMedia === 'trailer' ? `${t('upcoming.trailer')} · ${movie.title}` : t('moviePage.picture', { number: pictureNumber }) }}
            </h2>
            <form method="dialog"><button type="submit" autofocus :aria-label="t('moviePage.close')">✕</button></form>
          </header>
          <template v-if="openMedia === 'trailer' && trailerUrl">
            <div v-if="trailerEmbed" class="trailer-player" :aria-busy="trailerLoading">
              <iframe :src="trailerEmbed" :title="`${t('upcoming.trailer')} · ${movie.title}`"
                referrerpolicy="strict-origin-when-cross-origin"
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen
                @load="trailerLoading = false"></iframe>
            </div>
            <p v-if="trailerLoading" class="trailer-loading" role="status">{{ t('moviePage.loadingTrailer') }}</p>
            <a class="trailer-source trailer-external" :href="trailerUrl" target="_blank" rel="noopener noreferrer">
              {{ t(trailerEmbed ? 'upcoming.watchOnYouTube' : 'moviePage.openTrailer') }} ↗
            </a>
          </template>
          <template v-else-if="currentFrame">
            <img :src="currentFrame.src" :alt="`${t('moviePage.picture', { number: pictureNumber })} · ${movie.title}`" />
            <div v-if="media" class="gallery-footer">
              <a class="trailer-source" :href="media.sourcePage" target="_blank" rel="noopener noreferrer">{{ t('moviePage.source') }}
                ↗</a>
              <div v-if="media.frames.length > 1" class="gallery-controls" role="group" :aria-label="t('moviePage.gallery')">
                <button type="button" :aria-label="t('moviePage.previous')" @click="movePicture(-1)">‹</button>
                <span aria-live="polite">{{ pictureNumber }} / {{ media.frames.length }}</span>
                <button type="button" :aria-label="t('moviePage.next')" @click="movePicture(1)">›</button>
              </div>
            </div>
          </template>
        </dialog>
        <MovieReviews :key="movie.id" :movie-id="movie.id" @rating="averageRating = $event" />
      </div>
    </template>
  </main>
</template>

<style scoped>
.notice { min-height: 65vh; padding-top: 40px; }
.movie-rating { color: #d3bfff; font-size: 14px; }
.movie-overview {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 32px clamp(32px, 5vw, 72px);
  margin-top: 32px;
}
@media(min-width: 841px) {
  .movie-overview:has(.movie-frames) { grid-template-columns: 1fr 1fr; }
}
.movie-overview :deep(.exclude-button) { border-radius: 30px; color: var(--quiet); min-height: 38px; }
.movie-overview :deep(.exclude-button:hover) { color: var(--ink); }
.movie-frames {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 20px;
  padding: 14px 0;
  background:
    repeating-linear-gradient(90deg, #50455f 0 7px, transparent 7px 15px) top / 100% 5px no-repeat,
    repeating-linear-gradient(90deg, #50455f 0 7px, transparent 7px 15px) bottom / 100% 5px no-repeat;
}
.movie-frames button {
  position: relative;
  padding: 0;
  aspect-ratio: 1.48;
  border: none;
  border-radius: 8px;
  overflow: hidden;
  color: #fff;
  background: var(--panel);
  cursor: zoom-in;
}
.movie-frames img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform .35s;
}
.movie-frames svg {
  position: absolute;
  right: 7px;
  bottom: 7px;
  width: 24px;
  padding: 4px;
  background: #100e17a8;
  border-radius: 6px;
  stroke: currentColor;
  stroke-width: 2;
  fill: none;
}
.movie-frames button:is(:hover, :focus-visible) img { transform: scale(1.075); }
.media-dialog {
  width: min(980px, calc(100% - 24px));
  max-height: calc(100% - 24px);
  padding: clamp(12px, 2vw, 22px);
  border: 1px solid #554965;
  border-radius: 22px;
  background: var(--panel);
  color: var(--ink);
}
.media-dialog header, .gallery-footer, .gallery-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.media-dialog h2 { margin: 0; font-size: clamp(16px, 3vw, 22px); }
.media-dialog button {
  width: 40px;
  height: 40px;
  border: 1px solid var(--line);
  border-radius: 50%;
  background: #282430;
  color: inherit;
  cursor: pointer;
}
.media-dialog button:hover { background: #46325c; }
.gallery-footer { flex-wrap: wrap; margin-top: 14px; font-size: 14px; }
.gallery-controls button { font-size: 24px; }
.media-dialog iframe, .media-dialog > img {
  display: block;
  margin-top: 16px;
  width: 100%;
  aspect-ratio: 16 / 9;
  border: 0;
  border-radius: 12px;
  background: #0d0d0f;
  object-fit: contain;
}
.media-dialog > img { max-height: 70dvh; }
.trailer-source { color: var(--accent-ink); text-underline-offset: 4px; font-weight: 700; }
.trailer-external { display: inline-block; margin-top: 16px; }
@media(max-width: 840px) {
  .movie-overview { margin-top: 16px; }
}
</style>
