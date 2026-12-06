<script setup lang="ts">
defineProps<{ label: string }>()
</script>

<template>
  <div class="table-scroll" tabindex="0" role="region" :aria-label="label">
    <table :aria-label="label">
      <slot />
    </table>
  </div>
</template>

<style scoped>
.table-scroll {
  overflow: auto;
  margin: 16px 0;
  border: 1px solid #44364f;
  border-radius: 10px;
}

table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

table :deep(th), table :deep(td) {
  padding: 10px 12px;
  border-bottom: 1px solid #44364f;
  vertical-align: top;
}

table :deep(thead th) {
  background: #261e31;
  white-space: nowrap;
}

table :deep(summary) {
  cursor: pointer;
  white-space: nowrap;
}

table :deep(details p) {
  min-width: 20ch;
  overflow-wrap: anywhere;
}
</style>
