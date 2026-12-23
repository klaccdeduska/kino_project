<script setup lang="ts">
import { nextTick, onUnmounted, ref, watch } from 'vue'
import { admitTicket, ApiError, type TicketAdmission } from '../api'
import { formatCinemaLocation } from '../utils/session'
import { i18n } from '../i18n'
import TicketCamera from '../components/TicketCamera.vue'

const props = defineProps<{ embedded?: boolean }>()
const t = i18n.global.t
const staffKey = ref('')
const code = ref('')
const codeInput = ref<HTMLInputElement>()
const pending = ref(false)
const feedback = ref(false)
let audio: AudioContext | undefined

type Check = {
  key: string
  time: string
  opensAt?: string
  ticket?: TicketAdmission
}
const result = ref<Check>()
const retryCode = ref('')
watch(staffKey, () => { retryCode.value = '' })
watch(result, (check, _, cleanup) => {
  if (!check?.ticket) return
  const timer = setTimeout(() => { result.value = undefined }, 8000)
  cleanup(() => clearTimeout(timer))
})
const recent = ref<Check[]>([])
const shiftKey = props.embedded
  ? 'admission.admin.count'
  : 'admission.staff.count'
const count = ref(0)
try {
  count.value = Number(sessionStorage.getItem(shiftKey)) || 0
} catch {
  /* Private browsing may disable storage. */
}
watch(count, (value) => {
  try {
    sessionStorage.setItem(shiftKey, String(value))
  } catch {
    /* Counting still works in memory. */
  }
})
const errors: Record<number, string> = {
  400: 'invalid',
  401: 'key',
  403: 'admin',
  404: 'unknown',
  409: 'used',
  410: 'later',
  503: 'config',
}

function reset() {
  retryCode.value = ''
  result.value = undefined
  recent.value = []
  count.value = 0
  staffKey.value = code.value = ''
}

function toggleFeedback() {
  if (!feedback.value || !window.AudioContext) return
  try {
    audio ??= new AudioContext()
    void audio.resume().catch(() => {})
  } catch {
    /* Vibration can still work without audio. */
  }
}
onUnmounted(() => {
  void audio?.close()
})

function signal(ok: boolean) {
  if (!feedback.value) return
  navigator.vibrate?.(ok ? 80 : [100, 60, 100])
  if (audio?.state !== 'running') return
  const tone = audio.createOscillator()
  const gain = audio.createGain()
  tone.frequency.value = ok ? 880 : 220
  gain.gain.value = 0.1
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.22)
  tone.connect(gain).connect(audio.destination)
  tone.start()
  tone.stop(audio.currentTime + 0.23)
}

function reason(cause: unknown) {
  if (!(cause instanceof ApiError)) return 'failed'
  if (props.embedded && cause.status === 401) return 'login'
  if (cause.message === 'Ticket cancelled') return 'cancelled'
  if (cause.message === 'The screening has ended') return 'ended'
  if (cause.opensAt) return 'early'
  return errors[cause.status] ?? 'failed'
}

async function checkTicket(scanned?: string) {
  if (pending.value || (!props.embedded && !staffKey.value.trim())) return
  const value = (scanned ?? code.value).trim().toLowerCase()
  retryCode.value = ''
  pending.value = true
  result.value = undefined
  const time = new Date().toTimeString().slice(0, 8)
  let check: Check
  try {
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(value))
      throw new ApiError(400)
    const ticket = await admitTicket(
      value,
      props.embedded ? undefined : staffKey.value.trim(),
    )
    check = { key: 'ok', time, ticket }
    count.value++
    code.value = ''
  } catch (cause) {
    check = {
      key: reason(cause),
      time,
      opensAt: cause instanceof ApiError ? cause.opensAt : undefined,
    }
    if (check.key === 'failed') retryCode.value = value
  }
  pending.value = false
  result.value = check
  recent.value = [check, ...recent.value].slice(0, 5)
  signal(!!check.ticket)
  if (!scanned) {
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
    <component :is="embedded ? 'h2' : 'h1'" id="ticket-check-title">{{
      t('scanner.title')
    }}</component>
    <div class="shift">
      <span
        >{{ t('scanner.count') }} · <b>{{ count }}</b></span
      >
      <button
        v-if="recent.length || count"
        type="button"
        :disabled="pending"
        @click="reset"
      >
        {{ t('scanner.reset') }}
      </button>
    </div>
    <form @submit.prevent="checkTicket()">
      <template v-if="!embedded">
        <label for="ticket-staff-key">{{ t('scanner.staff') }}</label>
        <input
          id="ticket-staff-key"
          v-model="staffKey"
          type="password"
          autocomplete="off"
          required
          :disabled="pending"
        />
      </template>
      <TicketCamera
        :disabled="!embedded && !staffKey.trim()"
        :pending="pending"
        @scan="checkTicket"
      />
      <label class="feedback"
        ><input v-model="feedback" type="checkbox" @change="toggleFeedback" />
        {{ t('scanner.sound') }}</label
      >
      <div v-if="pending" role="status">{{ t('scanner.checking') }}</div>
      <section
        v-else-if="result"
        class="result"
        :class="
          result.ticket
            ? 'success'
            : ['early', 'later'].includes(result.key)
              ? 'wait'
              : 'error'
        "
        :role="result.ticket ? 'status' : 'alert'"
      >
        <strong>{{
          t('scanner.' + result.key, { time: result.opensAt })
        }}</strong>
        <button v-if="retryCode" type="button" class="retry-check" @click="checkTicket(retryCode)">
          {{ t('scanner.retry') }}
        </button>
        <template v-if="result.ticket">
          <p>
            {{ result.ticket.movieTitle }} · {{ result.ticket.sessionTime }}
          </p>
          <p>
            {{ formatCinemaLocation(result.ticket) }} · {{ t('checkout.seat') }}
            {{ result.ticket.seat }}
          </p>
          <span v-if="result.ticket.category">{{
            t('checkout.' + (['disability', 'pregnancy'].includes(result.ticket.category) ? 'concession' : result.ticket.category))
          }}</span>
          <span v-if="result.ticket.seatType">
            · {{ t('checkout.' + result.ticket.seatType) }}</span
          >
        </template>
      </section>
      <label for="admission-code">{{ t('scanner.manual') }}</label>
      <input
        id="admission-code"
        ref="codeInput"
        v-model="code"
        autocomplete="off"
        spellcheck="false"
        required
        :disabled="pending"
      />
      <button type="submit" :disabled="pending">
        {{ pending ? t('scanner.checking') : t('scanner.admit') }}
      </button>
    </form>
    <section v-if="recent.length" class="history">
      <h3>{{ t('scanner.recent') }}</h3>
      <div v-for="(item, index) in recent" :key="index">
        <time>{{ item.time }}</time>
        <span
          >{{ t('scanner.' + item.key, { time: item.opensAt }) }}
          {{ item.ticket?.seat }}</span
        >
      </div>
    </section>
  </component>
</template>

<style scoped>
.ticket-check {
  max-width: 35rem;
  margin: auto;
  padding: 1.3rem 0.8rem;
  color: #f5f2ff;
  overflow-wrap: anywhere;
}
.shift,
.history div,
.feedback {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  font-size: 0.9rem;
  color: #d3cae5;
}
.shift {
  justify-content: space-between;
  margin-bottom: 1rem;
  flex-wrap: wrap;
}
.shift button {
  color: #c4b5fd;
  background: none;
  border: 0;
  cursor: pointer;
  padding: 8px 0;
}
form {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.8rem;
  padding: 1.2rem;
  background: #19171f;
  border: 1px solid #393340;
  border-radius: 18px;
}
form input:not([type='checkbox']),
form button {
  box-sizing: border-box;
  width: 100%;
  min-height: 46px;
  border-radius: 10px;
  padding: 0.6rem;
  font: inherit;
  color: inherit;
  border: 1px solid #57505f;
  background: #111015;
}
form button {
  background: #312745;
  border-color: #9174cc;
  cursor: pointer;
  font-weight: bold;
}
.feedback {
  padding-bottom: 0.7rem;
  border-bottom: 1px solid #393340;
}
.feedback input {
  accent-color: #c4b5fd;
  width: 18px;
  height: 18px;
}
.result {
  border: 1px solid;
  border-radius: 12px;
  padding: 1rem;
}
.result strong {
  font-size: 1.2rem;
}
.result p {
  margin: 0.45rem 0;
}
.success {
  background: #17362d;
  color: #a7f3d0;
}
.error {
  background: #451f2b;
  color: #fecdd3;
}
.wait {
  background: #392918;
  color: #ffda95;
}
.history div {
  padding: 0.6rem 0;
  border-top: 1px solid #393340;
}
time {
  font-variant-numeric: tabular-nums;
  color: #b6a1e2;
}
</style>
