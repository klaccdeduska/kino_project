<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

interface AdminAccount {
  email: string
  role: 'user' | 'admin' | 'owner'
}

const { t } = useI18n()
const email = ref('')
const account = ref<AdminAccount | null>(null)
const pending = ref(false)
const error = ref('')
const saved = ref(false)

function clearResult() {
  account.value = null
  error.value = ''
  saved.value = false
}

async function requestAccount(path: 'lookup' | 'role', body: { email: string; role?: 'user' | 'admin' }) {
  pending.value = true
  error.value = ''
  saved.value = false

  try {
    const response = await fetch('/api/admin/accounts/' + path, {
      method: path === 'lookup' ? 'POST' : 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (response.status === 404) {
      account.value = null
      error.value = 'admin.accounts.notFound'
    } else if (response.status === 401) {
      error.value = 'admin.signIn'
    } else if (response.status === 403) {
      error.value = 'admin.accounts.ownerOnly'
    } else if (response.ok) {
      account.value = await response.json()
      saved.value = path === 'role'
    } else {
      error.value = 'admin.accounts.error'
    }
  } catch {
    error.value = 'admin.accounts.error'
  } finally {
    pending.value = false
  }
}

function lookup() {
  if (pending.value) return
  clearResult()
  void requestAccount('lookup', { email: email.value })
}

function changeRole() {
  if (pending.value || !account.value || account.value.role === 'owner') return
  void requestAccount('role', {
    email: account.value.email,
    role: account.value.role === 'admin' ? 'user' : 'admin',
  })
}
</script>

<template>
  <section class="admin-accounts" aria-labelledby="admin-accounts-title">
    <h2 id="admin-accounts-title">{{ t('admin.accounts.title') }}</h2>
    <form class="account-search" @submit.prevent="lookup">
      <label for="admin-account-email">{{ t('admin.accounts.email') }}</label>
      <div>
        <input id="admin-account-email" v-model.trim="email" type="email" spellcheck="false"
          autocomplete="off" maxlength="255" required :disabled="pending" @input="clearResult" />
        <button type="submit" :disabled="pending">{{ t('admin.accounts.search') }}</button>
      </div>
    </form>

    <div v-if="account" class="account-result">
      <div>
        <strong>{{ account.email }}</strong>
        <span>{{ t('admin.accounts.roles.' + account.role) }}</span>
      </div>
      <button v-if="account.role !== 'owner'" type="button" :disabled="pending" @click="changeRole">
        {{ t(account.role === 'admin' ? 'admin.accounts.revoke' : 'admin.accounts.grant') }}
      </button>
    </div>
    <p v-if="pending" role="status">{{ t('admin.accounts.pending') }}</p>
    <p v-else-if="saved" role="status">{{ t('admin.accounts.saved') }}</p>
    <p v-if="error" role="alert">{{ t(error) }}</p>
  </section>
</template>

<style scoped>
.admin-accounts {
  margin-top: 24px;
  padding: clamp(16px, 4vw, 24px);
  border: 1px solid #44364f;
  border-radius: 16px;
  background: #19141f;
}

h2 {
  margin: 0 0 16px;
}

.account-search label {
  display: block;
  margin-bottom: 8px;
}

.account-search > div,
.account-result {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

input,
button {
  min-height: 44px;
  padding: 8px 14px;
  border: 1px solid #645478;
  border-radius: 10px;
  font: inherit;
}

input {
  flex: 1 1 240px;
  max-width: 420px;
  min-width: 0;
  background: #110e17;
  color: #f2f2f3;
}

button {
  background: #c4b5fd;
  color: #20152f;
  font-weight: 700;
  cursor: pointer;
}

button:disabled {
  opacity: 0.6;
  cursor: wait;
}

.account-result {
  justify-content: space-between;
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid #44364f;
}

.account-result > div {
  min-width: 0;
  overflow-wrap: anywhere;
}

.account-result span {
  display: block;
  margin-top: 4px;
  color: #d4cddd;
}
</style>
