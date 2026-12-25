<script setup lang="ts">
import { ref, watch } from 'vue'
import { currentUser } from '../stores/auth'
import { useI18n } from 'vue-i18n'
import { setLocale } from '../i18n'
import PreferredGenres from '../components/PreferredGenres.vue'
import { RouterLink } from 'vue-router'
import { useGiftWallet } from '../composables/useGiftWallet'
import { formatPrice } from '../booking/state'

const { balance, loading, failed } = useGiftWallet()

const name = ref('')
const email = ref('')
const dateOfBirth = ref('')
const today = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Tallinn',
}).format(new Date())
const language = ref<'et' | 'ru' | 'en'>('et')
const recommendationsEnabled = ref(true)
const message = ref('')
const error = ref('')
const { t } = useI18n()

watch(
  currentUser,
  (user) => {
    if (!user) return
    name.value = user.name ?? ''
    email.value = user.email
    dateOfBirth.value = user.dateOfBirth ?? ''
    language.value = user.language
    recommendationsEnabled.value = user.recommendationsEnabled
  },
  { immediate: true },
)

async function saveProfile() {
  error.value = ''
  message.value = ''

  try {
    const response = await fetch('/api/auth/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        name: name.value,
        dateOfBirth: dateOfBirth.value,
        language: language.value,
        recommendationsEnabled: recommendationsEnabled.value,
      }),
    })

    if (!response.ok) {
      error.value =
        response.status === 401
          ? 'profile.signInRequired'
          : response.status === 400
            ? 'profile.invalidData'
            : 'profile.saveError'
      return
    }

    const result = await response.json()

    Object.assign(currentUser.value ?? {}, result)
    setLocale(result.language)
    message.value = 'profile.saved'
  } catch {
    error.value = 'profile.saveError'
  }
}
</script>

<template>
  <main class="account-page">
    <h1>{{ t('profile.title') }}</h1>
    <RouterLink v-if="currentUser" class="wallet-link" to="/gift-cards#wallet">
      {{ t('gifts.wallet') }}
      <strong>{{ loading || failed ? '—' : formatPrice(balance) }} →</strong>
    </RouterLink>

    <p v-if="error" role="alert">{{ t(error) }}</p>
    <p v-if="message" role="status">{{ t(message) }}</p>

    <form @submit.prevent="saveProfile">
      <label>
        {{ t('profile.name') }}
        <input v-model="name" maxlength="100" />
      </label>

      <label>
        {{ t('profile.email') }}
        <input :value="email" type="email" disabled />
      </label>

      <label>
        {{ t('profile.dateOfBirth') }}
        <input v-model="dateOfBirth" type="date" min="1000-01-01" :max="today" autocomplete="bday" />
      </label>

      <label>
        {{ t('profile.language') }}
        <select v-model="language">
          <option value="et">Eesti</option>
          <option value="ru">Русский</option>
          <option value="en">English</option>
        </select>
      </label>
      <section class="preferences-section" aria-labelledby="preferences-title">
        <h2 id="preferences-title">
          {{ t('preferences.title') }}
        </h2>

        <label class="preference-toggle">
          <span class="preference-text">
            <strong>
              {{ t('preferences.recommendations') }}
            </strong>

            <small>
              {{ t('preferences.recommendationsDescription') }}
            </small>
          </span>

          <input v-model="recommendationsEnabled" type="checkbox" role="switch" />
        </label>

        <PreferredGenres />

      </section>

      <button type="submit">{{ t('profile.save') }}</button>
    </form>
  </main>
</template>
<style scoped>
.wallet-link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 20px;
  border: 1px solid #554467;
  padding: 18px;
  border-radius: 12px;
  background: linear-gradient(110deg, #35284e, #1b1622);
  color: #e6dfff;
  text-decoration: none;
}
.wallet-link:hover { border-color: #b7a0ff; }
.preferences-section {
  margin: 16px 0;
  padding-top: 20px;
  border-top: 1px solid #44364f;
}

.preferences-section h2 {
  margin: 0 0 16px;
  font-size: 20px;
  color: #f2f2f3;
}

.account-page form label.preference-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px;
  border: 1px solid #44364f;
  border-radius: 12px;
  background: #211a29;
  cursor: pointer;
}

.preference-text {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  overflow-wrap: anywhere;
}

.preference-text strong {
  font-size: 15px;
  color: #f2f2f3;
}

.preference-text small {
  color: #bcb4cb;
  font-size: 13px;
  line-height: 1.5;
}

.account-page form .preference-toggle input {
  appearance: none;
  position: relative;
  flex: 0 0 48px;
  width: 48px;
  height: 28px;
  min-height: 28px;
  margin: 0;
  padding: 0;
  border: none;
  border-radius: 20px;
  background: #64596e;
  cursor: pointer;
  transition: background 0.2s ease;
}

.preference-toggle input::before {
  content: '';
  position: absolute;
  top: 4px;
  left: 4px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: white;
  transition: transform 0.2s ease;
}

.account-page form .preference-toggle input:checked {
  background: #a78bfa;
}

.preference-toggle input:checked::before {
  transform: translateX(20px);
}

.preference-toggle input:focus-visible {
  outline: 2px solid #c4b5fd;
  outline-offset: 4px;
}

@media (max-width: 600px) {
  .account-page form label.preference-toggle {
    padding: 12px;
    gap: 12px;
  }

  .preference-text strong {
    font-size: 14px;
  }
}

@media (prefers-reduced-motion: reduce) {

  .account-page form .preference-toggle input,
  .preference-toggle input::before {
    transition: none;
  }
}
</style>
