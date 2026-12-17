import { createRouter, createWebHistory } from 'vue-router'
import MoviesView from '../views/MoviesView.vue'
import BookingView from '../views/BookingView.vue'
import PaymentView from '../views/PaymentView.vue'
import TicketsView from '../views/TicketsView.vue'
import AuthView from '../views/AuthView.vue'
import MyTicketsView from '../views/MyTicketsView.vue'
import AccountView from '../views/AccountView.vue'
import UpcomingMovies from '../components/UpcomingMovies.vue'
import GiftCards from '../components/GiftCards.vue'

let cataloguePosition: { top: number; left: number } | undefined

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.name === 'cinema' && (to.hash || from.path === to.path)) return false
    if (to.hash) return { el: to.hash }
    if (to.name === 'movies' && cataloguePosition) return cataloguePosition
    return { top: 0 }
  },
  routes: [
    { path: '/favorites', name: 'favorites', component: () => import('../views/FavoritesView.vue') },
    { path: '/gift-cards', name: 'gift-cards', component: GiftCards, props: { standalone: true } },
    { path: '/login', name: 'login', component: AuthView },
    { path: '/register', name: 'register', component: AuthView },
    { path: '/admin', name: 'admin', component: () => import('../views/AdminView.vue') },
    { path: '/payment', name: 'payment', component: PaymentView },
    { path: '/tickets/:orderId', name: 'tickets', component: TicketsView },
    {
      path: '/ticket-check',
      name: 'ticket-check',
      component: () => import('../views/TicketCheckView.vue'),
    },
    {
      path: '/',
      name: 'movies',
      component: MoviesView,
    },
    {
      path: '/showtimes',
      name: 'showtimes',
      component: () => import('../views/ProgrammeView.vue'),
      props: { schedule: true },
    },
    {
      path: '/movies',
      name: 'movie-catalogue',
      component: () => import('../views/ProgrammeView.vue'),
    },
    {
      path: '/movies/:movieId',
      name: 'movie',
      component: () => import('../views/MovieView.vue'),
      props: true,
    },
    {
      path: '/upcoming',
      name: 'upcoming',
      component: UpcomingMovies,
      props: { standalone: true },
    },
    {
      path: '/upcoming/:slug',
      name: 'upcoming-movie',
      component: () => import('../views/UpcomingMovieView.vue'),
      props: true,
    },
    {
      path: '/cinemas',
      name: 'cinemas',
      component: () => import('../views/CinemasView.vue'),
    },
    {
      path: '/cinemas/:cinemaId',
      name: 'cinema',
      component: () => import('../views/CinemaView.vue'),
    },
    {
      path: '/booking/:movieId',
      name: 'booking',
      component: BookingView,
    },
    {
      path: '/my-tickets',
      name: 'my-tickets',
      component: MyTicketsView,
    },
    {
      path: '/account',
      name: 'account',
      component: AccountView,
    },
  ],
})

router.beforeEach((to, from) => {
  if (from.name === 'movies' && to.name !== 'movies') {
    cataloguePosition = { top: window.scrollY, left: window.scrollX }
  }
})

export default router
