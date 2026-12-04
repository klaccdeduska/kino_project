<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import { getCinemas, type CinemaLocation } from '../api'
import {
  describeCinemaHall,
  formatCinemaHall,
  formatCinemaLocation,
} from '../utils/session'

const { t } = useI18n()
const route = useRoute()
const cinema = ref<CinemaLocation | null>(null)
const state = ref<'loading' | 'ready' | 'missing' | 'error'>('loading')

watch(
  () => route.params.cinemaId,
  async (id, _old, onCleanup) => {
    let active = true
    onCleanup(() => {
      active = false
    })
    state.value = 'loading'
    cinema.value = null
    try {
      const cinemas = await getCinemas()
      if (!active) return
      cinema.value = cinemas.find((item) => String(item.id) === id) ?? null
      state.value = cinema.value ? 'ready' : 'missing'
    } catch {
      if (active) state.value = 'error'
    }
  },
  { immediate: true },
)

watch(
  [cinema, () => route.hash],
  ([location, hash]) => {
    if (!location || !/^#hall-\d+$/.test(hash)) return
    const hall = document.getElementById(hash.slice(1))
    hall?.scrollIntoView()
    hall?.focus({ preventScroll: true })
  },
  { flush: 'post' },
)
</script>

<template>
  <main class="cinema-page">
    <RouterLink class="back-link" to="/#cinemas"
      >← {{ t('cinemaDirectory.back') }}</RouterLink
    >
    <template v-if="cinema">
      <header class="cinema-heading">
        <p>{{ cinema.city }}</p>
        <h1>{{ formatCinemaLocation({ cinemaName: cinema.name }) }}</h1>
      </header>
      <section aria-labelledby="hall-list-title">
        <h2 id="hall-list-title">{{ t('cinemaDirectory.halls') }}</h2>
        <div class="hall-list">
          <article
            v-for="hall in cinema.halls"
            :id="`hall-${hall.id}`"
            :key="hall.id"
            class="hall-card"
            tabindex="-1"
            :class="{
              'hall-card--selected': route.hash === `#hall-${hall.id}`,
            }"
          >
            <h3>{{ formatCinemaHall(hall.name) }}</h3>
            <p v-if="describeCinemaHall(hall.name)">
              {{ describeCinemaHall(hall.name) }}
            </p>
            <dl>
              <div>
                <dt>{{ t('cinemaDirectory.capacity') }}</dt>
                <dd>{{ hall.seats }}</dd>
              </div>
              <div>
                <dt>{{ t('cinemaDirectory.format') }}</dt>
                <dd>{{ hall.supports3d ? '3D' : '2D' }}</dd>
              </div>
            </dl>
          </article>
        </div>
      </section>
    </template>
    <p v-else-if="state === 'loading'" role="status">
      {{ t('cinemaDirectory.loading') }}
    </p>
    <h1 v-else-if="state === 'missing'">{{ t('cinemaDirectory.missing') }}</h1>
    <p v-else role="alert">{{ t('cinemaDirectory.error') }}</p>
  </main>
</template>

<style scoped>
.cinema-page {
  width: min(100%, 1100px);
  margin: 0 auto;
  padding: clamp(28px, 6vw, 64px) 24px;
}

.back-link {
  color: #d7c6f7;
}

.cinema-heading {
  margin: 20px 0 28px;
  padding: clamp(18px, 5vw, 36px);
  border: 1px solid #4f3d63;
  border-radius: 16px;
  background: #21182b;
}

.cinema-heading p {
  margin: 0 0 8px;
  color: #c8b5dc;
}
h1 {
  margin: 0;
  font-size: clamp(1.65rem, 5vw, 2.8rem);
}

.hall-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 270px), 1fr));
  gap: 14px;
}

.hall-card {
  padding: 18px;
  scroll-margin-top: 20px;
  border: 1px solid #43374e;
  border-radius: 12px;
  background: #1b1622;
}

.hall-card--selected {
  border-color: #bf9ee8;
}
:is(.hall-card, a):focus-visible {
  outline: 2px solid #c4b5fd;
  outline-offset: 3px;
}
h3,
.hall-card p {
  margin: 0 0 10px;
}
.hall-card p,
dt {
  color: #d4c8df;
}
dl {
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
  margin: 16px 0 0;
}
dt {
  font-size: 0.875rem;
}
dd {
  margin: 4px 0 0;
  font-weight: bold;
}
</style>
