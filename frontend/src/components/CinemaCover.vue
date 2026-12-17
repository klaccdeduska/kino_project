<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CinemaLocation } from '../api'
import { cinemaImages } from '../data/cinemaImages'
import { formatCinemaLocation } from '../utils/session'

const props = defineProps<{
  cinema: CinemaLocation
  large?: boolean
  lazy?: boolean
}>()
const { t } = useI18n()
const failed = ref(false)
watch(
  () => props.cinema.id,
  () => {
    failed.value = false
  },
)
const total = computed(() =>
  props.cinema.halls.reduce((sum, hall) => sum + hall.seats, 0),
)
const formats = computed(() =>
  [
    ...new Set(props.cinema.halls.map((h) => (h.supports3d ? '3D' : '2D'))),
  ].sort(),
)
</script>

<template>
  <div class="cover" :class="{ large }">
    <img
      v-if="cinemaImages[cinema.id] && !failed"
      :src="cinemaImages[cinema.id]"
      alt=""
      :loading="lazy ? 'lazy' : 'eager'"
      width="900"
      height="507"
      @error="failed = true"
    />
    <div class="caption">
      <div class="location">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          width="17"
          height="17"
          aria-hidden="true"
        >
          <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 1 1 16 0Z" />
          <circle cx="12" cy="10" r="3" />
        </svg>
        {{ cinema.city }}
      </div>
      <component :is="large ? 'h1' : 'span'" class="name">{{
        formatCinemaLocation({ cinemaName: cinema.name })
      }}</component>
      <div class="stats">
        <span
          >{{ t('cinemaDirectory.count') }}:
          <b>{{ cinema.halls.length }}</b></span
        >
        <span
          >{{ t('cinemaDirectory.totalSeats') }}: <b>{{ total }}</b></span
        >
        <span v-for="format in formats" :key="format" class="badge">{{
          format
        }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cover {
  display: flex;
  position: relative;
  isolation: isolate;
  overflow: hidden;
  align-items: flex-end;
  min-height: 270px;
  height: 100%;
  background: radial-gradient(ellipse at 70% 0%, #604490, #211931);
}
img,
.cover::after {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  z-index: -2;
}
.cover::after {
  content: '';
  z-index: -1;
  background: linear-gradient(
    180deg,
    #100c1900 12%,
    #130f1aaa 52%,
    #19161f 100%
  );
}
.caption {
  width: 100%;
  padding: 22px 22px 0;
  text-align: left;
}
.location,
.stats {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}
.location {
  color: white;
  font-size: 14px;
  font-weight: 600;
  text-shadow: 0 1px 5px #000;
}
.name {
  display: block;
  font-size: clamp(21px, 1.7vw, 26px);
  line-height: 1.16;
  letter-spacing: -0.025em;
  color: white;
  margin: 9px 0 16px;
  font-weight: 700;
  overflow-wrap: anywhere;
}
.stats {
  font-size: 13px;
  font-weight: 400;
  color: #d3cadf;
}
.stats span:first-child {
  margin-right: 7px;
}
.stats b {
  color: white;
}
.badge {
  padding: 3px 6px;
  border-radius: 6px;
  border: 1px solid #c9acf454;
  color: #e2d3ff;
  font-weight: 700;
  font-size: 11px;
}
.large {
  min-height: 246px;
  height: auto;
  border-radius: 22px;
  border: 1px solid #49385c;
  align-items: center;
}
.large img {
  object-position: center 54%;
}
.large::after {
  background: linear-gradient(90deg, #130e20fa, #150d20cf 40%, #120b1d12 100%);
}
.large .caption {
  padding: clamp(20px, 4vw, 48px);
  max-width: 720px;
}
.large .name {
  font-size: clamp(27px, 3.4vw, 44px);
}
.large .stats {
  font-size: 15px;
}
@media (max-width: 650px) {
  .large {
    align-items: flex-end;
  }
  .large::after {
    background: linear-gradient(180deg, transparent, #110b1bbd 42%, #17121ff7);
  }
  .large .stats {
    font-size: 13px;
  }
  .cover {
    min-height: 240px;
  }
}
</style>
