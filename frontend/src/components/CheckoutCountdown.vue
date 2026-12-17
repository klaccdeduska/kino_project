<script setup lang="ts">
import { i18n } from '../i18n'
const t = i18n.global.t
defineProps<{
  time: string
  urgent: boolean
}>()
</script>

<template>
  <div class="countdown" :class="{ urgent }" role="timer">
    <span>{{ t('checkout.timer') }}</span>
    <strong>{{ time }}</strong>
  </div>
</template>

<style scoped>
.countdown {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 10px;
  border: 1px solid #514668;
  border-radius: 8px;
  background: #201b2b;
  color: #d7cbff;
  font-size: 12px;
  font-weight: 700;
  box-shadow: 0 4px 16px #0006;
}

.countdown strong {
  font-size: 20px;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.countdown.urgent {
  border-color: #a16a66;
}

.countdown.urgent strong {
  color: #ffa6a6;
}

@media (max-width: 650px) {
  .countdown {
    position: static;
    justify-content: space-between;
    width: 100%;
    min-height: 48px;

    padding: 12px 14px;
    font-size: 14px;
    box-shadow: none;
  }

  .countdown span {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .countdown strong {
    flex-shrink: 0;
    font-size: 22px;
    white-space: nowrap;
  }
}
</style>
