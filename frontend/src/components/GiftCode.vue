<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ApiError, claimCard } from '../api'
const { t } = useI18n()
const emit = defineEmits<{ claimed: [id: number]; saving: [busy: boolean] }>()
const code = ref('')
const saving = ref(false)
const status = ref('')
async function claim() {
  if (!code.value.trim() || saving.value) return
  saving.value = true
  emit('saving', true)
  status.value = ''
  try {
    const card = await claimCard(code.value)
    code.value = ''
    status.value = 'gifts.received'
    emit('claimed', card.id)
  } catch (error) {
    status.value =
      error instanceof ApiError && [400, 409].includes(error.status)
        ? 'gifts.invalid'
        : 'gifts.error'
  } finally {
    saving.value = false
    emit('saving', false)
  }
}
</script>
<template>
  <form @submit.prevent="claim">
    <label
      >{{ t('gifts.receivedCode') }}
      <input
        v-model.trim="code"
        maxlength="48"
        autocomplete="off"
        spellcheck="false"
        placeholder="XXXX-XXXX-…"
        :disabled="saving"
        @input="status = ''"
      />
    </label>
    <button type="submit" :disabled="!code || saving">
      {{ t('gifts.claim') }}
    </button>
    <small v-if="status" role="status">{{ t(status) }}</small>
  </form>
</template>
<style scoped>
form {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 10px;
  margin-block: 14px;
}
label {
  display: grid;
  gap: 7px;
  flex: 1 1 190px;
  min-width: 0;
  font-size: 14px;
  color: #d5cbe4;
}
input,
button {
  border: 1px solid #625174;
  border-radius: 9px;
  padding: 11px 13px;
  font: inherit;
  color: inherit;
  background: #15111b;
  min-width: 0;
}
button {
  cursor: pointer;
  font-size: 14px;
  background: #392b4e;
  font-weight: bold;
}
button:disabled {
  opacity: 0.55;
  cursor: default;
}
small {
  flex-basis: 100%;
  color: #dfceff;
}
</style>
