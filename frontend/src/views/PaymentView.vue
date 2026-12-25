<script setup lang="ts">
import BookingSteps from '../components/BookingSteps.vue'
import GiftCode from '../components/GiftCode.vue'
import { useGiftWallet } from '../composables/useGiftWallet'
import CancellationNotice from '../components/CancellationNotice.vue'
import { computed, ref, watch } from 'vue'
import { currentUser } from '../stores/auth'
import { getMailMode, type MailMode } from '../api'
import { RouterLink, useRouter } from 'vue-router'
import CheckoutCountdown from '../components/CheckoutCountdown.vue'
import { ApiError } from '../api'
import { formatSessionDate, formatCinemaLocation } from '../utils/session'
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
const mode = ref<MailMode>()
watch(() => currentUser.value?.email, async email => {
  if (email) mode.value = await getMailMode().then(r => r.mode).catch(() => undefined)
}, { immediate: true })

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

const wallet = useGiftWallet()
const selectedId = ref(0)
const selectedCard = computed(() => wallet.available.value.find(card => card.id === selectedId.value))
const applied = computed(() => Math.min(totalCents.value, selectedCard.value?.balanceCents ?? 0))
watch(() => currentUser.value?.id, () => { selectedId.value = 0 })
const claiming = ref(false)
async function applyClaimed(id: number) {
  await wallet.reload()
  selectedId.value = id
}

const fullPrice = computed(() => {
  const selection = draft.value
  return selection
    ? calculateTotalCents(selection.seats, undefined, selection.seatLayout, selection.pricing)
    : 0
})
const discountIssues = computed(() => {
  const selection = draft.value
  if (!selection) return []
  const categories = selection.seats.map(seat => selection.categories?.[seat])
  const count = (key: string) => categories.filter(value => value === key).length
  const messages = []
  if (count('parent') > count('child')) messages.push(t('checkout.parentRule'))
  if (count('companion') > count('disability')) messages.push(t('checkout.companionRule'))
  return messages
})
const posterFailed = ref(false)
const submitting = ref(false)
const error = ref('')
const signInRequired = ref(false)
const ageError = ref<'missing' | 'restricted' | null>(null)

function changeCategory(seat: string, event: Event) {
  const select = event.currentTarget as HTMLSelectElement
  try {
    setTicketCategory(seat, select.value)
    error.value = ''
  } catch {
    error.value = t('checkout.saveCategory')
  }
  select.value = draft.value?.categories?.[seat] ?? 'adult'
}

async function pay() {
  if (submitting.value || claiming.value || wallet.loading.value || discountIssues.value.length) return

  submitting.value = true
  error.value = ''
  signInRequired.value = false
  ageError.value = null

  try {
    const selection = draft.value
    if (!selection) throw new Error(t('checkout.first'))
    updateTime()
    if (!remainingSeconds.value) return
    const order = await purchase(applied.value ? { id: selectedId.value, cents: applied.value } : undefined)

    await router.replace({
      name: 'tickets',
      params: { orderId: order.id },
      query: { sessionId: order.sessionId },
    })
  } catch (err) {
    if (err instanceof ApiError && err.message === 'GIFT_UNAVAILABLE') {
      error.value = t('gifts.changed')
      selectedId.value = 0
      await wallet.reload()
    } else if (err instanceof ApiError && err.status === 401) {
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
        err instanceof Error ? err.message : t('checkout.purchaseError')
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <main class="payment-page">
    <div class="payment-shell">
      <BookingSteps :step="2">
        <CheckoutCountdown v-if="draft && remainingSeconds" :time="remainingTime" :urgent="remainingSeconds <= 60" />
      </BookingSteps>

      <div class="page-heading">
        <h1>{{ t('checkout.title') }}</h1>
        <RouterLink v-if="draft" class="back-button" :to="{
          name: 'booking',
          params: { movieId: draft.movieId },
          query: { sessionId: draft.sessionId },
        }">← {{ t('checkout.back') }}</RouterLink>
      </div>

      <p v-if="error" class="error-message" role="alert">{{ error }}</p>
      <p v-if="signInRequired && remainingSeconds" class="error-message" role="alert">
        {{ t('checkout.loginPrompt') }}
        <RouterLink :to="{ name: 'login', query: { next: 'payment' } }">{{ t('checkout.login') }}</RouterLink>
      </p>

      <div v-if="draft" class="payment-layout">
        <section class="booking-card" aria-labelledby="booking-title">
          <div class="card-heading">
            <img v-if="draft.poster && !posterFailed" :src="draft.poster" alt="" width="76" height="110" @error="posterFailed = true" />
            <div>
              <h2 id="booking-title">{{ draft.movieTitle }}</h2>
              <p class="session-line">{{ formatSessionDate(draft.date) }} — {{ draft.time }} · {{ formatCinemaLocation(draft) }}</p>
            </div>
          </div>
          <div class="seats-heading">
            <h3>{{ t('checkout.seats') }}</h3>
            <span>{{ t('checkout.quantity') }}: {{ draft.seats.length }}</span>
          </div>
          <details class="discount-info">
            <summary>{{ t('checkout.discounts') }}</summary>
            <p>{{ t('checkout.discountInfo') }}</p>
          </details>
          <ul class="seat-list">
            <li v-for="seat in draft.seats" :key="seat">
              <span class="seat-marker" aria-hidden="true">{{ seat.replace('-', '') }}</span>
              <div class="seat-info">
                <strong>{{ t('checkout.row') }} {{ seat.split('-')[0] }} · {{ t('checkout.seat') }}
                  {{ seat.split('-')[1] }}</strong>
                <span>{{
                  t('checkout.' + getSeatType(seat, draft.seatLayout))
                  }}</span>
                <select class="ticket-category" :aria-label="t('checkout.category', { seat })"
                  :value="draft.categories?.[seat] ?? 'adult'" :disabled="submitting || !remainingSeconds"
                  @change="changeCategory(seat, $event)">
                  <option v-for="(_, key) in ticketCategories" :key="key" :value="key">
                    {{ t('checkout.' + key) }} ·
                    {{
                      formatPrice(
                        getSeatPriceCents(seat, key, draft.seatLayout, draft.pricing),
                      )
                    }}
                  </option>
                </select>
                <small v-if="getSeatType(seat, draft.seatLayout) === 'accessible'">{{ t('checkout.accessibleInfo') }}</small>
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

        </section>

        <aside class="summary-card" aria-labelledby="summary-title">
          <h2 id="summary-title">{{ t('checkout.summary') }}</h2>
          <div class="summary-line">
            <span>{{ t('checkout.quantity') }}: {{ draft.seats.length }}</span><span>{{ formatPrice(fullPrice) }}</span>
          </div>
          <div v-if="fullPrice > totalCents" class="summary-line discount">
            <span>{{ t('checkout.savings') }}</span><span>−{{ formatPrice(fullPrice - totalCents) }}</span>
          </div>
          <fieldset v-if="currentUser && remainingSeconds" class="gift-payment" :disabled="submitting">
            <legend>{{ t('gifts.card') }}</legend>
            <button v-if="wallet.failed.value" @click="wallet.reload">{{ t('gifts.refresh') }}</button>
            <select v-if="wallet.available.value.length" v-model="selectedId" :aria-label="t('gifts.card')">
              <option :value="0">{{ t('gifts.none') }}</option>
              <option v-for="card in wallet.available.value" :key="card.id" :value="card.id">
                #{{ card.id }} · {{ formatPrice(card.balanceCents) }}
              </option>
            </select>
            <details>
              <summary>{{ t('gifts.haveCode') }}</summary>
              <GiftCode @claimed="applyClaimed" @saving="claiming = $event" />
            </details>
            <template v-if="selectedCard">
              <div class="summary-line discount">
                <span>{{ t('gifts.applied') }}</span><b>−{{ formatPrice(applied) }}</b>
              </div>
              <small>{{ t('gifts.left') }} · {{ formatPrice(selectedCard.balanceCents - applied) }}</small>
            </template>
          </fieldset>
          <div class="total" aria-live="polite">
            <span>{{ t(applied ? 'gifts.due' : 'checkout.total') }}</span><strong>{{ formatPrice(totalCents - applied) }}</strong>
          </div>
          <p v-if="!remainingSeconds" class="error-message" role="alert">
            {{ t('checkout.expired') }}
            <RouterLink :to="{
              name: 'booking',
              params: { movieId: draft.movieId },
              query: { sessionId: draft.sessionId },
            }">{{ t('checkout.again') }}</RouterLink>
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
          <p v-if="mode && currentUser?.email" style="overflow-wrap: anywhere">
            {{ t('delivery.' + mode, { email: currentUser.email }) }}
          </p>
          <p v-for="issue in discountIssues" :key="issue" class="error-message" role="alert">{{ issue }}</p>
          <button class="pay-button" type="button" :disabled="submitting || claiming || wallet.loading.value || discountIssues.length > 0 || draft.seats.length === 0 || !remainingSeconds
            " :aria-busy="submitting" @click="pay">
            {{ submitting ? t('checkout.processing') : t(applied && applied === totalCents ? 'gifts.pay' : 'checkout.pay') }}
          </button>
          <p class="confirmation-note">
            {{ t('checkout.noMoney') }}
          </p>
        </aside>
      </div>

      <section v-else class="empty-state">
        <span aria-hidden="true">✦</span>
        <h2>{{ t('checkout.empty') }}</h2>
        <p>{{ t('checkout.noSelection') }}</p>
        <RouterLink class="back-button" to="/">{{ t('checkout.browse') }} →</RouterLink>
      </section>

    </div>
  </main>
</template>

<style scoped>
.gift-payment { margin: 20px 0; min-width: 0; border-radius: 12px; border: 1px solid #554467; padding: 14px; background: #1c1725; }
.gift-payment legend { font-weight: bold; color: #d3baff; padding: 0 6px; }
.gift-payment select { width: 100%; color: inherit; background: #2b2336; border: 1px solid #67547c; border-radius: 8px; padding: 10px; font: inherit; margin-bottom: 12px; }
.gift-payment summary { cursor: pointer; color: #d9caff; font-size: 14px; }
.gift-payment small { color: #c9c1d9; }
.gift-payment .summary-line { margin-top: 16px; }
.payment-page {
  min-height: 100vh;
  padding: 0 24px 40px;
  background:
    radial-gradient(ellipse at 80% 0%, #39275540, transparent 55%), #0d0d0f;
  color: #f2f2f3;
}

.payment-shell {
  max-width: 1100px;
  margin: auto;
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

.page-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 14px;
  margin-bottom: 18px;
}
h1 { margin: 0; font-size: clamp(26px, 3vw, 34px); letter-spacing: -.03em; }
@media (min-width: 901px) and (min-height: 640px) {
  .summary-card { position: sticky; top: 20px; }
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

.card-heading { display: flex; align-items: center; gap: 18px; overflow-wrap: anywhere; }
.card-heading img { flex: none; object-fit: cover; border-radius: 10px; }
h2 { margin: 0; font-size: clamp(20px, 2vw, 25px); }
.session-line { margin: 10px 0 0; color: #cec4df; font-size: 14px; line-height: 1.65; }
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
  margin: 4px 0 0;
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
  min-width: 0;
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

.discount-info { margin: 12px 0; color: #d6c9ff; line-height: 1.5; }
.discount-info summary { cursor: pointer; padding: 6px 0; }
.discount-info p, .seat-info small { font-size: .9rem; color: #cec7dd; }
.ticket-category {
  max-width: 100%;
  margin-top: 6px;
  padding: 10px;
  min-height: 44px;
  border: 1px solid #645078;
  border-radius: 6px;
  background: #241c30;
  color: #f2f2f3;
  font: inherit;
}

.seat-list li:last-child { padding-bottom: 0; border-bottom: none; }
.summary-card h2 { font-size: 22px; }
.summary-line {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  margin-top: 16px;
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

.summary-line.discount { color: #8ce9c7; }
.total { margin-bottom: 22px; }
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
  font-size: 13px;
  line-height: 1.6;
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


}

@media (max-width: 600px) {
  .payment-page {
    padding: 18px 12px 32px;
  }

  .payment-layout {
    gap: 16px;
  }

  .card-heading img { width: 58px; height: 86px; }
  .card-heading { gap: 12px; }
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
    display: none;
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
