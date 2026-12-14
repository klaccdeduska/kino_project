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
import { translateGenres } from '../data/genreTranslations'
import FavoriteButton from '../components/FavoriteButton.vue'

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
    if (!film && !preview) return []
    return [
      {
        key,
        title: film?.title ?? preview!.title,
        image: film
          ? (movieBackdrop(film)?.src ?? film.poster)
          : upcomingArtwork(key),
        genre: film?.genre ?? preview!.genres,
        path: film ? '/movies/' + key : '/upcoming/' + key,
      },
    ]
  }),
)
</script>

<template>
  <main>
    <h1>{{ t('favorites.title') }}</h1>
    <p v-if="authLoading || loadingFavorites || loading" role="status">
      {{ t('favorites.loading') }}
    </p>
    <template v-else>
      <p v-if="!currentUser">{{ t('favorites.guest') }}</p>
      <button v-if="failed" @click="load">{{ t('favorites.retry') }}</button>
      <p v-else-if="!cards.length && !favoritesError">
        {{ t('favorites.empty') }}
        <RouterLink to="/movies">{{ t('nav.movies') }} →</RouterLink>
      </p>
      <div class="grid">
        <article v-for="card in cards" :key="card.key">
          <RouterLink :to="card.path">
            <img v-if="card.image" :src="card.image" alt="" loading="lazy" />
            <h2>{{ card.title }}</h2>
            <p>{{ translateGenres(card.genre) }}</p>
          </RouterLink>
          <FavoriteButton :movie-key="card.key" :title="card.title" overlay />
        </article>
      </div>
    </template>
  </main>
</template>

<style scoped>
main {
  max-width: 1200px;
  margin: auto;
  padding: 24px clamp(12px, 3vw, 24px) 56px;
}
h1 {
  margin: 0 0 22px;
  font-size: clamp(30px, 5vw, 48px);
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
  gap: 16px;
}
article {
  position: relative;
  border: 1px solid #443751;
  background: #1b1622;
  border-radius: 14px;
  overflow: hidden;
}
article:hover,
article:focus-within {
  border-color: #b6a0ff;
}
article a {
  display: block;
  height: 100%;
  color: inherit;
  text-decoration: none;
}
img {
  display: block;
  width: 100%;
  aspect-ratio: 16/9;
  object-fit: cover;
}
h2 {
  font-size: 18px;
  margin: 16px 14px 8px;
}
h2:first-child {
  padding-right: 50px;
}
article p {
  margin: 0 14px 16px;
  font-size: 14px;
}
p {
  color: #cec3da;
}
p a {
  color: #c4b5fd;
}
</style>
