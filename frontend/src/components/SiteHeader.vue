<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { currentUser, loadCurrentUser, logout } from '../stores/auth'
import { setLocale, type Locale } from '../i18n'
import { favorites, favoritesError, loadFavorites } from '../stores/favorites'

const router = useRouter()
const route = useRoute()
const { t, locale } = useI18n()
const localeSaveError = ref(false)
onMounted(() => void loadCurrentUser())

async function openMovieSearch() {
  const failure = await router.push({ name: 'movies', hash: '#movie-search' })
  if (failure && router.currentRoute.value.name !== 'movies') return
  await nextTick()
  const search = document.getElementById('movie-search')
  search?.focus({ preventScroll: true })
  search?.scrollIntoView({ block: 'start' })
}

async function changeLocale(event: Event) {
  const selectedLocale = (event.currentTarget as HTMLSelectElement)
    .value as Locale
  setLocale(selectedLocale)
  localeSaveError.value = false

  if (!currentUser.value) return

  try {
    const response = await fetch('/api/auth/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ language: selectedLocale }),
    })

    if (!response.ok) throw new Error('Could not save preferred language')
    currentUser.value.language = selectedLocale
  } catch (error) {
    localeSaveError.value = true
    console.error(error)
  }
}

async function signOut() {
  await logout()
  const page = router.currentRoute.value.name
  if (page === 'account' || page === 'admin') await router.replace('/')
}
</script>

<template>
  <header class="site-header">
    <nav class="site-navigation" :aria-label="t('nav.mainNavigation')">
      <RouterLink class="site-brand" to="/">BUBLIKI<span>CINEMA</span></RouterLink>
      <div class="account-links">
        <label class="locale-picker">
          <span class="visually-hidden">{{ t('nav.language') }}</span>
          <select :value="locale" :aria-label="t('nav.language')" @change="changeLocale">
            <option value="et">ET</option>
            <option value="ru">RU</option>
            <option value="en">EN</option>
          </select>
        </label>
        <RouterLink class="favorites-link" to="/favorites" :aria-label="t('favorites.title')" :title="t('favorites.title')">
          <svg width="21" height="21" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"
            :fill="favorites.length ? 'currentColor' : 'none'" aria-hidden="true">
            <path d="M12 21 3.8 13C-2 6.7 6.3-.4 12 6.2 17.7-.4 26 6.7 20.2 13Z"/>
          </svg>
        </RouterLink>
        <span v-if="localeSaveError" class="visually-hidden" role="status">
          {{ t('nav.languageSaveFailed') }}
        </span>
        <template v-if="currentUser">
          <RouterLink class="sign-in" to="/my-tickets">{{ t('nav.tickets') }}</RouterLink>
          <RouterLink class="sign-in" to="/account">{{ t('nav.profile') }}</RouterLink>
          <RouterLink v-if="currentUser.role === 'admin' || currentUser.role === 'owner'" class="sign-in" to="/admin">{{
            t('admin.title') }}</RouterLink>
          <button type="button" class="sign-in" @click="signOut">{{ t('nav.logout') }}</button>
        </template>
        <template v-else>
          <RouterLink class="sign-in" to="/login">{{ t('nav.login') }}</RouterLink>
          <RouterLink class="sign-up" to="/register">{{ t('nav.signUp') }}</RouterLink>
        </template>
      </div>
    </nav>
    <nav class="page-navigation" :aria-label="t('nav.pagesNavigation')">
      <div class="page-navigation-inner">
        <ul>
          <li>
            <RouterLink to="/" custom v-slot="{ href, navigate }">
              <a :href="href" :aria-current="route.fullPath === '/' ? 'page' : undefined" @click="navigate">{{
                t('nav.home')
                }}</a>
            </RouterLink>
          </li>
          <li>
            <RouterLink to="/showtimes" custom v-slot="{ href, navigate }">
              <a :href="href" :aria-current="route.name === 'showtimes' ? 'page' : undefined" @click="navigate">{{
                t('nav.showtimes') }}</a>
            </RouterLink>
          </li>
          <li>
            <RouterLink to="/movies" custom v-slot="{ href, navigate }">
              <a :href="href"
                :aria-current="route.name === 'movie-catalogue' || route.name === 'movie' ? 'page' : undefined"
                @click="navigate">{{ t('nav.movies') }}</a>
            </RouterLink>
          </li>
          <li>
            <RouterLink :to="{ name: 'upcoming' }" custom v-slot="{ href, navigate }">
              <a :href="href" :aria-current="route.name === 'upcoming' || route.name === 'upcoming-movie' ? 'page' : undefined"
                @click="navigate">{{ t('upcoming.title') }}</a>
            </RouterLink>
          </li>
          <li>
            <RouterLink to="/gift-cards">{{ t('gifts.nav') }}</RouterLink>
          </li>
          <li>
            <RouterLink to="/my-tickets">{{ t('nav.tickets') }}</RouterLink>
          </li>
          <li>
            <RouterLink to="/cinemas" custom v-slot="{ href, navigate }">
              <a :href="href" :aria-current="route.name === 'cinemas' || route.name === 'cinema' ? 'page' : undefined"
                @click="navigate">{{ t('cinemaDirectory.title') }}</a>
            </RouterLink>
          </li>
        </ul>
        <button type="button" class="search-button" :aria-label="t('nav.searchMovies')" :title="t('nav.searchMovies')"
          @click="openMovieSearch">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="7.5" />
            <path d="M16 16l5 5" />
          </svg>
        </button>
      </div>
    </nav>
  </header>
  <div v-if="favoritesError" role="alert" class="favorite-alert">
    {{ t('favorites.error') }}
    <button @click="loadFavorites">{{ t('favorites.retry') }}</button>
  </div>
</template>

<style scoped>
.account-links .favorites-link { display: inline-flex; align-items: center; color: #d3c4ff; }
.favorites-link:hover, .favorites-link.router-link-active { background: #362943; }
.favorite-alert { position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%); width: max-content; max-width: 90vw; z-index: 100; background: #382739; padding: 14px; border-radius: 12px; }
.favorite-alert button { background: transparent; color: #decaff; text-decoration: underline; border: 0; cursor: pointer; }
.site-header {
  border-bottom: 1px solid #342b40;
  background: #17131d;
  color: #f2f2f3;
}

.page-navigation {
  border-top: 1px solid #382e45;
  background: linear-gradient(180deg, #201a29, #19151f);
}

.page-navigation-inner {
  display: flex;
  align-items: center;
  gap: clamp(12px, 5vw, 68px);
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 24px;
}

.page-navigation-inner ul {
  display: flex;
  flex: 1;
  justify-content: space-between;
  gap: 16px;
  margin: 0;
  padding: 0;
  overflow-x: auto;
  scrollbar-width: thin;
  list-style: none;
}

.page-navigation a {
  position: relative;
  display: flex;
  align-items: center;
  min-height: 56px;
  padding: 0 8px;
  color: #ded7ea;
  font-size: 0.95rem;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
}

.page-navigation a::after {
  content: '';
  position: absolute;
  inset: auto 8px 0;
  height: 3px;
  border-radius: 3px 3px 0 0;
  background: #c4b5fd;
  box-shadow: 0 -3px 14px #b69aff70;
  transform: scaleX(0);
}

.page-navigation a:hover,
.page-navigation a[aria-current='page'] {
  color: #d3c4ff;
  background: linear-gradient(transparent, #b69aff12);
}

.page-navigation a:hover::after,
.page-navigation a[aria-current='page']::after {
  transform: scaleX(1);
}

@media (prefers-reduced-motion: no-preference) {
  .page-navigation a::after { transition: transform 180ms ease-out; }
  .page-navigation a, .search-button { transition: color 180ms, background-color 180ms; }
}

@media (max-width: 1100px) {
  .page-navigation-inner { gap: 12px; }
  .page-navigation-inner ul { gap: 12px; }
  .page-navigation a { padding-inline: 5px; font-size: 0.9rem; }
}

.page-navigation a:focus-visible,
.search-button:focus-visible {
  outline: 2px solid #c4b5fd;
  outline-offset: -2px;
}

@media (max-width: 600px) {
  .page-navigation-inner {
    padding-inline: 12px;
  }
}

.site-navigation {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: 16px;
  max-width: 1200px;
  min-height: 74px;
  margin: 0 auto;
  padding: 12px 24px;
}

.site-brand {
  justify-self: start;
  font-size: 24px;
  font-weight: 700;
  letter-spacing: 2px;
}

.site-brand span {
  display: block;
  margin-top: 2px;
  color: #c4b5fd;
  font-size: 9px;
  letter-spacing: 5px;
}

.site-navigation a {
  color: inherit;
  text-decoration: none;
}

.site-navigation a:focus-visible,
.account-links button:focus-visible,
.locale-picker select:focus-visible {
  outline: 2px solid #c4b5fd;
  outline-offset: 4px;
}

.account-links a,
.account-links button {
  padding: 10px 12px;
  border-radius: 8px;
  font-size: 14px;
  white-space: nowrap;
}

.sign-in:hover {
  background: #2c2337;
}

.search-button {
  display: grid;
  place-items: center;
  flex: 0 0 44px;
  height: 44px;
  padding: 0;
  border: 1px solid #524563;
  border-radius: 50%;
  background: #2b2337;
  color: #d3c4ff;
  cursor: pointer;
}

.search-button:hover {
  background-color: #c4b5fd;
  color: #20152f;
}

.account-links {
  display: flex;
  justify-self: end;
  align-items: center;
  gap: 8px;
}

.account-links button {
  color: inherit;
  background: none;
  border: 0;
  cursor: pointer;
}

.locale-picker select {
  min-height: 38px;
  padding: 8px 10px;
  border: 1px solid #5d5068;
  border-radius: 8px;
  color: inherit;
  background: #211a29;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.account-links .sign-up {
  background: #c4b5fd;
  color: #20152f;
  font-weight: 700;
}

.account-links .sign-up:hover {
  background: #d8cdff;
}

@media (max-width: 900px) {
  .site-navigation {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 12px;
    padding: 12px 16px;
  }

  .account-links {
    grid-column: 1 / -1;
    justify-self: stretch;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .account-links a,
  .account-links button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    padding: 10px 12px;
    font-size: 14px;
  }

  .locale-picker select {
    min-height: 44px;
    padding: 8px 10px;
    font-size: 16px;
  }
}

@media (max-width: 600px) {
  .site-navigation {
    gap: 10px;
    padding: 12px;
  }

  .site-brand {
    font-size: 20px;
  }

  .site-brand span {
    font-size: 8px;
    letter-spacing: 3px;
  }

  .account-links a,
  .account-links button {
    padding-inline: 10px;
  }

  .account-links {
    gap: 6px;
  }
}

@media print {
  .site-header {
    display: none;
  }
}
</style>
