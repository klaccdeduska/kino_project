<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import FavoriteButton from './FavoriteButton.vue'
import { translateGenres } from '../data/genreTranslations'
import { formatSessionDate } from '../utils/session'

defineProps<{
  movieKey: number | string
  title: string
  artwork?: string | null
  genre: string
  ageRating: string
  year: number
  duration?: number
  director?: string
  premiere?: string
  hasTrailer: boolean
}>()
defineEmits<{ trailer: [] }>()
const { t } = useI18n()
const panoramic = ref(false)
function fitArtwork(event: Event) {
  const image = event.target as HTMLImageElement
  panoramic.value = image.naturalWidth > image.naturalHeight * 2.2
}
</script>

<template>
  <header class="movie-banner" :class="{ illustrated: artwork }">
    <div v-if="artwork" class="artwork" aria-hidden="true">
      <img class="ambient" :src="artwork" alt="" />
      <img class="key-art" :class="{ panoramic }" :src="artwork" alt="" fetchpriority="high" @load="fitArtwork" />
    </div>
    <div class="hero-size">
      <RouterLink class="collection" :to="premiere ? '/upcoming' : '/movies'">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>
        </svg>
        {{ t(premiere ? 'upcoming.title' : 'moviePage.allMovies') }}
      </RouterLink>
      <div class="hero-copy">
        <div class="featured-label">
          <time v-if="premiere" :datetime="premiere">{{ t('upcoming.from', { date: formatSessionDate(premiere) }) }}</time>
          <span v-else>{{ translateGenres(genre) }}</span>
        </div>
        <h1 id="movie-title">{{ title }}</h1>
        <div class="facts">
          <span class="age">{{ ageRating }}</span>
          <span>{{ year }}</span>
          <span v-if="duration" class="duration">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
            {{ t('featured.duration', { count: duration }) }}
          </span>
          <span v-if="premiere">{{ translateGenres(genre) }}</span>
          <slot name="rating" />
        </div>
        <p v-if="director" class="director"><span>{{ t('moviePage.director') }}</span> {{ director }}</p>
        <slot />
        <div class="actions">
          <button v-if="hasTrailer" type="button" class="movie-trailer"
            aria-haspopup="dialog" @click="$emit('trailer')">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6 4v16l14-8z"/></svg>
            {{ t('upcoming.watchTrailer') }}
          </button>
          <FavoriteButton :movie-key="movieKey" :title="title" />
        </div>
      </div>
    </div>
  </header>
</template>

<style scoped>
.movie-banner {
  position: relative;
  isolation: isolate;
  background: radial-gradient(ellipse at 75% 15%, #392856, #100e17 72%);
}
.artwork, .artwork img, .movie-banner::after { position: absolute; inset: 0; }
.artwork { z-index: -2; overflow: hidden; }
.artwork img { width: 100%; height: 100%; }
.ambient { object-fit: cover; filter: blur(26px) brightness(.6); transform: scale(1.09); }
.artwork .key-art {
  left: auto;
  right: max(0px, (100% - 1670px) / 2);
  width: auto;
  max-width: min(65%, 1050px);
  height: auto;
  max-height: 100%;
  margin-block: auto;
  object-fit: contain;
  mask-image: linear-gradient(90deg, transparent, black 16% 90%, transparent),
    linear-gradient(transparent, black 8% 94%, transparent);
  mask-composite: intersect;
}
.artwork .panoramic { width: 65%; height: 100%; object-fit: cover; }
.movie-banner::after {
  content: '';
  z-index: -1;
  background:
    linear-gradient(0deg, #0d0d0f, transparent 19%),
    linear-gradient(90deg, #100e17 12%, #100e17f5 34%, #100e17ba 47%, transparent 65%);
}
.hero-size {
  position: relative;
  display: grid;
  align-items: center;
  margin: auto;
  max-width: 1200px;
  min-height: clamp(450px, 36vw, 560px);
  padding: 86px var(--gutter) 60px;
}
.hero-copy { max-width: 720px; min-width: 0; overflow-wrap: anywhere; }
.illustrated .hero-copy { width: min(50%, 44vw); }
.featured-label {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #d3bfff;
  font-size: 13px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: .12em;
}
.featured-label::before { width: 14px; height: 15px; }
h1 {
  margin: 16px 0 20px;
  font-size: clamp(38px, 4.4vw, 70px);
  line-height: 1.04;
  letter-spacing: -.055em;
}
.facts, .actions, .duration, .collection, .movie-trailer {
  display: flex;
  align-items: center;
}
.facts, .actions { flex-wrap: wrap; }
.facts { gap: 10px 18px; font-size: 15px; color: #ece7f6; font-weight: 650; }
.age { padding: 3px 8px; border: 1px solid #ffffff59; border-radius: 7px; font-size: 13px; }
.duration { gap: 6px; }
svg { width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linejoin: round; stroke-linecap: round; }
.director { margin: 15px 0 0; font-size: 16px; font-weight: 650; }
.director span { color: var(--quiet); font-weight: 500; margin-right: 7px; }
.actions { gap: 10px; margin-top: 30px; }
.movie-trailer, .collection {
  justify-content: center;
  gap: 9px;
  min-height: 49px;
  padding: 10px 21px;
  border: 1px solid #ffffff42;
  border-radius: 40px;
  font-size: 15px;
  font-weight: 800;
  cursor: pointer;
  color: var(--ink);
  text-decoration: none;
  background: #211d29c9;
  transition: background .2s, transform .2s;
}
.collection {
  position: absolute;
  top: 16px;
  right: var(--gutter);
  min-height: 42px;
  font-size: 13px;
  padding: 8px 15px;
  background: #120f1ccf;
  backdrop-filter: blur(10px);
}
.collection svg { width: 16px; }
.collection:hover { background: #423653; }
.movie-trailer { color: #1d142a; background: var(--accent-ink); border-color: transparent; }
.movie-trailer:hover { background: #ded4ff; transform: translateY(-2px); }
.actions :deep(.heart) { width: 49px; height: 49px; }
@media(max-width: 840px) {
  .hero-size { padding-block: 74px 32px; min-height: 0; }
  .illustrated .hero-size { padding-top: max(155px, 54vw); }
  .illustrated .hero-copy { width: 100%; }
  .artwork .key-art { width: 100%; max-width: none; height: auto; aspect-ratio: 16/9; mask-image: none; margin: 0; }
  .movie-banner::after { background: linear-gradient(180deg, transparent 38vw, #0d0d0f 56vw); }
  .collection { top: 10px; font-size: 12px; min-height: 38px; padding: 6px 12px; }
  .featured-label { font-size: 11px; }
  h1 { margin: 12px 0 16px; font-size: clamp(34px, 7.6vw, 52px); }
  .actions { margin-top: 22px; }
}
@media(max-width: 540px) {
  .movie-trailer { flex: 1; padding-inline: 12px; }
}
</style>
