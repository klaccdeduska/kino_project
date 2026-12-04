<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { currentUser } from '../stores/auth'

const { t } = useI18n()
const year = new Date().getFullYear()
</script>

<template>
  <footer class="site-footer">
    <div class="footer-inner">
      <div class="footer-links">
        <RouterLink class="brand" to="/" aria-label="BUBLIKI Cinema"
          >BUBLIKI <span>CINEMA</span></RouterLink
        >
        <nav :aria-label="t('footer.navigation')">
          <div>
            <h2>{{ t('footer.explore') }}</h2>
            <RouterLink to="/#featured">{{ t('nav.showtimes') }}</RouterLink>
            <RouterLink to="/#movies">{{ t('nav.movies') }}</RouterLink>
            <RouterLink to="/#cinemas">{{ t('cinemaDirectory.title') }}</RouterLink>
          </div>
          <div>
            <h2>{{ t('footer.account') }}</h2>
            <RouterLink to="/my-tickets">{{ t('nav.tickets') }}</RouterLink>
            <RouterLink v-if="currentUser" to="/account">{{
              t('nav.profile')
            }}</RouterLink>
            <RouterLink v-else to="/login">{{ t('nav.login') }}</RouterLink>
          </div>
        </nav>
      </div>
      <div class="footer-bottom">© {{ year }} BUBLIKI Cinema</div>
    </div>
  </footer>
</template>

<style scoped>
.site-footer {
  padding: clamp(24px, 5vw, 64px) clamp(16px, 5vw, 64px) 0;
  border-top: 1px solid #342a40;
  background: #100e15;
  color: #f2edf8;
}

.footer-inner {
  max-width: 1280px;
  margin: 0 auto;
}

.footer-links {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 28px;
  padding: 0 0 32px;
}
.brand {
  justify-self: start;
  font-size: 1.35rem;
  font-weight: 800;
  letter-spacing: 0.05em;
}
.brand span {
  color: #c4b5fd;
  font-size: 0.8em;
}
.footer-links nav {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 20px;
}
.footer-links nav div {
  display: grid;
  align-content: start;
  gap: 10px;
}
.footer-links nav h2 {
  margin: 0 0 3px;
  font-size: 0.9rem;
}
.footer-links a {
  color: inherit;
  text-decoration: none;
}
.footer-links nav a {
  justify-self: start;
  color: #d3c7df;
}
.footer-links a:hover {
  text-decoration: underline;
}
.site-footer :focus-visible {
  outline: 2px solid #e4d7ff;
  outline-offset: 3px;
}
.footer-bottom {
  padding: 16px 0 20px;
  border-top: 1px solid #342a40;
  color: #bfb2ca;
  font-size: 0.875rem;
}

@media (max-width: 680px) {
  .footer-links {
    grid-template-columns: 1fr;
  }
}
</style>
