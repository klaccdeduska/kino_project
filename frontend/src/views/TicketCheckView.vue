<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { admitTicket, ApiError, type TicketAdmission } from '../api'
import { formatCinemaLocation } from '../utils/session'

const props = defineProps<{ embedded?: boolean }>()

const staffKey = ref('')
const code = ref('')
const codeInput = ref<HTMLInputElement | null>(null)
const pending = ref(false)
const admitted = ref<TicketAdmission | null>(null)
const error = ref('')

const errors: Record<number, string> = {
  400: 'Enter the code printed on the ticket.',
  401: 'The staff key is incorrect.',
  404: 'Ticket not found or cancelled.',
  409: 'This ticket has already been used.',
  410: 'Admission is unavailable. Check the screening time.',
  503: 'Ticket admission has not been configured.',
}

async function checkTicket() {
  if (pending.value) return
  pending.value = true
  admitted.value = null
  error.value = ''

  try {
    admitted.value = await admitTicket(
      code.value.trim().toLowerCase(),
      props.embedded ? undefined : staffKey.value.trim(),
    )
    code.value = ''
  } catch (cause) {
    const status = cause instanceof ApiError ? cause.status : 0
    if (props.embedded && status === 401) {
      error.value = 'Sign in again to check tickets.'
    } else if (props.embedded && status === 403) {
      error.value = 'Administrator access is required to check tickets.'
    } else if (cause instanceof ApiError && status === 410 && cause.message !== 'API request failed') {
      error.value = cause.message
    } else {
      error.value =
        errors[status] ?? 'Could not check the ticket. Please try again.'
    }
  } finally {
    pending.value = false
    await nextTick()
    codeInput.value?.focus()
    codeInput.value?.select()
  }
}
</script>

<template>
  <component
    :is="embedded ? 'section' : 'main'"
    class="ticket-check"
    aria-labelledby="ticket-check-title"
  >
    <component :is="embedded ? 'h2' : 'h1'" id="ticket-check-title"
      >Ticket admission</component
    >
    <form @submit.prevent="checkTicket">
      <template v-if="!embedded">
        <label for="ticket-staff-key">Staff key</label>
        <input
          id="ticket-staff-key"
          v-model="staffKey"
          type="password"
          autocomplete="off"
          required
          :disabled="pending"
        />
      </template>
      <label for="admission-code">Ticket code</label>
      <input
        id="admission-code"
        ref="codeInput"
        v-model="code"
        autocomplete="off"
        spellcheck="false"
        placeholder="Scan or enter the code"
        required
        :disabled="pending"
      />
      <button type="submit" :disabled="pending">
        {{ pending ? 'Checking…' : 'Admit ticket' }}
      </button>
    </form>

    <section v-if="admitted" class="result" role="status">
      <h2>Ticket admitted</h2>
      <p>{{ admitted.movieTitle }} · {{ admitted.sessionTime }}</p>
      <p>{{ formatCinemaLocation(admitted) }} · Seat {{ admitted.seat }}</p>
    </section>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </component>
</template>

<style scoped>
.ticket-check {
  max-width: 34rem;
  margin: 0 auto;
  padding: 2rem 1rem;
  color: #f2f2f3;
}

form {
  display: grid;
  gap: 0.75rem;
  padding: 1.25rem;
  border: 1px solid #393340;
  border-radius: 16px;
  background: #19171f;
}

input,
button {
  width: 100%;
  min-height: 44px;
  padding: 0.5rem 0.75rem;
  border: 1px solid #57505f;
  border-radius: 8px;
  font: inherit;
}

input {
  background: #111015;
  color: inherit;
}

button {
  margin-top: 0.5rem;
  background: #c4b5fd;
  color: #20152f;
  font-weight: 700;
  cursor: pointer;
}

button:disabled {
  opacity: 0.65;
  cursor: wait;
}

.result,
.error {
  padding: 1rem;
  border: 1px solid;
  border-radius: 10px;
}

.result {
  margin-top: 1rem;
  color: #a7f3d0;
  background: #17362d;
}

.error {
  color: #fecdd3;
  background: #451f2b;
}
</style>
