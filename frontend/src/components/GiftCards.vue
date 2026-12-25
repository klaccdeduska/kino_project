<script setup lang="ts">
import CinemaTicket from './CinemaTicket.vue'
import { formatPrice } from '../booking/state'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import GiftCheckout from './GiftCheckout.vue'
import { currentUser } from '../stores/auth'

const props = defineProps<{ standalone?: boolean }>()
const { t } = useI18n()
const cards = ref([
  { amount: 10, description: 'gifts.small', color: '#b7a0ff', count: 0 },
  { amount: 20, description: 'gifts.medium', color: '#79e2ce', count: 0 },
  { amount: 50, description: 'gifts.large', color: '#ffab7b', count: 0 },
])
if (props.standalone) {
  const saved = sessionStorage.getItem('gift-selection')?.split(',').slice(0, 10) ?? []
  for (const card of cards.value) card.count = saved.filter(n => Number(n) === card.amount).length
  sessionStorage.removeItem('gift-selection')
}
const amounts = computed(() => cards.value.flatMap(card => Array<number>(card.count).fill(card.amount)))
function reset() {
  for (const card of cards.value) card.count = 0
}
</script>

<template>
  <component
    :is="standalone ? 'main' : 'section'"
    class="gifts"
    :class="{ page: standalone, 'cinema-surface': standalone }"
    aria-labelledby="gift-heading"
  >
    <header :class="{ marquee: standalone }">
      <component :is="standalone ? 'h1' : 'h2'" id="gift-heading" :class="{ 'reel-heading': !standalone }">{{
        t('gifts.title')
      }}</component>
      <RouterLink v-if="!standalone" to="/gift-cards"
        >{{ t('gifts.more') }} →</RouterLink
      >
      <RouterLink v-else-if="currentUser" to="/gift-cards#wallet">{{ t('gifts.wallet') }} ↓</RouterLink>
    </header>
    <p v-if="standalone" class="intro">{{ t('gifts.intro') }}</p>
    <div class="cards">
      <article
        v-for="card in cards"
        :id="'gift-' + card.amount"
        :key="card.amount"
        :style="{ '--accent': card.color }"
      >
        <div class="art" aria-hidden="true">
          <CinemaTicket :amount="card.amount" />
        </div>
        <div class="copy">
          <component :is="standalone ? 'h2' : 'h3'"
            >{{ t('gifts.card') }} · {{ card.amount }} €</component
          >
          <p>{{ t(card.description) }}</p>
          <small>{{ t('gifts.valid') }}</small>
          <div class="actions">
            <strong>{{ formatPrice(card.amount * 100) }}</strong>
            <div v-if="standalone" class="counter">
              <button
                :disabled="!card.count"
                :aria-label="t('gifts.remove', card)"
                @click="card.count--"
              >
                −
              </button>
              <output>{{ card.count }}</output>
              <button :disabled="amounts.length >= 10" :aria-label="t('gifts.add', card)" @click="card.count++">
                +
              </button>
            </div>
            <RouterLink v-else :to="'/gift-cards#gift-' + card.amount"
              >{{ t('gifts.details') }} →</RouterLink
            >
          </div>
        </div>
      </article>
    </div>
    <template v-if="standalone">
      <GiftCheckout :key="currentUser?.id" :amounts="amounts" @purchased="reset" />
      <h2 class="reel-heading">{{ t('gifts.terms') }}</h2>
      <p>{{ t('gifts.usage') }}</p>
      <p>{{ t('gifts.refundPolicy') }}</p>
    </template>
  </component>
</template>

<style scoped>
.gifts:not(.page) { margin-top: var(--section-gap); }
header,
.actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
header {
  margin-bottom: 16px;
}
h1,
h2,
h3,
p {
  margin: 0;
}
.marquee a {
  background: #211a31;
  border: 1px solid #625480;
  padding: 11px 18px;
  border-radius: 30px;
}
p {
  line-height: 1.5;
  color: #cec3da;
  max-width: 80ch;
  font-size: 15px;
}
.intro {
  margin-bottom: 28px;
  font-size: 18px;
}
.cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
article {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--line);
  background: var(--panel);
  border-radius: 20px;
  transition: border-color .25s;
  overflow: hidden;
  scroll-margin-top: 28px;
}
article:hover, article:target,
article:focus-within {
  border-color: var(--accent);
}
.art {
  background: radial-gradient(ellipse at 60% 40%, color-mix(in srgb, var(--accent) 26%, #131117), transparent 78%);
  padding: 10% 7% 9%;
}
.ticket-art { transform: rotate(-6deg); transition: transform .35s ease; }
article:is(:hover, :focus-within) .ticket-art { transform: rotate(0) scale(1.03); }
.copy {
  display: flex;
  flex-direction: column;
  flex: 1;
  padding: 16px 21px 22px;
  gap: 10px;
}
.copy :is(h2, h3) {
  font-size: 21px;
}
.copy p {
  font-size: 15px;
}
small {
  margin-top: auto;
  color: #beb1cd;
}
.actions {
  margin-top: 8px;
  border-top: 1px dashed #ffffff30;
  padding-top: 16px;
}
strong {
  font-size: 21px;
}
a {
  text-decoration: none;
  font-weight: bold;
  color: #d3c5ff;
}
.actions a {
  background: var(--accent);
  color: #161022;
  padding: 11px 15px;
  border-radius: 30px;
  font-weight: bold;
}
header a:hover {
  text-decoration: underline;
}
.actions a:hover {
  background: #ddd4ff;
}
.counter {
  display: flex;
  align-items: center;
  border: 1px solid #584864;
  border-radius: 30px;
}
button {
  background: transparent;
  color: #d3c5ff;
  font-size: 22px;
  border: none;
  border-radius: 50%;
  width: 40px;
  height: 40px;
  cursor: pointer;
}
button:disabled {
  opacity: 0.4;
  cursor: default;
}
button:enabled:hover {
  background: #392d48;
}
output {
  min-width: 32px;
  text-align: center;
}
.page > h2 { margin: 44px 0 16px; }
.page > p + p { margin-top: 10px; }
@media(max-width: 860px) {
  .cards { gap: 10px; }
  .copy { padding-inline: 14px; }
  .copy :is(h2,h3), strong { font-size: 17px; }
}
@media(max-width: 740px) {
  .cards { grid-template-columns: 1fr; gap: 20px; }
  .art { padding: 32px 8%; }
  .ticket-art { max-width: 345px; margin: auto; }
  .copy { padding: 10px 20px 20px; }
  .copy :is(h2,h3), strong { font-size: 20px; }
}
</style>
