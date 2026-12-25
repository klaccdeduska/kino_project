import { getCinemas, getMovies } from '../api'

// Keep the last public list on screen while the next visit fetches fresh data.
function publicList<T>(fetchList: () => Promise<T[]>) {
  let items: T[] = []
  let pending: Promise<T[]> | undefined

  function refresh() {
    pending ??= fetchList()
      .then((result) => {
        items = result
        return result
      })
      .finally(() => { pending = undefined })
    return pending
  }

  return { snapshot: () => items, refresh }
}

export const movieList = publicList(getMovies)
export const cinemaList = publicList(getCinemas)
