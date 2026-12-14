<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { authLoading } from '../stores/auth'
import {
  favorites,
  loadingFavorites,
  pending,
  toggleFavorite,
} from '../stores/favorites'

const props = defineProps<{
  movieKey: number | string
  title: string
  overlay?: boolean
}>()
const { t } = useI18n()
const id = computed(() => String(props.movieKey))
const saved = computed(() => favorites.value.includes(id.value))
const label = computed(() =>
  t(saved.value ? 'favorites.remove' : 'favorites.add', { title: props.title }),
)
</script>

<template>
  <button
    type="button"
    class="heart"
    :class="{ overlay }"
    :aria-pressed="saved"
    :aria-label="label"
    :title="label"
    :disabled="authLoading || loadingFavorites || pending.has(id)"
    @click="toggleFavorite(id)"
  >
    <svg
      width="21"
      height="21"
      viewBox="0 0 24 24"
      stroke="currentColor"
      stroke-width="2"
      :fill="saved ? 'currentColor' : 'none'"
      aria-hidden="true"
    >
      <path d="M12 21 3.8 13C-2 6.7 6.3-.4 12 6.2 17.7-.4 26 6.7 20.2 13Z" />
    </svg>
  </button>
</template>

<style scoped>
button.heart {
  display: inline-grid;
  place-items: center;
  vertical-align: middle;
  width: 40px;
  height: 40px;
  padding: 0;
  border-radius: 50%;
  background: #17121ee6;
  color: white;
  border: 1px solid #ffffff55;
  cursor: pointer;
}
button.heart.overlay {
  position: absolute;
  z-index: 1;
  top: 10px;
  right: 10px;
}
button.heart[aria-pressed='true'] {
  color: #d3baff;
  border-color: #b496ff;
}
button.heart:hover:not(:disabled) {
  background: #43325b;
}
button.heart:focus-visible {
  outline: 2px solid #dacaff;
  outline-offset: 2px;
}
</style>
