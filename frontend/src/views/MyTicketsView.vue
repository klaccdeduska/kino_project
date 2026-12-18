<script setup lang="ts">
import TicketMail from '../components/TicketMail.vue'
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { ApiError, getMyTickets, type UserTicketOrder } from '../api'
import { currentUser } from '../stores/auth'
import { formatSessionDate, formatCinemaHall, isUpcomingSession } from '../utils/session'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const orders = ref<UserTicketOrder[]>([])
const loading = ref(true)
const error = ref('')
const needsLogin = ref(false)
const reloadKey = ref(0)

watch(
  [() => currentUser.value?.id, reloadKey],
  async (_value, _previous, onCleanup) => {
    let stale = false
    onCleanup(() => {
      stale = true
    })

    orders.value = []
    loading.value = true
    error.value = ''
    needsLogin.value = false

    try {
      const result = await getMyTickets()
      if (!stale) orders.value = result
    } catch (requestError) {
      if (stale) return

      if (requestError instanceof ApiError && requestError.status === 401) {
        needsLogin.value = true
      } else {
        error.value = 'myTickets.loadError'
      }
    } finally {
      if (!stale) loading.value = false
    }
  },
  { immediate: true },
)

const upcoming = computed(() =>
  orders.value.filter((order) => isUpcomingSession(order.date, order.time)),
)

const past = computed(() =>
  orders.value.filter((order) => !isUpcomingSession(order.date, order.time)),
)
</script>

<template>
  <main class="my-tickets-page">
    <div class="shell">
      <div class="page-heading">
        <p class="eyebrow">{{ t('myTickets.account') }}</p>
        <h1>{{ t('myTickets.title') }}</h1>
        <p>{{ t('myTickets.description') }}</p>
      </div>

      <section v-if="loading" class="empty-state" role="status">
        <p>{{ t('myTickets.loading') }}</p>
      </section>

      <section v-else-if="needsLogin" class="empty-state">
        <h2>{{ t('myTickets.signInRequired') }}</h2>
        <RouterLink to="/login" class="primary-button">
          {{ t('myTickets.signIn') }}
        </RouterLink>
      </section>

      <section v-else-if="error" class="empty-state" role="alert">
        <p>{{ t(error) }}</p>
        <button type="button" class="primary-button" @click="reloadKey++">
          {{ t('myTickets.retry') }}
        </button>
      </section>

      <section v-else-if="orders.length === 0" class="empty-state">
        <span aria-hidden="true">🎟</span>
        <h2>{{ t('myTickets.emptyTitle') }}</h2>
        <p>{{ t('myTickets.emptyDescription') }}</p>
        <RouterLink to="/" class="primary-button"> {{ t('myTickets.browseMovies') }} </RouterLink>
      </section>

      <template v-else>
        <section class="ticket-section" aria-labelledby="upcoming-title">
          <div class="section-heading">
            <h2 id="upcoming-title">{{ t('myTickets.upcoming') }}</h2>
            <span>{{ t('myTickets.orderCount', { count: upcoming.length }) }}</span>
          </div>

          <p v-if="upcoming.length === 0" class="none">
            {{ t('myTickets.noUpcoming') }}
          </p>

          <div v-else class="orders-grid">
            <article v-for="order in upcoming" :key="`${order.sessionId}:${order.id}`" class="order-card">
              <div class="order-top">
                <span class="status">
                  {{ t(order.cancelledAt ? 'myTickets.cancelled' : 'myTickets.upcoming') }}
                </span>
              </div>

              <h3>{{ order.movieTitle }}</h3>
              <p>{{ formatSessionDate(order.date) }} · {{ order.time }}</p>
              <p>{{ formatCinemaHall(order.hallName) }} · {{ order.seats.join(', ') }}</p>

              <RouterLink class="ticket-link" :to="{
                name: 'tickets',
                params: { orderId: order.id },
                query: { sessionId: order.sessionId },
              }">
                {{ t(order.cancelledAt ? 'myTickets.viewBooking' : 'myTickets.viewTickets') }} → </RouterLink>
              <TicketMail :order="order" />
            </article>
          </div>
        </section>

        <section class="ticket-section" aria-labelledby="past-title">
          <div class="section-heading">
            <h2 id="past-title">{{ t('myTickets.past') }}</h2>
            <span>{{ t('myTickets.orderCount', { count: past.length }) }}</span>
          </div>

          <p v-if="past.length === 0" class="none">
            {{ t('myTickets.noPast') }}
          </p>

          <div v-else class="orders-grid">
            <article v-for="order in past" :key="`${order.sessionId}:${order.id}`" class="order-card past">
              <div class="order-top">
                <span class="status">
                  {{ t(order.cancelledAt ? 'myTickets.cancelled' : 'myTickets.pastStatus') }}
                </span>
              </div>

              <h3>{{ order.movieTitle }}</h3>
              <p>{{ formatSessionDate(order.date) }} · {{ order.time }}</p>
              <p>{{ formatCinemaHall(order.hallName) }} · {{ order.seats.join(', ') }}</p>

              <RouterLink class="ticket-link" :to="{
                name: 'tickets',
                params: { orderId: order.id },
                query: { sessionId: order.sessionId },
              }">
                {{ t(order.cancelledAt ? 'myTickets.viewBooking' : 'myTickets.viewTickets') }} → </RouterLink>
            </article>
          </div>
        </section>
      </template>
    </div>
  </main>
</template>

<style scoped>
.my-tickets-page {
  min-height: 100vh;
  padding: 28px 24px 40px;
  background:
    radial-gradient(ellipse at 80% 0%, #39275540, transparent 55%), #0d0d0f;
  color: #f2f2f3;
}

.shell {
  max-width: 1100px;
  margin: auto;
}

.page-heading {
  margin: 38px 0 30px;
}

.eyebrow {
  margin: 0 0 10px;
  color: #b6a0ff;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 2px;
}

h1 {
  margin: 0;
  font-size: clamp(32px, 5vw, 48px);
}

.page-heading>p:last-child {
  color: #aaa6b4;
}

.empty-state,
.order-card {
  border: 1px solid #3a3348;
  border-radius: 20px;
  background: #17161c;
}

.empty-state {
  padding: 56px 24px;
  text-align: center;
}

.empty-state>span {
  font-size: 38px;
}

.empty-state h2 {
  margin: 16px 0 8px;
}

.empty-state p {
  color: #aaa6b4;
}

.primary-button {
  display: inline-block;
  margin-top: 12px;
  padding: 12px 18px;
  border-radius: 10px;
  background: #c4b5fd;
  color: #20152f;
  text-decoration: none;
  font-weight: 700;
}

.ticket-section {
  margin-top: 34px;
}

.section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}

.section-heading h2 {
  margin: 0;
  font-size: 20px;
}

.section-heading span,
.none {
  color: #aaa6b4;
  font-size: 12px;
}

.orders-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.order-card {
  padding: 22px;
}

.order-card.past {
  opacity: 0.78;
}

.order-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.status {
  padding: 6px 10px;
  border: 1px solid #645078;
  border-radius: 999px;
  color: #d8c8ff;
  font-size: 11px;
}

.order-card h3 {
  margin: 18px 0 10px;
  font-size: 21px;
}

.order-card p {
  color: #bbb2c9;
  font-size: 13px;
  line-height: 1.7;
}

.ticket-link {
  display: inline-block;
  margin-top: 8px;
  color: #d1bfff;
  font-size: 13px;
  text-underline-offset: 4px;
}

@media (max-width: 700px) {
  .my-tickets-page {
    padding: 18px 14px 30px;
  }

  .orders-grid {
    grid-template-columns: 1fr;
  }
}
</style>
