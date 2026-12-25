<script setup lang="ts">
import { onActivated, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import LandscapeMovieCard from './LandscapeMovieCard.vue'
import { upcomingArtwork, upcomingMovies } from '../data/upcomingMovies'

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
  <component :is="standalone ? 'main' : 'section'" class="upcoming" :class="{ 'cinema-surface': standalone }"
    aria-labelledby="upcoming-title">
    <header :class="{ marquee: standalone }">
      <component :is="standalone ? 'h1' : 'h2'" :class="{ 'reel-heading': !standalone }" id="upcoming-title">{{ t('upcoming.title') }}</component>
      <div class="page-controls">
        <button type="button" :disabled="page === 0" :aria-label="t('upcoming.previous')"
          aria-controls="upcoming-films" @click="changePage(-1)">
          <svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m15 5-7 7 7 7"/></svg>
        </button>
        <span class="page-count" aria-live="polite">{{ page + 1 }} / {{ pages.length }}</span>
        <button type="button" :disabled="page >= pages.length - 1" :aria-label="t('upcoming.next')"
          aria-controls="upcoming-films" @click="changePage(1)">
          <svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 5 7 7-7 7"/></svg>
        </button>
      </div>
    </header>

    <div id="upcoming-films" ref="track" class="upcoming-track" @scroll.passive="updatePage">
      <ul v-for="(films, index) in pages" :key="index" :inert="page !== index" :aria-hidden="page !== index">
        <li v-for="movie in films" :key="movie.slug">
          <LandscapeMovieCard
            :movie-key="movie.slug"
            :to="{
              name: 'upcoming-movie',
              params: { slug: movie.slug },
              state: { upcomingFromHome: !standalone },
            }"
            :image="upcomingArtwork(movie.slug)"
            :title="movie.title"
            :age-rating="movie.ageRating"
            :genre="movie.genres"
            :date="movie.date"
            :heading="standalone ? 'h2' : 'h3'"
          />
        </li>
      </ul>
    </div>
  </component>
</template>

<style scoped>
main.upcoming { padding-top: 68px; }
section.upcoming { margin-top: var(--section-gap); }
header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 20px; }
.page-controls { display: flex; align-items: center; gap: 12px; }
main .page-controls {
  padding: 4px;
  border: 1px solid var(--line);
  border-radius: 30px;
  background: #14111de8;
}
.page-count { white-space: nowrap; color: var(--quiet); font-size: 14px; font-variant-numeric: tabular-nums; }
button {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border: 1px solid var(--line);
  border-radius: 50%;
  background: var(--panel);
  color: var(--ink);
  cursor: pointer;
  transition: background .2s, border-color .2s;
}
button:disabled { opacity: .4; cursor: default; }
button:not(:disabled):hover { background: #403354; border-color: #b6a0ff; }
.upcoming-track { display: flex; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; }
.upcoming-track::-webkit-scrollbar { display: none; }
ul {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  flex: 0 0 100%;
  min-width: 0;
  gap: 20px;
  margin: 0;
  padding: 0;
  list-style: none;
  scroll-snap-align: start;
}
@media (max-width: 720px) {
  main.upcoming { padding-top: 26px; }
}
@media (max-width: 700px) {
  ul { grid-template-columns: minmax(0, 1fr); gap: 14px; }
}
</style>
