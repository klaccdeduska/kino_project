<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { currentUser } from '../stores/auth'

const props = defineProps<{
  movieId: number
}>()

const { t } = useI18n()

const excluded = ref(false)
const loading = ref(false)
const error = ref(false)
const loaded = ref(false)

let version = 0

async function loadExclusion() {
  const requestVersion = ++version

  excluded.value = false
  loaded.value = false
  error.value = false
  loading.value = false

  if (!currentUser.value) return

  loading.value = true

  try {
    const response = await fetch('/api/excluded-movies', {
      credentials: 'include',
      cache: 'no-store',
    })

    if (!response.ok) throw new Error()

    const movies: { id: number }[] = await response.json()

    if (requestVersion !== version) return

    excluded.value = movies.some(movie => movie.id === props.movieId)
    loaded.value = true
  } catch {
    if (requestVersion === version) error.value = true
  } finally {
    if (requestVersion === version) loading.value = false
  }
}

async function toggleExclusion() {
  if (loading.value || !currentUser.value) return

  if (!loaded.value) {
    await loadExclusion()
    return
  }

  const requestVersion = version

  loading.value = true
  error.value = false

  try {
    const response = await fetch(
      `/api/excluded-movies/${props.movieId}`,
      {
        method: excluded.value ? 'DELETE' : 'PUT',
        credentials: 'include',
      },
    )

    if (!response.ok) throw new Error()

    if (requestVersion === version) {
      excluded.value = !excluded.value
    }
  } catch {
    if (requestVersion === version) {
      error.value = true
      loaded.value = false
    }
  } finally {
    if (requestVersion === version) loading.value = false
  }
}

watch(
  [() => props.movieId, () => currentUser.value?.id],
  loadExclusion,
  { immediate: true },
)
</script>

<template>
  <div v-if="currentUser" class="exclude-wrapper">
    <button
      type="button"
      class="exclude-button"
      :class="{ excluded }"
      :disabled="loading"
      @click="toggleExclusion"
    >
      {{
        loading
          ? '...'
          : error
            ? t('excludedMovies.retry')
            : excluded
              ? t('excludedMovies.restore')
              : t('excludedMovies.exclude')
      }}
    </button>

    <p v-if="error" class="exclude-error" role="alert">
      {{ t('excludedMovies.error') }}
    </p>
  </div>
</template>

<style scoped>
.exclude-wrapper {
  margin: 12px 0;
}

.exclude-button {
  max-width: 100%;
  min-height: 44px;
  padding: 10px 16px;
  border: 1px solid #625477;
  border-radius: 12px;
  background: #211b2b;
  color: #d6c6ff;
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s, border-color 0.2s;
}

.exclude-button:hover {
  background: #30243f;
  border-color: #bda5ff;
}

.exclude-button.excluded {
  background: #382951;
  border-color: #bda5ff;
}

.exclude-button:disabled {
  opacity: 0.6;
  cursor: wait;
}

.exclude-error {
  margin-top: 8px;
  color: #ff9999;
  font-size: 14px;
}

@media (max-width: 600px) {
  .exclude-button {
    width: 100%;
  }
}
</style>