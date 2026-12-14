<script setup lang="ts">
import { ref, watch } from 'vue'
import { currentUser } from '../stores/auth'
import { useI18n } from 'vue-i18n'
import { setLocale } from '../i18n'

const name = ref('')
const email = ref('')
const dateOfBirth = ref('')
const today = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Tallinn',
}).format(new Date())
const language = ref<'et' | 'ru' | 'en'>('et')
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

      <button type="submit">{{ t('profile.save') }}</button>
    </form>
  </main>
</template>
