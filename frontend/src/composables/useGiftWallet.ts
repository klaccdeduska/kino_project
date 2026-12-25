import { computed, ref, watch } from 'vue'
import { getGiftCards, type GiftCard } from '../api'
import { currentUser } from '../stores/auth'

export function useGiftWallet() {
  const cards = ref<GiftCard[]>([])
  const failed = ref(false)
  const loading = ref(false)
  const available = computed(() =>
    cards.value.filter(
      (card) => !card.expired && !card.pending && card.balanceCents > 0,
    ),
  )
  const balance = computed(() =>
    available.value.reduce((sum, card) => sum + card.balanceCents, 0),
  )
  let version = 0
  async function reload() {
    const request = ++version
    failed.value = false
    loading.value = !!currentUser.value
    if (!currentUser.value) return
    try {
      const result = await getGiftCards()
      if (request === version) cards.value = result
    } catch {
      if (request === version) {
        failed.value = true
        cards.value = []
      }
    } finally {
      if (request === version) loading.value = false
    }
  }
  watch(
    () => currentUser.value?.id,
    () => {
      cards.value = []
      void reload()
    },
    { immediate: true },
  )
  return { cards, available, balance, failed, loading, reload }
}
