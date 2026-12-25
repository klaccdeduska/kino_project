<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import MovieHero from '../components/MovieHero.vue'
import { upcomingArtwork, upcomingMovies } from '../data/upcomingMovies'
import type { Locale } from '../i18n'

const props = defineProps<{ slug: string }>()
const { t, locale } = useI18n()
const movie = computed(() => upcomingMovies.find(({ slug }) => slug === props.slug))
const trailerDialog = ref<HTMLDialogElement | null>(null)
const trailerOpen = ref(false)

function openTrailer() {
  trailerDialog.value?.showModal()
  trailerOpen.value = Boolean(trailerDialog.value?.open)
}

watch(() => props.slug, () => trailerDialog.value?.close())
</script>

<template>
  <main class="movie-page cinema-surface">
    <MovieHero v-if="movie" :movie-key="movie.slug" :title="movie.title" :artwork="upcomingArtwork(movie.slug)"
      :year="movie.year" :age-rating="movie.ageRating" :genre="movie.genres" :premiere="movie.date"
      has-trailer @trailer="openTrailer">
      <p class="movie-description">{{ movie.synopsis[locale as Locale] ?? movie.synopsis.en }}</p>
    </MovieHero>
    <dialog v-if="movie" ref="trailerDialog" class="media-dialog" aria-labelledby="trailer-title"
      @click.self="trailerDialog?.close()" @close="trailerOpen = false">
      <div class="trailer-content">
        <header>
          <h2 id="trailer-title">{{ t('upcoming.trailer') }} · {{ movie.title }}</h2>
          <form method="dialog">
            <button type="submit" class="trailer-close" :aria-label="t('upcoming.closeTrailer')" autofocus>×</button>
          </form>
        </header>
        <iframe v-if="trailerOpen" :src="`https://www.youtube-nocookie.com/embed/${movie.trailerId}?autoplay=1`"
          :title="`${t('upcoming.trailer')} · ${movie.title}`" allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
        <a :href="`https://www.youtube.com/watch?v=${movie.trailerId}`" target="_blank" rel="noopener noreferrer">
          {{ t('upcoming.watchOnYouTube') }} <span aria-hidden="true">↗</span>
        </a>
      </div>
    </dialog>
    <h1 v-if="!movie" class="movie-container">{{ t('upcoming.notFound') }}</h1>
  </main>
</template>

<style scoped>
dialog {
  width: min(980px, calc(100% - 24px));
  max-height: calc(100% - 24px);
  padding: 0;
  border: 1px solid #554965;
  border-radius: 22px;
  background: var(--panel);
  color: var(--ink);
}
.trailer-content { display: grid; gap: 16px; padding: clamp(12px, 2vw, 22px); }
.trailer-content header { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.trailer-content h2 { margin: 0; font-size: clamp(16px, 3vw, 22px); }
.trailer-close {
  width: 40px;
  height: 40px;
  font-size: 24px;
  border: 1px solid var(--line);
  border-radius: 50%;
  color: inherit;
  background: #282430;
  cursor: pointer;
}
.trailer-close:hover { background: #46325c; }
iframe { display: block; width: 100%; aspect-ratio: 16 / 9; border: 0; border-radius: 12px; background: #0d0d0f; }
.trailer-content a { justify-self: start; color: var(--accent-ink); font-weight: 700; text-underline-offset: 4px; }
</style>
