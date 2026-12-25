<script setup lang="ts">
import TicketMail from '../components/TicketMail.vue'
import BookingSteps from '../components/BookingSteps.vue'
import qrcode from 'qrcode-generator'
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { ApiError, cancelMyTicketOrder } from '../api'
import { useTicketOrder } from '../composables/useTicketOrder'
import { formatSessionDate, formatCinemaLocation, formatCinemaHall, cancellationDeadline } from '../utils/session'
import CancellationNotice from '../components/CancellationNotice.vue'
import { i18n } from '../i18n'

const t = i18n.global.t
import { formatPrice } from '../booking/state'

const { order, loading, error, needsLogin, reload } = useTicketOrder()

const confirmingCancellation = ref(false)
const cancelling = ref(false)
const cancellationError = ref('')

function dismissCancellation() {
  confirmingCancellation.value = false
  cancellationError.value = ''
}

watch(order, dismissCancellation)

async function confirmCancellation() {
  const current = order.value
  if (!current || cancelling.value || current.cancelledAt) return
  if (Date.now() > cancellationDeadline(current.date, current.time).deadline) {
    cancellationError.value = t('cancel.closed')
    return
  }

  cancelling.value = true
  cancellationError.value = ''

  try {
    await cancelMyTicketOrder(current.sessionId, current.id)

    if (order.value === current) {
      reload()
    }
  } catch (requestError) {
    if (order.value !== current) return

    if (requestError instanceof ApiError) {
      switch (requestError.status) {
        case 401:
          cancellationError.value = t('checkout.signAgain')
          break
        case 404:
          cancellationError.value = t('checkout.missingBooking')
          break
        case 409:
          cancellationError.value = t('cancel.closed')
          break
        case 422:
          cancellationError.value = t('checkout.used')
          break
        default:
          cancellationError.value = t('checkout.cancelError')
      }
    } else {
      cancellationError.value = t('checkout.cancelError')
    }
  } finally {
    cancelling.value = false
  }
}

const tickets = computed(() => {
  const current = order.value
  if (!current || current.cancelledAt) return []

  return current.seats.map((seat) => {
    const ticket = current.tickets[seat]
    const code = ticket?.code
    let qrImage = ''

    if (code) {
      const qr = qrcode(0, 'M')
      qr.addData(code)
      qr.make()
      qrImage = qr.createDataURL(4, 16)
    }

    return {
      seat,
      reference: code ?? `${current.id}-${seat}`,
      qrImage,
      admitted: ticket?.admitted,
      legacy: !code && !ticket?.admitted,
      category: ticket?.category
        ? t('checkout.' + (['disability', 'pregnancy'].includes(ticket.category) ? 'concession' : ticket.category))
        : null,
      seatType: ticket?.seatType
        ? t('checkout.' + ticket.seatType)
        : null,
      priceCents: ticket?.priceCents ?? null,
    }
  })
})

const qrDialog = ref<HTMLDialogElement>()
const enlarged = ref<{ image: string; seat: string }>()
const posterFailed = ref(false)

function showCode(image: string, seat: string) {
  enlarged.value = { image, seat }
  qrDialog.value?.showModal()
}
watch(order, (current, previous) => {
  const seat = enlarged.value?.seat
  if (seat && current && current.id === previous?.id && !current.cancelledAt &&
    current.tickets[seat]?.code && current.tickets[seat]?.code === previous.tickets[seat]?.code) return
  if (qrDialog.value?.open) qrDialog.value.close()
  enlarged.value = undefined
  posterFailed.value = false
})

function printTickets() {
  window.print()
}
</script>

<template>
  <main class="tickets-page">
    <div class="tickets-shell">
      <section v-if="loading" class="empty-state" role="status">
        <p>{{ t('checkout.ticketLoading') }}</p>
      </section>

      <section v-else-if="needsLogin" class="empty-state">
        <h1>{{ t('checkout.loginTickets') }}</h1>
        <RouterLink class="primary-button" to="/login">
          {{ t('checkout.login') }}
        </RouterLink>
      </section>

      <section v-else-if="error" class="empty-state" role="alert">
        <p>{{ t(error) }}</p>
        <button type="button" class="primary-button" @click="reload">
          {{ t('checkout.retry') }}
        </button>
        <RouterLink class="back-button" to="/my-tickets">
          {{ t('checkout.my') }}
        </RouterLink>
      </section>

      <section v-else-if="order?.cancelledAt" class="save-panel" role="status">
        <div>
          <h1>{{ t('cancel.done') }}</h1>
          <p v-if="order.giftCents">{{ t('gifts.refunded') }} · {{ formatPrice(order.giftCents) }}</p>
          <TicketMail :order="order" />
          <p>
            {{ order.movieTitle }} · {{ formatSessionDate(order.date) }} ·
            {{ order.time }}
          </p>
          <p v-if="order.seats.length">
            {{ formatCinemaHall(order.hallName) }} · {{ order.seats.join(', ') }}
          </p>
        </div>
        <RouterLink class="primary-button print-action" to="/my-tickets">{{ t('checkout.my') }}</RouterLink>
      </section>
      <template v-else-if="order">
        <BookingSteps :step="3" />

        <section class="success-heading" aria-labelledby="confirmation-title">
          <span class="success-icon" aria-hidden="true">✓</span>
          <div>
            <h1 id="confirmation-title">{{ t('checkout.bought') }}</h1>
            <p>{{ t('checkout.paid') }}</p>
          </div>
        </section>

        <TicketMail :key="order.id" :order="order" />
        <section class="order-summary" :aria-label="t('checkout.summary')">
          <div>
            <span class="detail-label">{{ t('checkout.reference') }}</span>
            <p class="order-reference">{{ order.id }}</p>
          </div>
          <div>
            <span class="detail-label">{{ t('checkout.quantity') }}</span>
            <p>{{ order.seats.length }}</p>
          </div>
          <div v-if="order.totalCents !== null">
            <span class="detail-label">{{ t('checkout.paidTotal') }}</span>
            <p class="order-total">{{ formatPrice(order.totalCents) }}</p>
            <template v-if="order.giftCents">
              <p>{{ t('gifts.applied') }} · {{ formatPrice(order.giftCents) }}</p>
              <p>{{ t('gifts.extra') }} · {{ formatPrice(order.totalCents - order.giftCents) }}</p>
              <RouterLink v-if="order.giftBalance != null" class="gift-balance" to="/gift-cards#wallet">
                {{ t('gifts.balance') }} · {{ formatPrice(order.giftBalance) }} →
              </RouterLink>
            </template>
          </div>
        </section>

        <div class="section-heading print-action">
          <h2>{{ t('checkout.tickets') }}</h2>
          <span>{{ t('checkout.perSeat') }}</span>
        </div>
        <div class="ticket-list">
          <article v-for="(
{ seat, reference, qrImage, legacy, admitted, category, seatType, priceCents },
    index
) in tickets" :key="reference" class="ticket"
            :aria-label="`${t('checkout.ticket')} ${index + 1}, ${t('checkout.row')} ${seat.split('-')[0]}, ${t('checkout.single')} ${seat.split('-')[1]}`">
            <div class="ticket-main">
              <div class="ticket-heading">
                <span class="eyebrow">BUBLIKI CINEMA</span>
                <span v-if="seatType" class="category-badge">
                  {{ seatType }}
                </span>
              </div>
              <div class="film">
                <img v-if="order.poster && !posterFailed" class="poster" :src="order.poster" alt="" width="78" height="114" @error="posterFailed = true" />
                <div>
                  <h2>{{ order.movieTitle }}</h2>
                  <p class="session-line">{{ formatSessionDate(order.date) }} — {{ order.time }}</p>
                  <p class="seat-line">{{ formatCinemaLocation(order) }}</p>
                </div>
              </div>
              <div class="ticket-details">
                <div><small>{{ t('checkout.row') }}</small><b>{{ seat.split('-')[0] }}</b></div>
                <div><small>{{ t('checkout.seat') }}</small><b>{{ seat.split('-')[1] }}</b></div>
                <strong v-if="priceCents !== null" class="ticket-price">
                  <span v-if="category">{{ category }} · </span>
                  {{ formatPrice(priceCents) }}
                </strong>
              </div>
              <p v-if="!admitted" class="ticket-reference">{{ t('checkout.ticket') }}: {{ reference }}</p>
              <small v-if="legacy">{{ t('checkout.legacy') }}</small>
            </div>
            <div class="ticket-stub">
              <button v-if="qrImage" type="button" class="qr-open" :aria-label="t('checkout.enlarge') + ' · ' + seat"
                @click="showCode(qrImage, seat)">
                <img class="ticket-qr" :src="qrImage" :alt="t('checkout.qr', { number: index + 1 })" width="148" height="148" />
                <span class="print-action">{{ t('checkout.enlarge') }}</span>
              </button>
              <strong v-if="admitted" class="admitted">{{ t('delivery.used') }}</strong>
              <strong class="seat-number">{{ seat.replace('-', '') }}</strong>
              <span class="ticket-count">{{ String(index + 1).padStart(2, '0') }} /
                {{ String(order.seats.length).padStart(2, '0') }}</span>
            </div>
          </article>
        </div>

        <section class="save-panel print-action" aria-labelledby="save-title">
          <div>
            <h2 id="save-title">{{ t('checkout.save') }}</h2>
            <p>{{ t('checkout.saveHint') }}</p>
          </div>
          <button type="button" class="primary-button" @click="printTickets">
            {{ t('checkout.print') }}
          </button>
        </section>
        <div class="print-action">
          <p v-if="cancellationError" role="alert">{{ cancellationError }}</p>
          <CancellationNotice v-slot="{ deadline }" :date="order.date" :time="order.time">
            <section class="save-panel manage" aria-labelledby="cancel-title">
              <div>
                <h2 id="cancel-title">{{ t('checkout.manage') }}</h2>
                <p>{{ t('cancel.until', { time: deadline }) }}</p>
                <p v-if="confirmingCancellation">
                  {{ t('cancel.warning') }}
                </p>
              </div>
              <div v-if="confirmingCancellation" class="cancellation-actions">
                <button type="button" class="secondary-button" :disabled="cancelling" @click="dismissCancellation">
                  {{ t('cancel.keep') }}
                </button>
                <button type="button" class="secondary-button" :disabled="cancelling" @click="confirmCancellation">
                  {{ cancelling ? t('cancel.pending') : t('cancel.confirm') }}
                </button>
              </div>
              <button v-else type="button" class="secondary-button" @click="confirmingCancellation = true">
                {{ t('cancel.title') }}
              </button>
            </section>
          </CancellationNotice>
        </div>


        <dialog ref="qrDialog" class="print-action" aria-labelledby="qr-title" @close="enlarged = undefined"
          @click.self="qrDialog?.close()">
          <div v-if="enlarged">
            <h2 id="qr-title">{{ order.movieTitle }} · {{ enlarged.seat }}</h2>
            <img :src="enlarged.image" :alt="t('checkout.ticket') + ' ' + enlarged.seat" />
            <p>{{ t('checkout.present') }}</p>
            <button type="button" class="primary-button" @click="qrDialog?.close()">{{ t('checkout.close') }}</button>
          </div>
        </dialog>
      </template>

      <section v-else class="empty-state">
        <span class="empty-icon" aria-hidden="true">✦</span>
        <p class="eyebrow">{{ t('checkout.find') }}</p>
        <h1>{{ t('checkout.missing') }}</h1>
        <p>{{ t('checkout.open') }}</p>
        <RouterLink class="back-button" to="/">{{ t('checkout.browse') }} →</RouterLink>
      </section>
      <footer class="print-action">
        {{ t('checkout.footer') }}
      </footer>
    </div>
  </main>
</template>

<style scoped>
.gift-balance { color: #c4b5fd; }
.tickets-page {
  min-height: 100vh;
  padding: 0 24px 40px;
  background:
    radial-gradient(ellipse at 80% 0%, #39275540, transparent 55%), #0d0d0f;
  color: #f2f2f3;
}

.tickets-shell {
  max-width: 1100px;
  margin: auto;
}

.back-button {
  display: inline-flex;
  align-items: center;
  padding: 12px 18px;
  border: 1px solid #3c3a46;
  border-radius: 12px;
  background: #ffffff05;
  color: #e4dfef;
  font-size: 13px;
  text-decoration: none;
  transition: background 150ms;
}

.back-button:hover {
  background: #b6a0ff18;
  border-color: #b6a0ff;
}

.success-heading {
  display: flex;
  align-items: center;
  gap: 24px;
  margin: 0 0 18px;
}

.success-icon {
  display: grid;
  place-items: center;
  flex: 0 0 68px;
  height: 68px;
  border: 1px solid #75618e;
  border-radius: 22px;
  background: #b6a0ff15;
  color: #d5c4ff;
  font-size: 32px;
  box-shadow: 0 0 40px #b6a0ff10;
}

.eyebrow {
  margin: 0 0 10px;
  color: #b6a0ff;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 2px;
}

h1 {
  margin: 0;
  font-size: clamp(26px, 3vw, 34px);
  line-height: 1.15;
  letter-spacing: -1.5px;
}

.success-heading div>p:last-child {
  margin: 6px 0 0;
  color: #aaa6b4;
  font-size: 14px;
  line-height: 1.7;
}

.order-summary {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(70px, 0.6fr) minmax(130px, 1fr);
  gap: 24px;
  padding: 14px 22px;
  background: #19161f;
  border: 1px solid #3a3348;
  border-radius: 16px;
}

.detail-label {
  color: #a99db8;
  font-size: 11px;
}

.order-summary p {
  margin: 10px 0 0;
  font-size: 15px;
  font-weight: 600;
}

.order-reference {
  overflow-wrap: anywhere;
  font-family: monospace;
  font-weight: 400 !important;
}

.order-summary .order-total {
  color: #e0d2ff;
  font-size: 22px;
}

.section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin: 24px 0 14px;
}

.section-heading h2 {
  margin: 0;
  font-size: 20px;
}

.section-heading span {
  color: #a99db8;
  font-size: 12px;
}

.ticket-list {
  display: grid;
  gap: 20px;
}

.ticket {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 220px;
  overflow: hidden;
  border: 1px solid #4b3b62;
  border-radius: 20px;
  background: linear-gradient(110deg, #241c30, #17161c 65%);
  break-inside: avoid;
}

.ticket-main {
  min-width: 0;
  padding: 28px;
}

.ticket-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.ticket-heading .eyebrow {
  margin: 0;
}

.category-badge {
  padding: 6px 12px;
  border: 1px solid #645078;
  border-radius: 8px;
  color: #dac7f9;
  font-size: 11px;
}

.ticket h2 {
  margin: 0 0 10px;
  font-size: clamp(22px, 3vw, 29px);
  overflow-wrap: anywhere;
}

.session-line {
  margin: 0 0 12px;
  color: #ddd3eb;
  font-size: 15px;
}

.seat-line {
  margin: 0;
  color: #c1b5ce;
  font-size: 14px;
  line-height: 1.7;
}

.ticket-reference {
  margin: 14px 0 0;
  color: #a99db8;
  font: 11px/1.7 monospace;
  overflow-wrap: anywhere;
}

.ticket small {
  color: #ac9dbc;
  font-size: 10px;
  line-height: 1.7;
}

.ticket-stub {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 14px;
  padding: 24px 16px;
  border-left: 2px dashed #5b486e;
  background: #b6a0ff08;
}

.film { display: flex; gap: 18px; align-items: center; margin: 18px 0; overflow-wrap: anywhere; }
.poster { object-fit: cover; border-radius: 10px; flex: none; }
.ticket-details { display: flex; align-items: center; gap: 24px; flex-wrap: wrap; padding-top: 14px; border-top: 1px solid #ffffff20; }
.ticket-details small { display: block; font-size: 13px; color: #c5bbd6; }
.ticket-details b { font-size: 24px; }
.ticket-price { margin-left: auto; font-size: 15px; }
.ticket-price span { color: #d7c6ff; font-weight: 400; }
.seat-number { font-size: 24px; color: #dccaff; }
.admitted { color: #b6efd4; font-size: .95rem; line-height: 1.4; text-align: center; }
.qr-open { display: grid; gap: 10px; background: none; border: 0; color: #dbcaff; font: inherit; font-size: 13px; cursor: zoom-in; }
.ticket-qr, dialog img { display: block; image-rendering: pixelated; border-radius: 8px; }
dialog { width: min(94vw, 470px); border: none; border-radius: 18px; padding: 0; background: #1c1824; color: white; text-align: center; }
dialog::backdrop { background: #07050de6; }
dialog div { padding: 18px; }
dialog h2 { font-size: 20px; overflow-wrap: anywhere; margin: 0 0 16px; }
dialog img { width: min(100%, 55dvh); margin: auto; }
.ticket-count {
  color: #a99db8;
  font: 11px monospace;
  letter-spacing: 3px;
}

.save-panel {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  margin-top: 18px;
  padding: 26px 28px;
  border: 1px solid #39323f;
  border-radius: 16px;
  background: #17151c;
}

.manage { background: transparent; }
.manage > .secondary-button, .cancellation-actions button:last-child { color: #ffb4c0; border-color: #864757; }
.save-panel h2 {
  margin: 0 0 10px;
  font-size: 18px;
}

.cancellation-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.secondary-button {
  padding: 10px 14px;
  border: 1px solid #6d627d;
  border-radius: 10px;
  background: #ffffff08;
  color: #e7dff5;
  font: inherit;
  cursor: pointer;
}

.secondary-button:disabled {
  opacity: 0.6;
  cursor: wait;
}

.save-panel p {
  margin: 0;
  color: #aaa0b8;
  font-size: 13px;
  line-height: 1.7;
}

.primary-button {
  flex-shrink: 0;
  min-height: 50px;
  padding: 14px 24px;
  border: 1px solid #c4b5fd;
  border-radius: 12px;
  background: #c4b5fd;
  color: #20152f;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  transition:
    background 150ms,
    transform 150ms;
}

.primary-button:hover {
  background: #d8cdff;
  transform: translateY(-1px);
}

a:focus-visible,
button:focus-visible {
  outline: 3px solid #dfd4ff;
  outline-offset: 4px;
}

footer {
  color: #9990a6;
  font-size: 12px;
  text-align: center;
  line-height: 1.8;
}

footer {
  margin-top: 30px;
}

.empty-state {
  margin-top: 40px;
  padding: 56px 24px;
  text-align: center;
  background: #19171f;
  border: 1px solid #393340;
  border-radius: 20px;
}

.empty-icon {
  display: block;
  margin-bottom: 20px;
  color: #c4b5fd;
  font-size: 32px;
}

.empty-state>p:not(.eyebrow) {
  color: #b9b3c4;
  margin: 20px 0 24px;
  line-height: 1.7;
}

@media (max-width: 600px) {
  .tickets-page {
    padding: 18px 14px 30px;
  }

  .back-button {
    padding: 10px 12px;
    font-size: 12px;
  }

  .success-heading {
    align-items: flex-start;
    gap: 14px;
  }

  .success-icon {
    flex-basis: 40px;
    height: 40px;
    border-radius: 13px;
    font-size: 22px;
  }

  .success-heading h1 {
    font-size: 29px;
  }

  .order-summary {
    grid-template-columns: 1fr 1fr;
    gap: 20px;
    padding: 22px;
  }

  .order-summary>div:first-child {
    grid-column: 1 / -1;
  }

  .section-heading {
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
  }

  .ticket {
    grid-template-columns: minmax(0, 1fr);
  }

  .ticket-main {
    padding: 22px;
  }

  .film { gap: 12px; }
  .poster { width: 58px; height: 86px; }
  .ticket-details { gap: 12px; }
  .ticket-price { font-size: 13px; }
  .ticket-stub { padding: 18px; border-left: none; border-top: 2px dashed #5b486e; }
  .ticket-qr { width: 176px; height: 176px; }
  .save-panel {
    flex-direction: column;
    align-items: stretch;
    padding: 22px;
  }
}

@media (prefers-reduced-motion: reduce) {

  .back-button,
  .primary-button {
    transition: none;
  }

  .primary-button:hover {
    transform: none;
  }
}

@media print {
  .poster, .print-action {
    display: none !important;
  }

  .tickets-page {
    padding: 0;
    min-height: auto;
    background: white;
    color: #111;
  }

  .success-heading {
    margin: 0 0 20px;
  }

  .success-heading div>p:last-child {
    color: #333;
  }

  .success-icon {
    display: none;
  }

  h1 {
    font-size: 26px;
  }

  .order-summary {
    margin-bottom: 24px;
    padding: 16px;
  }

  .ticket,
  .order-summary,
  .ticket-stub {
    background: white;
    border-color: #777;
    box-shadow: none;
  }

  .ticket {
    grid-template-columns: minmax(0, 1fr) 170px;
    border-radius: 8px;
  }

  .ticket-qr { width: 136px; height: 136px; }
  .qr-open { padding: 0; }
  .ticket-main {
    padding: 20px;
  }

  .ticket-stub {
    display: flex;
    border-top: 0;
    border-left: 2px dashed #777;
  }

  .tickets-page :is(p, span, strong, small, .eyebrow, .category-badge) {
    color: #222;
  }

  .ticket h2 {
    font-size: 23px;
  }

  .seat-number {
    font-size: 38px;
  }
}
</style>

<style>
@media print {

  html,
  body {
    background: white !important;
    color: #111;
    color-scheme: light;
  }
}
</style>
