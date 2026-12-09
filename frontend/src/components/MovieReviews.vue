<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { addMovieReview, ApiError, getMovieReviews, type MovieReview } from '../api'
import { authLoading, currentUser } from '../stores/auth'

const props = defineProps<{ movieId: number }>()
const { locale, t } = useI18n()
const reviewDate = computed(() => new Intl.DateTimeFormat(locale.value, {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Europe/Tallinn',
}))
const reviews = ref<MovieReview[]>([])
const text = ref('')
const loading = ref(true)
const loadFailed = ref(false)
const submitting = ref(false)
const submitError = ref('')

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
  if (submitting.value || !content) return

  submitting.value = true
  submitError.value = ''
  try {
    reviews.value.unshift(await addMovieReview(props.movieId, content))
    text.value = ''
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
        <label for="review-text">{{ t('movieReviews.label') }}</label>
        <textarea id="review-text" v-model="text" rows="4" maxlength="2000" required :disabled="submitting" />
        <button type="submit" :disabled="submitting || !text.trim()">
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
          <p>{{ review.text }}</p>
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
