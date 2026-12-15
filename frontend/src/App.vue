<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterView, useRoute, useRouter } from 'vue-router'
import SiteHeader from './components/SiteHeader.vue'
import SiteFooter from './components/SiteFooter.vue'

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const programmeRouteKey = computed(() =>
  route.name === 'showtimes' || route.name === 'movie-catalogue' ? route.name : undefined,
)

const backFallback = computed(() => {
  if (route.path === '/' || route.name === 'cinema' || route.name === 'payment') return null
  if (route.name === 'movie') return { name: 'movie-catalogue' }
  if (route.name === 'tickets') return '/my-tickets'
  if (route.name === 'upcoming-movie') {
    const fromHome = window.history.state?.upcomingFromHome === true
    return {
      name: fromHome ? 'movies' : 'upcoming',
      hash: fromHome ? '#upcoming-title' : undefined,
    }
  }
  if (route.name === 'booking' && typeof route.params.movieId === 'string') {
    return `/movies/${encodeURIComponent(route.params.movieId)}`
  }
  return '/'
})
function goBack() {
  const previous = router.options.history.state.back
  if (typeof previous === 'string' && previous.startsWith('/') &&
      !previous.startsWith('//') && router.resolve(previous).matched.length) {
    router.back()
  } else if (backFallback.value) {
    void router.replace(backFallback.value)
  }
}
</script>

<template>
  <SiteHeader />
  <div class="site-content">
    <div v-if="backFallback" class="site-back">
      <button type="button" @click="goBack">
        <span aria-hidden="true">←</span> {{ t('nav.back') }}
      </button>
    </div>
    <RouterView v-slot="{ Component }">
      <KeepAlive include="MoviesView">
        <component :is="Component" :key="programmeRouteKey" />
      </KeepAlive>
    </RouterView>
  </div>
  <SiteFooter />
</template>

<style>
html {
  color-scheme: dark;
  background: #0d0d0f;
}

body {
  margin: 0;
  font-family: Arial, sans-serif;
  background: #0d0d0f;
  color: #f2f2f3;
}

* {
  box-sizing: border-box;
}

#app {
  display: flex;
  min-height: 100vh;
  flex-direction: column;
}

.site-content {
  position: relative;
  flex: 1;
}

.site-back {
  max-width: 1200px;
  margin: 0 auto;
  padding: 16px 24px 0;
}

.site-content:has(> .movie-page > .movie-banner) > .site-back {
  position: absolute;
  z-index: 1;
  inset: 0 0 auto;
  padding-inline: clamp(16px, 4vw, 40px);
  pointer-events: none;
}

.site-back button {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding: 8px 14px;
  border: 1px solid #5d5068;
  border-radius: 8px;
  color: #e9dcff;
  background: #19141f;
  font: inherit;
  text-decoration: none;
  cursor: pointer;
}

.site-back button:hover {
  background: #2a2134;
}

.site-back button:focus-visible {
  outline: 2px solid #c4b5fd;
  outline-offset: 3px;
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.account-page {
  max-width: 460px;
  margin: 32px auto;
  padding: clamp(16px, 5vw, 32px);
  border: 1px solid #44364f;
  border-radius: 16px;
  background: #19141f;
}

.account-page h1 {
  margin: 0 0 24px;
}

.account-page form {
  display: grid;
  gap: 10px;
}

.account-page form label:has(input),
.account-page form label:has(select) {
  display: grid;
  gap: 6px;
}

.account-page :is(input, select, button) {
  width: 100%;
  min-height: 42px;
  padding: 8px 12px;
  border: 1px solid #5d5068;
  border-radius: 8px;
  color: inherit;
  background: #211a29;
  font: inherit;
}

.account-page button {
  margin-top: 8px;
  background: #c4b5fd;
  color: #20152f;
  font-weight: 700;
  cursor: pointer;
}

.account-page button:disabled {
  opacity: 0.65;
  cursor: wait;
}

.account-page a {
  color: #c4b5fd;
}

.account-page :focus-visible {
  outline: 2px solid #c4b5fd;
  outline-offset: 3px;
}

@media (max-width: 492px) {
  .account-page {
    margin: 24px 16px;
  }
}
</style>
