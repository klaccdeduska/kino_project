<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import FavoriteButton from '../components/FavoriteButton.vue'
import { upcomingArtwork, upcomingMovies } from '../data/upcomingMovies'
import { translateGenres } from '../data/genreTranslations'
import type { Locale } from '../i18n'
import { formatSessionDate } from '../utils/session'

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
  <main>
    <article v-if="movie">
      <div class="film-art">
        <FavoriteButton :movie-key="movie.slug" :title="movie.title" overlay />
        <img :src="upcomingArtwork(movie.slug)" alt="" />
        <span class="age-rating">{{ movie.ageRating }}</span>
      </div>
      <div class="copy">
        <time :datetime="movie.date">{{ t('upcoming.from', { date: formatSessionDate(movie.date) }) }}</time>
        <h1>{{ movie.title }}</h1>
        <p class="metadata">{{ movie.year }} · {{ translateGenres(movie.genres) }}</p>
        <p class="synopsis">{{ movie.synopsis[locale as Locale] ?? movie.synopsis.en }}</p>
        <button type="button" class="trailer-button" aria-haspopup="dialog" @click="openTrailer">
          <span aria-hidden="true">▶</span> {{ t('upcoming.watchTrailer') }}
        </button>
      </div>
    </article>
    <dialog v-if="movie" ref="trailerDialog" aria-labelledby="trailer-title"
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
    <h1 v-if="!movie">{{ t('upcoming.notFound') }}</h1>
  </main>
</template>

<style scoped>
main { max-width: 1200px; margin: auto; padding: 24px clamp(12px, 3vw, 24px) 56px; }
article { overflow: hidden; border: 1px solid #443751; border-radius: 16px; background: #19141f; }
.film-art { position: relative; display: grid; aspect-ratio: 16 / 9; }
.film-art img { display: block; width: 100%; height: 100%; min-height: 0; object-fit: cover; }
.age-rating {
  position: absolute;
  inset-inline-end: 12px;
  inset-block-end: 12px;
  padding: 4px 8px;
  border: 1px solid #ffffff70;
  border-radius: 5px;
  background: #100d16e6;
  color: #fff;
}
.copy { padding: clamp(16px, 4vw, 36px); }
time { display: inline-block; padding: 6px 10px; border-radius: 6px; background: #30243f; color: #e2d7ff; }
h1 { margin: 12px 0; font-size: clamp(28px, 5vw, 48px); overflow-wrap: anywhere; }
.metadata { margin: 0; color: #cec3da; }
.synopsis { max-width: 68ch; margin: 16px 0 0; line-height: 1.65; }
.trailer-button, .trailer-close {
  cursor: pointer;
  border: 1px solid #6c5882;
  border-radius: 8px;
  background: #30243f;
  color: #f0e9fb;
  font: inherit;
}
.trailer-button { margin-top: 20px; padding: 10px 14px; font-weight: 700; }
.trailer-button span { margin-inline-end: 6px; color: #c4b5fd; }
.trailer-button:hover, .trailer-close:hover { background: #47335d; }
dialog {
  width: min(840px, calc(100% - 24px));
  max-height: calc(100% - 24px);
  padding: 0;
  border: 1px solid #6c5882;
  border-radius: 14px;
  background: #19141f;
  color: #f2f2f3;
}
dialog::backdrop { background: #08060dd9; }
.trailer-content { display: grid; gap: 12px; padding: clamp(12px, 3vw, 20px); }
.trailer-content header { display: flex; justify-content: space-between; align-items: start; gap: 12px; }
.trailer-content h2 { margin: 0; font-size: clamp(18px, 3vw, 24px); }
.trailer-close { width: 40px; height: 40px; font-size: 24px; }
iframe { display: block; width: 100%; aspect-ratio: 16 / 9; border: 0; border-radius: 8px; background: #0e0b13; }
.trailer-content a { justify-self: start; color: #d7c7ff; }
</style>
