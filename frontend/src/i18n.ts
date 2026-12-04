import { createI18n } from 'vue-i18n'

export type Locale = 'et' | 'ru' | 'en'

const messages = {
  en: {
    admin: {
      title: 'Admin panel',
      loading: 'Loading overview…',
      signIn: 'Sign in to open the admin panel.',
      forbidden: 'Your account does not have access to the admin panel.',
      error: 'Could not load the admin panel.',
      movies: 'Films',
      upcomingSessions: 'Upcoming screenings',
      users: 'Accounts',
      accounts: {
        title: 'Manage administrators',
        email: 'Account email',
        search: 'Find account',
        grant: 'Grant administrator access',
        revoke: 'Revoke administrator access',
        roles: { user: 'User', admin: 'Administrator', owner: 'Owner' },
        pending: 'Working…',
        saved: 'Role saved. The account must sign in again after a role change.',
        notFound: 'No account found with that email.',
        ownerOnly: 'Only the owner can manage administrators. The owner role cannot be changed here.',
        error: 'Could not complete the request. Check the email and try again.',
      },
    },
    footer: {
      navigation: 'Footer navigation',
      explore: 'Explore',
      account: 'Account',
    },
    nav: {
      pagesNavigation: 'Page navigation',
      showtimes: 'Showtimes',
      mainNavigation: 'Main navigation',
      language: 'Site language',
      languageSaveFailed: 'Language changed on this device but could not be saved to your profile.',
      movies: 'Movies',
      searchMovies: 'Search movies',
      tickets: 'My tickets',
      profile: 'Profile',
      login: 'Sign in',
      signUp: 'Sign up',
      logout: 'Log out',
    },
    auth: { signIn: 'Sign in', register: 'Create account' },
    profile: { title: 'My profile', save: 'Save profile', language: 'Language' },
  },
  et: {
    admin: {
      title: 'Halduspaneel',
      loading: 'Ülevaate laadimine…',
      signIn: 'Halduspaneeli avamiseks logi sisse.',
      forbidden: 'Sinu kontol puudub juurdepääs halduspaneelile.',
      error: 'Halduspaneeli laadimine ebaõnnestus.',
      movies: 'Filmid',
      upcomingSessions: 'Eelseisvad seansid',
      users: 'Kontod',
      accounts: {
        title: 'Administraatorite haldamine',
        email: 'Konto e-posti aadress',
        search: 'Otsi kontot',
        grant: 'Anna administraatori õigused',
        revoke: 'Eemalda administraatori õigused',
        roles: { user: 'Kasutaja', admin: 'Administraator', owner: 'Omanik' },
        pending: 'Töötlen…',
        saved: 'Roll salvestati. Pärast rolli muutmist tuleb uuesti sisse logida.',
        notFound: 'Selle e-posti aadressiga kontot ei leitud.',
        ownerOnly: 'Administraatoreid saab hallata ainult omanik. Omaniku rolli siin muuta ei saa.',
        error: 'Päring ebaõnnestus. Kontrolli e-posti aadressi ja proovi uuesti.',
      },
    },
    footer: {
      navigation: 'Jaluse menüü',
      explore: 'Avasta',
      account: 'Konto',
    },
    nav: {
      pagesNavigation: 'Lehekülgede menüü',
      showtimes: 'Seansid',
      mainNavigation: 'Peamenüü',
      language: 'Saidi keel',
      languageSaveFailed: 'Keel muudeti selles seadmes, kuid profiili salvestamine ebaõnnestus.',
      movies: 'Filmid',
      searchMovies: 'Otsi filme',
      tickets: 'Minu piletid',
      profile: 'Profiil',
      login: 'Logi sisse',
      signUp: 'Loo konto',
      logout: 'Logi välja',
    },
    auth: { signIn: 'Logi sisse', register: 'Loo konto' },
    profile: { title: 'Minu profiil', save: 'Salvesta profiil', language: 'Keel' },
  },
  ru: {
    admin: {
      title: 'Админ-панель',
      loading: 'Загрузка сводки…',
      signIn: 'Войди в аккаунт, чтобы открыть админ-панель.',
      forbidden: 'У твоего аккаунта нет доступа к админ-панели.',
      error: 'Не удалось загрузить админ-панель.',
      movies: 'Фильмы',
      upcomingSessions: 'Предстоящие сеансы',
      users: 'Аккаунты',
      accounts: {
        title: 'Управление администраторами',
        email: 'Email аккаунта',
        search: 'Найти аккаунт',
        grant: 'Выдать права администратора',
        revoke: 'Отозвать права администратора',
        roles: { user: 'Пользователь', admin: 'Администратор', owner: 'Владелец' },
        pending: 'Обработка запроса…',
        saved: 'Роль сохранена. После смены роли нужно снова войти в аккаунт.',
        notFound: 'Аккаунт с таким email не найден.',
        ownerOnly: 'Управлять администраторами может только владелец. Роль владельца здесь изменить нельзя.',
        error: 'Не удалось выполнить запрос. Проверь email и попробуй снова.',
      },
    },
    footer: {
      navigation: 'Навигация в подвале сайта',
      explore: 'Афиша',
      account: 'Аккаунт',
    },
    nav: {
      pagesNavigation: 'Страницы сайта',
      showtimes: 'Афиша',
      mainNavigation: 'Главная навигация',
      language: 'Язык сайта',
      languageSaveFailed: 'Язык изменён на этом устройстве, но не сохранён в профиле.',
      movies: 'Фильмы',
      searchMovies: 'Поиск фильмов',
      tickets: 'Мои билеты',
      profile: 'Профиль',
      login: 'Войти',
      signUp: 'Регистрация',
      logout: 'Выйти',
    },
    auth: { signIn: 'Войти', register: 'Создать аккаунт' },
    profile: { title: 'Мой профиль', save: 'Сохранить профиль', language: 'Язык' },
  },
}

const saved = localStorage.getItem('kino-locale')
const initialLocale: Locale =
  saved === 'et' || saved === 'ru' || saved === 'en' ? saved : 'et'

export const i18n = createI18n({
  legacy: false,
  locale: initialLocale,
  fallbackLocale: 'en',
  messages,
})

export function setLocale(locale: Locale) {
  i18n.global.locale.value = locale
  localStorage.setItem('kino-locale', locale)
}
