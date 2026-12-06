<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AdminDataTable from './AdminDataTable.vue'
import { getAdminSessionTable, type AdminSessionTableRow } from '../api'
import { formatCinemaLocation, formatSessionDate } from '../utils/session'

const props = defineProps<{ revision: number }>()
const { t } = useI18n()
const rows = ref<AdminSessionTableRow[]>([])
const page = ref(1)
const hasNext = ref(false)
const loading = ref(false)
const failed = ref(false)
let request = 0

async function load(targetPage: number) {
  const current = ++request
  loading.value = true
  failed.value = false
  try {
    const result = await getAdminSessionTable(targetPage)
    if (current !== request) return
    rows.value = result.rows
    page.value = targetPage
    hasNext.value = result.hasNext
  } catch {
    if (current === request) failed.value = true
  } finally {
    if (current === request) loading.value = false
  }
}

watch(() => props.revision, () => { void load(page.value) }, { immediate: true })
</script>

<template>
  <div>
    <p v-if="loading" role="status">{{ t('admin.schedule.loading') }}</p>
    <p v-if="failed" role="alert">{{ t('admin.schedule.loadError') }}</p>
    <p v-if="!loading && !failed && !rows.length">{{ t('admin.table.noSessions') }}</p>
    <AdminDataTable v-if="rows.length" :label="t('admin.table.sessions')">
      <thead><tr>
        <th scope="col">ID</th>
        <th scope="col">{{ t('admin.catalogue.movieTitle') }}</th>
        <th scope="col">{{ t('admin.schedule.date') }}</th>
        <th scope="col">{{ t('admin.schedule.time') }}</th>
        <th scope="col">{{ t('admin.schedule.hall') }}</th>
        <th scope="col">{{ t('admin.schedule.language') }}</th>
        <th scope="col">{{ t('admin.table.subtitles') }}</th>
        <th scope="col">{{ t('admin.schedule.format') }}</th>
        <th scope="col">{{ t('admin.table.status') }}</th>
        <th scope="col">{{ t('admin.table.bookings') }}</th>
      </tr></thead>
      <tbody>
        <tr v-for="session in rows" :key="session.id">
          <td>{{ session.id }}</td><th scope="row">{{ session.movieTitle }}</th>
          <td>{{ formatSessionDate(session.date) }}</td><td>{{ session.time }}</td>
          <td>{{ formatCinemaLocation(session) || session.hallName }}</td>
          <td>{{ session.language }}</td><td>{{ session.subtitles ?? '—' }}</td><td>{{ session.format }}</td>
          <td>{{ t(session.upcoming ? 'admin.table.future' : 'admin.table.past') }}</td>
          <td>{{ session.hasBookings ? t('admin.schedule.hasBookings') : '—' }}</td>
        </tr>
      </tbody>
    </AdminDataTable>
    <div class="table-pagination" v-if="rows.length || page > 1 || failed">
      <button type="button" :disabled="loading || page === 1" @click="load(page - 1)">{{ t('admin.table.back') }}</button>
      <span role="status">{{ t('admin.table.page', { page }) }}</span>
      <button type="button" :disabled="loading || !hasNext" @click="load(page + 1)">{{ t('admin.table.next') }}</button>
      <button v-if="failed" type="button" @click="load(page)">{{ t('admin.table.retry') }}</button>
    </div>
  </div>
</template>

<style scoped>
.table-pagination {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}

button {
  min-height: 44px;
  padding: 8px 12px;
  border: 1px solid #645478;
  border-radius: 10px;
  background: #30233f;
  color: #f2f2f3;
  font: inherit;
}

button:disabled {
  opacity: 0.6;
}
</style>
