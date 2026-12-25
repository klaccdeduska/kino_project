<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { getMovies, type CatalogMovie } from '../api'
import { currentUser, authLoading } from '../stores/auth'
import {
  favorites,
  favoritesError,
  loadingFavorites,
} from '../stores/favorites'
import { upcomingMovies, upcomingArtwork } from '../data/upcomingMovies'
import { movieBackdrop } from '../data/moviePresentation'
import LandscapeMovieCard from '../components/LandscapeMovieCard.vue'

const { t } = useI18n()
const movies = ref<CatalogMovie[]>([])
const failed = ref(false)
const loading = ref(false)
async function load() {
  loading.value = true
  failed.value = false
  try {
    movies.value = await getMovies()
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
watch(
  () => favorites.value.some((key) => /^\d+$/.test(key)),
  (needed) => {
    if (needed && !movies.value.length && !loading.value) void load()
  },
  { immediate: true },
)

const cards = computed(() =>
  favorites.value.flatMap((key) => {
    const film = movies.value.find((item) => String(item.id) === key)
    const preview = upcomingMovies.find((item) => item.slug === key)
    const movie = film ?? preview
    if (!movie) return []
    const backdrop = film && movieBackdrop(film)
    return [
      {
        key,
        title: movie.title,
        image: film ? (backdrop?.src ?? film.poster) : upcomingArtwork(key),
        position: backdrop?.position,
        ageRating: movie.ageRating,
        year: film?.releaseYear,
        duration: film?.duration,
        date: preview?.date,
        genre: 'genre' in movie ? movie.genre : movie.genres,
        path: film ? '/movies/' + key : '/upcoming/' + key,
      },
    ]
  }),
)
</script>

<template>
  <main class="cinema-surface">
    <header class="marquee">
      <h1>{{ t('favorites.title') }}</h1>
      <span v-if="cards.length" class="count">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 21 3.8 13C-2 6.7 6.3-.4 12 6.2 17.7-.4 26 6.7 20.2 13Z"/>
        </svg>
        {{ cards.length }}
      </span>
    </header>
    <p v-if="authLoading || loadingFavorites || loading" role="status">
      {{ t('favorites.loading') }}
    </p>
    <template v-else>
      <p v-if="!currentUser" class="hint">{{ t('favorites.guest') }}</p>
      <button v-if="failed" class="action" @click="load">{{ t('favorites.retry') }}</button>
      <div v-else-if="!cards.length && !favoritesError" class="empty">
        <svg width="86" height="66" viewBox="0 0 86 66" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <g transform="rotate(-12 43 33)">
            <path d="M10 12h66v14a7 7 0 0 0 0 14v14H10V40a7 7 0 0 0 0-14Z"/>
            <path stroke-dasharray="4 4" d="M59 12v42"/>
            <path fill="currentColor" d="M34 43 24 33C18 25 28 20 34 27 40 20 50 25 44 33Z"/>
          </g>
        </svg>
        <p>{{ t('favorites.empty') }}</p>
        <RouterLink class="action" to="/movies">{{ t('nav.movies') }} →</RouterLink>
      </div>
      <div v-if="cards.length" class="grid">
        <LandscapeMovieCard v-for="card in cards" :key="card.key"
          :movie-key="card.key" :to="card.path" :title="card.title"
          :image="card.image" :position="card.position" :genre="card.genre"
          :age-rating="card.ageRating" :date="card.date" :year="card.year" :duration="card.duration"
        />
      </div>
    </template>
  </main>
</template>

<style scoped>
.count {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 18px;
  border-radius: 30px;
  border: 1px solid #695482;
  color: #dacaff;
  background: #261e35;
  font-weight: 800;
}
.hint { color: var(--quiet); margin: -6px 0 28px; line-height: 1.5; }
.grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 24px 20px;
}
.empty {
  display: grid;
  justify-items: center;
  gap: 18px;
  padding: clamp(32px, 6vw, 72px) 20px;
  text-align: center;
  border-radius: 22px;
  background: radial-gradient(ellipse at 50% 0, #35284d, transparent 70%), var(--panel);
  border: 1px solid var(--line);
}
.empty svg { color: var(--accent-ink); }
.empty p { margin: 0; font-size: clamp(18px, 2vw, 22px); font-weight: 750; text-wrap: balance; }
.action {
  display: inline-block;
  color: #1d142a;
  background: var(--accent-ink);
  padding: 12px 24px;
  border: none;
  border-radius: 30px;
  font-size: 16px;
  font-weight: 800;
  cursor: pointer;
  text-decoration: none;
}
.action:hover { background: #ded4ff; }
@media (max-width: 700px) {
  .grid { grid-template-columns: minmax(0, 1fr); gap: 14px; }
}
</style>
