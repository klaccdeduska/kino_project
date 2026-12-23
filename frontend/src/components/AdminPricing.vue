<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { getAdminPricing, saveAdminPricing, type TicketPricing } from '../api'

const { t } = useI18n()
const discounts = ['child','student','senior','pregnancy','parent','disability','companion'] as const
const fields = ['standard', 'vip', 'superVip', ...discounts] as const
const prices = ref<Record<keyof TicketPricing, number | string> | null>(null)
const busy = ref(false)
const error = ref('')
const saved = ref(false)

async function load() {
  busy.value = true
  error.value = ''
  try {
    const pricing = await getAdminPricing()
    prices.value = Object.fromEntries(fields.map(field => [field, pricing[field] / 100])) as TicketPricing
  } catch {
    error.value = 'loadError'
  } finally {
    busy.value = false
  }
}

async function save() {
  if (!prices.value || busy.value) return
  const form = prices.value
  const pricing = Object.fromEntries(fields.map(field => [field, Math.round(Number(form[field]) * 100)])) as TicketPricing
  saved.value = false
  error.value = ''
  if (Math.max(...discounts.map(field => pricing[field])) > Math.min(pricing.standard, pricing.vip, pricing.superVip)) {
    error.value = 'discountError'
    return
  }
  busy.value = true
  try {
    await saveAdminPricing(pricing)
    saved.value = true
  } catch {
    error.value = 'saveError'
  } finally {
    busy.value = false
  }
}

onMounted(load)
</script>

<template>
  <section class="pricing" :aria-busy="busy">
    <h2>{{ t('admin.pricing.title') }}</h2>
    <p>{{ t('admin.pricing.description') }}</p>
    <form v-if="prices" @submit.prevent="save" @input="saved = false; error = ''">
      <fieldset :disabled="busy">
        <label v-for="field in fields" :key="field">
          {{ t(`admin.pricing.${field}`) }} (€)
          <input v-model="prices[field]" type="number" min="0" max="1000" step="0.01" required />
        </label>
      </fieldset>
      <button type="submit" :disabled="busy">{{ t('admin.pricing.save') }}</button>
    </form>
    <p v-if="error" role="alert">{{ t(`admin.pricing.${error}`) }}</p>
    <p v-if="saved" role="status">{{ t('admin.pricing.saved') }}</p>
    <button v-if="error === 'loadError'" type="button" @click="load">{{ t('admin.pricing.retry') }}</button>
  </section>
</template>

<style scoped>
.pricing { color: #eee9fb; }
.pricing p { color: #cdc4dd; }
fieldset { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 190px), 1fr)); gap: 16px; border: 0; padding: 0; margin: 24px 0; }
label { display: grid; gap: 8px; align-content: end; }
input { width: 100%; padding: 10px 12px; border: 1px solid #554c64; border-radius: 8px; background: #1d1825; color: inherit; }
button { padding: 10px 16px; border: 0; border-radius: 8px; background: #c4b5fd; color: #20152f; font: inherit; cursor: pointer; }
button:disabled { opacity: 0.6; cursor: default; }
[role='alert'] { color: #ffb4c3; }
</style>
