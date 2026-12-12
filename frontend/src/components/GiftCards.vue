<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

defineProps<{ standalone?: boolean }>()
const { t } = useI18n()
const cards = ref([
  { amount: 10, description: 'gifts.small', color: '#b7a0ff', count: 0 },
  { amount: 20, description: 'gifts.medium', color: '#79e2ce', count: 0 },
  { amount: 50, description: 'gifts.large', color: '#ffab7b', count: 0 },
])
const total = computed(() =>
  cards.value.reduce((sum, card) => sum + card.amount * card.count, 0),
)
</script>

<template>
  <component
    :is="standalone ? 'main' : 'section'"
    class="gifts"
    :class="{ page: standalone }"
    aria-labelledby="gift-heading"
  >
    <header>
      <component :is="standalone ? 'h1' : 'h2'" id="gift-heading">{{
        t('gifts.title')
      }}</component>
      <RouterLink v-if="!standalone" to="/gift-cards"
        >{{ t('gifts.more') }} →</RouterLink
      >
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
          <svg viewBox="0 0 360 200" fill="currentColor">
            <g transform="rotate(-10 180 100)">
              <path
                fill="var(--accent)"
                d="M47 36H259a9 9 0 0 0 18 0h36q14 0 14 14v38a12 12 0 0 0 0 24v38q0 14-14 14h-36a9 9 0 0 0-18 0H47q-14 0-14-14v-38a12 12 0 0 0 0-24V50q0-14 14-14Z"
              />
              <path
                fill="#fff"
                opacity=".21"
                d="M95 36h72L83 164H47q-14 0-14-14v-19Zm87 0h13l-84 128H98Z"
              />
              <path
                stroke="currentColor"
                fill="none"
                d="M253 46H48q-5 0-5 5v30q18 19 0 38v30q0 5 5 5h205M283 46h29q5 0 5 5v30q-18 19 0 38v30q0 5-5 5h-29"
              />
              <path
                stroke="currentColor"
                stroke-dasharray="4 4"
                d="M268 51v98"
              />
              <text
                x="68"
                y="72"
                font-size="17"
                font-weight="900"
                letter-spacing="2"
              >
                BUBLIKI
              </text>
              <text x="69" y="84" font-size="8" letter-spacing="5">CINEMA</text>
              <text x="66" y="139" font-size="50" font-weight="bold">
                {{ card.amount }} €
              </text>
              <path
                d="M217 69Q220 96 245 99Q220 102 217 129Q214 102 189 99Q214 96 217 69ZM238 57Q239 68 250 69Q239 70 238 81Q237 70 226 69Q237 68 238 57Z"
              />
              <path
                stroke="currentColor"
                stroke-width="20"
                stroke-dasharray="2 3 1 2 4 2"
                d="M293 57v86"
              />
            </g>
          </svg>
        </div>
        <div class="copy">
          <component :is="standalone ? 'h2' : 'h3'"
            >{{ t('gifts.card') }} · {{ card.amount }} €</component
          >
          <p>{{ t(card.description) }}</p>
          <small>{{ t('gifts.valid') }}</small>
          <div class="actions">
            <strong>{{ card.amount }},00 €</strong>
            <div v-if="standalone" class="counter">
              <button
                :disabled="!card.count"
                :aria-label="t('gifts.remove', card)"
                @click="card.count--"
              >
                −
              </button>
              <output>{{ card.count }}</output>
              <button :aria-label="t('gifts.add', card)" @click="card.count++">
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
      <div class="summary">
        <strong aria-live="polite"
          >{{ t('gifts.total') }} · {{ total }},00 €</strong
        >
        <span>{{ t('gifts.soon') }}</span>
      </div>
      <h2>{{ t('gifts.terms') }}</h2>
      <p>{{ t('gifts.usage') }}</p>
    </template>
  </component>
</template>

<style scoped>
.gifts {
  margin-top: 48px;
}
.page {
  max-width: 1200px;
  margin: auto;
  padding: 28px clamp(12px, 3vw, 24px) 56px;
}
header,
.actions,
.summary {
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
h1 {
  font-size: clamp(32px, 5vw, 48px);
}
header h2 {
  font-size: clamp(22px, 3vw, 28px);
}
p {
  line-height: 1.5;
  color: #cec3da;
  max-width: 72ch;
}
.intro {
  margin-bottom: 28px;
  font-size: 18px;
}
.cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 270px), 1fr));
  gap: 16px;
}
article {
  display: flex;
  flex-direction: column;
  border: 1px solid #443751;
  background: #1b1622;
  border-radius: 14px;
  overflow: hidden;
  scroll-margin-top: 28px;
}
article:target,
article:focus-within {
  border-color: var(--accent);
}
.art {
  background: radial-gradient(
    ellipse,
    color-mix(in srgb, var(--accent) 25%, #120f19),
    #100e15 75%
  );
}
svg {
  display: block;
  width: 100%;
  color: #1e172c;
  filter: drop-shadow(0 10px 10px #0006);
}
.copy {
  display: flex;
  flex-direction: column;
  flex: 1;
  padding: 18px;
  gap: 10px;
}
.copy :is(h2, h3) {
  font-size: 19px;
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
  border-top: 1px solid #403549;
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
.actions a,
.summary span {
  background: #c4b5fd;
  color: #161022;
  padding: 11px 15px;
  border-radius: 9px;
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
  border-radius: 9px;
}
button {
  background: transparent;
  color: #d3c5ff;
  font-size: 22px;
  border: none;
  border-radius: 8px;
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
.summary {
  margin: 24px 0 36px;
  border-radius: 14px;
  background: #221b2c;
  padding: 18px;
}
.page > h2 {
  margin-bottom: 12px;
}
</style>
