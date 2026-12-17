<script setup lang="ts">
import { i18n } from '../i18n'
defineProps<{ step: 1 | 2 | 3 }>()
const labels = ['choose', 'payment', 'tickets']
</script>

<template>
  <nav :aria-label="i18n.global.t('checkout.progress')" class="progress">
    <ol>
      <li v-for="(label, i) of labels" :key="label" :aria-current="i + 1 === step ? 'step' : undefined"
        :class="{ complete: i + 1 < step }">
        <b aria-hidden="true">{{ i + 1 < step ? '✓' : i + 1 }}</b>
        {{ i18n.global.t('checkout.' + label) }}
      </li>
    </ol>
    <slot />
  </nav>
</template>

<style scoped>
.progress, ol, li { display: flex; align-items: center; }
.progress { justify-content: space-between; flex-wrap: wrap; gap: 16px; padding: 22px 0; }
ol { list-style: none; padding: 0; margin: 0; }
li { gap: 9px; color: #aca6bc; font-size: 13px; }
li + li::before { content: ''; width: clamp(18px, 4vw, 58px); height: 1px; background: #4a415c; margin: 0 8px 0 16px; }
b { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; border: 1px solid #554965; font-size: 12px; }
.complete { color: #c5b2ff; }
.complete b { background: #30273e; }
[aria-current] { color: white; font-weight: 600; }
[aria-current] b { background: #c4b5fd; color: #20152f; border-color: transparent; }
@media (max-width: 650px) {
  ol { width: 100%; display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); align-items: start; }
  li { flex-direction: column; font-size: 12px; text-align: center; overflow-wrap: anywhere; }
  li + li::before { display: none; }
  .progress { padding: 14px 0 18px; }
}
@media print { .progress { display: none; } }
</style>
