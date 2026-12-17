<script setup lang="ts">
import CancellationNotice from '../components/CancellationNotice.vue'
import { computed, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import CheckoutCountdown from '../components/CheckoutCountdown.vue'
import { ApiError } from '../api'
import { formatSessionDate } from '../utils/session'
import { useCheckoutTimer } from '../utils/checkoutTimer'
import { useI18n } from 'vue-i18n'
import {
  bookingState,
  calculateTotalCents,
  formatPrice,
  getSeatPriceCents,
  getSeatType,
  purchase,
  setTicketCategory,
  ticketCategories,
} from '../booking/state'

const router = useRouter()
const { t } = useI18n()

const draft = computed(() => {
  const selection = bookingState.value.draft
  return selection?.seats.length ? selection : null
})
const { remainingSeconds, remainingTime, updateTime } = useCheckoutTimer(() =>
  draft.value?.checkoutToken ? draft.value.expiresAt : undefined,
)

const totalCents = computed(() =>
  calculateTotalCents(
    draft.value?.seats ?? [],
    draft.value?.categories,
    draft.value?.seatLayout,
    draft.value?.pricing,
  ),
)

const submitting = ref(false)
const error = ref('')
const signInRequired = ref(false)
const ageError = ref<'missing' | 'restricted' | null>(null)
const seatTypeLabels = { vip: 'VIP', double: 'Double', standard: 'Standard' }

function changeCategory(seat: string, event: Event) {
  const select = event.currentTarget as HTMLSelectElement
  try {
    setTicketCategory(seat, select.value)
    error.value = ''
  } catch {
    error.value = 'Could not save the ticket category. Please try again.'
  }
  select.value = draft.value?.categories?.[seat] ?? 'adult'
}

async function pay() {
  if (submitting.value) return

  submitting.value = true
  error.value = ''
  signInRequired.value = false
  ageError.value = null

  try {
    const selection = draft.value
    if (!selection) throw new Error('Please choose your seats first.')
    updateTime()
    if (!remainingSeconds.value) return
    const order = await purchase()

    await router.replace({
      name: 'tickets',
      params: { orderId: order.id },
      query: { sessionId: order.sessionId },
    })
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      signInRequired.value = true
    } else if (err instanceof ApiError && err.status === 403) {
      if (err.message === 'DATE_OF_BIRTH_REQUIRED') {
        ageError.value = 'missing'
      } else if (err.message === 'AGE_RESTRICTION') {
        ageError.value = 'restricted'
      } else {
        error.value = t('ageRestriction.forbidden')
      }
    } else {
      error.value =
        err instanceof Error ? err.message : 'Could not complete the purchase.'
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <main class="payment-page">
    <div class="payment-shell">
      <nav v-if="draft" class="topbar" aria-label="Checkout navigation">
        <RouterLink class="back-button" :to="{
          name: 'booking',
          params: { movieId: draft.movieId },
          query: { sessionId: draft.sessionId },
        }">← Back to seats</RouterLink>
      </nav>

      <CheckoutCountdown v-if="draft && remainingSeconds" :time="remainingTime" :urgent="remainingSeconds <= 60" />

      <nav class="steps" aria-label="Booking progress">
        <span class="step complete"><b>✓</b> Choose seats</span>
        <span class="step active" aria-current="step"><b>02</b> Payment</span>
        <span class="step"><b>03</b> Your tickets</span>
      </nav>

      <div class="page-heading">
        <p class="eyebrow">ONE STEP CLOSER TO THE BIG SCREEN</p>
        <h1>Make it a movie night.</h1>
        <p>Review your seats and confirm your booking.</p>
      </div>

      <p v-if="error" class="error-message" role="alert">{{ error }}</p>
      <p v-if="signInRequired && remainingSeconds" class="error-message" role="alert">
        Sign in to confirm your booking.
        <RouterLink :to="{ name: 'login', query: { next: 'payment' } }">Sign in</RouterLink>
      </p>

      <div v-if="draft" class="payment-layout">
        <section class="booking-card" aria-labelledby="booking-title">
          <div class="card-heading">
            <span class="eyebrow">YOUR BOOKING</span><span class="badge">{{ draft.hallName }}</span>
          </div>
          <h2 id="booking-title">{{ draft.movieTitle }}</h2>
          <p class="session-line">
            {{ formatSessionDate(draft.date) }} — {{ draft.time }} ·
            {{ draft.hallName }}
          </p>

          <div class="seats-heading">
            <h3>Your seats</h3>
            <span>{{ draft.seats.length }}
              {{ draft.seats.length === 1 ? 'ticket' : 'tickets' }}</span>
          </div>
          <ul class="seat-list">
            <li v-for="seat in draft.seats" :key="seat">
              <span class="seat-marker" aria-hidden="true">{{
                seat.split('-')[0]
                }}</span>
              <div class="seat-info">
                <strong>Row {{ seat.split('-')[0] }} · Seat
                  {{ seat.split('-')[1] }}</strong>
                <span>{{
                  seatTypeLabels[getSeatType(seat, draft.seatLayout)]
                  }}</span>
                <select class="ticket-category" :aria-label="`Ticket category for seat ${seat}`"
                  :value="draft.categories?.[seat] ?? 'adult'" :disabled="submitting || !remainingSeconds"
                  @change="changeCategory(seat, $event)">
                  <option v-for="(category, key) in ticketCategories" :key="key" :value="key">
                    {{ category.label }} ·
                    {{
                      formatPrice(
                        getSeatPriceCents(seat, key, draft.seatLayout, draft.pricing),
                      )
                    }}
                  </option>
                </select>
              </div>
              <strong class="seat-price">{{
                formatPrice(
                  getSeatPriceCents(
                    seat,
                    draft.categories?.[seat],
                    draft.seatLayout,
                    draft.pricing,
                  ),
                )
              }}</strong>
            </li>
          </ul>
          <p class="edit-note">
            Want a different view?
            <RouterLink :to="{
              name: 'booking',
              params: { movieId: draft.movieId },
              query: { sessionId: draft.sessionId },
            }">Change your seats →</RouterLink>
          </p>
        </section>

        <aside class="summary-card" aria-labelledby="summary-title">
          <p class="eyebrow">THE FINAL DETAILS</p>
          <h2 id="summary-title">Order summary</h2>
          <div class="summary-line">
            <span>Tickets: {{ draft.seats.length }}</span><span>{{ formatPrice(totalCents) }}</span>
          </div>
          <div class="total">
            <span>Total</span><strong>{{ formatPrice(totalCents) }}</strong>
          </div>
          <div class="demo-notice">
            <span class="demo-icon" aria-hidden="true">✦</span>
            <div>
              <strong>Just a demo. Enjoy the experience.</strong>
              <p>No money will be charged and no card details are required.</p>
            </div>
          </div>
          <p v-if="!remainingSeconds" class="error-message" role="alert">
            Checkout time expired.
            <RouterLink :to="{
              name: 'booking',
              params: { movieId: draft.movieId },
              query: { sessionId: draft.sessionId },
            }">Choose your seats again</RouterLink>
          </p>
          <div v-if="ageError && remainingSeconds" class="error-message" role="alert">
            <template v-if="ageError === 'missing'">
              <p>{{ t('ageRestriction.missing') }}</p>

              <RouterLink class="profile-button" to="/account">
                {{ t('ageRestriction.profile') }}
              </RouterLink>
            </template>

            <template v-else>
              <p>{{ t('ageRestriction.restricted') }}</p>
            </template>
          </div>
          <CancellationNotice show-notice :date="draft.date" :time="draft.time" />
          <button class="pay-button" type="button" :disabled="submitting || draft.seats.length === 0 || !remainingSeconds
            " :aria-busy="submitting" @click="pay">
            {{ submitting ? 'Processing…' : 'Confirm demo payment' }}
          </button>
          <p class="confirmation-note">
            Your tickets will be ready on the next page.
          </p>
        </aside>
      </div>

      <section v-else class="empty-state">
        <span aria-hidden="true">✦</span>
        <h2>Your movie night starts with a seat.</h2>
        <p>No seats selected. Choose a movie and session to continue.</p>
        <RouterLink class="back-button" to="/">Browse movies →</RouterLink>
      </section>
      <footer>
        Demo booking · No real payment · Tickets saved in this browser
      </footer>
    </div>
  </main>
</template>

<style scoped>
.payment-page {
  min-height: 100vh;
  padding: 28px 24px 40px;
  background:
    radial-gradient(ellipse at 80% 0%, #39275540, transparent 55%), #0d0d0f;
  color: #f2f2f3;
}

.payment-shell {
  max-width: 1100px;
  margin: auto;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 16px;
  padding-bottom: 28px;
  border-bottom: 1px solid #ffffff12;
}

.back-button {
  display: inline-flex;
  align-items: center;
  gap: 10px;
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

.steps {
  display: flex;
  justify-content: center;
  gap: 44px;
  padding: 30px 0;
}

.step {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: #93909f;
  font-size: 12px;
}

.step b {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border: 1px solid #383440;
  border-radius: 50%;
  font-size: 10px;
}

.step.active {
  color: #e5dcff;
}

.step.active b {
  color: #171320;
  background: #c4b5fd;
  border-color: #c4b5fd;
  box-shadow: 0 0 20px #b6a0ff25;
}

.step.complete {
  color: #c4b5fd;
}

.step.complete b {
  border-color: #786393;
  background: #b6a0ff12;
}

.page-heading {
  margin: 16px 0 30px;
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
  font-size: clamp(30px, 5vw, 48px);
  line-height: 1.15;
  letter-spacing: -1.5px;
}

.page-heading>p:last-child {
  margin: 14px 0 0;
  color: #aaa6b4;
  font-size: 14px;
  line-height: 1.7;
}

.payment-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
  align-items: start;
  gap: 24px;
}

.booking-card,
.summary-card {
  min-width: 0;
  padding: 28px;
  border: 1px solid #3a3348;
  border-radius: 20px;
  background: #17161c;
  box-shadow: 0 20px 70px #0002;
}

.booking-card {
  background: linear-gradient(135deg, #211b2c, #17161c 65%);
}

.card-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.card-heading .eyebrow {
  margin: 0;
}

.badge {
  padding: 7px 12px;
  border: 1px solid #645078;
  border-radius: 8px;
  color: #d6c7f0;
  font-size: 11px;
}

h2 {
  margin: 22px 0 12px;
  font-size: 25px;
  overflow-wrap: anywhere;
}

.session-line {
  margin: 0;
  color: #bbb2c9;
  font-size: 13px;
  line-height: 1.8;
}

.seats-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 30px;
  padding-top: 24px;
  border-top: 1px solid #ffffff12;
}

.seats-heading h3 {
  margin: 0;
  font-size: 15px;
}

.seats-heading>span {
  color: #a69bb8;
  font-size: 12px;
}

.seat-list {
  padding: 0;
  margin: 18px 0 0;
  list-style: none;
}

.seat-list li {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 0;
  border-bottom: 1px solid #ffffff0d;
}

.seat-marker {
  display: grid;
  place-items: center;
  flex: 0 0 40px;
  height: 44px;
  background: #b6a0ff12;
  color: #d8c8ff;
  border: 1px solid #65507f;
  border-radius: 10px;
  font-weight: 700;
}

.seat-info {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 7px;
  font-size: 13px;
}

.seat-info>span {
  color: #a99dbb;
  font-size: 11px;
}

.seat-price {
  white-space: nowrap;
  font-size: 14px;
}

.ticket-category {
  max-width: 100%;
  margin-top: 6px;
  padding: 6px;
  border: 1px solid #645078;
  border-radius: 6px;
  background: #241c30;
  color: #f2f2f3;
  font: inherit;
}

.edit-note {
  margin: 24px 0 0;
  color: #a99dbb;
  font-size: 12px;
  line-height: 1.8;
}

.edit-note a {
  display: inline-block;
  color: #d1bfff;
  margin-left: 4px;
  text-underline-offset: 4px;
}

.summary-card h2 {
  margin-top: 12px;
  font-size: 22px;
}

.summary-line {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  margin-top: 28px;
  color: #bcb3c8;
  font-size: 14px;
}

.total {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  margin-top: 24px;
  padding-top: 24px;
  border-top: 1px solid #3a3348;
  font-size: 16px;
}

.total strong {
  color: #e0d2ff;
  font-size: 32px;
  letter-spacing: -1px;
  white-space: nowrap;
}

.demo-notice {
  display: flex;
  gap: 12px;
  margin: 26px 0 22px;
  padding: 16px;
  background: #b6a0ff0b;
  border: 1px solid #4a3c5f;
  border-radius: 12px;
}

.demo-icon {
  color: #c4b5fd;
}

.demo-notice strong {
  font-size: 12px;
  line-height: 1.6;
  color: #dcd0ee;
}

.demo-notice p {
  margin: 7px 0 0;
  color: #aaa0b8;
  font-size: 12px;
  line-height: 1.7;
}

.pay-button {
  width: 100%;
  min-height: 52px;
  padding: 14px 16px;
  border: 1px solid #c4b5fd;
  border-radius: 12px;
  background: #c4b5fd;
  color: #20152f;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 5px 22px #b6a0ff20;
  transition:
    background 150ms,
    transform 150ms;
}

.pay-button:hover:not(:disabled) {
  background: #d8cdff;
  transform: translateY(-1px);
}

.pay-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

a:focus-visible,
button:focus-visible {
  outline: 3px solid #dfd4ff;
  outline-offset: 4px;
}

.confirmation-note {
  margin: 14px 0 0;
  text-align: center;
  color: #a69bb8;
  font-size: 11px;
  line-height: 1.7;
}

footer {
  margin-top: 30px;
  color: #9994a5;
  font-size: 12px;
  text-align: center;
  line-height: 1.8;
}

.error-message {
  margin-bottom: 24px;
  padding: 16px;
  color: #ffd7e1;
  background: #451f2b;
  border: 1px solid #ac566e;
  border-radius: 12px;
  line-height: 1.6;
}

.empty-state {
  padding: 56px 24px;
  text-align: center;
  background: #19171f;
  border: 1px solid #393340;
  border-radius: 20px;
}

.empty-state>span {
  color: #c4b5fd;
  font-size: 32px;
}

.empty-state p {
  color: #b9b3c4;
  margin-bottom: 24px;
  line-height: 1.7;
}

.profile-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 10px 18px;
  border-radius: 10px;
  background: #c4b5fd;
  color: #20152f;
  font-size: 14px;
  font-weight: 700;
  text-decoration: none;
}

.profile-button:hover {
  background: #ddd6fe;
}

.profile-button:focus-visible {
  outline: 3px solid #c4b5fd;
  outline-offset: 4px;
}

@media (max-width: 900px) {
  .payment-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .seat-info {
    min-width: 0;
  }

  .card-heading {
    flex-wrap: wrap;
  }

  .badge,
  .session-line {
    overflow-wrap: anywhere;
  }
}

@media (max-width: 600px) {
  .payment-page {
    padding: 18px 12px 32px;
  }

  .payment-layout {
    gap: 16px;
  }

  .steps {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    align-items: start;
    gap: 8px;
    padding: 20px 0;
  }

  .step {
    min-width: 0;
    flex-direction: column;
    gap: 8px;
    font-size: 12px;
    line-height: 1.4;
    text-align: center;
  }

  .step b {
    width: 30px;
    height: 30px;
    flex-shrink: 0;
  }

  .back-button {
    justify-content: center;
    min-height: 44px;
    padding: 10px 12px;
    font-size: 14px;
  }

  .booking-card,
  .summary-card {
    padding: 20px 16px;
    border-radius: 16px;
  }

  .seat-list li {
    display: grid;
    grid-template-columns: 40px minmax(0, 1fr);
    gap: 8px 12px;
    align-items: start;
  }

  .seat-marker {
    grid-column: 1;
    grid-row: 1;
  }

  .seat-info {
    grid-column: 2;
    grid-row: 1;
    overflow-wrap: anywhere;
  }

  .ticket-category {
    width: 100%;
    min-width: 0;
    min-height: 44px;
    padding: 8px;
    font-size: 16px;
  }

  .seat-price {
    grid-column: 2;
    grid-row: 2;
    justify-self: end;
    font-size: 16px;
  }

  .pay-button {
    min-height: 48px;
    font-size: 16px;
  }
}

@media (prefers-reduced-motion: reduce) {

  .back-button,
  .pay-button {
    transition: none;
  }

  .pay-button:hover:not(:disabled) {
    transform: none;
  }
}
</style>
