<script setup lang="ts">
import { onActivated, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import FavoriteButton from './FavoriteButton.vue'
import { upcomingArtwork, upcomingMovies } from '../data/upcomingMovies'
import { translateGenres } from '../data/genreTranslations'
import { formatSessionDate } from '../utils/session'

const props = defineProps<{ standalone?: boolean }>()
const { t } = useI18n()
const pageSize = 3
const pages = Array.from({ length: Math.ceil(upcomingMovies.length / pageSize) }, (_, index) =>
  upcomingMovies.slice(index * pageSize, (index + 1) * pageSize),
)
const storageKey = props.standalone ? 'bubliki-upcoming-page' : 'bubliki-home-upcoming-page'
const track = ref<HTMLDivElement | null>(null)
const page = ref(0)

function restorePage() {
  const saved = Number(sessionStorage.getItem(storageKey))
  page.value = Number.isInteger(saved) && saved >= 0 && saved < pages.length ? saved : 0
  const element = track.value
  if (element) element.scrollTo({ left: page.value * element.clientWidth, behavior: 'instant' })
}

onMounted(restorePage)
onActivated(restorePage)

function updatePage() {
  const element = track.value
  if (!element?.clientWidth) return
  const index = Math.round(element.scrollLeft / element.clientWidth)
  if (index === page.value || index < 0 || index >= pages.length) return
  page.value = index
  sessionStorage.setItem(storageKey, String(index))
}

function changePage(offset: number) {
  const element = track.value
  if (!element) return
  const next = Math.min(Math.max(page.value + offset, 0), pages.length - 1)
  element.scrollTo({
    left: next * element.clientWidth,
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  })
}
</script>

<template>
  <component :is="standalone ? 'main' : 'section'" class="upcoming" :class="{ 'upcoming-page': standalone }"
    aria-labelledby="upcoming-title">
    <header>
      <component :is="standalone ? 'h1' : 'h2'" id="upcoming-title">{{ t('upcoming.title') }}</component>
      <div class="page-controls">
        <button type="button" :disabled="page === 0" :aria-label="t('upcoming.previous')"
          aria-controls="upcoming-films" @click="changePage(-1)">
          <span aria-hidden="true">‹</span>
        </button>
        <span class="page-count" aria-live="polite">{{ page + 1 }} / {{ pages.length }}</span>
        <button type="button" :disabled="page >= pages.length - 1" :aria-label="t('upcoming.next')"
          aria-controls="upcoming-films" @click="changePage(1)">
          <span aria-hidden="true">›</span>
        </button>
      </div>
    </header>

    <div id="upcoming-films" ref="track" class="upcoming-track" @scroll.passive="updatePage">
      <ul v-for="(films, index) in pages" :key="index" :inert="page !== index" :aria-hidden="page !== index">
        <li v-for="movie in films" :key="movie.slug">
          <FavoriteButton :movie-key="movie.slug" :title="movie.title" overlay />
          <RouterLink class="upcoming-film" :to="{
            name: 'upcoming-movie',
            params: { slug: movie.slug },
            state: { upcomingFromHome: !standalone },
          }">
            <div class="upcoming-art">
              <img :src="upcomingArtwork(movie.slug)" alt="" loading="lazy" />
              <span class="age-rating">{{ movie.ageRating }}</span>
            </div>
            <div class="upcoming-copy">
              <time :datetime="movie.date">{{ t('upcoming.from', { date: formatSessionDate(movie.date) }) }}</time>
              <component :is="standalone ? 'h2' : 'h3'">{{ movie.title }}</component>
              <p>{{ translateGenres(movie.genres) }}</p>
            </div>
          </RouterLink>
        </li>
      </ul>
    </div>
  </component>
</template>

<style scoped>
.upcoming { margin-block-start: 48px; }
li { position: relative; }
.upcoming-page { max-width: 1200px; margin: auto; padding: 28px clamp(12px, 3vw, 24px) 56px; }
header { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
h1, h2, h3, p { margin: 0; }
h1 { font-size: clamp(30px, 5vw, 48px); }
header h2 { font-size: clamp(22px, 3vw, 28px); }
.page-controls { display: flex; align-items: center; gap: 8px; }
.page-count { white-space: nowrap; color: #cec3da; font-size: 13px; }
button {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border: 1px solid #5d5068;
  border-radius: 8px;
  background: #211a29;
  color: #e2d7ff;
  cursor: pointer;
  font: 26px/1 Arial, sans-serif;
}
button:disabled { opacity: .4; cursor: default; }
button:not(:disabled):hover { background: #352746; }
.upcoming-track { display: flex; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; }
.upcoming-track::-webkit-scrollbar { display: none; }
ul {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  flex: 0 0 100%;
  min-width: 0;
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
  scroll-snap-align: start;
}
.upcoming-film {
  display: grid;
  grid-template-rows: auto 1fr;
  height: 100%;
  overflow: hidden;
  border: 1px solid #443751;
  border-radius: 14px;
  background: #1b1622;
  color: inherit;
  text-decoration: none;
}
.upcoming-film:hover { border-color: #b6a0ff; }
.upcoming-film:focus-visible, button:focus-visible { outline: 2px solid #c4b5fd; outline-offset: -2px; }
.upcoming-art { position: relative; display: grid; aspect-ratio: 16 / 9; overflow: hidden; background: #241d2d; }
.upcoming-art img { display: block; width: 100%; height: 100%; min-height: 0; object-fit: cover; }
.age-rating {
  position: absolute;
  inset-inline-end: 8px;
  inset-block-end: 8px;
  padding: 3px 6px;
  border: 1px solid #ffffff70;
  border-radius: 5px;
  background: #100d16e6;
  color: #fff;
  font-size: 13px;
}
.upcoming-copy { display: grid; grid-template-rows: auto 1fr auto; gap: 8px; padding: 14px; }
time { justify-self: start; padding: 4px 8px; border-radius: 6px; background: #30243f; color: #e2d7ff; font-size: 13px; }
.upcoming-copy :is(h2, h3) { font-size: 18px; overflow-wrap: anywhere; }
p { color: #cec3da; font-size: 14px; }
@media (max-width: 700px) {
  ul { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .upcoming-film { grid-template: auto / minmax(0, 2fr) minmax(0, 3fr); }
  .upcoming-art { aspect-ratio: auto; }
}
</style>
