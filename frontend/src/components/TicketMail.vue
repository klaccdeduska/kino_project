<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ApiError, getMyTicketOrder, resendTickets, type UserTicketOrder } from '../api'
import { isUpcomingSession } from '../utils/session'

const props = defineProps<{ order: UserTicketOrder }>()
const { t } = useI18n()
const state = ref(props.order)
const busy = ref(false)
const error = ref('')
const seconds = ref(0)
const paused = ref(false)
const retry = ref(0)
const partlyUsed = computed(() => Object.values(state.value.tickets).some(ticket => ticket.admitted))
watch(state, (order, _, cleanup) => {
  seconds.value = order.resendAfter ?? 0
  if (!seconds.value || order.cancelledAt) return
  const until = Date.now() + seconds.value * 1000
  const timer = setInterval(() => {
    seconds.value = Math.max(0, Math.ceil((until - Date.now()) / 1000))
    if (!seconds.value) clearInterval(timer)
  }, 1000)
  cleanup(() => clearInterval(timer))
}, { immediate: true })
watch(() => props.order, order => { state.value = order })

watch([() => state.value.mailStatus, retry], ([status], _, cleanup) => {
  paused.value = false
  if (status !== 'pending') return
  let stopped = false
  let attempts = 0
  let timer: ReturnType<typeof setTimeout>
  async function check() {
    const order = state.value
    const fresh = await getMyTicketOrder(String(order.sessionId), order.id).catch(() => null)
    if (stopped) return
    if (fresh) state.value = fresh
    if (state.value.mailStatus === 'pending') {
      if (++attempts < 30) timer = setTimeout(check, 3000)
      else paused.value = true
    }
  }
  timer = setTimeout(check, retry.value ? 0 : 3000)
  cleanup(() => { stopped = true; clearTimeout(timer) })
}, { immediate: true })

async function resend() {
  busy.value = true
  error.value = ''
  try {
    state.value = { ...state.value, ...await resendTickets(state.value), resendAfter: 60 }
  } catch (e) {
    error.value = e instanceof ApiError && e.status === 429 ? 'wait' : 'error'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="ticket-mail">
    <span v-if="error">{{ t('delivery.' + error) }}</span>
    <span v-else-if="state.mailStatus" aria-live="polite">
      {{ t('delivery.' + (state.mailStatus === 'sent' && state.mailMode === 'mailpit' ? 'local' : state.mailStatus)) }}
    </span>
    <button v-if="paused" type="button" @click="retry++">{{ t('delivery.refresh') }}</button>
    <button v-if="!state.cancelledAt && state.mailStatus !== 'pending' && isUpcomingSession(state.date, state.time)
      && Object.values(state.tickets).some(ticket => ticket.code)"
      type="button" :disabled="busy || seconds > 0" @click="resend">
      {{ seconds ? t('delivery.countdown', { seconds }) : t(partlyUsed ? 'delivery.remaining' : 'delivery.resend') }}
    </button>
  </div>
</template>

<style scoped>
.ticket-mail { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem; font-size: .95rem; }
.ticket-mail:not(:empty) { margin-block: 1rem; }
button { background: transparent; color: inherit; border: 1px solid currentColor; padding: .65rem 1rem; border-radius: .75rem; cursor: pointer; }
button:hover:enabled { background: #bda7ff22; }
button:disabled { cursor: default; opacity: .7; }
@media print { .ticket-mail { display: none; } }
</style>
