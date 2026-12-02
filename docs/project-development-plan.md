# BOOBLICKI Cinema Development Plan

These interim goals combine the instructors’ requirements and the team’s planned additions. The plan describes what the team aims to deliver by the project presentation.

## Lera — Bookings, cinema halls, and tickets

### Required

- **Ticket QR codes** — Generate a unique QR code for every purchased ticket.
- **Showtime selection and booking timer** — Let customers choose a showtime and give them a limited time to complete their booking.
- **Cinema halls and seating** — Add cinema halls with seat maps that show which seats are available and which are occupied.

### Additional

- **Ticket categories** — Offer adult, child, and student tickets at different prices.
- **Booking cancellation** — Mark the seat as available in the database when a booking is canceled.
- **QR code validation** — Verify that a ticket is valid and prevent it from being used twice.

## Danya — Interface, films, and search

### Required

- **Film search and filters** — Let users search for films and filter by genre, age rating, and other criteria.
- **Genre and popular film tabs** — Provide tabs for browsing films by genre and finding popular titles.
- **Navigation bar** — Provide a top menu for moving between pages.
- **Kinkepilet (gift ticket)** — Let customers purchase a gift ticket.
- **Main film page** — Show posters, descriptions, and trailers before users proceed to buy tickets.

### Additional

- **Favorites** — Let users save favorite films to their accounts.
- **Upcoming releases** — Create a dedicated page for films coming soon.
- **Reviews and ratings** — Let users leave comments and ratings, and display each film’s average rating.

## Misha — Admin panel

### Required

- **Admin page** — Provide a management panel with separate administrator accounts.
- **Showtime creation** — Let administrators schedule a film by selecting a hall, date, and time.
- **Film creation** — Let administrators add films through the admin panel.
- **Film editing** — Let administrators update a film’s title, description, poster, runtime, and genre.

### Additional

- **Cinema statistics** — Show booking counts, popular films, and attendance.
- **Pricing management** — Let administrators set prices by ticket category.
- **User management** — Let administrators view accounts, manage Admin and User roles, and block users.

## Richi — User accounts and account pages

### Required

- **Minu piletileht (My Tickets)** — Provide a page listing all of a user’s tickets.
- **Language settings** — Let users switch between Estonian, Russian, and English.
- **Mobile layout** — Adapt the site for phones and tablets.
- **Log in and sign up** — Provide account registration and secure sign-in.
- **Age restrictions** — Check whether users meet the age requirements for age-rated films.
- **User preferences** — Let users select favorite genres and exclude specific films from their recommendations.

### Additional

- **User profile** — Let users edit their name, email address, date of birth, and settings.
- **Viewing history** — Show each user’s past and upcoming screenings.
- **Password reset** — Let users reset a forgotten password by email.

## Shared team goals

- **MariaDB integration** — Store films, showtimes, halls, seats, users, tickets, and bookings in MariaDB.
- **Hosting** — Deploy the frontend, backend, and database.
- **End-to-end integration** — Verify that the interface, server, and database work together.
- **Testing and fixes** — Test bookings, authentication, admin features, and mobile layouts, and fix any issues found.
- **Project presentation** — Demonstrate the working site and explain its features.

## Task summary

| Team member | Required | Additional | Total |
| --- | ---: | ---: | ---: |
| Lera | 3 | 3 | 6 |
| Danya | 5 | 3 | 8 |
| Misha | 4 | 3 | 7 |
| Richi | 6 | 3 | 9 |
| **Total** | **18** | **12** | **30** |

The team also has five shared goals listed above.

## Team coordination

- **Lera and Misha** coordinate halls, showtimes, and prices.
- **Lera and Richi** connect tickets to user accounts.
- **Danya and Misha** coordinate film, genre, and upcoming release data.

The team plans to complete the required features and integration first, then work on the additional features.
