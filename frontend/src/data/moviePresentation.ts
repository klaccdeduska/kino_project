import type { Movie } from '../api'
import featuredDescriptions from './featuredDescriptions.json'
import movieBackdrops from './movieBackdrops.json'
import movieMedia from './movieMedia.json'
import expansionMovieStills from './expansionMovieStills.json'
import movieSynopses from './movieSynopses.json'
import { i18n } from '../i18n'
import { movieSynopsisTranslations } from './movieSynopsisTranslations'
import { movieTeaserTranslations } from './movieTeaserTranslations'

const backdrops: Record<string, { src: string; position: string }> = movieBackdrops
const teasers: Record<string, string> = featuredDescriptions
const synopses: Record<string, string> = movieSynopses
const titleById = new Map<number, string>()
for (const [title, backdrop] of Object.entries(backdrops)) {
  const id = backdrop.src.match(/\/(\d+)\.webp$/)?.[1]
  if (id) titleById.set(Number(id), title)
}

type MovieGallery = { sourcePage: string; frames: { src: string }[] }
const mediaByTitle: Record<string, MovieGallery & { trailerId: string }> = movieMedia
const galleriesById: Record<number, MovieGallery> = expansionMovieStills

export function legacyMovieTitle(movie: Movie) {
  return titleById.get(movie.id) ?? movie.title
}

export function movieBackdrop(movie: Movie) {
  return movie.backdrop
    ? { src: movie.backdrop, position: 'center center' }
    : backdrops[legacyMovieTitle(movie)]
}

export function movieTeaser(movie: Movie) {
  const locale = i18n.global.locale.value
  const translations = movieTeaserTranslations[legacyMovieTitle(movie)]

  if (locale === 'et' && translations) {
    return translations.et
  }

  if (locale === 'ru' && translations) {
    return translations.ru
  }

  return movie.shortDescription
    ?? teasers[legacyMovieTitle(movie)]
    ?? movie.description
}

export function movieSynopsis(movie: Movie) {
  const locale = i18n.global.locale.value
  const translations = movieSynopsisTranslations[legacyMovieTitle(movie)]

  if (locale === 'et' && translations) {
    return translations.et
  }

  if (locale === 'ru' && translations) {
    return translations.ru
  }

  return movie.shortDescription
    ? movie.description
    : (synopses[legacyMovieTitle(movie)] ?? movie.description)
}

export function movieStills(movie: Movie) {
  return galleriesById[movie.id] ?? mediaByTitle[legacyMovieTitle(movie)]
}

export function movieTrailer(movie: Movie) {
  const media = mediaByTitle[legacyMovieTitle(movie)]
  const fallback = !movie.shortDescription && media
    ? 'https://www.youtube.com/watch?v=' + media.trailerId
    : null
  if (!movie.trailer) return fallback
  try {
    const url = new URL(movie.trailer)
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href
  } catch {
    return fallback
  }
  return fallback
}
