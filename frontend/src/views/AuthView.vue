<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { currentUser, loadCurrentUser } from '../stores/auth'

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

  try {
    const action = isRegister.value ? 'register' : 'login'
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
      if (response.status >= 500) {
        error.value = isRegister.value
          ? 'The server could not create your account. Please try again later.'
          : 'The server could not complete sign-in. Please try again later.'
        return
      }

      const result = await response.json().catch(() => null)
      error.value = Array.isArray(result?.message)
        ? result.message.join(', ')
        : result?.message || 'Check your email and password and try again.'
      return
    }

    if (isRegister.value) {
      await router.push({ name: 'login' })
      return
    }

    await loadCurrentUser()
    if (!currentUser.value) {
      error.value = 'Could not verify your sign-in session. Please try signing in again.'
      return
    }
    await router.replace({ name: route.query.next === 'payment' ? 'payment' : 'movies' })
  } catch {
    error.value = 'Could not connect to the server. Check your connection and try again.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="account-page">
    <h1>{{ isRegister ? 'Create account' : 'Sign in' }}</h1>

    <form @submit.prevent="submit">
      <label for="email">Email</label>
      <input id="email" v-model.trim="email" type="email" autocomplete="email" required />

      <label for="password">Password</label>
      <input id="password" v-model="password" type="password"
        :autocomplete="isRegister ? 'new-password' : 'current-password'" minlength="8" required />

      <p v-if="error" role="alert">{{ error }}</p>

      <button type="submit" :disabled="loading">
        {{ loading ? 'Please wait...' : isRegister ? 'Register' : 'Sign in' }}
      </button>
    </form>

    <p v-if="isRegister">
      Already registered?
      <RouterLink to="/login">Sign in</RouterLink>
    </p>

    <p v-else class="auth-links">
      <span>No account yet?</span>
      <RouterLink to="/register">Register</RouterLink>
    </p>
  </main>
</template>
