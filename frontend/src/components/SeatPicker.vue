<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { HallRow, TicketPricing } from '../api'
import { i18n } from '../i18n'
import {
  calculateTotalCents,
  formatPrice,
  defaultPricing,
} from '../booking/state'

const props = defineProps<{
  hallName: string
  rows: HallRow[]
  pricing?: TicketPricing
  occupiedSeats: string[]
  initialSeats?: string[]
  checkingAvailability?: boolean
}>()

const emit = defineEmits<{
  checkout: [seats: string[]]
}>()

const t = i18n.global.t

const pricing = computed(() => props.pricing ?? defaultPricing)
const showDetails = ref(false)
function seatKind(row: HallRow, position: number) {
  return row.specialSeats?.[position] ?? row.category
}

function besideWheelchair(row: HallRow, position: number) {
  if (row.category === 'double' || seatKind(row, position) === 'accessible') return false
  return row.specialSeats?.[position - 1] === 'accessible' ||
    row.specialSeats?.[position + 1] === 'accessible'
}

const nearbySeats = computed(() => props.rows.flatMap(row =>
  Array.from({ length: row.seatCount }, (_, index) => index + 1)
    .filter(position => besideWheelchair(row, position))
    .map(position => `${row.id}-${position}`),
))
const widestRow = computed(() => Math.max(0, ...props.rows.map(row => row.seatCount)))
const seatCategories = computed(() => [
  {
    id: 'standard',
    title: t('checkout.standard'),
    priceCents: pricing.value.standard,
    priceNote: t('checkout.each'),
    description: t('checkout.standardInfo'),
  },
  {
    id: 'double',
    title: t('checkout.double'),
    priceCents: pricing.value.standard * 2,
    priceNote: t('checkout.two'),
    description: t('checkout.doubleInfo'),
  },
  {
    id: 'vip',
    title: 'VIP',
    priceCents: pricing.value.vip,
    priceNote: t('checkout.each'),
    description: t('checkout.vipInfo'),
  },
  {
    id: 'superVip', title: 'Super VIP', priceCents: pricing.value.superVip ?? defaultPricing.superVip,
    priceNote: t('checkout.each'), description: t('checkout.superVipInfo'),
  },
  {
    id: 'accessible', title: t('checkout.accessible'), priceCents: pricing.value.standard,
    priceNote: t('checkout.each'), description: t('checkout.accessibleInfo'),
  },
])

const availableSeatCategories = computed(() =>
  seatCategories.value.filter((category) =>
    props.rows.some((row) => row.category === category.id ||
      Object.values(row.specialSeats ?? {}).some(type => type === category.id)),
  ),
)

function getGroupCount(row: HallRow) {
  if (row.category === 'double') {
    return Math.floor(row.seatCount / 2)
  }

  return row.seatCount
}

function getSeatGroup(row: HallRow, seat: number): string[] {
  if (row.category === 'double') {
    return [`${row.id}-${seat * 2 - 1}`, `${row.id}-${seat * 2}`]
  }

  return [`${row.id}-${seat}`]
}

function isGroupOccupied(seatIds: string[]) {
  return seatIds.some((id) => props.occupiedSeats.includes(id))
}

function getAvailableSelection(seats: string[]): string[] {
  const result: string[] = []

  for (const row of props.rows) {
    for (let seat = 1; seat <= getGroupCount(row); seat++) {
      const group = getSeatGroup(row, seat)

      const wasSelected = group.some((id) => seats.includes(id))

      if (wasSelected && !isGroupOccupied(group)) {
        result.push(...group)
      }
    }
  }

  return result
}

const selectedSeats = ref<string[]>(
  getAvailableSelection(props.initialSeats ?? []),
)
watch(
  () => props.occupiedSeats,
  () => {
    selectedSeats.value = getAvailableSelection(selectedSeats.value)
  },
)

const totalCents = computed(() => {
  return calculateTotalCents(selectedSeats.value, undefined, props.rows, pricing.value)
})

function isGroupSelected(seatIds: string[]) {
  return seatIds.every((id) => selectedSeats.value.includes(id))
}

const selectedGroups = computed(() => {
  const result: { ids: string[]; label: string }[] = []

  for (const row of props.rows) {
    for (let seat = 1; seat <= getGroupCount(row); seat++) {
      const group = getSeatGroup(row, seat)

      if (isGroupSelected(group)) {
        const category = t('checkout.' + seatKind(row, seat))
        const price = formatPrice(
          calculateTotalCents(group, undefined, props.rows, pricing.value),
        )

        result.push({ ids: group, label: `${group.join(' + ')} (${category}) — ${price}` })
      }
    }
  }

  return result
})

function toggleGroup(seatIds: string[]) {
  if (isGroupOccupied(seatIds)) {
    return
  }

  if (isGroupSelected(seatIds)) {
    selectedSeats.value = selectedSeats.value.filter(
      (id) => !seatIds.includes(id),
    )
  } else {
    for (const id of seatIds) {
      if (!selectedSeats.value.includes(id)) {
        selectedSeats.value.push(id)
      }
    }
  }
}

function seatLabel(row: HallRow, seat: number) {
  if (row.category === 'double') {
    return `${seat * 2 - 1}–${seat * 2}`
  }

  return String(seat)
}

function seatDescription(row: HallRow, seat: number) {
  const group = getSeatGroup(row, seat)
  const price = formatPrice(calculateTotalCents(group, undefined, props.rows, pricing.value))
  const category = t('checkout.' + seatKind(row, seat))

  let status = 'available'

  if (isGroupOccupied(group)) {
    status = 'occupied'
  } else if (isGroupSelected(group)) {
    status = 'selected'
  }

  const placeLabel = row.category === 'double' ? t('checkout.pair') : t('checkout.single')

  const neighbour = besideWheelchair(row, seat) ? ', ' + t('checkout.besideWheelchair') : ''
  return `${t('checkout.row')} ${row.id}, ${placeLabel} ${seatLabel(row, seat)}, ${category}${neighbour}, ${price}, ${t('checkout.' + status)}`
}

function clearSelection() {
  selectedSeats.value = []
}
</script>

<template>
  <section class="seat-picker" :aria-label="t('checkout.selection')">
    <header class="hall-heading">
      <h2>{{ hallName }}</h2>
      <div class="seat-legend" :aria-label="t('checkout.status')">
        <span class="legend-item">
          <span class="legend-dot legend-dot--selected" aria-hidden="true">✓</span>
          {{ t('checkout.selected') }}
        </span>

        <span class="legend-item">
          <span class="legend-dot legend-dot--occupied" aria-hidden="true">×</span>
          {{ t('checkout.occupied') }}
        </span>
      </div>
    </header>
    <button class="seat-details" type="button" :aria-expanded="showDetails" @click="showDetails = !showDetails">
      {{ t('checkout.seatDetails') }} {{ showDetails ? '−' : '+' }}
    </button>
    <section class="seat-categories" :aria-label="t('checkout.types')">
      <article v-for="category in availableSeatCategories" :key="category.id" class="category-card">
        <span class="legend-dot" :class="`legend-dot--${category.id}`" aria-hidden="true">{{ category.id === 'accessible' ? '♿︎' : category.id === 'superVip' ? '◆' : '' }}</span>
        <h3>{{ category.title }}</h3>
        <strong>{{ formatPrice(category.priceCents) }}</strong>
      </article>
    </section>
    <dl v-if="showDetails" class="seat-descriptions">
      <div v-for="category in availableSeatCategories" :key="category.id">
        <dt>{{ category.title }} · {{ formatPrice(category.priceCents) }} {{ category.priceNote }}</dt>
        <dd>{{ category.description }}
          <span v-if="category.id === 'accessible' && nearbySeats.length">
            {{ t('checkout.nearbySeats', { seats: nearbySeats.join(', ') }) }}
          </span>
        </dd>
      </div>
    </dl>
    <p class="hall-hint">{{ t('checkout.hint') }}</p>

    <div class="hall-scroll" tabindex="0" role="region" :aria-label="t('checkout.map')">
      <div class="hall" :style="{ '--columns': widestRow }">
        <div class="seats-grid">
          <div v-for="row in rows" :key="row.id" class="seat-row" role="group"
            :aria-label="`${t('checkout.row')} ${row.id}`">
            <span class="row-label" aria-hidden="true">
              {{ row.id }}
            </span>

            <div class="row-seats">
              <button v-for="seat in getGroupCount(row)" :key="seat" type="button" class="seat" :class="[
                `seat--${seatKind(row, seat)}`,
                {
                  'seat--selected': isGroupSelected(getSeatGroup(row, seat)),
                  'seat--nearby': besideWheelchair(row, seat),
                  'seat--occupied': isGroupOccupied(getSeatGroup(row, seat)),
                },
              ]" :disabled="checkingAvailability ||
                isGroupOccupied(getSeatGroup(row, seat))
                " :aria-label="seatDescription(row, seat)" :aria-pressed="isGroupSelected(getSeatGroup(row, seat))"
                :title="seatDescription(row, seat)" @click="toggleGroup(getSeatGroup(row, seat))">
                <span class="seat-back" aria-hidden="true">
                  <span class="seat-number">
                    {{ seatLabel(row, seat) }}
                  </span>

                  <span class="seat-status">
                    <template v-if="isGroupOccupied(getSeatGroup(row, seat))">
                      ×
                    </template>

                    <template v-else-if="isGroupSelected(getSeatGroup(row, seat))">
                      ✓
                    </template>

                    <template v-else-if="seatKind(row, seat) === 'accessible'">♿︎</template>
                    <template v-else-if="seatKind(row, seat) === 'superVip'">◆</template>
                    <template v-else-if="besideWheelchair(row, seat)">{{ row.specialSeats?.[seat - 1] === 'accessible' ? '←' : '→' }}</template>
                    <template v-else-if="seatKind(row, seat) === 'vip'"> ★ </template>
                  </span>
                </span>

                <span class="seat-cushion" aria-hidden="true"></span>
              </button>
            </div>

            <span class="row-label" aria-hidden="true">
              {{ row.id }}
            </span>
          </div>
        </div>

        <div class="screen" :aria-label="t('checkout.screen')">
          <div class="screen-curve" aria-hidden="true"></div>
          <span class="screen-label">{{ t('checkout.screen') }}</span>
        </div>
      </div>
    </div>

    <section class="selection-summary" :aria-label="t('checkout.chosen')" aria-live="polite">
      <div class="summary-heading">
        <h2>{{ t('checkout.yourChoice') }}</h2>
        <span>{{ t('checkout.quantity') }}: {{ selectedSeats.length }}</span>
        <strong>{{ t('checkout.total') }}: {{ formatPrice(totalCents) }}</strong>
      </div>

      <ul v-if="selectedGroups.length">
        <li v-for="group in selectedGroups" :key="group.ids.join('+')">
          <span>{{ group.label }}</span>
          <button type="button" class="remove-seat" :disabled="checkingAvailability"
            :aria-label="t('checkout.removeSeat', { seats: group.ids.join(' + ') })"
            @click="toggleGroup(group.ids)">
            <span aria-hidden="true">×</span>
          </button>
        </li>
      </ul>

      <p v-else>{{ t('checkout.none') }}</p>
    </section>

    <div class="selection-actions">
      <button type="button" class="clear-button" :disabled="checkingAvailability || selectedSeats.length === 0"
        @click="clearSelection">
        {{ t('checkout.clear') }}
      </button>

      <button type="button" class="checkout-button" :disabled="checkingAvailability || selectedSeats.length === 0"
        :aria-busy="checkingAvailability" @click="emit('checkout', [...selectedSeats])">
        {{
          checkingAvailability
            ? i18n.global.t('seatAvailability.checking')
            : i18n.global.t('cancel.next')
        }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.seat-picker {
  padding: 28px;
  background: #17161c;
  border: 1px solid #34303e;
  border-radius: 20px;
  box-shadow: 0 20px 70px #0003;
}

.hall-heading, .summary-heading {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 18px;
}

.summary-heading span {
  color: #c4bdcf;
  font-size: 14px;
}

.summary-heading strong { margin-left: auto; }

.hall-heading h2 {
  margin: 0 auto 0 0;
  font-size: 22px;
}

.hall-hint {
  margin: 14px 0 10px;
  color: #aaa6b4;
  font-size: 13px;
  line-height: 1.6;
}

.hall-scroll {
  background:
    radial-gradient(ellipse at 50% 100%, #b6a0ff10, transparent 70%), #111015;
  border: 1px solid #ffffff08;
  border-radius: 16px;
}

.selection-summary {
  padding: 18px;
  margin: 18px 0 14px;
  border: 1px solid #4b3d62;
  border-radius: 14px;
  background: #c4b5fd09;
}

.selection-summary h2 {
  margin: 0;
  font-size: 18px;
}

.selection-summary p, .selection-summary ul { margin: 12px 0 0; }
.selection-summary p {
  color: #beb8cb;
  font-size: 14px;
}

.selection-summary strong {
  color: #e0d2ff;
  font-size: 22px;
}

.selection-summary ul {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 0;
  list-style: none;
}

.selection-summary li {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-left: 12px;
  color: #e5dcff;
  background: #b6a0ff15;
  border: 1px solid #b6a0ff40;
  border-radius: 9px;
  font-size: 12px;
  line-height: 1.6;
}

.remove-seat {
  display: grid;
  place-items: center;
  flex: none;
  width: 40px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #c4b5fd;
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
}

.selection-summary li:hover .remove-seat:not(:disabled),
.remove-seat:focus-visible {
  color: #fff;
  background: #c4b5fd24;
}

.remove-seat:focus-visible { outline: 2px solid #c4b5fd; }
.remove-seat:disabled { opacity: .45; cursor: wait; }

.selection-actions button {
  min-height: 48px;
  padding: 14px 24px;
  border-radius: 12px;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  transition:
    background 150ms,
    transform 150ms;
}

.clear-button {
  border: 1px solid #57505f;
  background: transparent;
  color: #dbd5e5;
}

.clear-button:hover:not(:disabled) {
  background: #ffffff0a;
}

.checkout-button {
  flex: 1;
  border: 1px solid #c4b5fd;
  background: #c4b5fd;
  color: #20152f;
  box-shadow: 0 5px 22px #b6a0ff20;
}

.checkout-button:hover:not(:disabled) {
  background: #d8cdff;
  transform: translateY(-1px);
}

.selection-actions button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
  box-shadow: none;
}

.selection-actions button:focus-visible {
  outline: 3px solid #dfd4ff;
  outline-offset: 4px;
}



.hall-scroll {
  min-width: 0;
  max-width: 100%;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  padding: 20px 8px;
}

.hall-scroll:focus-visible {
  outline: 2px solid #c4b5fd;
  outline-offset: 3px;
}

.hall {
  width: max-content;
  margin-inline: auto;
}

/* Screen */
.screen {
  margin: 20px 32px 0;
  text-align: center;
}

.screen-curve {
  height: 30px;
  border-bottom: 3px solid #c9b9ff;
  filter: drop-shadow(0 3px 6px #b6a0ff90);
  border-radius: 0 0 50% 50%;
}

.screen-label {
  display: block;
  margin-top: 12px;
  color: #a69bb8;
  font-size: 12px;
  letter-spacing: 4px;
}

/* Rows */
.seats-grid {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.seat-row {
  display: grid;
  grid-template-columns: 24px auto 24px;
  align-items: center;
  column-gap: 16px;
}

.row-label {
  color: #a69bb8;
  font-size: 13px;
  font-weight: 700;
  text-align: center;
  user-select: none;
}

.row-seats {
  display: flex;
  justify-content: center;
  gap: 10px;
}

.seat--nearby:not(.seat--occupied, .seat--selected) .seat-back {
  border-color: #77c8f2;
}
.seat--nearby .seat-status { font-size: 15px; }

/* Chairs */
.seat {
  --chair-fill: #c8c0de;
  --chair-edge: #847997;
  --chair-text: #0f172a;

  position: relative;
  display: block;
  flex: 0 0 48px;
  width: 48px;
  height: 56px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--chair-text);
  cursor: pointer;
  appearance: none;
  transition: transform 150ms ease, filter 150ms ease;
}

.seat::before,
.seat::after {
  content: '';
  position: absolute;
  z-index: 2;
  top: 22px;
  width: 7px;
  height: 27px;
  border: 2px solid var(--chair-edge);
  border-radius: 5px;
  background: var(--chair-fill);
  box-sizing: border-box;
}

.seat::before {
  left: 0;
}

.seat::after {
  right: 0;
}

.seat-back {
  position: absolute;
  inset: 2px 5px auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 38px;
  border: 2px solid var(--chair-edge);
  border-radius: 10px 10px 5px 5px;
  background: var(--chair-fill);
  box-sizing: border-box;
}

.seat-cushion {
  position: absolute;
  z-index: 1;
  right: 5px;
  bottom: 3px;
  left: 5px;
  height: 15px;
  border: 2px solid var(--chair-edge);
  border-radius: 4px 4px 7px 7px;
  background: var(--chair-fill);
  box-shadow: 0 3px 0 var(--chair-edge);
  box-sizing: border-box;
}

.seat-number {
  font-size: 12px;
  font-weight: 700;
  line-height: 1.1;
}

.seat-status {
  min-height: 12px;
  font-size: 11px;
  line-height: 12px;
}

.seat--double {
  --chair-fill: #c1abff;
  --chair-edge: #8563c9;
  --chair-text: #4c1d95;

  flex-basis: 106px;
  width: 106px;
}

.seat--double .seat-cushion::after {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  border-left: 2px solid var(--chair-edge);
}

.seat--vip {
  --chair-fill: #ffdb92;
  --chair-edge: #b8873c;
  --chair-text: #713f12;
}

.seat--superVip {
  --chair-fill: #f6b6da;
  --chair-edge: #c562a0;
  --chair-text: #521533;
}
.seat--accessible {
  --chair-fill: #a6e2ff;
  --chair-edge: #469fc7;
  --chair-text: #103955;
}
.seat--accessible::before, .seat--accessible::after, .seat--accessible .seat-cushion { display: none; }
.seat--accessible .seat-back { inset: 3px; height: auto; border-radius: 9px; gap: 2px; }
.seat--accessible .seat-status { font-size: 15px; line-height: 1; }
.seat-details {
  padding: 10px 0;
  background: none;
  border: none;
  font: inherit;
  color: #d3c4ff;
  cursor: pointer;
}
.seat--selected {
  --chair-fill: #8ce9c7;
  --chair-edge: #3ca98a;
  --chair-text: #000000;
}

.seat--occupied {
  --chair-fill: #302e39;
  --chair-edge: #494553;
  --chair-text: #a29cae;

  cursor: not-allowed;
}

.seat:not(:disabled):hover {
  transform: translateY(-3px);
  filter: brightness(1.14);
}

.seat:focus-visible {
  outline: 3px solid #d8caff;
  outline-offset: 4px;
}

/* Category descriptions */
.seat-categories {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 22px;
  padding: 14px 0;
  border-block: 1px solid #ffffff14;
}
.category-card {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
}
.category-card h3 {
  font-size: inherit;
  font-weight: 500;
  margin: 0;
}
.category-card strong { white-space: nowrap; color: #d3c4ff; }
.seat-descriptions { margin: 14px 0; font-size: 13px; line-height: 1.5; }
.seat-descriptions div + div { margin-top: 10px; }
.seat-descriptions dt { font-weight: 600; }
.seat-descriptions dd { margin: 2px 0 0; color: #c0bacd; }

/* Seat status */
.seat-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 20px;
  color: #d3cede;
  font-size: 14px;
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.legend-dot {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border: 1px solid;
  border-radius: 4px;
  font-size: 12px;
  box-sizing: border-box;
}

.legend-dot--standard {
  border-color: #847997;
  background: #c8c0de;
}

.legend-dot--double {
  border-color: #8563c9;
  background: #c1abff;
}

.legend-dot--vip {
  border-color: #b8873c;
  background: #ffdb92;
}
.legend-dot--superVip { background: #f6b6da; color: #521533; border-color: #c562a0; }
.legend-dot--accessible { background: #a6e2ff; color: #103955; border-color: #469fc7; }

.legend-dot--selected {
  border-color: #3ca98a;
  background: #8ce9c7;
  color: #10251e;
}

.legend-dot--occupied {
  border-color: #494553;
  background: #302e39;
  color: #a29cae;
}

.selection-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

@media (prefers-reduced-motion: reduce) {
  .selection-actions button {
    transition: none;
  }

  .checkout-button:hover:not(:disabled) {
    transform: none;
  }

  .seat {
    transition: none;
  }

  .seat:not(:disabled):hover {
    transform: none;
  }
}

@media (max-width: 600px) {
  .seat-picker {
    min-width: 0;
    padding: 18px 12px;
    border-radius: 16px;
  }

  .hall-heading h2 {
    font-size: 20px;
    overflow-wrap: anywhere;
  }

  .hall-scroll {
    padding: 16px 4px;
  }

  .hall {
    width: 100%;
    min-width: calc(var(--columns) * 36px + 36px);
  }


  .seat-row {
    grid-template-columns: 16px minmax(0, 1fr) 16px;
    column-gap: 4px;
  }

  .row-label {
    font-size: 11px;
  }

  .row-seats {
    min-width: 0;
    justify-content: center;
    gap: 4px;
  }

  .seat {
    flex: 1 1 0;
    width: auto;
    min-width: 0;
    max-width: 48px;
  }

  .seat--double {
    flex: 2 1 0;
    width: auto;
    max-width: 106px;
  }

  .seat::before,
  .seat::after {
    width: 4px;
    border-width: 1px;
  }

  .seat-back {
    right: 3px;
    left: 3px;
    border-width: 1px;
  }

  .seat-cushion {
    right: 3px;
    left: 3px;
    border-width: 1px;
  }

  .seat-number {
    font-size: 10px;
  }

  .screen {
    margin: 28px 20px 0;
  }

  .screen-label {
    font-size: 11px;
    letter-spacing: 3px;
  }

  .seat-categories {
    display: grid;
    gap: 10px;
  }

  .category-card strong { margin-left: auto; }

  .selection-summary {
    padding: 16px;
  }

  .selection-summary li {
    max-width: 100%;
    overflow-wrap: anywhere;
  }

  .selection-actions {
    flex-direction: column-reverse;
    align-items: stretch;
  }

  .selection-actions button {
    width: 100%;
    min-height: 48px;
    padding: 12px;
  }
}
</style>
