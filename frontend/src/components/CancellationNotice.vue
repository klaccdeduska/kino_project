<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { cancellationDeadline } from '../utils/session'
import { i18n } from '../i18n'

const props = defineProps<{ date: string; time: string; showNotice?: boolean }>()
const limit = computed(() => cancellationDeadline(props.date, props.time))
const open = ref(false)
let timer: number | undefined
function refresh() {
  window.clearTimeout(timer)
  const remaining = limit.value.deadline - Date.now()
  open.value = remaining >= 0
  if (open.value) timer = window.setTimeout(refresh, Math.min(remaining + 1, 60000))
}
watch(limit, refresh, { immediate: true })
onUnmounted(() => window.clearTimeout(timer))
</script>

<template>
  <div v-if="showNotice" class="deadline" :class="{ closed: !open }" role="status">
    {{ i18n.global.t(open ? 'cancel.until' : 'cancel.closed', { time: limit.label }) }}
  </div>
  <slot v-if="open" :deadline="limit.label" />
</template>

<style scoped>
.deadline {
  margin: 12px 0;
  padding: 12px 16px;
  border-left: 3px solid #bb99ff;
  background: #281e39;
  color: #eee3ff;
  border-radius: 6px;
  font-size: 14px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.closed { border-color: #ffbf78; background: #35251d; color: #ffe0bb; }
</style>
