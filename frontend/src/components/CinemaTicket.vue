<script setup lang="ts">
defineProps<{ amount: number }>()
</script>

<template>
  <svg class="ticket-art" viewBox="0 0 360 184" aria-hidden="true" fill="currentColor">
    <path fill="var(--accent)" d="M16 0H280a10 10 0 0 0 20 0h44q16 0 16 16v62a14 14 0 0 0 0 28v62q0 16-16 16h-44a10 10 0 0 0-20 0H16Q0 184 0 168v-62a14 14 0 0 0 0-28V16Q0 0 16 0"/>
    <path fill="#fff" opacity=".16" d="M16 0H234L99 184H16Q0 184 0 168v-62a14 14 0 0 0 0-28V16Q0 0 16 0"/>
    <path d="M290 14v156" stroke="currentColor" stroke-dasharray="3 4"/>
    <path d="M325 22v141" stroke="currentColor" stroke-width="31" stroke-dasharray="1 3 2 2 5 1 1 2 1 3 4 2"/>
    <text x="30" y="40" font-weight="800" font-size="18" letter-spacing="2">BUBLIKI</text>
    <text x="31" y="54" font-weight="800" font-size="9" letter-spacing="5">CINEMA</text>
    <text x="25" y="146" font-size="62" font-weight="800" letter-spacing="-4">{{ amount }} €</text>
    <g transform="translate(214 94) rotate(-12)">
      <g fill="none" stroke="currentColor" opacity=".42">
        <circle v-for="i in 6" :key="i" :r="44 + i * 4"/>
      </g>
      <g v-if="amount === 10">
        <path d="M-39-5h58v40h-58zM23 7l19-9v34l-19-9zM-22 39h26v5h-26z"/>
        <g v-for="x in [-23, 10]" :key="x" :transform="'translate(' + x + ' -23)'">
          <circle r="16"/>
          <g fill="var(--accent)">
            <circle r="2"/><circle v-for="n in 5" :key="n" cy="9" r="3.8" :transform="'rotate(' + n * 72 + ')'"/>
          </g>
        </g>
        <path d="M-31 6h13m-13 6h13" stroke="var(--accent)" stroke-width="3"/>
      </g>
      <g v-else-if="amount === 20">
        <path d="M-34-18a10 10 0 0 1 3-17q-2-12 12-10 7-14 19-4 14-7 21 5 11-2 12 10a10 10 0 0 1 0 16z" stroke="currentColor" stroke-width="3.5" fill="var(--accent)"/>
        <path d="M-25-30q2-9 10-5m16 9q0-9 9-7m-17-7q3-5 8-2" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path d="M-36-16h72v7h-72zM-33-6h66l-9 53h-48z"/>
        <path d="M-24-6h8l5 49h-6zM-4-6h8l-1 49h-6zM16-6h8l-7 49h-6z" fill="var(--accent)"/>
      </g>
      <g v-else transform="rotate(-17)">
        <circle r="37"/>
        <ellipse rx="60" ry="12" stroke="currentColor" stroke-width="4" fill="none"/>
        <path d="M-39 6Q0 18 39 6" fill="none" stroke="var(--accent)" stroke-width="4"/>
        <circle cx="-10" cy="-19" r="7" fill="var(--accent)"/>
        <circle cx="-23" cy="-9" r="3" fill="var(--accent)"/>
        <circle cx="23" cy="-44" r="5"/>
      </g>
      <path d="M43-58q0 14 11 14-11 0-11 14 0-14-11-14 11 0 11-14M-47 27q0 11 9 11-9 0-9 11 0-11-9-11 9 0 9-11"/>
    </g>
  </svg>
</template>

<style scoped>
.ticket-art {
  display: block;
  width: 100%;
  color: #1c142e;
  filter: drop-shadow(0 10px 12px #08061366);
}
</style>
