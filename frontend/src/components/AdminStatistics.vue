<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

interface Entry {
  id: number
  name: string
  cinema?: string
  screenings: number
  booked: number
  capacity: number
}

type Group = 'movies' | 'halls' | 'hours'
const groups: Group[] = ['movies', 'halls', 'hours']
const { t, n } = useI18n()
const period = ref<'past' | 'upcoming'>('past')
const data = ref<Record<Group, Entry[]> | null>(null)
const status = ref<'loading' | 'ready' | 'error'>('loading')

watch(period, async (value, _previous, onCleanup) => {
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  status.value = 'loading'
  try {
    const response = await fetch('/api/admin/statistics?period=' + value, { signal: controller.signal })
    if (!response.ok) throw new Error('Statistics unavailable')
    const result = await response.json()
    if (controller.signal.aborted) return
    data.value = result
    status.value = 'ready'
  } catch {
    if (!controller.signal.aborted) status.value = 'error'
  }
}, { immediate: true })
</script>

<template>
  <section class="statistics" aria-labelledby="statistics-title">
    <h2 id="statistics-title">{{ t('admin.statistics.title') }}</h2>
    <label>
      {{ t('admin.statistics.period') }}
      <select v-model="period">
        <option value="past">{{ t('admin.statistics.past') }}</option>
        <option value="upcoming">{{ t('admin.statistics.upcoming') }}</option>
      </select>
    </label>
    <p>{{ t('admin.statistics.method') }}</p>
    <p v-if="status === 'loading'" role="status">{{ t('admin.statistics.loading') }}</p>
    <p v-else-if="status === 'error'" role="alert">{{ t('admin.statistics.error') }}</p>
    <div v-else-if="data" class="rankings">
      <section v-for="group in groups" :key="group">
        <h3>{{ t('admin.statistics.' + group) }}</h3>
        <p v-if="!data[group].length">{{ t('admin.statistics.empty') }}</p>
        <table v-else :aria-label="t('admin.statistics.' + group)">
          <thead><tr>
            <th scope="col">{{ t('admin.statistics.label.' + group) }}</th>
            <th scope="col">{{ t('admin.statistics.booked') }}</th>
            <th scope="col">{{ t('admin.statistics.screenings') }}</th>
            <th scope="col">{{ t('admin.statistics.occupancy') }}</th>
          </tr></thead>
          <tbody><tr v-for="entry in data[group]" :key="entry.id">
            <th scope="row">{{ entry.name }}<small v-if="entry.cinema">{{ entry.cinema }}</small></th>
            <td>{{ n(entry.booked) }}</td>
            <td>{{ n(entry.screenings) }}</td>
            <td>{{ entry.capacity ? n(entry.booked / entry.capacity, { style: 'percent', maximumFractionDigits: 1 }) : '—' }}</td>
          </tr></tbody>
        </table>
      </section>
    </div>
  </section>
</template>

<style scoped>
.statistics { margin-top: 24px; }
h2 { margin: 0 0 16px; }
label { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
select {
  min-height: 44px;
  padding: 8px;
  border: 1px solid #645478;
  border-radius: 10px;
  background: #19141f;
  color: inherit;
  font: inherit;
}
.rankings { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); }
.rankings section {
  min-width: 0;
  padding: 14px;
  border: 1px solid #44364f;
  border-radius: 14px;
  background: #19141f;
}
h3 { margin: 0 0 10px; }
table { width: 100%; border-collapse: collapse; text-align: left; font-size: .9rem; }
th, td { padding: 8px 4px; border-bottom: 1px solid #44364f; overflow-wrap: anywhere; }
td { font-variant-numeric: tabular-nums; }
small { display: block; color: #d4cddd; }
</style>
