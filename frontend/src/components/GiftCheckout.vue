<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import {
  ApiError,
  buyCards,
  refundCard,
  revokeCard,
  shareCard,
  type GiftCard,
} from '../api'
import { useGiftWallet } from '../composables/useGiftWallet'
import { currentUser, authLoading } from '../stores/auth'
import { formatPrice } from '../booking/state'
import GiftCode from './GiftCode.vue'
import CinemaTicket from './CinemaTicket.vue'

const props = defineProps<{ amounts: number[] }>()
const emit = defineEmits<{ purchased: [] }>()
const { t, locale } = useI18n()
const { cards, balance, failed, loading, reload } = useGiftWallet()
const reserved = computed(() =>
  cards.value.reduce(
    (sum, card) =>
      card.pending && !card.expired ? sum + card.balanceCents : sum,
    0,
  ),
)
const total = computed(() => props.amounts.reduce((sum, n) => sum + n * 100, 0))
const confirm = ref<HTMLDialogElement>()
const refundDialog = ref<HTMLDialogElement>()
const refundTarget = ref<GiftCard>()
const refundError = ref('')
const refunded = ref<GiftCard>()
watch(refunded, (card, _, onCleanup) => {
  if (!card) return
  const timer = window.setTimeout(() => {
    refunded.value = undefined
  }, 5000)
  onCleanup(() => window.clearTimeout(timer))
})
const busy = ref(false)
const purchased = ref(0)
const purchaseError = ref(false)
const sharingError = ref(false)
const codes = ref<Record<number, string>>({})
const copied = ref<number>()
let purchaseId = ''
function saveSelection() {
  sessionStorage.setItem('gift-selection', props.amounts.join(','))
}
watch(
  () => props.amounts,
  () => {
    purchaseId = ''
    purchaseError.value = false
  },
)

async function purchase() {
  if (busy.value || !total.value) return
  busy.value = true
  purchaseError.value = false
  try {
    purchaseId ||= crypto.randomUUID()
    await buyCards(purchaseId, props.amounts)
    refunded.value = undefined
    purchased.value = total.value
    confirm.value?.close()
    emit('purchased')
    await reload()
  } catch {
    purchaseError.value = true
  } finally {
    busy.value = false
  }
}

async function confirmRefund(card: GiftCard) {
  refundTarget.value = card
  refundError.value = ''
  await nextTick()
  refundDialog.value?.showModal()
}

async function refund() {
  if (busy.value || !refundTarget.value) return
  const card = refundTarget.value
  busy.value = true
  purchased.value = 0
  refunded.value = undefined
  sharingError.value = false
  try {
    await refundCard(card.id)
    refunded.value = card
  } catch (error) {
    refundError.value =
      error instanceof ApiError && error.status === 409
        ? 'gifts.refundUnavailable'
        : 'gifts.error'
  } finally {
    await reload()
    refundDialog.value?.close()
    busy.value = false
  }
}

async function transfer(id: number, revoke: boolean) {
  if (busy.value) return
  busy.value = true
  sharingError.value = false
  copied.value = undefined
  try {
    if (revoke) {
      await revokeCard(id)
      delete codes.value[id]
    } else {
      codes.value[id] = (await shareCard(id)).code
    }
  } catch {
    sharingError.value = true
  } finally {
    await reload()
    busy.value = false
  }
}

async function copy(id: number) {
  const code = codes.value[id]
  if (!code) return
  try {
    await navigator.clipboard.writeText(code)
    copied.value = id
  } catch {
    document.getElementById('code-' + id)?.focus()
  }
}
</script>
<template>
  <div class="summary row">
    <div>
      <strong aria-live="polite"
        >{{ t('gifts.total') }} · {{ formatPrice(total) }}</strong
      >
      <small>{{ t('gifts.limit') }}</small>
    </div>
    <button
      v-if="currentUser"
      class="primary"
      :disabled="busy || !total"
      @click="confirm?.showModal()"
    >
      {{ t('gifts.buy') }} →
    </button>
    <RouterLink
      v-else-if="!authLoading"
      class="primary"
      to="/login?next=gift-cards"
      @click="saveSelection"
      >{{ t('gifts.login') }} →</RouterLink
    >
  </div>
  <dialog
    ref="confirm"
    aria-labelledby="gift-confirm"
    @cancel="busy && $event.preventDefault()"
  >
    <h2 id="gift-confirm">{{ t('gifts.buy') }}</h2>
    <p>{{ currentUser?.email }}</p>
    <div v-for="amount in new Set(amounts)" :key="amount" class="row line">
      <span>{{ t('gifts.card') }} · {{ amount }} €</span>
      <b>× {{ amounts.filter((n) => n === amount).length }}</b>
    </div>
    <strong>{{ t('gifts.total') }} · {{ formatPrice(total) }}</strong>
    <p>{{ t('checkout.noMoney') }} {{ t('gifts.valid') }}.</p>
    <p v-if="purchaseError" role="alert">{{ t('gifts.error') }}</p>
    <div class="row">
      <button :disabled="busy" @click="confirm?.close()">
        {{ t('nav.back') }}
      </button>
      <button class="primary" :disabled="busy" @click="purchase">
        {{ t('checkout.pay') }}
      </button>
    </div>
  </dialog>
  <section v-if="currentUser" id="wallet" aria-labelledby="wallet-title">
    <dialog
      ref="refundDialog"
      aria-labelledby="refund-title"
      @cancel="busy && $event.preventDefault()"
    >
      <template v-if="refundTarget">
        <h2 id="refund-title">
          {{ t('gifts.refundTitle', { id: refundTarget.id }) }}
        </h2>
        <p>
          {{
            t('gifts.refundConfirm', {
              amount: formatPrice(refundTarget.valueCents),
            })
          }}
        </p>
        <div class="row">
          <button :disabled="busy" autofocus @click="refundDialog?.close()">
            {{ t('gifts.keep') }}
          </button>
          <button class="primary" :disabled="busy" @click="refund">
            {{ t('gifts.refund') }}
          </button>
        </div>
      </template>
    </dialog>
    <p v-if="purchased" class="notice" role="status">
      ✓ {{ t('gifts.success', { total: formatPrice(purchased) }) }}
    </p>
    <div class="row">
      <h2 class="reel-heading" id="wallet-title">{{ t('gifts.wallet') }}</h2>
      <button :disabled="busy || loading" @click="reload">
        ↻ {{ t('gifts.refresh') }}
      </button>
    </div>
    <div class="wallet">
      <div class="balance" aria-live="polite">
        <span>{{ t('gifts.available') }}</span>
        <strong>{{ loading || failed ? '—' : formatPrice(balance) }}</strong>
        <small v-if="!loading && reserved">
          {{ t('gifts.reservedAmount', { amount: formatPrice(reserved) }) }}
        </small>
      </div>
      <p>{{ t('gifts.walletHint') }}</p>
      <RouterLink to="/showtimes">{{ t('nav.showtimes') }} →</RouterLink>
    </div>
    <p v-if="failed || sharingError" role="alert">{{ t('gifts.error') }}</p>
    <p v-else-if="refundError" role="alert">{{ t(refundError) }}</p>
    <p v-if="refunded" class="notice" role="status">
      ✓ BUBLIKI · #{{ refunded.id }} ·
      {{
        t('gifts.refundAmount', { amount: formatPrice(refunded.valueCents) })
      }}
    </p>
    <div class="list">
      <article
        v-for="card in cards"
        :key="card.id"
        :style="{
          '--accent':
            card.valueCents === 1000
              ? '#b7a0ff'
              : card.valueCents === 2000
                ? '#79e2ce'
                : '#ffab7b',
        }"
      >
        <div class="row card-heading">
          <b>BUBLIKI · #{{ card.id }}</b>
          <small>{{
            t(
              card.expired
                ? 'gifts.expired'
                : card.pending
                  ? 'gifts.pending'
                  : !card.balanceCents
                    ? 'gifts.used'
                    : 'gifts.active',
            )
          }}</small>
        </div>
        <div class="card-value">
          <CinemaTicket :amount="card.valueCents / 100" />
          <div>
            <strong>{{ formatPrice(card.balanceCents) }}</strong>
            <small> / {{ formatPrice(card.valueCents) }}</small>
          </div>
        </div>
        <div class="bar">
          <div
            :style="{
              width: (card.balanceCents / card.valueCents) * 100 + '%',
            }"
          ></div>
        </div>
        <small
          >{{ t('gifts.until') }}
          {{
            new Date(Number(card.expiresAt)).toLocaleString(locale, {
              dateStyle: 'medium',
              timeStyle: 'short',
            })
          }}</small
        >
        <template v-if="!card.expired && card.transferable">
          <template v-if="card.pending">
            <p>{{ t(codes[card.id] ? 'gifts.send' : 'gifts.reissue') }}</p>
            <template v-if="codes[card.id]">
              <input
                :id="'code-' + card.id"
                :aria-label="t('gifts.code')"
                readonly
                :value="codes[card.id]"
                @focus="($event.target as HTMLInputElement).select()"
              />
              <button @click="copy(card.id)">
                {{ t(copied === card.id ? 'gifts.copied' : 'gifts.copy') }}
              </button>
            </template>
            <button :disabled="busy" @click="transfer(card.id, true)">
              {{ t('gifts.revoke') }}
            </button>
          </template>
          <template v-else>
            <p>{{ t('gifts.shareInfo') }}</p>
            <button :disabled="busy" @click="transfer(card.id, false)">
              {{ t('gifts.share') }} ↗
            </button>
          </template>
        </template>
        <button
          v-if="card.refundable"
          class="refund"
          :disabled="busy || loading"
          @click="confirmRefund(card)"
        >
          {{ t('gifts.refund') }}
        </button>
      </article>
    </div>
    <details class="receive">
      <summary>
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path
            d="M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C2 8 5-2 10 5l2 3 2-3c5-7 8 3-2 3Z"
          />
        </svg>
        {{ t('gifts.haveCode') }}
      </summary>
      <GiftCode @claimed="reload" />
    </details>
  </section>
</template>
<style scoped>
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.summary,
.wallet,
article,
dialog {
  border: 1px solid var(--line);
  background: var(--panel);
  padding: clamp(16px, 2.2vw, 26px);
  border-radius: 20px;
}
.summary {
  margin: 20px 0 var(--section-gap);
  background: linear-gradient(110deg, #211d2b, #1d1925);
}
.wallet {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 24px;
  margin: 18px 0;
  background: linear-gradient(110deg, #39295b, #1c1826 60%, #302441);
  padding: clamp(20px, 3vw, 32px);
}
.wallet > a {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  white-space: nowrap;
  padding: 12px 20px;
  border: 1px solid #ffffff3d;
  border-radius: 30px;
  color: #eee5ff;
}
.wallet > a:hover { background: #ffffff10;
}
.wallet p {
  margin: 0;
  max-width: 46ch;
  font-size: 15px;
}
.balance small {
  color: #ffcd99;
}
.receive {
  margin-top: 20px;
  border: 1px solid #483958;
  border-radius: 14px;
  background: #19141f;
  padding: 0 18px;
}
.receive summary {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 18px 0;
  cursor: pointer;
  color: #d5c3ff;
  font-weight: bold;
}
.receive summary::-webkit-details-marker {
  display: none;
}
.receive summary::after {
  content: '';
  width: 8px;
  height: 8px;
  margin: 0 6px 4px auto;
  border: solid currentColor;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}
.receive[open] summary::after {
  transform: rotate(225deg);
}
.receive form {
  max-width: 650px;
  margin-top: 0;
}
.balance {
  display: grid;
  gap: 8px;
}
.balance strong {
  font-size: clamp(36px, 4vw, 50px);
  letter-spacing: -.05em;
  line-height: 1.15;
}
.list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 310px), 1fr));
  gap: 14px;
}
section {
  margin-bottom: 36px;
}
article {
  background: linear-gradient(145deg, color-mix(in srgb, var(--accent) 10%, var(--panel)), var(--panel) 54%);
  border-color: color-mix(in srgb, var(--accent) 24%, transparent);
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.card-value {
  display: flex;
  align-items: center;
  gap: 18px;
  margin: 8px 0;
  font-variant-numeric: tabular-nums;
}
.card-value .ticket-art { width: 31%; transform: rotate(-7deg); }
.card-value strong { letter-spacing: -.04em; font-weight: 800; }
.card-heading small {
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 10%, transparent);
  padding: 4px 10px;
  font-size: 13px;
  border-radius: 30px;
  font-weight: 700;
}
article b {
  color: var(--accent);
  font-size: 14px;
  letter-spacing: 0.08em;
}
article p {
  margin: 0;
  font-size: 14px;
}
.bar {
  background: #43394d;
  border-radius: 10px;
  height: 6px;
  overflow: hidden;
}
.bar div {
  height: 100%;
  background: var(--accent);
}
strong {
  font-size: 22px;
}
.summary small {
  display: block;
  margin-top: 5px;
}
h2 {
  margin: 0;
}
p,
small {
  color: #cec3da;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
small {
  font-size: 14px;
  font-weight: 400;
}
.notice {
  color: #8ce5c8;
}
[role='alert'] {
  color: #ffb5bd;
}
a {
  text-decoration: none;
  color: #d5c3ff;
  font-weight: bold;
}
button,
input,
.primary {
  border-radius: 10px;
  padding: 11px 15px;
  background: #2b2239;
  color: #e7dcff;
  font: inherit;
  border: 1px solid #5b4971;
}
input {
  width: 100%;
  font-family: monospace;
}
button {
  cursor: pointer;
  font-weight: 700;
  font-size: 14px;
  border-radius: 26px;
}
.refund {
  background: transparent;
  color: #d5c3ff;
  font-size: 14px;
}
.primary {
  background: var(--accent-ink);
  border-radius: 30px;
  padding: 14px 22px;
  font-size: 15px;
  color: #191029;
  font-weight: bold;
}
button:hover:enabled,
a:hover {
  filter: brightness(1.15);
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
dialog {
  color: inherit;
  width: min(440px, 94vw);
}
dialog::backdrop {
  background: #07060bca;
}
.line {
  padding: 12px 0;
  border-top: 1px solid #463856;
  margin-bottom: 10px;
}
@media (max-width: 820px) {
  .wallet {
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
  }
}
</style>
