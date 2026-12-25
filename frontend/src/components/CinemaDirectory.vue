<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { cinemaList } from '../stores/catalogue'
import CinemaCover from './CinemaCover.vue'
import { formatCinemaHall, formatCinemaLocation } from '../utils/session'

const { t } = useI18n()
defineProps<{ standalone?: boolean }>()
const cinemas = ref(cinemaList.snapshot())
const loading = ref(!cinemas.value.length)
const failed = ref(false)

async function loadCinemas() {
  loading.value = !cinemas.value.length
  failed.value = false
  try {
    cinemas.value = await cinemaList.refresh()
    if (!cities.value.includes(city.value)) city.value = ''
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

const city = ref('')
const cities = computed(() => [
  ...new Set(cinemas.value.map((cinema) => cinema.city)),
])
const visibleCinemas = computed(() =>
  cinemas.value.filter((item) => !city.value || item.city === city.value),
)

onMounted(loadCinemas)
</script>

<template>
  <component
    :is="standalone ? 'main' : 'section'"
    id="cinemas"
    class="directory"
    aria-labelledby="cinemas-title"
  >
    <component
      :is="standalone ? 'h1' : 'h2'"
      id="cinemas-title"
      class="directory-title"
      :class="{ 'reel-heading': !standalone }"
    >
      {{ t('cinemaDirectory.title') }}
    </component>
    <p v-if="standalone" class="subtitle">{{ t('cinemaDirectory.intro') }}</p>
    <div v-if="loading" role="status">
      <span class="visually-hidden">{{ t('cinemaDirectory.loading') }}</span>
      <div v-if="standalone" class="cities" aria-hidden="true">
        <span v-for="index in 4" :key="index" class="city-placeholder"></span>
      </div>
      <div class="cinema-grid" aria-hidden="true">
        <div v-for="index in 3" :key="index" class="cinema-placeholder"></div>
      </div>
    </div>
    <div v-else-if="failed">
      <p role="alert">{{ t('cinemaDirectory.error') }}</p>
      <button type="button" @click="loadCinemas">
        {{ t('cinemaDirectory.retry') }}
      </button>
    </div>
    <p v-else-if="!cinemas.length" role="status">
      {{ t('cinemaDirectory.empty') }}
    </p>
    <template v-else>
      <div
        v-if="standalone && cities.length > 1"
        class="cities"
        role="group"
        :aria-label="t('cinemaDirectory.city')"
      >
        <button
          v-for="name in ['', ...cities]"
          :key="name"
          type="button"
          :aria-pressed="city === name"
          @click="city = name"
        >
          {{ name || t('cinemaDirectory.cities') }}
        </button>
      </div>
      <div class="cinema-grid">
        <article
          v-for="cinema in visibleCinemas"
          :key="cinema.id"
          class="cinema-card"
          :aria-label="formatCinemaLocation({ cinemaName: cinema.name })"
        >
          <RouterLink
            class="cover-link"
            :to="{ name: 'cinema', params: { cinemaId: cinema.id } }"
          >
            <CinemaCover :cinema="cinema" :lazy="!standalone" />
          </RouterLink>
          <div class="cinema-card-content">
            <ul :aria-label="t('cinemaDirectory.halls')">
              <li v-for="hall in cinema.halls" :key="hall.id">
                <RouterLink
                  :to="{
                    name: 'cinema',
                    params: { cinemaId: cinema.id },
                    hash: '#hall-' + hall.id,
                  }"
                >
                  {{ formatCinemaHall(hall.name) }}
                </RouterLink>
              </li>
            </ul>
            <RouterLink
              class="schedule"
              :to="{ name: 'cinema', params: { cinemaId: cinema.id }, hash: '#schedule' }"
            >
              {{ t('cinemaDirectory.schedule') }}
              <span aria-hidden="true">→</span>
            </RouterLink>
          </div>
        </article>
      </div>
    </template>
  </component>
</template>

<style scoped>
.directory {
  max-width: 1200px;
  margin: auto;
  padding: 28px 24px 70px;
  color: #f7f4ff;
}
section.directory {
  padding: 48px 0;
}
.directory-title {
  margin: 0 0 12px;
  font-size: clamp(30px, 4vw, 46px);
  letter-spacing: -0.035em;
}
section .directory-title {
  font-size: clamp(24px, 3vw, 32px);
  margin-bottom: 20px;
}
.subtitle {
  margin: 0 0 22px;
  color: #bfb6d0;
  line-height: 1.5;
}
.cities,
ul {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.cities {
  margin-bottom: 26px;
}
.cinema-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
  gap: 20px;
}
.city-placeholder {
  width: 76px;
  height: 42px;
  border-radius: 24px;
  background: #201c29;
}
.cinema-placeholder,
.cinema-card {
  min-height: 480px;
  border-radius: 20px;
}
.cinema-placeholder {
  background: linear-gradient(125deg, #211c2c, #16141b);
}
.cinema-card {
  display: flex;
  flex-direction: column;
  border: 1px solid #3b3349;
  background: #19161f;
  overflow: hidden;
  max-width: 550px;
}
.cover-link {
  display: block;
}
.cinema-card-content {
  display: flex;
  flex-direction: column;
  flex: 1;
  padding: 18px 22px 22px;
}
a {
  text-decoration: none;
}
ul {
  padding: 16px 0 0;
  margin: 0 0 20px;
  border-top: 1px solid #ffffff19;
  list-style: none;
}
li a,
button,
.schedule {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: #25202f;
  color: #e6dcfc;
  border-radius: 10px;
  padding: 8px 12px;
  min-height: 38px;
  border: 1px solid #483e59;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
button {
  min-height: 42px;
  border-radius: 24px;
  padding-inline: 18px;
  font-size: 14px;
}
.schedule {
  margin-top: auto;
  gap: 12px;
  min-height: 46px;
  font-size: 14px;
  font-weight: 700;
}
.schedule span {
  font-size: 20px;
}
li a:hover,
button:hover {
  border-color: #b39ae4;
}
button[aria-pressed='true'],
.schedule {
  color: #22162e;
  background: #c4b5fd;
  border-color: transparent;
}
.schedule:hover {
  background: #d6cbff;
}
.cinema-card:focus-within,
.cinema-card:hover {
  border-color: #937cb4;
}
:is(a, button):focus-visible {
  outline: 3px solid #e6d9ff;
  outline-offset: 2px;
}
.cover-link:focus-visible {
  outline-offset: -4px;
}
@media (max-width: 640px) {
  main.directory {
    padding: 18px 14px 40px;
  }
  button {
    padding-inline: 13px;
  }
  li a {
    min-height: 44px;
  }
  .cinema-card {
    max-width: none;
  }
}
</style>
