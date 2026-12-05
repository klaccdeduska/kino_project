import { ref, watch } from 'vue'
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
        error.value = 'Open this booking from My tickets.'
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
          error.value = 'Booking not found.'
        } else {
          error.value = 'Could not load your tickets. Please try again.'
        }
      } finally {
        if (!stale) loading.value = false
      }
    },
    { immediate: true },
  )

  return { order, loading, error, needsLogin, reload }
}