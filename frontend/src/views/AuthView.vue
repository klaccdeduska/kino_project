<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { currentUser, loadCurrentUser } from '../stores/auth'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const isRegister = computed(() => route.name === 'register')

const email = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)

async function submit() {
  if (loading.value) return

  error.value = ''
  loading.value = true

  // Запоминаем режим, в котором начался запрос.
  const registering = isRegister.value

  try {
    const action = registering ? 'register' : 'login'
    const response = await fetch(`/api/auth/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        email: email.value,
        password: password.value,
      }),
    })

    if (!response.ok) {
      switch (response.status) {
        case 400:
          error.value = 'auth.invalidInput'
          break
        case 401:
          error.value = 'auth.invalidCredentials'
          break
        case 409:
          error.value = registering
            ? 'auth.emailTaken'
            : 'auth.loginError'
          break
        case 429:
          error.value = 'auth.tooManyRequests'
          break
        default:
          error.value = registering
            ? 'auth.registerError'
            : 'auth.loginError'
      }
      return
    }

    if (registering) {
      await router.push({ name: 'login', query: route.query })
      return
    }

    await loadCurrentUser()

    if (!currentUser.value) {
      error.value = 'auth.sessionError'
      return
    }

    const reviewMovie = route.query.reviewMovie
    if (typeof reviewMovie === 'string' && /^[1-9]\d*$/.test(reviewMovie)) {
      await router.replace({ name: 'movie', params: { movieId: reviewMovie } })
    } else {
      const next = route.query.next
      await router.replace({ name: next === 'payment' || next === 'gift-cards' ? next : 'movies' })
    }
  } catch {
    error.value = 'auth.connectionError'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="account-page">
    <h1>{{ t(isRegister ? 'auth.register' : 'auth.signIn') }}</h1>

    <form @submit.prevent="submit">
      <label for="email">{{ t('auth.email') }}</label>
      <input
        id="email"
        v-model.trim="email"
        type="email"
        autocomplete="email"
        required
      />

      <label for="password">{{ t('auth.password') }}</label>
      <input
        id="password"
        v-model="password"
        type="password"
        :autocomplete="isRegister ? 'new-password' : 'current-password'"
        minlength="8"
        required
      />

      <p v-if="error" role="alert">{{ t(error) }}</p>

      <button type="submit" :disabled="loading">
        {{
          t(
            loading
              ? 'auth.waiting'
              : isRegister
                ? 'auth.registerAction'
                : 'auth.signIn',
          )
        }}
      </button>
    </form>

    <p v-if="isRegister">
      {{ t('auth.alreadyRegistered') }}
      <RouterLink :to="{ name: 'login', query: route.query }">{{ t('auth.signIn') }}</RouterLink>
    </p>

    <p v-else class="auth-links">
      <span>{{ t('auth.noAccount') }}</span>
      <RouterLink :to="{ name: 'register', query: route.query }">
        {{ t('auth.registerAction') }}
      </RouterLink>
    </p>
  </main>
</template>
