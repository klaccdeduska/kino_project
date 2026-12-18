import { afterEach, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { currentUser, type UserProfile } from '../stores/auth'
import {
  favorites,
  favoritesError,
  loadFavorites,
  toggleFavorite,
} from '../stores/favorites'

const user: UserProfile = {
  id: 1,
  email: 'test@example.com',
  name: null,
  dateOfBirth: null,
  language: 'en',
  recommendationsEnabled: true,
  role: 'user',
}

afterEach(async () => {
  vi.unstubAllGlobals()
  localStorage.clear()
  currentUser.value = null
  await loadFavorites()
})

it('keeps guest favorites separate and ignores a late response after logout', async () => {
  await toggleFavorite('minecraft')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(['1'])))
  currentUser.value = user
  expect(favorites.value).toEqual([])
  currentUser.value = null
  await flushPromises()
  expect(favorites.value).toEqual(['minecraft'])
})

it('keeps the saved film when removing it fails', async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json(['2']))
    .mockResolvedValueOnce(new Response(null, { status: 500 }))
  vi.stubGlobal('fetch', request)
  currentUser.value = user
  await flushPromises()
  await toggleFavorite('2')
  expect(request).toHaveBeenLastCalledWith('/api/favorites/2', {
    method: 'DELETE',
  })
  expect(favorites.value).toEqual(['2'])
  expect(favoritesError.value).toBe(true)
})
