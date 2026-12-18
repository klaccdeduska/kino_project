<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { currentUser } from '../stores/auth'
import { translateGenre } from '../data/genreTranslations'

const { t } = useI18n()

const availableGenres = ref<string[]>([])
const preferredGenres = ref<string[]>([])

const loading = ref(false)
const saving = ref(false)
const loaded = ref(false)
const error = ref('')
const saved = ref(false)

let requestVersion = 0

async function loadGenres() {
  const version = ++requestVersion

  availableGenres.value = []
  preferredGenres.value = []
  loaded.value = false
  loading.value = false
  saving.value = false
  error.value = ''
  saved.value = false

  if (!currentUser.value) return

  loading.value = true

  try {
    const response = await fetch('/api/preferred-genres', {
      credentials: 'include',
      cache: 'no-store',
    })

    if (!response.ok) {
      throw new Error('Failed to load genres')
    }

    const result = await response.json()

    if (version !== requestVersion) return

    availableGenres.value = result.availableGenres
    preferredGenres.value = result.preferredGenres
    loaded.value = true
  } catch {
    if (version === requestVersion) {
      error.value = 'preferredGenres.loadError'
    }
  } finally {
    if (version === requestVersion) {
      loading.value = false
    }
  }
}

function toggleGenre(genre: string) {
  saved.value = false
  error.value = ''

  if (preferredGenres.value.includes(genre)) {
    preferredGenres.value = preferredGenres.value.filter(
      (item) => item !== genre,
    )
  } else {
    preferredGenres.value.push(genre)
  }
}

async function saveGenres() {
  if (!loaded.value || saving.value || !currentUser.value) return

  const version = requestVersion

  saving.value = true
  error.value = ''
  saved.value = false

  try {
    const response = await fetch('/api/preferred-genres', {
      method: 'PUT',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        genres: preferredGenres.value,
      }),
    })

    if (!response.ok) {
      throw new Error('Failed to save genres')
    }

    const result = await response.json()

    if (version !== requestVersion) return

    preferredGenres.value = result.preferredGenres
    saved.value = true
  } catch {
    if (version === requestVersion) {
      error.value = 'preferredGenres.saveError'
    }
  } finally {
    if (version === requestVersion) {
      saving.value = false
    }
  }
}

watch(
  () => currentUser.value?.id,
  loadGenres,
  { immediate: true },
)
</script>

<template>
  <section
    v-if="currentUser"
    class="preferred-genres"
    aria-labelledby="genres-title"
  >
    <h3 id="genres-title">
      {{ t('preferredGenres.title') }}
    </h3>

    <p class="genres-description">
      {{ t('preferredGenres.description') }}
    </p>

    <p v-if="loading" role="status">
      {{ t('preferredGenres.loading') }}
    </p>

    <p v-if="error" class="genres-error" role="alert">
      {{ t(error) }}
    </p>

    <button
      v-if="error && !loaded"
      type="button"
      @click="loadGenres"
    >
      {{ t('preferredGenres.retry') }}
    </button>

    <template v-if="loaded">
      <div class="genres-list">
        <button
          v-for="genre in availableGenres"
          :key="genre"
          type="button"
          class="genre-chip"
          :aria-pressed="preferredGenres.includes(genre)"
          :disabled="saving"
          @click="toggleGenre(genre)"
        >
          {{ translateGenre(genre) }}

          <span
            v-if="preferredGenres.includes(genre)"
            aria-hidden="true"
          >
            ✓
          </span>
        </button>
      </div>

      <p class="genres-count">
        {{ t('preferredGenres.selected', {
          count: preferredGenres.length,
        }) }}
      </p>

      <button
        type="button"
        class="save-genres"
        :disabled="saving"
        @click="saveGenres"
      >
        {{
          saving
            ? t('preferredGenres.saving')
            : t('preferredGenres.save')
        }}
      </button>

      <p v-if="saved" class="genres-success" role="status">
        {{ t('preferredGenres.saved') }}
      </p>
    </template>
  </section>
</template>

<style scoped>
.preferred-genres {
  margin-top: 24px;
  padding-top: 20px;
  border-top: 1px solid #44364f;
}

.preferred-genres h3 {
  margin: 0 0 8px;
  font-size: 18px;
  color: #f2f2f3;
}

.genres-description {
  margin: 0 0 18px;
  color: #bcb4cb;
  font-size: 14px;
  line-height: 1.6;
}

.genres-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.genres-list .genre-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: auto;
  max-width: 100%;
  min-height: 44px;
  margin: 0;
  padding: 10px 16px;
  border: 1px solid #5d5068;
  border-radius: 24px;
  background: #211a29;
  color: #e5dcf1;
  font-size: 14px;
  font-weight: 500;
  overflow-wrap: anywhere;
  cursor: pointer;
  transition:
    background 0.2s ease,
    border-color 0.2s ease,
    color 0.2s ease;
}

.genres-list .genre-chip:hover:not(:disabled) {
  background: #392849;
  border-color: #b6a0ff;
}

.genres-list .genre-chip[aria-pressed='true'] {
  background: #c4b5fd;
  border-color: #c4b5fd;
  color: #20152f;
  font-weight: 700;
}

.genres-list .genre-chip[aria-pressed='true']:hover:not(:disabled) {
  background: #ddd6fe;
}

.genre-chip:focus-visible {
  outline: 2px solid #c4b5fd;
  outline-offset: 3px;
}

.genres-count {
  margin: 16px 0;
  color: #b6a0ff;
  font-size: 13px;
  font-weight: 600;
}

.preferred-genres .save-genres {
  width: 100%;
  min-height: 46px;
  margin: 0;
  padding: 12px 16px;
  border: 1px solid #a78bfa;
  border-radius: 10px;
  background: transparent;
  color: #c4b5fd;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.preferred-genres .save-genres:hover:not(:disabled) {
  background: #392849;
}

.preferred-genres button:disabled {
  opacity: 0.5;
  cursor: wait;
}

.genres-success {
  margin: 12px 0 0;
  color: #86efac;
  font-size: 14px;
}

.genres-error {
  margin: 12px 0;
  color: #fda4af;
  font-size: 14px;
}

@media (max-width: 600px) {
  .genres-list {
    gap: 6px;
  }

  .genres-list .genre-chip {
    padding: 10px 12px;
    font-size: 13px;
  }

  .preferred-genres h3 {
    font-size: 17px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .genres-list .genre-chip {
    transition: none;
  }
}
</style>