<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import {
  getCinemas,
  getHallSessions,
  type CinemaLocation,
  type HallScreening,
} from '../api'
import { cinemaImages } from '../data/cinemaImages'
import {
  describeCinemaHall,
  formatCinemaHall,
  formatCinemaLocation,
  formatSessionDate,
} from '../utils/session'

const { t } = useI18n()
const route = useRoute()
const cinema = ref<CinemaLocation | null>(null)
const state = ref<'loading' | 'ready' | 'missing' | 'error'>('loading')
const hallScreenings = ref<HallScreening[]>([])
const screeningsState = ref<'loading' | 'ready' | 'error'>('loading')
const selectedHall = computed(() =>
  cinema.value?.halls.find((hall) => route.hash === `#hall-${hall.id}`),
)

watch(
  [() => cinema.value?.id, () => selectedHall.value?.id],
  async ([cinemaId, hallId], _previous, onCleanup) => {
    let active = true
    onCleanup(() => {
      active = false
    })
    hallScreenings.value = []
    screeningsState.value = 'loading'
    if (!cinemaId || !hallId) return
    try {
      const screenings = await getHallSessions(cinemaId, hallId)
      if (!active) return
      hallScreenings.value = screenings
      screeningsState.value = 'ready'
    } catch {
      if (active) screeningsState.value = 'error'
    }
  },
  { immediate: true },
)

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
      <header class="cinema-heading" :class="{ 'cinema-heading--with-image': cinemaImages[cinema.id] }">
        <div class="cinema-heading-copy">
          <p>{{ cinema.city }}</p>
          <h1>{{ formatCinemaLocation({ cinemaName: cinema.name }) }}</h1>
        </div>
        <img
          v-if="cinemaImages[cinema.id]"
          class="cinema-heading-image"
          :src="cinemaImages[cinema.id]"
          alt=""
          width="900"
          height="507"
          decoding="async"
        />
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
            <RouterLink
              v-if="selectedHall?.id !== hall.id"
              class="hall-showtimes-link"
              :to="{
                name: 'cinema',
                params: { cinemaId: cinema.id },
                hash: `#hall-${hall.id}`,
              }"
            >
              {{ t('showtimes.title') }}
            </RouterLink>
            <section
              v-else
              class="hall-screenings"
              :aria-labelledby="`screenings-${hall.id}`"
            >
              <h4 :id="`screenings-${hall.id}`">
                {{ t('showtimes.upcoming') }}
              </h4>
              <p v-if="screeningsState === 'loading'" role="status">
                {{ t('showtimes.loading') }}
              </p>
              <p v-else-if="screeningsState === 'error'" role="alert">
                {{ t('showtimes.error') }}
              </p>
              <p v-else-if="!hallScreenings.length">
                {{ t('showtimes.empty') }}
              </p>
              <ul v-else>
                <li v-for="screening in hallScreenings" :key="screening.id">
                  <div>
                    <RouterLink
                      :to="{
                        name: 'movie',
                        params: { movieId: screening.movieId },
                      }"
                    >
                      {{ screening.title }}
                    </RouterLink>
                    <p>
                      {{ formatSessionDate(screening.date) }} ·
                      {{ screening.time }} · {{ screening.format }}
                    </p>
                  </div>
                  <RouterLink
                    class="hall-book"
                    :to="{
                      name: 'booking',
                      params: { movieId: screening.movieId },
                      query: { sessionId: screening.id },
                    }"
                  >
                    {{ t('showtimes.chooseSeats') }}
                  </RouterLink>
                </li>
              </ul>
            </section>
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
  overflow: hidden;
  border: 1px solid #4f3d63;
  border-radius: 16px;
  background: #21182b;
}

.cinema-heading--with-image {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 46%);
  align-items: center;
}

.cinema-heading-copy {
  padding: clamp(18px, 5vw, 36px);
}

.cinema-heading-image {
  display: block;
  width: 100%;
  height: auto;
  align-self: stretch;
  object-fit: cover;
}

@media (max-width: 640px) {
  .cinema-heading--with-image {
    grid-template-columns: 1fr;
  }

  .cinema-heading-image {
    grid-row: 1;
  }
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
  grid-column: 1 / -1;
}

.hall-showtimes-link {
  display: inline-block;
  margin-top: 16px;
}
.hall-showtimes-link,
.hall-screenings a {
  color: #e4d4ff;
}
.hall-screenings {
  margin-top: 20px;
}
.hall-screenings h4 {
  margin: 0 0 12px;
}
.hall-screenings ul {
  display: grid;
  gap: 8px;
  padding: 0;
  margin: 0;
  list-style: none;
}
.hall-screenings li {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid #43374e;
  border-radius: 8px;
}
.hall-screenings li p {
  margin: 4px 0 0;
}
.hall-screenings .hall-book {
  display: inline-block;
  padding: 8px 12px;
  border-radius: 8px;
  background: #c4b5fd;
  color: #20152f;
  text-decoration: none;
  white-space: nowrap;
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
