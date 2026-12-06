<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  ApiError, createAdminSession, getAdminHalls, getAdminSessions, getMovies, removeAdminSession,
  type AdminHall, type AdminSession, type Movie,
} from '../api'
import { formatCinemaLocation, formatSessionDate } from '../utils/session'
import AdminSessionTable from './AdminSessionTable.vue'

const props = defineProps<{ moviesVersion: number }>()
const emit = defineEmits<{ changed: [delta: number] }>()
const { t } = useI18n()
const movies = ref<Movie[]>([])
const halls = ref<AdminHall[]>([])
const hallId = ref<number | ''>('')
const dateInput = ref<HTMLInputElement | null>(null)
const draftDate = ref('')
const draftTime = ref('')
const draftLanguage = ref('English')
const draftSubtitles = ref('')
const requestedFormat = ref('2D')
const hallRequires3d = computed(() => Boolean(halls.value.find((hall) => hall.id === hallId.value)?.supports3d))
const filter = ref('')
const movieId = ref<number | ''>('')
const sessions = ref<AdminSession[]>([])
const showTable = ref(false)
const tableRevision = ref(0)
const screeningDate = ref('')
const screeningHall = ref<number | ''>('')
const confirming = ref<number | null>(null)
const loading = ref(false)
const busy = ref(false)
const catalogueError = ref(false)
const listError = ref(false)
const notice = ref('')
const error = ref('')
let listRequest = 0
const filteredSessions = computed(() => sessions.value.filter(session =>
  (!screeningDate.value || session.date === screeningDate.value) &&
  (!screeningHall.value || session.hallId === screeningHall.value),
))
const screeningHalls = computed(() => Array.from(
  new Map(sessions.value.map(session => [session.hallId, session])).values(),
))

watch([screeningDate, screeningHall], () => { confirming.value = null })

function resetScreeningFilters() {
  screeningDate.value = ''
  screeningHall.value = ''
}

const matchingMovies = computed(() => {
  const query = filter.value.trim().toLowerCase()
  return movies.value.filter(movie => movie.id === movieId.value || movie.title.toLowerCase().includes(query))
    .sort((a, b) => a.title.localeCompare(b.title) || a.releaseYear - b.releaseYear)
})

async function loadOptions() {
  catalogueError.value = false
  try {
    const [availableMovies, availableHalls] = await Promise.all([getMovies(), getAdminHalls()])
    movies.value = availableMovies
    halls.value = availableHalls
  } catch {
    catalogueError.value = true
  }
}

onMounted(loadOptions)
watch(() => props.moviesVersion, loadOptions)

async function loadSessions() {
  const id = movieId.value
  const request = ++listRequest
  listError.value = false
  if (!id) {
    sessions.value = []
    loading.value = false
    return
  }
  loading.value = true
  try {
    const result = await getAdminSessions(id)
    if (request === listRequest) {
      sessions.value = result
      if (screeningHall.value && !result.some(session => session.hallId === screeningHall.value)) {
        screeningHall.value = ''
      }
    }
  } catch {
    if (request === listRequest) listError.value = true
  } finally {
    if (request === listRequest) loading.value = false
  }
}

watch(movieId, () => {
  resetScreeningFilters()
  sessions.value = []
  confirming.value = null
  error.value = ''
  notice.value = ''
  void loadSessions()
})

async function changeSchedule(action: () => Promise<void>, delta: 1 | -1) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  notice.value = ''
  confirming.value = null
  try {
    await action()
    tableRevision.value++
    emit('changed', delta)
    notice.value = delta === 1 ? 'admin.schedule.created' : 'admin.schedule.deleted'
  } catch (failure) {
    error.value = failure instanceof ApiError && failure.status === 401 ? 'admin.signIn'
      : failure instanceof ApiError && failure.status === 403 ? 'admin.forbidden'
      : failure instanceof ApiError && failure.status === 409
        ? (delta === 1 ? 'admin.schedule.slotConflict' : 'admin.schedule.deleteConflict')
        : 'admin.schedule.saveError'
  } finally {
    await loadSessions()
    busy.value = false
  }
}

function create(event: Event) {
  const id = movieId.value
  if (!id) return
  const data = new FormData(event.currentTarget as HTMLFormElement)
  void changeSchedule(() => createAdminSession({
    movieId: id,
    hallId: Number(data.get('hallId')),
    date: String(data.get('date')),
    time: String(data.get('time')),
    language: String(data.get('language')),
    subtitles: String(data.get('subtitles')).trim(),
    format: hallRequires3d.value ? '3D' : requestedFormat.value,
  }), 1)
}

async function copyScreening(session: AdminSession) {
  hallId.value = halls.value.some(hall => hall.id === session.hallId) ? session.hallId : ''
  draftDate.value = ''
  draftTime.value = session.time
  draftLanguage.value = session.language
  draftSubtitles.value = session.subtitles ?? ''
  requestedFormat.value = session.format
  confirming.value = null
  notice.value = 'admin.schedule.copied'
  error.value = ''
  await nextTick()
  dateInput.value?.focus()
}
</script>

<template>
  <section class="schedule-panel" aria-labelledby="schedule-panel-title">
    <h2 id="schedule-panel-title">{{ t('admin.schedule.title') }}</h2>
    <button type="button" class="secondary table-toggle" :aria-expanded="showTable"
      aria-controls="admin-sessions-table" @click="showTable = !showTable">
      {{ t(showTable ? 'admin.table.hide' : 'admin.table.sessions') }}
    </button>
    <div v-if="showTable" id="admin-sessions-table">
      <AdminSessionTable :revision="tableRevision" />
    </div>
    <div class="schedule-grid">
      <label>
        {{ t('admin.catalogue.search') }}
        <input v-model="filter" type="search" :disabled="busy" />
      </label>
      <label>
        {{ t('admin.schedule.movie') }}
        <select v-model="movieId" :disabled="busy">
          <option value="">{{ t('admin.catalogue.select') }}</option>
          <option v-for="movie in matchingMovies" :key="movie.id" :value="movie.id">
            {{ movie.title }} ({{ movie.releaseYear }})
          </option>
        </select>
      </label>
    </div>
    <p v-if="catalogueError" role="alert">{{ t('admin.schedule.loadError') }}</p>

    <template v-if="movieId">
      <form class="new-screening" @submit.prevent="create">
        <h3>{{ t('admin.schedule.add') }}</h3>
        <p>{{ t('admin.schedule.timezone') }}</p>
        <fieldset class="schedule-grid" :disabled="busy">
          <label>
            {{ t('admin.schedule.hall') }}
            <select v-model="hallId" name="hallId" required>
              <option value="">{{ t('admin.schedule.chooseHall') }}</option>
              <option v-for="hall in halls" :key="hall.id" :value="hall.id">
                {{ formatCinemaLocation(hall) || hall.name }}
              </option>
            </select>
          </label>
          <label>
            {{ t('admin.schedule.date') }}
            <input ref="dateInput" v-model="draftDate" name="date" type="date" required />
          </label>
          <label>
            {{ t('admin.schedule.time') }}
            <input v-model="draftTime" name="time" type="time" required />
          </label>
          <label>
            {{ t('admin.schedule.language') }}
            <input v-model="draftLanguage" name="language" required maxlength="50" />
          </label>
          <label>
            {{ t('admin.schedule.subtitles') }}
            <input v-model="draftSubtitles" name="subtitles" maxlength="100" />
          </label>
          <label>
            {{ t('admin.schedule.format') }}
            <input
              name="format"
              :value="hallRequires3d ? '3D' : requestedFormat"
              :readonly="hallRequires3d"
              required
              maxlength="20"
              @input="requestedFormat = ($event.target as HTMLInputElement).value"
            />
          </label>
        </fieldset>
        <button type="submit" :disabled="busy || !halls.length">{{ t('admin.schedule.add') }}</button>
      </form>

      <p v-if="notice" role="status">{{ t(notice) }}</p>
      <p v-if="error" role="alert">{{ t(error) }}</p>
      <h3 class="screenings-title">{{ t('admin.schedule.upcoming') }}</h3>
      <p v-if="loading" role="status">{{ t('admin.schedule.loading') }}</p>
      <p v-else-if="listError" role="alert">{{ t('admin.schedule.loadError') }}</p>
      <p v-else-if="!sessions.length">{{ t('admin.schedule.empty') }}</p>
      <template v-else>
        <div class="schedule-grid screening-filters">
          <label>
            {{ t('admin.schedule.filterDate') }}
            <input v-model="screeningDate" type="date" />
          </label>
          <label>
            {{ t('admin.schedule.filterHall') }}
            <select v-model="screeningHall">
              <option value="">{{ t('admin.schedule.allHalls') }}</option>
              <option v-for="session in screeningHalls" :key="session.hallId" :value="session.hallId">
                {{ formatCinemaLocation(session) || session.hallName }}
              </option>
            </select>
          </label>
          <button v-if="screeningDate || screeningHall" type="button" class="secondary"
            @click="resetScreeningFilters">{{ t('admin.schedule.resetFilters') }}</button>
        </div>
        <p role="status">{{ t('admin.schedule.filteredCount', { shown: filteredSessions.length, total: sessions.length }) }}</p>
        <p v-if="!filteredSessions.length">{{ t('admin.schedule.noMatches') }}</p>
        <ul v-else class="screenings">
        <li v-for="session in filteredSessions" :key="session.id">
          <div>
            <strong>{{ formatSessionDate(session.date) }} · {{ session.time }} · {{ formatCinemaLocation(session) }}</strong>
            <span class="screening-meta">{{ session.language }} · {{ session.format }}<template v-if="session.subtitles">
              · {{ t('admin.schedule.subtitleDetails', { subtitles: session.subtitles }) }}
            </template></span>
          </div>
          <div class="screening-actions">
          <button type="button" class="secondary" :disabled="busy" @click="copyScreening(session)">
            {{ t('admin.schedule.copy') }}
          </button>
          <span v-if="session.hasBookings">{{ t('admin.schedule.hasBookings') }}</span>
          <template v-else-if="confirming === session.id">
            <button type="button" class="danger" :disabled="busy"
              @click="changeSchedule(() => removeAdminSession(session.id), -1)">
              {{ t('admin.schedule.confirmDelete') }}
            </button>
            <button type="button" class="secondary" :disabled="busy" @click="confirming = null">
              {{ t('admin.schedule.cancel') }}
            </button>
          </template>
          <button v-else type="button" class="secondary" :disabled="busy"
            @click="confirming = session.id">{{ t('admin.schedule.remove') }}</button>
          </div>
        </li>
        </ul>
      </template>
    </template>
  </section>
</template>

<style scoped>
.table-toggle {
  margin-bottom: 16px;
}

.schedule-panel {
  margin-top: 24px;
  padding: clamp(16px, 4vw, 24px);
  border: 1px solid #44364f;
  border-radius: 16px;
  background: #19141f;
}

h2, h3 {
  margin: 0 0 16px;
}

.schedule-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
  gap: 16px;
}

fieldset {
  min-width: 0;
  margin: 0 0 16px;
  padding: 0;
  border: 0;
}

.new-screening, .screenings-title {
  margin-top: 24px;
}

.screening-filters {
  align-items: end;
}

.screening-filters button {
  justify-self: start;
}

label {
  display: grid;
  min-width: 0;
  gap: 8px;
}

input, select, button {
  min-width: 0;
  min-height: 44px;
  padding: 8px 12px;
  border: 1px solid #645478;
  border-radius: 10px;
  background: #110e17;
  color: #f2f2f3;
  font: inherit;
}

button {
  background: #c4b5fd;
  color: #20152f;
  font-weight: 700;
  cursor: pointer;
}

button.secondary, button.danger {
  background: #30233f;
  color: #f2f2f3;
}

button.danger {
  border-color: #b97088;
}

button:disabled {
  opacity: 0.6;
  cursor: wait;
}

.screenings {
  margin: 0;
  padding: 0;
  list-style: none;
}

.screenings li, .screening-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.screenings li {
  justify-content: space-between;
  border-top: 1px solid #44364f;
  padding: 12px 0;
  overflow-wrap: anywhere;
}

.screening-meta {
  display: block;
  margin-top: 4px;
  color: #d4cddd;
}
</style>
