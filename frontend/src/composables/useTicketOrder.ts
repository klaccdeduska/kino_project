import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  ApiError,
  getMyTicketOrder,
  type UserTicketOrder,
} from '../api'
import { currentUser } from '../stores/auth'

export function useTicketOrder() {
  const route = useRoute()
  const order = ref<UserTicketOrder | null>(null)
  const loading = ref(true)
  const error = ref('')
  const needsLogin = ref(false)
  const reloadKey = ref(0)

  function reload() {
    reloadKey.value++
  }

  // Recheck admission and cancellation when returning from another tab or app.
  async function refreshVisibleOrder() {
    const previous = order.value
    if (document.hidden || !previous || previous.cancelledAt) return
    try {
      const fresh = await getMyTicketOrder(String(previous.sessionId), previous.id)
      if (previous === order.value && JSON.stringify(previous) !== JSON.stringify(fresh)) {
        order.value = fresh
      }
    } catch (e) {
      if (previous === order.value && e instanceof ApiError && [401, 404].includes(e.status)) reload()
    }
  }
  onMounted(() => document.addEventListener('visibilitychange', refreshVisibleOrder))
  onUnmounted(() => document.removeEventListener('visibilitychange', refreshVisibleOrder))

  watch(
    [
      () => route.params.orderId,
      () => route.query.sessionId,
      () => currentUser.value?.id,
      reloadKey,
    ],
    async (_value, _previous, onCleanup) => {
      let stale = false

      onCleanup(() => {
        stale = true
      })

      order.value = null
      loading.value = true
      error.value = ''
      needsLogin.value = false

      const orderId = route.params.orderId
      const sessionId = route.query.sessionId

      if (
        typeof orderId !== 'string' ||
        typeof sessionId !== 'string' ||
        !/^[1-9]\d*$/.test(sessionId)
      ) {
        error.value = 'checkout.open'
        loading.value = false
        return
      }

      try {
        const result = await getMyTicketOrder(sessionId, orderId)
        if (!stale) order.value = result
      } catch (requestError) {
        if (stale) return

        if (
          requestError instanceof ApiError &&
          requestError.status === 401
        ) {
          needsLogin.value = true
        } else if (
          requestError instanceof ApiError &&
          requestError.status === 404
        ) {
          error.value = 'checkout.missingBooking'
        } else {
          error.value = 'checkout.loadOrder'
        }
      } finally {
        if (!stale) loading.value = false
      }
    },
    { immediate: true },
  )

  return { order, loading, error, needsLogin, reload }
}
