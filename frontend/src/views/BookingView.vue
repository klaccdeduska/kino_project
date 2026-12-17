<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  ApiError,
  getMovie,
  getSession,
  requestCheckoutWindow,
  type BookingSession,
  type CheckoutWindow,
} from '../api'
import SeatPicker from '../components/SeatPicker.vue'
import CheckoutCountdown from '../components/CheckoutCountdown.vue'
import { bookingState, startCheckout } from '../booking/state'
import { i18n } from '../i18n'
import { useCheckoutTimer } from '../utils/checkoutTimer'
import {
  formatSessionDate,
  formatCinemaLocation,
  formatCinemaHall,
  describeCinemaHall,
  getSessionEndTime,
  endsNextDay,
} from '../utils/session'

const t = i18n.global.t
function formatLanguages(value: string) {
  return value.split(',').map(item => {
    const key = `showtimes.languages.${item.trim().toLowerCase()}`
    return i18n.global.te(key) ? t(key) : item.trim()
  }).join(', ')
}

const route = useRoute()
const router = useRouter()
const movieTitle = ref('')
const movieDuration = ref(0)
const checkoutError = ref('')
const startingCheckout = ref(false)
const checkingAvailability = ref(false)

function saveSelection(seats: string[], checkoutWindow?: CheckoutWindow) {
  if (!session.value) return false

  try {
    startCheckout(
      {
        movieId: session.value.movieId,
        movieTitle: movieTitle.value,
        sessionId: session.value.id,
        hallId: session.value.hallId,
        hallName: session.value.hallName,
        cinemaName: session.value.cinemaName,
        cinemaCity: session.value.cinemaCity,
        date: session.value.date,
        time: session.value.time,
        seats,
        seatLayout: session.value.seatLayout,
      },
      checkoutWindow,
    )
    checkoutError.value = ''
    updateTime()
    return true
  } catch {
    checkoutError.value =
      t('checkout.storage')
    return false
  }
}

async function beginCheckout(seats: string[] = []) {
  const current = session.value
  if (!current || startingCheckout.value) return

  startingCheckout.value = true
  checkoutError.value = ''
  try {
    const checkoutWindow = await requestCheckoutWindow(
      current.movieId,
      current.id,
    )
    if (session.value === current) saveSelection(seats, checkoutWindow)
  } catch (err) {
    if (session.value === current) {
      checkoutError.value =
        err instanceof ApiError && err.status === 404
          ? t('checkout.ended')
          : t('checkout.startError')
    }
  } finally {
    if (session.value === current) startingCheckout.value = false
  }
}

async function checkout(seats: string[]) {
  updateTime()
  const current = session.value
  const currentRoute = router.currentRoute.value
  if (
    !current ||
    !remainingSeconds.value ||
    checkingAvailability.value ||
    !seats.length
  )
    return

  checkingAvailability.value = true
  checkoutError.value = ''
  try {
    const updated = await getSession(current.movieId, current.id)
    if (session.value !== current || router.currentRoute.value !== currentRoute)
      return

    current.occupiedSeats = updated.occupiedSeats
    updateTime()
    if (!remainingSeconds.value) return

    if (seats.some((seat) => updated.occupiedSeats.includes(seat))) {
      checkoutError.value = i18n.global.t('seatAvailability.taken')
      return
    }

    if (saveSelection(seats)) await router.push({ name: 'payment' })
  } catch (failure) {
    if (session.value !== current || router.currentRoute.value !== currentRoute)
      return

    if (failure instanceof ApiError && failure.status === 404) {
      error.value = i18n.global.t('seatAvailability.sessionEnded')
    } else {
      checkoutError.value = i18n.global.t('seatAvailability.failed')
    }
  } finally {
    if (session.value === current) checkingAvailability.value = false
  }
}

const session = ref<BookingSession | null>(null)
const draft = computed(() => {
  const draft = bookingState.value.draft
  return draft &&
    draft.sessionId === session.value?.id &&
    draft.movieId === session.value.movieId
    ? draft
    : null
})
const { remainingSeconds, remainingTime, updateTime } = useCheckoutTimer(() =>
  draft.value?.checkoutToken ? draft.value.expiresAt : undefined,
)
const loading = ref(false)
const error = ref('')

async function loadSession() {
  const movieId = String(route.params.movieId)
  const sessionId = route.query.sessionId

  session.value = null
  startingCheckout.value = false
  checkingAvailability.value = false
  checkoutError.value = ''
  error.value = ''
  loading.value = true

  try {
    if (typeof sessionId !== 'string' || sessionId.trim() === '') {
      error.value = t('checkout.chooseSession')
      return
    }

    const data = await getSession(movieId, sessionId).catch(
      (error: unknown) => {
        if (
          error instanceof ApiError &&
          (error.status === 400 || error.status === 404)
        ) {
          throw new Error(t('checkout.notFound'))
        }

        throw new Error(t('checkout.loadSession'))
      },
    )
    const movie = await getMovie(movieId).catch(() => {
      throw new Error(t('checkout.loadMovie'))
    })

    if (
      String(route.params.movieId) === movieId &&
      route.query.sessionId === sessionId
    ) {
      session.value = data
      movieTitle.value = movie.title
      movieDuration.value = movie.duration
      if (!draft.value?.checkoutToken)
        await beginCheckout(draft.value?.seats ?? [])
      updateTime()
    }
  } catch (err) {
    if (
      String(route.params.movieId) === movieId &&
      route.query.sessionId === sessionId
    ) {
      error.value =
        err instanceof Error ? err.message : t('checkout.loadSession')
    }
  } finally {
    if (
      String(route.params.movieId) === movieId &&
      route.query.sessionId === sessionId
    ) {
      loading.value = false
    }
  }
}

watch(() => [route.params.movieId, route.query.sessionId], loadSession, {
  immediate: true,
})
</script>

<template>
  <main class="booking-page">
    <div class="booking-shell">
      <CheckoutCountdown v-if="!loading && !error && session && remainingSeconds" :time="remainingTime"
        :urgent="remainingSeconds <= 60" />

      <nav class="booking-steps" :aria-label="t('checkout.progress')">
        <span class="step active" aria-current="step"><b>01</b> {{ t('checkout.choose') }}</span>
        <span class="step"><b>02</b> {{ t('checkout.payment') }}</span>
        <span class="step"><b>03</b> {{ t('checkout.tickets') }}</span>
      </nav>

      <div class="page-heading">
        <p class="eyebrow">{{ t('checkout.comfort') }}</p>
        <h1>{{ t('checkout.pick') }}</h1>
        <p>{{ t('checkout.pickHint') }}</p>
      </div>

      <section v-if="loading" class="state-card" role="status">
        <span class="state-icon" aria-hidden="true">◌</span>
        <h2>{{ t('checkout.preparing') }}</h2>
        <p>{{ t('checkout.loading') }}</p>
      </section>
      <section v-else-if="error" class="state-card" role="alert">
        <h2>{{ t('checkout.unavailable') }}</h2>
        <p>{{ error }}</p>
        <RouterLink to="/" class="back-button">{{ t('checkout.another') }} →</RouterLink>
      </section>

      <template v-else-if="session">
        <section class="session-card" :aria-label="t('checkout.session')">
          <div class="session-title">
            <span class="format-badge">{{ session.format }}</span>
            <div>
              <p class="eyebrow">{{ t('checkout.watching') }}</p>
              <h2>{{ movieTitle }}</h2>
            </div>
          </div>
          <dl class="session-details">
            <div>
              <dt>{{ t('checkout.date') }}</dt>
              <dd>{{ formatSessionDate(session.date) }}</dd>
            </div>
            <div>
              <dt>{{ t('checkout.time', { duration: movieDuration }) }}</dt>
              <dd>
                {{ session.time }}–{{
                  getSessionEndTime(session.time, movieDuration)
                }}<small v-if="endsNextDay(session.time, movieDuration)">
                  {{ t('checkout.tomorrow') }}</small>
              </dd>
            </div>
            <div>
              <dt>{{ t('checkout.hall') }}</dt>
              <dd>{{ formatCinemaLocation(session) }}</dd>
              <dd v-if="
                session.cinemaName && describeCinemaHall(session.hallName)
              " class="hall-description">
                {{ describeCinemaHall(session.hallName) }}
              </dd>
            </div>
            <div>
              <dt>{{ t('checkout.language') }}</dt>
              <dd>{{ formatLanguages(session.language) }}</dd>
            </div>
          </dl>
          <p class="subtitles">
            {{ t('checkout.subtitles') }} <span>{{ session.subtitles ? formatLanguages(session.subtitles) : t('checkout.unknown') }}</span>
          </p>
        </section>

        <p v-if="checkoutError" class="checkout-error" role="alert">
          {{ checkoutError }}
        </p>
        <template v-if="remainingSeconds">
          <SeatPicker :key="`${session.movieId}-${session.id}`" :rows="session.seatLayout" :pricing="draft?.pricing"
            :occupied-seats="session.occupiedSeats" :checking-availability="checkingAvailability" :hall-name="formatCinemaHall(session.hallName)" :initial-seats="draft?.seats" @checkout="checkout" />
        </template>
        <section v-else class="state-card">
          <p v-if="draft?.checkoutToken && !startingCheckout" role="alert">
            {{ t('checkout.expired') }}
          </p>
          <button type="button" class="back-button" :disabled="startingCheckout" @click="beginCheckout()">
            {{
              startingCheckout
                ? t('checkout.starting')
                : draft?.checkoutToken
                  ? t('checkout.again')
                  : t('checkout.start')
            }}
          </button>
        </section>
        <footer class="booking-note">
          <span aria-hidden="true">✦</span> {{ t('checkout.footer') }}
        </footer>
      </template>
    </div>
  </main>
</template>

<style scoped>
.hall-description {
  color: #b6b0bd;
  line-height: 1.4;
}

.booking-page {
  min-height: 100vh;
  padding: 28px 24px 40px;
  background:
    radial-gradient(ellipse at 80% 0%, #39275540, transparent 55%), #0d0d0f;
  color: #f2f2f3;
}

.booking-shell {
  max-width: 1100px;
  margin: auto;
}

.state-card button {
  cursor: pointer;
}

.back-button {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 12px 18px;
  border: 1px solid #3c3a46;
  border-radius: 12px;
  background: #ffffff05;
  color: #e4dfef;
  font-size: 13px;
  text-decoration: none;
  transition: background 150ms;
}

.back-button:hover {
  background: #b6a0ff18;
  border-color: #b6a0ff;
}

.back-button:focus-visible {
  outline: 3px solid #c4b5fd;
  outline-offset: 4px;
}

.booking-steps {
  display: flex;
  justify-content: center;
  gap: 44px;
  padding: 30px 0;
}

.step {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: #93909f;
  font-size: 12px;
}

.step b {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border: 1px solid #383440;
  border-radius: 50%;
  font-size: 10px;
}

.step.active {
  color: #e5dcff;
}

.step.active b {
  color: #171320;
  background: #c4b5fd;
  border-color: #c4b5fd;
  box-shadow: 0 0 20px #b6a0ff25;
}

.page-heading {
  margin: 16px 0 30px;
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
  font-size: clamp(30px, 5vw, 48px);
  line-height: 1.15;
  letter-spacing: -1.5px;
}

.page-heading>p:last-child {
  margin: 14px 0 0;
  color: #aaa6b4;
  font-size: 14px;
  line-height: 1.7;
}

.session-card {
  margin-bottom: 24px;
  padding: 26px;
  border: 1px solid #3a3348;
  border-radius: 20px;
  background: linear-gradient(110deg, #211b2c, #18171e);
}

.session-title {
  display: flex;
  align-items: center;
  gap: 16px;
}

.format-badge {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  min-width: 54px;
  height: 62px;
  padding: 8px;
  color: #d2c0ff;
  border: 1px solid #6d548b;
  border-radius: 12px;
  background: #b6a0ff12;
  font-weight: 700;
}

.session-title h2 {
  margin: 0;
  font-size: clamp(20px, 3vw, 26px);
}

.session-details {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 20px;
  margin: 24px 0 0;
  padding-top: 22px;
  border-top: 1px solid #ffffff12;
}

.session-details dt,
.subtitles {
  color: #aaa6b4;
  font-size: 12px;
}

.session-details dd {
  margin: 8px 0 0;
  font-size: 15px;
  font-weight: 600;
}

.session-details small {
  color: #c4b5fd;
  font-size: 10px;
}

.subtitles {
  margin: 20px 0 0;
  line-height: 1.6;
}

.subtitles span {
  margin-left: 10px;
  color: #d0cbd9;
}

.booking-note {
  margin-top: 24px;
  color: #9994a5;
  font-size: 12px;
  text-align: center;
  line-height: 1.8;
}

.booking-note span {
  margin-right: 6px;
  color: #c4b5fd;
}

.state-card {
  padding: 60px 24px;
  text-align: center;
  background: #19171f;
  border: 1px solid #393340;
  border-radius: 20px;
}

.state-card p {
  margin-bottom: 24px;
  color: #b9b3c4;
}

.state-icon {
  font-size: 40px;
  color: #c4b5fd;
}

.checkout-error {
  padding: 16px;
  background: #451f2b;
  border: 1px solid #ac566e;
  border-radius: 12px;
}

@media (max-width: 900px) {
  .session-details {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .session-title>div,
  .session-details>div {
    min-width: 0;
  }

  .session-title h2,
  .session-details dd,
  .subtitles {
    overflow-wrap: anywhere;
  }
}

@media (max-width: 600px) {
  .booking-page {
    padding: 18px 12px 32px;
  }

  .booking-steps {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    align-items: start;
    gap: 8px;
    padding: 20px 0;
  }

  .step {
    min-width: 0;
    flex-direction: column;
    gap: 8px;
    font-size: 12px;
    line-height: 1.4;
    text-align: center;
  }

  .step b {
    width: 30px;
    height: 30px;
    flex-shrink: 0;
  }

  .session-card {
    padding: 18px 16px;
    border-radius: 16px;
  }

  .session-title {
    align-items: flex-start;
    gap: 12px;
  }

  .session-title h2 {
    font-size: 22px;
    line-height: 1.3;
  }

  .session-details {
    gap: 16px;
    margin-top: 20px;
    padding-top: 18px;
  }

  .session-details dd {
    font-size: 14px;
    line-height: 1.5;
  }

  .back-button {
    justify-content: center;
    min-height: 44px;
    padding: 10px 12px;
    font-size: 14px;
  }

  .state-card {
    padding: 32px 16px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .back-button {
    transition: none;
  }
}
</style>
