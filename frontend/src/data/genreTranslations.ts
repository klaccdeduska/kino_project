import { i18n } from '../i18n'

const translations: Record<string, { et: string; ru: string }> = {
  action: { et: 'Märul', ru: 'Боевик' },
  adventure: { et: 'Seiklus', ru: 'Приключения' },
  animation: { et: 'Animatsioon', ru: 'Анимация' },
  anime: { et: 'Anime', ru: 'Аниме' },
  biography: { et: 'Eluloofilm', ru: 'Биография' },
  comedy: { et: 'Komöödia', ru: 'Комедия' },
  crime: { et: 'Krimifilm', ru: 'Криминал' },
  documentary: { et: 'Dokumentaalfilm', ru: 'Документальный' },
  drama: { et: 'Draama', ru: 'Драма' },
  family: { et: 'Perefilm', ru: 'Семейный' },
  fantasy: { et: 'Fantaasia', ru: 'Фэнтези' },
  history: { et: 'Ajaloofilm', ru: 'Исторический' },
  horror: { et: 'Õudus', ru: 'Ужасы' },
  music: { et: 'Muusika', ru: 'Музыка' },
  musical: { et: 'Muusikal', ru: 'Мюзикл' },
  mystery: { et: 'Müsteerium', ru: 'Детектив' },
  romance: { et: 'Romantika', ru: 'Мелодрама' },
  'science fiction': { et: 'Ulme', ru: 'Фантастика' },
  'sci-fi': { et: 'Ulme', ru: 'Фантастика' },
  sport: { et: 'Sport', ru: 'Спорт' },
  thriller: { et: 'Põnevik', ru: 'Триллер' },
  war: { et: 'Sõjafilm', ru: 'Военный' },
  western: { et: 'Vestern', ru: 'Вестерн' },
}

export function translateGenre(genre: string): string {
  const name = genre.trim()
  const locale = i18n.global.locale.value
  const translation = translations[name.toLowerCase()]

  if (!translation || locale === 'en') return name
  return translation[locale]
}

export function translateGenres(genres: string): string {
  return genres
    .split(/\s*[/,]\s*/)
    .map(translateGenre)
    .join(' / ')
}
