<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import AdminPricing from '../components/AdminPricing.vue'
import AdminAccounts from '../components/AdminAccounts.vue'
import AdminMovies from '../components/AdminMovies.vue'
import AdminSessions from '../components/AdminSessions.vue'
import AdminStatistics from '../components/AdminStatistics.vue'
import TicketCheckView from './TicketCheckView.vue'
import { currentUser } from '../stores/auth'

interface AdminOverview {
  movies: number
  upcomingSessions: number
  users: number
}

const { t } = useI18n()
const route = useRoute()
const sections = ['overview', 'movies', 'screenings', 'pricing', 'ticketCheck', 'accounts'] as const
const visibleSections = computed(() =>
  sections.filter(section => section !== 'accounts' || currentUser.value?.role === 'owner'),
)
const activeSection = computed(() =>
  visibleSections.value.find(section => section === route.query.section) ?? 'overview',
)
const overview = ref<AdminOverview | null>(null)
const moviesVersion = ref(0)
const status = ref<'loading' | 'signIn' | 'forbidden' | 'error' | 'ready'>('loading')

function onMovieSaved(created: boolean) {
  moviesVersion.value++
  if (created && overview.value) overview.value.movies++
}

onMounted(async () => {
  try {
    const response = await fetch('/api/admin/overview', { credentials: 'include' })
    if (response.status === 401) {
      status.value = 'signIn'
    } else if (response.status === 403) {
      status.value = 'forbidden'
    } else if (response.ok) {
      overview.value = await response.json()
      status.value = 'ready'
    } else {
      status.value = 'error'
    }
  } catch {
    status.value = 'error'
  }
})
</script>

<template>
  <main class="admin-page">
    <h1>{{ t('admin.title') }}</h1>
    <p v-if="status === 'loading'" role="status">{{ t('admin.loading') }}</p>
    <p v-else-if="status === 'signIn'">
      {{ t('admin.signIn') }}
      <RouterLink to="/login">{{ t('nav.login') }}</RouterLink>
    </p>
    <p v-else-if="status === 'forbidden'" role="alert">{{ t('admin.forbidden') }}</p>
    <p v-else-if="status === 'error'" role="alert">{{ t('admin.error') }}</p>
    <template v-else-if="overview">
      <nav class="admin-navigation" :aria-label="t('admin.sections.navigation')">
        <RouterLink v-for="section in visibleSections" :key="section"
          :to="{ name: 'admin', query: section === 'overview' ? {} : { section } }"
          :aria-current="activeSection === section ? 'page' : undefined">
          {{ t('admin.sections.' + section) }}
        </RouterLink>
      </nav>
      <dl v-show="activeSection === 'overview'" class="overview">
        <div>
          <dt>{{ t('admin.movies') }}</dt>
          <dd>{{ overview.movies }}</dd>
        </div>
        <div>
          <dt>{{ t('admin.upcomingSessions') }}</dt>
          <dd>{{ overview.upcomingSessions }}</dd>
        </div>
        <div>
          <dt>{{ t('admin.users') }}</dt>
          <dd>{{ overview.users }}</dd>
        </div>
      </dl>
      <AdminStatistics v-if="activeSection === 'overview'" />
      <TicketCheckView v-if="activeSection === 'ticketCheck'" embedded />
      <KeepAlive>
        <AdminMovies v-if="activeSection === 'movies'" @saved="onMovieSaved" />
        <AdminSessions v-else-if="activeSection === 'screenings'" :movies-version="moviesVersion"
          @changed="delta => { if (overview) overview.upcomingSessions += delta }" />
        <AdminPricing v-else-if="activeSection === 'pricing'" />
        <AdminAccounts v-else-if="activeSection === 'accounts'" />
      </KeepAlive>
    </template>
  </main>
</template>

<style scoped>
.admin-page {
  max-width: 1200px;
  margin: 0 auto;
  padding: 32px 24px;
}

h1 {
  margin: 0 0 24px;
}

a {
  color: #c4b5fd;
}

.admin-navigation {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 20px;
}

.admin-navigation a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 8px 14px;
  border: 1px solid #44364f;
  border-radius: 10px;
  text-decoration: none;
}

.admin-navigation a[aria-current='page'] {
  border-color: #c4b5fd;
  background: #c4b5fd;
  color: #20152f;
}

.overview {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
  gap: 16px;
  margin: 0;
}

.overview > div {
  padding: 24px;
  border: 1px solid #44364f;
  border-radius: 16px;
  background: #19141f;
}

dt {
  color: #d4cddd;
}

dd {
  margin: 10px 0 0;
  font-size: 2rem;
  font-weight: 700;
}
</style>
