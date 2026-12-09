<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { getCinemas, type CinemaLocation } from '../api'
import { cinemaImages } from '../data/cinemaImages'
import { formatCinemaHall, formatCinemaLocation } from '../utils/session'

const { t } = useI18n()
defineProps<{ standalone?: boolean }>()
const cinemas = ref<CinemaLocation[]>([])
const loading = ref(true)
const failed = ref(false)

async function loadCinemas() {
  loading.value = true
  failed.value = false
  try {
    cinemas.value = await getCinemas()
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

onMounted(loadCinemas)
</script>

<template>
  <component :is="standalone ? 'main' : 'section'" id="cinemas" class="directory" aria-labelledby="cinemas-title">
    <component :is="standalone ? 'h1' : 'h2'" id="cinemas-title" class="directory-title">
      {{ t('cinemaDirectory.title') }}
    </component>
    <p v-if="loading" role="status">{{ t('cinemaDirectory.loading') }}</p>
    <div v-else-if="failed">
      <p role="alert">{{ t('cinemaDirectory.error') }}</p>
      <button type="button" class="retry" @click="loadCinemas">
        {{ t('cinemaDirectory.retry') }}
      </button>
    </div>
    <div v-else class="cinema-grid">
      <article v-for="cinema in cinemas" :key="cinema.id" class="cinema-card">
        <img
          v-if="cinemaImages[cinema.id]"
          class="cinema-image"
          :src="cinemaImages[cinema.id]"
          alt=""
          width="900"
          height="507"
          loading="lazy"
          decoding="async"
        />
        <div class="cinema-card-content">
          <p>{{ cinema.city }}</p>
          <component :is="standalone ? 'h2' : 'h3'" class="cinema-name">
            <RouterLink
              :to="{ name: 'cinema', params: { cinemaId: cinema.id } }"
            >
              {{ formatCinemaLocation({ cinemaName: cinema.name }) }}
            </RouterLink>
          </component>
          <ul :aria-label="t('cinemaDirectory.halls')">
            <li v-for="hall in cinema.halls" :key="hall.id">
              <RouterLink
                :to="{
                  name: 'cinema',
                  params: { cinemaId: cinema.id },
                  hash: `#hall-${hall.id}`,
                }"
              >
                {{ formatCinemaHall(hall.name) }}
              </RouterLink>
            </li>
          </ul>
        </div>
      </article>
    </div>
  </component>
</template>

<style scoped>
.directory {
  max-width: 1200px;
  margin: 0 auto;
  padding: clamp(32px, 6vw, 72px) 24px;
}

section.directory {
  padding-inline: 0;
}

.directory-title {
  margin: 0 0 20px;
  font-size: clamp(1.45rem, 3vw, 2rem);
}

.cinema-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
  gap: 16px;
}

.cinema-card {
  overflow: hidden;
  border: 1px solid #443751;
  border-radius: 14px;
  background: #1b1622;
}

.cinema-image {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 16 / 9;
  object-fit: cover;
}

.cinema-card-content {
  padding: 22px;
}
.cinema-card p {
  margin: 0 0 8px;
  color: #c8b7d9;
}

.cinema-name {
  margin: 0 0 16px;
  font-size: 1.17em;
}

a {
  color: #e9dcff;
}
a:hover {
  color: #fff;
}

ul {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

li a,
.retry {
  display: inline-block;
  padding: 8px 10px;
  border: 1px solid #51445d;
  border-radius: 8px;
  background: #272030;
  color: #e9dcff;
  font: inherit;
  font-size: 0.875rem;
  text-decoration: none;
}

li a:hover,
.retry:hover {
  background: #382944;
}
.retry {
  cursor: pointer;
}
:is(a, button):focus-visible {
  outline: 2px solid #c4b5fd;
  outline-offset: 3px;
}
</style>
