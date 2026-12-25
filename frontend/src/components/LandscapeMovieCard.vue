<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { useI18n } from 'vue-i18n'
import FavoriteButton from './FavoriteButton.vue'
import { translateGenres } from '../data/genreTranslations'
import { formatSessionDate } from '../utils/session'

defineProps<{
  movieKey: string
  to: RouteLocationRaw
  title: string
  image?: string | null
  position?: string
  genre: string
  ageRating: string
  date?: string
  year?: number
  duration?: number
  heading?: 'h2' | 'h3'
}>()
const { t } = useI18n()
</script>

<template>
  <article class="landscape-card">
    <FavoriteButton :movie-key="movieKey" :title="title" overlay />
    <RouterLink :to="to">
      <div class="art">
        <img v-if="image" :src="image" :style="{ objectPosition: position }" alt="" loading="lazy" />
        <span v-if="ageRating" class="rating">{{ ageRating }}</span>
      </div>
      <div class="copy">
        <time v-if="date" :datetime="date">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3" y="5" width="18" height="16" rx="3"/>
            <path d="M7 3v4m10-4v4M3 10h18M8 15h2m4 0h2"/>
          </svg>
          {{ t('upcoming.from', { date: formatSessionDate(date) }) }}
        </time>
        <span v-else class="runtime">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
          {{ year }} · {{ t('featured.duration', { count: duration }) }}
        </span>
        <component :is="heading ?? 'h2'">{{ title }}</component>
        <p>{{ translateGenres(genre) }}</p>
      </div>
    </RouterLink>
  </article>
</template>

<style scoped>
.landscape-card { position: relative; height: 100%; }
a {
  display: grid;
  grid-template-rows: auto 1fr;
  height: 100%;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 18px;
  background: var(--panel);
  color: inherit;
  text-decoration: none;
  transition: border-color .25s, background .25s;
}
a:is(:hover, :focus-visible) { border-color: #b6a0ff99; background: #211d2b; }
a:focus-visible { outline-offset: -3px; }
.art { position: relative; aspect-ratio: 16/9; overflow: hidden; background: #241d2d; }
img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform .45s;
}
a:is(:hover, :focus-visible) img { transform: scale(1.05); }
.rating {
  position: absolute;
  left: 12px;
  bottom: 10px;
  padding: 4px 8px;
  border: 1px solid #ffffff36;
  border-radius: 8px;
  background: #100d16cc;
  font-size: 13px;
  font-weight: 800;
}
.copy { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; padding: 18px 20px 20px; }
time, .runtime {
  display: flex;
  align-items: center;
  gap: 7px;
  color: #cebcff;
  font-size: 13px;
  font-weight: 750;
}
svg { flex: none; width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; }
h2, h3 { margin: 0; font-size: clamp(18px, 1.7vw, 22px); }
p { margin: auto 0 0; font-size: 14px; color: var(--quiet); }
@media (max-width: 900px) {
  .copy { padding: 14px; }
}
@media (max-width: 700px) {
  a { grid-template: auto / 40% minmax(0, 1fr); min-height: 150px; }
  .art { aspect-ratio: auto; }
  .landscape-card :deep(button.heart.overlay) { top: 8px; left: 8px; right: auto; }
  .copy { gap: 8px; padding: 14px 12px; }
  time, .runtime { font-size: 12px; }
  p { font-size: 13px; }
}
</style>
