<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { addMovieReview, ApiError, getMovieReviews, type MovieReview } from '../api'
import { authLoading, currentUser } from '../stores/auth'

const props = defineProps<{ movieId: number }>()
const emit = defineEmits<{ rating: [average: number | null] }>()
const { locale, t } = useI18n()
const reviewDate = computed(() => new Intl.DateTimeFormat(locale.value, {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Europe/Tallinn',
}))
const reviews = ref<MovieReview[]>([])
const text = ref('')
const rating = ref<number | null>(null)
const hoveredRating = ref<number | null>(null)
const containsSpoilers = ref(false)
const loading = ref(true)
const loadFailed = ref(false)
const submitting = ref(false)
const submitError = ref('')
const average = computed(() => {
  const ratings = reviews.value.flatMap((review) => review.rating == null ? [] : [review.rating])
  return ratings.length ? ratings.reduce((sum, value) => sum + value, 0) / ratings.length : null
})
watch(average, (value) => emit('rating', value))

async function loadReviews() {
  loading.value = true
  loadFailed.value = false
  try {
    reviews.value = await getMovieReviews(props.movieId)
  } catch {
    loadFailed.value = true
  } finally {
    loading.value = false
  }
}

async function submitReview() {
  const content = text.value.trim()
  if (submitting.value || !content || rating.value === null) return

  submitting.value = true
  submitError.value = ''
  try {
    reviews.value.unshift(await addMovieReview(props.movieId, {
      text: content,
      rating: rating.value,
      containsSpoilers: containsSpoilers.value,
    }))
    text.value = ''
    rating.value = null
    containsSpoilers.value = false
  } catch (error) {
    submitError.value = error instanceof ApiError && error.status === 401
      ? 'movieReviews.sessionExpired'
      : 'movieReviews.submitFailed'
  } finally {
    submitting.value = false
  }
}

onMounted(loadReviews)
</script>

<template>
  <section id="reviews" class="reviews" aria-labelledby="reviews-title">
    <h2 id="reviews-title">{{ t('movieReviews.title') }}</h2>
    <p v-if="loading" role="status">{{ t('movieReviews.loading') }}</p>
    <template v-else-if="loadFailed">
      <p role="alert">{{ t('movieReviews.loadFailed') }}</p>
      <button type="button" @click="loadReviews">{{ t('movieReviews.retry') }}</button>
    </template>
    <template v-else>
      <form v-if="currentUser" @submit.prevent="submitReview">
        <fieldset class="rating-field" :disabled="submitting">
          <legend>{{ t('movieReviews.rating') }}</legend>
          <div class="rating-stars" @mouseleave="hoveredRating = null">
            <label
              v-for="stars in 5"
              :key="stars"
              class="rating-star"
              :class="{ 'is-filled': stars <= (hoveredRating ?? rating ?? 0) }"
              @mouseenter="hoveredRating = stars"
            >
              <input v-model="rating" class="visually-hidden" type="radio" name="review-rating" :value="stars" required />
              <span class="star-icon" aria-hidden="true">★</span>
              <span class="visually-hidden">{{ t('movieReviews.ratingValue', { rating: stars }) }}</span>
            </label>
          </div>
        </fieldset>
        <label for="review-text">{{ t('movieReviews.label') }}</label>
        <textarea id="review-text" v-model="text" rows="4" maxlength="2000" required :disabled="submitting" />
        <label class="spoiler-option">
          <input v-model="containsSpoilers" type="checkbox" :disabled="submitting" />
          {{ t('movieReviews.containsSpoilers') }}
        </label>
        <button type="submit" :disabled="submitting || !text.trim() || rating === null">
          {{ t(submitting ? 'movieReviews.submitting' : 'movieReviews.publish') }}
        </button>
        <p v-if="submitError" role="alert">{{ t(submitError) }}</p>
      </form>
      <p v-if="(!currentUser && !authLoading) || submitError === 'movieReviews.sessionExpired'">
        <RouterLink :to="{ name: 'login', query: { reviewMovie: movieId } }">
          {{ t('movieReviews.signIn') }}
        </RouterLink>
      </p>
      <p v-if="!reviews.length">{{ t('movieReviews.empty') }}</p>
      <ul v-else>
        <li v-for="review in reviews" :key="review.id">
          <div class="review-meta">
            <strong>{{ review.authorName || t('movieReviews.visitor') }}</strong>
            <time v-if="review.createdAt" :datetime="review.createdAt">
              {{ reviewDate.format(new Date(review.createdAt)) }}
            </time>
          </div>
          <p v-if="review.rating !== null" class="review-stars">
            <span aria-hidden="true">{{ '★'.repeat(review.rating) }}</span>
            {{ t('movieReviews.ratingValue', { rating: review.rating }) }}
          </p>
          <details v-if="review.containsSpoilers" class="spoiler">
            <summary>{{ t('movieReviews.spoilerSummary') }}</summary>
            <p>{{ review.text }}</p>
          </details>
          <p v-else>{{ review.text }}</p>
        </li>
      </ul>
    </template>
  </section>
</template>

<style scoped>
.reviews {
  margin-block: 36px;
}

form, ul {
  display: grid;
  gap: 12px;
}

ul {
  padding: 0;
  list-style: none;
}

textarea, li {
  padding: 14px;
  border: 1px solid #51445d;
  border-radius: 10px;
  background: #1b1622;
  color: inherit;
}

textarea {
  width: 100%;
  font: inherit;
  resize: vertical;
}

.rating-field {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.rating-stars {
  display: inline-flex;
  flex-wrap: wrap;
}

.rating-star {
  position: relative;
  display: grid;
  width: 44px;
  height: 44px;
  place-items: center;
  color: #9887ad;
  cursor: pointer;
}

.star-icon {
  border-radius: 6px;
  font-size: 2rem;
  line-height: 1;
}

.rating-star.is-filled {
  color: #d7bcff;
}

.rating-star input:focus-visible + .star-icon {
  outline: 2px solid #d7bcff;
  outline-offset: 3px;
}

.rating-field:disabled .rating-star {
  opacity: 0.6;
  cursor: default;
}

.spoiler-option {
  display: flex;
  align-items: center;
  gap: 8px;
}

.review-stars {
  color: #e6ceff;
}

.spoiler {
  margin-top: 8px;
}

.spoiler summary {
  color: #c4b5fd;
  cursor: pointer;
}

li p {
  margin: 8px 0 0;
  white-space: pre-wrap;
}

li {
  overflow-wrap: anywhere;
}

.review-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px 16px;
}

.review-meta time {
  color: #c8b7d9;
  font-size: 0.9rem;
}

button {
  justify-self: start;
  min-height: 44px;
  padding: 8px 16px;
  border: 0;
  border-radius: 8px;
  background: #c4b5fd;
  color: #20152f;
  font: inherit;
  cursor: pointer;
}

button:disabled {
  opacity: 0.6;
  cursor: default;
}

a {
  color: #c4b5fd;
}
</style>
