import { ref, watch } from 'vue'
import { currentUser } from './auth'

const guestKey = 'bubliki-guest-favorites'
export const favorites = ref<string[]>([])
export const pending = ref(new Set<string>())
export const loadingFavorites = ref(false)
export const favoritesError = ref(false)
let revision = 0

export async function loadFavorites() {
  const version = ++revision
  pending.value.clear()
  favorites.value = []
  favoritesError.value = false
  loadingFavorites.value = true
  try {
    let items: unknown
    if (currentUser.value) {
      const response = await fetch('/api/favorites', { cache: 'no-store' })
      if (!response.ok) throw new Error()
      items = await response.json()
    } else {
      items = JSON.parse(localStorage.getItem(guestKey) ?? '[]')
    }
    if (
      !Array.isArray(items) ||
      !items.every((item) => typeof item === 'string')
    )
      throw new Error()
    if (version === revision) favorites.value = items
  } catch {
    if (version === revision) favoritesError.value = true
  } finally {
    if (version === revision) loadingFavorites.value = false
  }
}

watch(() => currentUser.value?.id, loadFavorites, {
  immediate: true,
  flush: 'sync',
})

export async function toggleFavorite(key: string) {
  if (pending.value.has(key) || loadingFavorites.value) return
  const version = revision
  const remove = favorites.value.includes(key)
  pending.value.add(key)
  try {
    if (currentUser.value) {
      const response = await fetch(
        '/api/favorites/' + encodeURIComponent(key),
        {
          method: remove ? 'DELETE' : 'PUT',
        },
      )
      if (!response.ok) throw new Error()
      if (version !== revision) return
    }
    const next = remove
      ? favorites.value.filter((id) => id !== key)
      : [key, ...favorites.value]
    if (!currentUser.value) localStorage.setItem(guestKey, JSON.stringify(next))
    favorites.value = next
  } catch {
    if (version === revision) favoritesError.value = true
  } finally {
    if (version === revision) pending.value.delete(key)
  }
}
