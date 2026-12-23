<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CinemaLocation, HallRow } from '../api'
import { describeCinemaHall, formatCinemaHall } from '../utils/session'

type Kind = HallRow['category']
const props = defineProps<{
  halls: CinemaLocation['halls']
  selectedId?: number
}>()
defineEmits<{ schedule: [hallId: number] }>()
const { t } = useI18n()
const current = ref(props.selectedId)
const highlight = ref<Kind>()
const hall = computed(
  () => props.halls.find((h) => h.id === current.value) ?? props.halls[0],
)
watch(
  () => props.selectedId,
  (id) => {
    if (id) current.value = id
  },
)
watch(hall, () => {
  highlight.value = undefined
})

const colors = {
  standard: '#c8c0de',
  double: '#c1abff',
  vip: '#ffdb92',
  superVip: '#f6b6da',
  accessible: '#a6e2ff',
}
const plan = computed(() => {
  const rows = hall.value?.seatLayout ?? []
  const counts = new Map<Kind, number>()
  const width = Math.max(8, ...rows.map((row) => row.seatCount)) * 36 + 56
  const lines = rows.map((row) => {
    const seats = []
    for (let i = 1; i <= row.seatCount; i++) {
      const kind = row.specialSeats?.[i] ?? row.category
      const pair = kind === 'double' && i < row.seatCount
      seats.push({
        kind,
        x: (width - row.seatCount * 36) / 2 + (i - 1) * 36 + 3,
        width: pair ? 66 : 30,
        number: pair ? i + '–' + (i + 1) : String(i),
      })
      counts.set(kind, (counts.get(kind) ?? 0) + 1)
      if (pair) i++
    }
    return { id: row.id, seats }
  })
  const legend = (Object.keys(colors) as Kind[]).filter((kind) =>
    counts.has(kind),
  )
  return { lines, width, height: rows.length * 38 + 12, counts, legend }
})
</script>

<template>
  <section v-if="hall" class="preview-panel" aria-labelledby="plans-heading">
    <h2 id="plans-heading">{{ t('cinemaDirectory.plans') }}</h2>
    <div class="switcher" role="group" :aria-label="t('cinemaDirectory.halls')">
      <button
        v-for="item in halls"
        :key="item.id"
        type="button"
        :aria-pressed="item.id === hall.id"
        @click="current = item.id"
      >
        {{ formatCinemaHall(item.name) }}
      </button>
    </div>
    <div class="layout">
      <div class="drawing">
        <svg
          class="plan"
          :viewBox="'0 0 ' + plan.width + ' ' + plan.height"
          role="img"
          :aria-label="
            formatCinemaHall(hall.name) + ' · ' + t('cinemaDirectory.plans')
          "
        >
          <g
            v-for="(row, index) in plan.lines"
            :key="row.id"
            :transform="'translate(0 ' + (index * 38 + 9) + ')'"
          >
            <text
              v-for="x in [12, plan.width - 12]"
              :key="x"
              :x="x"
              y="19"
              fill="#c2b9d1"
            >
              {{ row.id }}
            </text>
            <g
              v-for="seat in row.seats"
              :key="seat.x"
              :data-kind="seat.kind"
              :class="{ dim: highlight && highlight !== seat.kind }"
              :transform="'translate(' + seat.x + ' 0)'"
              :color="colors[seat.kind]"
            >
              <title>
                {{ row.id }} · {{ seat.number }} ·
                {{ t('checkout.' + seat.kind) }}
              </title>
              <rect
                x="1"
                y="1"
                :width="seat.width - 2"
                height="28"
                rx="7"
                fill="currentColor"
              />
              <g v-if="seat.kind !== 'accessible'">
                <rect
                  x="0"
                  y="16"
                  :width="seat.width"
                  height="14"
                  rx="4"
                  fill="currentColor"
                />
                <path
                  :d="'M4 13 V23 H' + (seat.width - 4) + 'V13'"
                  stroke="#211635"
                  stroke-opacity=".38"
                  stroke-width="1.5"
                  fill="none"
                />
                <path
                  v-if="seat.kind === 'double'"
                  d="M33 23V30"
                  stroke="#211635"
                  stroke-opacity=".45"
                />
              </g>
              <text
                :x="seat.width / 2"
                :y="seat.kind === 'accessible' ? 19 : 16"
                fill="#261b35"
              >
                {{ seat.kind === 'accessible' ? '♿︎' : seat.number }}
              </text>
            </g>
          </g>
        </svg>
        <div class="screen">{{ t('checkout.screen') }}</div>
      </div>
      <div class="info">
        <div class="heading" aria-live="polite">
          <h3>{{ formatCinemaHall(hall.name) }}</h3>
          <span>{{ hall.supports3d ? '2D · 3D' : '2D' }}</span>
        </div>
        <div class="stats">
          {{ t('cinemaDirectory.totalSeats') }}: {{ hall.seats }} ·
          {{ t('cinemaDirectory.rows') }}: {{ plan.lines.length }}
        </div>
        <p v-if="describeCinemaHall(hall.name)">
          {{ describeCinemaHall(hall.name) }}
        </p>
        <div class="legend" role="group" :aria-label="t('checkout.types')">
          <button
            v-for="kind in plan.legend"
            :key="kind"
            type="button"
            :aria-pressed="highlight === kind"
            @click="highlight = highlight === kind ? undefined : kind"
          >
            <i :style="{ background: colors[kind] }"></i>
            {{
              kind === 'double'
                ? t('cinemaDirectory.sofas')
                : t('checkout.' + kind)
            }}
            <b>{{ plan.counts.get(kind) }}</b>
          </button>
        </div>
        <p>{{ t('cinemaDirectory.previewHint') }}</p>
        <button type="button" class="times" @click="$emit('schedule', hall.id)">
          {{ t('cinemaDirectory.hallTimes') }} <span aria-hidden="true">↓</span>
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.preview-panel {
  color: #f7f4ff;
}
h2,
h3,
p {
  margin: 0;
}
h2 {
  font-size: clamp(24px, 3vw, 32px);
  letter-spacing: -0.025em;
}
button {
  cursor: pointer;
  color: inherit;
  font: inherit;
  border: 1px solid transparent;
  background: none;
}
button:focus-visible {
  outline: 3px solid #e6d9ff;
  outline-offset: 2px;
}
.switcher {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 16px 0;
}
.switcher button {
  font-size: 14px;
  padding: 9px 16px;
  border-radius: 22px;
  background: #211d29;
  border-color: #41394e;
  min-height: 42px;
}
.switcher button[aria-pressed='true'] {
  background: #c4b5fd;
  color: #241735;
}
.switcher button:hover,
.legend button:hover {
  border-color: #b39ae4;
}
.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(305px, 34%);
  background: #1a1721;
  border: 1px solid #3d3549;
  border-radius: 21px;
  overflow: hidden;
}
.drawing {
  display: grid;
  justify-items: center;
  align-content: center;
  background: radial-gradient(
    ellipse at 50% 100%,
    #382856 0%,
    #16131f 46%,
    #100e15 90%
  );
  padding: clamp(12px, 3vw, 38px);
}
.plan {
  width: 100%;
  max-height: 325px;
  display: block;
}
.plan text {
  text-anchor: middle;
  font:
    600 12px system-ui,
    sans-serif;
}
.dim {
  opacity: 0.2;
}
.screen {
  width: 82%;
  max-width: 500px;
  letter-spacing: 0.3em;
  font-size: 11px;
  text-transform: uppercase;
  text-align: center;
  color: #d3c7f1;
}
.screen::before {
  content: '';
  display: block;
  height: 24px;
  border-radius: 50%;
  border-bottom: 3px solid #ded5ff;
  filter: drop-shadow(0 3px 6px #b59aff);
  margin: 0 0 12px;
}
.info {
  padding: clamp(16px, 2vw, 28px);
}
.heading,
.legend button,
.times {
  display: flex;
  align-items: center;
  gap: 10px;
}
h3 {
  font-size: 23px;
}
.heading span {
  font-size: 12px;
  font-weight: 700;
  color: #d8c6ff;
  background: #392d4b;
  border-radius: 7px;
  padding: 5px 8px;
}
.stats {
  margin-top: 6px;
  color: #e2d6ff;
  font-size: 14px;
}
p {
  font-size: 13px;
  line-height: 1.5;
  color: #c5bbd2;
  margin-top: 10px;
}
.legend {
  margin-top: 14px;
  border-block: 1px solid #ffffff17;
  padding-block: 6px;
}
.legend button {
  width: 100%;
  text-align: left;
  min-height: 36px;
  border-radius: 8px;
  font-size: 14px;
}
.legend button[aria-pressed='true'] {
  background: #443658;
}
.legend i {
  width: 12px;
  height: 12px;
  border-radius: 4px;
  flex-shrink: 0;
}
.legend b {
  margin-left: auto;
  font-variant-numeric: tabular-nums;
}
.times {
  justify-content: center;
  width: 100%;
  min-height: 44px;
  margin-top: 16px;
  background: #c4b5fd;
  border-radius: 12px;
  color: #211530;
  font-size: 14px;
  font-weight: 700;
}
.times:hover {
  background: #d8cdff;
}
@media (max-width: 760px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
  }
  .drawing {
    padding: 18px 5px;
  }
  .switcher button {
    padding: 8px 12px;
  }
  .legend button {
    min-height: 44px;
  }
}
</style>
