<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ApiError, getMovies, saveAdminMovie, type Movie } from '../api'
import { movieBackdrop, movieSynopsis, movieTeaser, movieTrailer } from '../data/moviePresentation'
import AdminDataTable from './AdminDataTable.vue'

const { t } = useI18n()
const emit = defineEmits<{ saved: [created: boolean] }>()
const movies = ref<Movie[]>([])
const filter = ref('')
const selected = ref<Movie | null>(null)
const editing = ref(false)
const pending = ref(false)
const catalogueError = ref(false)
const showTable = ref(false)
const feedback = ref('')
const saved = ref(false)
const formKey = ref(0)
const ratings = ['All', '6+', '9+', '12+', '15+', '18+']
const sortedMovies = computed(() => [...movies.value]
  .sort((a, b) => a.title.localeCompare(b.title) || a.releaseYear - b.releaseYear))
const filteredMovies = computed(() => {
  const query = filter.value.trim().toLowerCase()
  return sortedMovies.value.filter(movie => movie.title.toLowerCase().includes(query))
})

async function loadMovies() {
  catalogueError.value = false
  try {
    movies.value = await getMovies()
  } catch {
    catalogueError.value = true
  }
}

onMounted(loadMovies)

function openEditor(movie: Movie | null) {
  selected.value = movie
  editing.value = true
  feedback.value = ''
  saved.value = false
  formKey.value++
}

function selectMovie(event: Event) {
  const select = event.target as HTMLSelectElement
  const movie = movies.value.find(item => item.id === Number(select.value))
  if (movie) openEditor(movie)
}

async function submit(event: Event) {
  if (pending.value) return
  const form = event.currentTarget as HTMLFormElement
  const data = new FormData(form)
  // Browsers include an empty File for optional file inputs.
  for (const field of ['poster', 'backdrop']) {
    const file = data.get(field)
    if (file instanceof File && file.size === 0) data.delete(field)
  }
  pending.value = true
  saved.value = false
  feedback.value = ''
  try {
    const previousId = selected.value?.id ?? null
    const { id } = await saveAdminMovie(previousId, data)
    emit('saved', previousId === null)
    await loadMovies()
    const updated = movies.value.find(movie => movie.id === id)
    if (updated && !catalogueError.value) openEditor(updated)
    else editing.value = false
    saved.value = true
  } catch (error) {
    feedback.value = error instanceof ApiError && error.status === 401 ? 'admin.signIn'
      : error instanceof ApiError && error.status === 403 ? 'admin.forbidden'
      : error instanceof ApiError && error.status === 409 ? 'admin.catalogue.scheduleConflict'
      : error instanceof ApiError && (error.status === 400 || error.status === 413)
        ? 'admin.catalogue.invalid' : 'admin.catalogue.saveError'
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <section class="movie-editor" aria-labelledby="movie-editor-title">
    <h2 id="movie-editor-title">{{ t('admin.catalogue.title') }}</h2>
    <button type="button" class="secondary table-toggle" :aria-expanded="showTable"
      aria-controls="admin-movies-table" @click="showTable = !showTable">
      {{ t(showTable ? 'admin.table.hide' : 'admin.table.movies') }}
    </button>
    <div v-if="showTable" id="admin-movies-table">
      <AdminDataTable v-if="sortedMovies.length" :label="t('admin.table.movies')">
        <thead><tr>
          <th scope="col">ID</th>
          <th scope="col">{{ t('admin.catalogue.movieTitle') }}</th>
          <th scope="col">{{ t('admin.catalogue.year') }}</th>
          <th scope="col">{{ t('admin.catalogue.genre') }}</th>
          <th scope="col">{{ t('admin.catalogue.director') }}</th>
          <th scope="col">{{ t('admin.catalogue.duration') }}</th>
          <th scope="col">{{ t('admin.catalogue.rating') }}</th>
          <th scope="col">{{ t('admin.table.details') }}</th>
        </tr></thead>
        <tbody>
          <tr v-for="movie in sortedMovies" :key="movie.id">
            <td>{{ movie.id }}</td><th scope="row">{{ movie.title }}</th>
            <td>{{ movie.releaseYear }}</td><td>{{ movie.genre }}</td><td>{{ movie.director }}</td>
            <td>{{ movie.duration }}</td><td>{{ movie.ageRating }}</td>
            <td>
              <details>
                <summary>{{ t('admin.table.details') }}</summary>
                <p><strong>{{ t('admin.catalogue.teaser') }}</strong><br />{{ movieTeaser(movie) }}</p>
                <p><strong>{{ t('admin.catalogue.description') }}</strong><br />{{ movieSynopsis(movie) }}</p>
                <p v-if="movieTrailer(movie)"><strong>{{ t('admin.catalogue.trailer') }}</strong><br />{{ movieTrailer(movie) }}</p>
                <p v-if="movie.poster"><strong>{{ t('admin.catalogue.poster') }}</strong><br />{{ movie.poster }}</p>
                <p v-if="movieBackdrop(movie)"><strong>{{ t('admin.catalogue.backdrop') }}</strong><br />{{ movieBackdrop(movie)?.src }}</p>
              </details>
            </td>
          </tr>
        </tbody>
      </AdminDataTable>
      <p v-else-if="!catalogueError">{{ t('admin.table.noMovies') }}</p>
    </div>
    <div class="movie-picker">
      <label>
        {{ t('admin.catalogue.search') }}
        <input v-model="filter" type="search" :disabled="pending" />
      </label>
      <label>
        {{ t('admin.catalogue.select') }}
        <select :value="selected?.id ?? ''" :disabled="pending" @change="selectMovie">
          <option value="" disabled>{{ t('admin.catalogue.select') }}</option>
          <option v-for="movie in filteredMovies" :key="movie.id" :value="movie.id">
            {{ movie.title }} ({{ movie.releaseYear }})
          </option>
        </select>
      </label>
      <button type="button" class="secondary" :disabled="pending" @click="openEditor(null)">
        {{ t('admin.catalogue.add') }}
      </button>
    </div>
    <p v-if="catalogueError" role="alert">{{ t('admin.catalogue.loadError') }}</p>

    <form v-if="editing" :key="formKey" @submit.prevent="submit">
      <h3>{{ t(selected ? 'admin.catalogue.edit' : 'admin.catalogue.add') }}</h3>
      <fieldset :disabled="pending">
        <label>
          {{ t('admin.catalogue.movieTitle') }}
          <input name="title" :value="selected?.title" required maxlength="255" />
        </label>
        <label>
          {{ t('admin.catalogue.genre') }}
          <input name="genre" :value="selected?.genre" required maxlength="255" placeholder="Drama / Adventure" />
        </label>
        <label>
          {{ t('admin.catalogue.director') }}
          <input name="director" :value="selected?.director" required maxlength="255" />
        </label>
        <label>
          {{ t('admin.catalogue.year') }}
          <input name="releaseYear" type="number" :value="selected?.releaseYear" required min="1800" max="2100" />
        </label>
        <label>
          {{ t('admin.catalogue.duration') }}
          <input name="duration" type="number" :value="selected?.duration" required min="1" max="1440" />
        </label>
        <label>
          {{ t('admin.catalogue.rating') }}
          <select name="ageRating" :value="selected?.ageRating ?? 'All'" required>
            <option v-for="rating in ratings" :key="rating">{{ rating }}</option>
          </select>
        </label>
        <label class="wide">
          {{ t('admin.catalogue.teaser') }}
          <input name="shortDescription" :value="selected ? movieTeaser(selected).slice(0, 120) : ''"
            required maxlength="120" />
        </label>
        <label class="wide">
          {{ t('admin.catalogue.description') }}
          <textarea name="description" rows="5" :value="selected ? movieSynopsis(selected) : ''"
            required maxlength="8000"></textarea>
        </label>
        <label class="wide">
          {{ t('admin.catalogue.trailer') }}
          <input name="trailer" type="url" :value="selected ? movieTrailer(selected) : ''" maxlength="1000" />
        </label>
        <p id="artwork-help" class="wide">{{ t('admin.catalogue.artworkHelp') }}</p>
        <label>
          {{ t('admin.catalogue.poster') }}
          <img v-if="selected?.poster" :src="selected.poster" alt="" class="poster-preview" />
          <input name="poster" type="file" accept="image/jpeg,image/png,image/webp" :required="!selected"
            aria-describedby="artwork-help" />
        </label>
        <label>
          {{ t('admin.catalogue.backdrop') }}
          <img v-if="selected && movieBackdrop(selected)" :src="movieBackdrop(selected)?.src" alt="" />
          <input name="backdrop" type="file" accept="image/jpeg,image/png,image/webp" :required="!selected"
            aria-describedby="artwork-help" />
        </label>
      </fieldset>
      <button type="submit" :disabled="pending">
        {{ t(pending ? 'admin.catalogue.saving' : 'admin.catalogue.save') }}
      </button>
    </form>

    <p v-if="feedback" role="alert">{{ t(feedback) }}</p>
    <p v-if="saved" role="status">{{ t('admin.catalogue.saved') }}</p>
  </section>
</template>

<style scoped>
.table-toggle {
  margin-bottom: 16px;
}

.movie-editor {
  margin-top: 24px;
  padding: clamp(16px, 4vw, 24px);
  border: 1px solid #44364f;
  border-radius: 16px;
  background: #19141f;
}

h2, h3 {
  margin: 0 0 16px;
}

.movie-picker, fieldset {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
  gap: 16px;
}

.movie-picker {
  align-items: end;
}

form {
  margin-top: 24px;
  padding-top: 24px;
  border-top: 1px solid #44364f;
}

fieldset {
  min-width: 0;
  margin: 0 0 16px;
  padding: 0;
  border: 0;
}

label {
  display: grid;
  min-width: 0;
  align-content: start;
  gap: 8px;
}

.wide {
  grid-column: 1 / -1;
}

input, select, textarea, button {
  min-width: 0;
  min-height: 44px;
  padding: 8px 12px;
  border: 1px solid #645478;
  border-radius: 10px;
  background: #110e17;
  color: #f2f2f3;
  font: inherit;
}

textarea {
  resize: vertical;
}

img {
  max-width: 100%;
  max-height: 112px;
  object-fit: contain;
  object-position: left;
}

.poster-preview {
  max-width: 80px;
}

#artwork-help {
  margin: 0;
  color: #d4cddd;
}

button {
  background: #c4b5fd;
  color: #20152f;
  font-weight: 700;
  cursor: pointer;
}

button.secondary {
  justify-self: start;
  background: #30233f;
  color: #f2f2f3;
}

button:disabled {
  opacity: 0.6;
  cursor: wait;
}
</style>
