<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ApiError, getMyTicketOrder, resendTickets, type UserTicketOrder } from '../api'
import { isUpcomingSession } from '../utils/session'

const props = defineProps<{ order: UserTicketOrder }>()
const { t } = useI18n()
const state = ref(props.order)
const busy = ref(false)
const error = ref('')
watch(() => props.order, order => { state.value = order })

watch(() => state.value.mailStatus, (status, _, cleanup) => {
  if (status !== 'pending') return
  let stopped = false
  let attempts = 0
  let timer: ReturnType<typeof setTimeout>
  async function check() {
    const order = state.value
    const fresh = await getMyTicketOrder(String(order.sessionId), order.id).catch(() => null)
    if (stopped) return
    if (fresh) state.value = fresh
    if (state.value.mailStatus === 'pending' && ++attempts < 30) timer = setTimeout(check, 3000)
  }
  timer = setTimeout(check, 3000)
  cleanup(() => { stopped = true; clearTimeout(timer) })
}, { immediate: true })

async function resend() {
  busy.value = true
  error.value = ''
  try {
    state.value = { ...state.value, ...await resendTickets(state.value) }
  } catch (e) {
    error.value = e instanceof ApiError && e.status === 429 ? 'wait' : 'error'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="ticket-mail" aria-live="polite">
    <span v-if="error">{{ t('delivery.' + error) }}</span>
    <span v-else-if="state.mailStatus">
      {{ t('delivery.' + (state.mailStatus === 'sent' && state.mailMode === 'mailpit' ? 'local' : state.mailStatus)) }}
    </span>
    <button v-if="!state.cancelledAt && state.mailStatus !== 'pending' && isUpcomingSession(state.date, state.time)
      && Object.values(state.tickets).some(ticket => ticket.code)"
      type="button" :disabled="busy" @click="resend">{{ t('delivery.resend') }}</button>
  </div>
</template>

<style scoped>
.ticket-mail { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem; font-size: .95rem; }
.ticket-mail:not(:empty) { margin-block: 1rem; }
button { background: transparent; color: inherit; border: 1px solid currentColor; padding: .65rem 1rem; border-radius: .75rem; cursor: pointer; }
button:hover { background: #bda7ff22; }
@media print { .ticket-mail { display: none; } }
</style>
