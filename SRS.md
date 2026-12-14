# Software Requirements Specification (SRS)

**BUBLIKI — Cinema Web Application**

**Project authors:** Daniil Janot, Richard Džikia, Mihhail Burov and Valeria Motorenko

**Version:** 1.2 · 14 December 2026

## 1. Introduction

### 1.1 Purpose

This specification defines what the BUBLIKI student cinema application must do and how the team will verify it before the demo release.

### 1.2 Scope

BUBLIKI lets visitors find films and browse upcoming screenings. Signed-in customers can choose seats and ticket categories, complete a simulated purchase, and print their tickets. Visitors can also browse cinemas, the programme and upcoming release previews, read reviews and save favourites. Signed-in customers can post reviews and retrieve their ticket history across browsers. Administrators and owners manage the catalogue, screenings and ticket prices and can check admission. Staff can check admission through a separate screen. Real payments and gift card sales are outside the demo scope.

## 2. General Description

### 2.1 Product Perspective

The Vue 3 and TypeScript client reads the catalogue and schedule from the NestJS API. MariaDB stores the catalogue, venues, halls, screenings, accounts, favourites, reviews, ticket pricing, booking orders and booked seats. Browser local storage holds the checkout draft, guest favourites and a local copy of printable order details. My Tickets retrieves account orders from the API. The project includes 126 seeded films, including 99 catalogue additions. Seeded artwork is served from the frontend and artwork uploaded through the panel is served by NestJS.

### 2.2 Product Features

- Movie catalogue with search, genre filters and an upcoming-screenings view. The featured carousel uses short teasers and keeps a consistent height at each layout breakpoint.
- Seven-day programme, cinema directory and hall showtimes, with language, subtitles and screening format.
- Upcoming release details, gift card previews, favourites and film reviews with star ratings and spoiler controls.
- Shared seat availability, per-seat ticket categories, a timed checkout, order cancellation and printable tickets with unique QR codes.
- Account registration, sign-in, profile editing, language preferences and sign-out.
- Admin overview and booking rankings, administrator assignment by the owner, film editing, screening management, ticket pricing and ticket admission.
- Ticket admission by staff key, demo schedule generation and database maintenance.

### 2.3 User Classes and Characteristics

- **Visitor** browses the catalogue and showtimes in a supported browser.
- **Account holder (`user`)** manages their profile and completes demo purchases after signing in.
- **Administrator (`admin`)** views the admin overview and manages films and screenings.
- **Owner (`owner`)** can also grant and revoke administrator access.
- **Ticket attendant** checks admission with the staff key on the ticket-check screen.
- **Project maintainer** prepares demo data, refreshes the schedule and checks deployment.

### 2.4 Operating Environment

Local development requires Node.js 24.12 or later, Git, and Docker with Compose. The documented defaults use frontend port 5173, API port 3000 and MariaDB host port 3308. Release acceptance covers desktop Chrome and Firefox plus mobile Safari. Record the tested browser versions with the results.

### 2.5 Design and Implementation Constraints

The documented setup applies Prisma migrations to a fresh MariaDB database and imports demo data. The API uses mysql2, and setup has a legacy SQL path for older databases. [Setup instructions](README.md) · [Database upgrade notes](docs/upgrade-notes.md) Redis is supplied by the local Compose configuration. Current catalogue and session queries read MariaDB directly. Checkout runs in the same browser and origin that created the draft. Targets in §4 are release acceptance criteria and require verification.

## 3. Functional Requirements

| ID | Area | Requirement |
| --- | --- | --- |
| FR-01 | Movie listings | Show film titles, genres, runtimes, age ratings and available posters. Allow case-insensitive search and genre filtering. All Movies shall include films without scheduled screenings, and Now Showing shall include films with future screenings. Featured banners shall show short teasers and share one height at each layout breakpoint. The film page shall show the full description and available wide artwork and trailer. |
| FR-02 | Showtimes | For the selected film, list only sessions with a start time later than the database clock, in ascending start order. Each entry shall show date, time, hall, spoken language, available subtitles and format. Selecting a date shall show sessions for that date only. A session lookup shall return HTTP 404 when the session has started, does not exist or belongs to another film. |
| FR-03 | Seat selection | Show the selected hall's seat layout and let visitors select and deselect available seats. Disable seats reported as booked by the server, require both seats of a double pair, and require at least one seat to continue. |
| FR-04 | Checkout and pricing | Issue a signed checkout window lasting at most 15 minutes and ending by showtime. Preserve the active deadline when the customer reloads or edits seats. Show EUR totals using Standard or VIP seat prices and the selected Adult, Child, Student or Senior category. Apply the configured Child, Student and Senior discounts to the applicable base price. |
| FR-05 | Demo purchase | Require sign-in to confirm a booking. The server shall validate the active screening, checkout token and availability, then record the order and reserve all requested seats together. Prevent duplicate purchases of the same seats across browsers. Retrying the same confirmed order with the same account, credentials and seats shall reuse its ticket codes while the screening is still upcoming. |
| FR-06 | Tickets | Show one printable ticket per seat with film, date, time, venue, hall, seat, category and a unique admission QR code. My Tickets shall retrieve the signed-in account’s orders across browsers. Keep the saved ticket details and order total after later price changes. |
| FR-07 | Accounts | Allow registration using a valid email and a password at least eight characters long and at most 72 UTF-8 bytes, reject a duplicate email and allow sign-in with valid credentials. An authenticated user shall be able to read their own profile and update name, date of birth and language through the API. Signed-out requests to read or update the profile shall return HTTP 401. Signing out shall clear the browser's authentication cookie. |
| FR-08 | Schedule maintenance | The standard refresh shall propose screenings beginning tomorrow in Tallinn time, with 30-day and 70-day windows for the original demo groups. Preserve existing rows, fill eligible schedule gaps and skip conflicts and removed slots. Repeating refresh on the same day with unchanged inputs shall add no duplicates. A separate local command shall schedule one upcoming showing for each of 50 selected expansion films without an upcoming showing. |
| FR-09 | Admin access | At `/admin`, show a summary of films, future screenings and accounts to administrators and owners. The panel shall offer separate management sections and booking rankings by film, hall and start time for past and upcoming screenings. The server shall check the current database role on protected operations. Guests shall receive HTTP 401 and authenticated accounts without the required role shall receive HTTP 403. |
| FR-10 | Administrator management | Only the owner shall look up an account by exact email and grant or revoke administrator access. The panel shall not change the owner role. Changing a role shall invalidate that account's existing login sessions and password-reset tokens. |
| FR-11 | Film management | Administrators and owners shall create and edit film metadata, a teaser of up to 120 characters, a full description, an optional trailer, a vertical poster and a wide image. Require both images for creation. Preserve existing files on edit unless replaced. Accept JPEG, PNG and WebP up to 5 MB per file and validate orientation. Prevent a runtime increase that would create a new overlap with an upcoming screening. |
| FR-12 | Screening management | Administrators and owners shall browse film and screening tables, filter screening choices by date and hall, and prefill new screenings from existing showtimes. Create sessions in Tallinn local time with a film, cinema hall, language, optional subtitles and format. Enforce the supported format for 3D-only halls. The server shall reject invalid or past starts and overlaps for the full runtime in the same hall. Remove only future screenings without seats or orders in their booking history, and retain an exclusion so the same demo slot is not recreated. |
| FR-13 | Order cancellation | An order may be cancelled by its signed-in owner or with a valid cancellation token before showtime if none of its tickets has been used. Release the booked seats for repurchase, retain the cancelled order and reject admission with its former codes. |
| FR-14 | Ticket admission | Validate an individual ticket code with the configured staff key at `/ticket-check` or with administrator or owner credentials in the admin panel. Allow admission from 30 minutes before showtime until the screening ends. Accept each ticket at most once and reject incorrect keys, cancelled, unknown and previously used tickets. |
| FR-15 | Programme and cinemas | Show a seven-day programme with date, genre and title filters. List cinemas and their halls, and show upcoming screenings for the selected hall. Show cinema and hall on each relevant screening and booking view. |
| FR-16 | Release and gift card previews | List upcoming releases separately and open their detail pages. Show gift card denominations and details, with sales marked as coming soon. |
| FR-17 | Film reviews | Allow public reading and signed-in posting of reviews with 1–2,000 characters, a whole-number rating from 1 to 5 and an optional spoiler flag. Display the author and date, hide flagged review text until revealed, and validate inputs at the API. |
| FR-18 | Price administration | Administrators and owners shall view and set Standard and VIP base prices and Child, Student and Senior discounts in EUR. Validate whole cents from 0 to 100,000 and reject discounts exceeding either base price. New orders shall use server-calculated prices. |
| FR-19 | Age restrictions | At confirmation, the server shall use the account’s date of birth and the date of the screening to check the film’s age rating. Reject missing dates of birth and underage customers for restricted films and explain how to update the profile when a birth date is missing. Films rated All may be purchased without a birth date. |
| FR-20 | Favourites | Let visitors add and remove catalogue films and upcoming releases and browse them on the favourites page. Persist guest favourites in their browser and signed-in favourites on their account. Keep guest and account lists separate. |

## 4. Non-Functional Requirements

| ID | Area | Release acceptance criterion |
| --- | --- | --- |
| NFR-01 | Performance | On the documented local stack with seeded data, at least 95% of 50 sequential requests to each of the catalogue and session-list endpoints shall complete in 500 ms or less after five warm-up requests per endpoint. |
| NFR-02 | Security | Account passwords shall be stored as bcrypt hashes and omitted from API responses. The authentication cookie shall have the HttpOnly attribute and, on a shared HTTPS deployment, the Secure attribute. A validly formatted sign-in request with an unknown email or incorrect password shall return HTTP 401 without issuing a cookie. |
| NFR-03 | Usability | At viewport widths of 390 and 1280 CSS pixels, the catalogue-to-ticket flow shall be operable without horizontal scrolling of the page. The navigation, programme and catalogue shall adapt to the viewport. The interface shall support English, Estonian and Russian. A keyboard-only user shall be able to select a session and seat, choose a category and confirm a demo order with visible focus throughout. |
| NFR-04 | Reliability | A saved order shall remain visible after refreshing and after signing in to the same account in another browser. If confirmation fails or the response is lost, the UI shall offer a recoverable error. Retrying a confirmed order shall not create a second order. |
| NFR-05 | Scalability | With 10 parallel clients each requesting the seeded catalogue and one film's session list five times, all 100 responses shall succeed and at least 95% shall complete within 1 second on the documented local stack. |
| NFR-06 | Privacy and compliance | Use synthetic account information for classroom acceptance. Before collecting real user data, publish a privacy notice describing purposes, legal bases, retention and a contact point. Before release with real data, demonstrate that a test user can request access, correction and erasure, record the outcome within one month and document any applicable exception. See [GDPR Articles 12–17](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng). |
| NFR-07 | Payment safety | Every checkout shall display a demo notice before confirmation. Checkout shall have zero payment-card fields, contact zero payment providers and charge zero money. |

## 5. System Models

### 5.1 Use Case Diagram

~~~mermaid
flowchart LR
    visitor[Visitor]
    account[Account holder]
    admin[Administrator]
    owner[Owner]
    staff[Ticket attendant]
    maintainer[Project maintainer]
    subgraph BUBLIKI
        browse([Browse films and showtimes])
        seats([Choose seats and categories])
        favorites([Save favourites])
        reviews([Read and post reviews])
        pricing([Manage ticket prices])
        buy([Confirm demo purchase])
        tickets([View and print tickets])
        profile([Sign in and manage profile])
        films([Create and edit films])
        manage([Create and remove screenings])
        roles([Grant and revoke administrator access])
        admit([Check ticket admission])
        schedule([Refresh demo schedule])
    end
    visitor --> browse & seats & favorites
    account --> profile & buy & tickets & reviews & favorites
    admin --> films & manage & pricing & admit
    owner --> films & manage & roles & pricing & admit
    staff --> admit
    maintainer --> schedule
~~~

### 5.2 Sequence Diagrams

**Demo purchase**

~~~mermaid
sequenceDiagram
    actor V as Customer
    participant UI as Vue client
    participant API as NestJS API
    participant DB as MariaDB
    participant LS as Browser storage
    V->>UI: Select session and seats
    UI->>API: Request a signed checkout window
    API-->>UI: Token and deadline
    UI->>LS: Save draft, token and deadline
    V->>UI: Confirm demo purchase
    UI->>API: Submit authenticated booking with draft token and order ID
    API->>DB: Lock session, check age and availability, price and reserve seats
    alt Valid new booking or retry of the same order
        DB-->>API: Order snapshot and ticket codes
        API-->>UI: Order ID and ticket codes
        UI->>LS: Save printable order details and clear draft
        UI-->>V: Show printable tickets
    else Validation fails
        API-->>UI: Booking rejected
        UI-->>V: Show error and retain a recoverable draft
    end
~~~

**Schedule maintenance**

~~~mermaid
sequenceDiagram
    actor M as Maintainer
    participant S as Schedule refresh script
    participant DB as MariaDB
    M->>S: Run db:refresh-sessions
    S->>DB: Read movies, halls, existing sessions and removed-slot exclusions
    DB-->>S: Current scheduling data
    S->>S: Generate candidates for the 30-day and 70-day windows
    S->>DB: Insert eligible sessions
    S-->>M: Report refresh result
~~~

**Administer a screening**

~~~mermaid
sequenceDiagram
    actor A as Administrator or owner
    participant UI as Admin panel
    participant API as NestJS API
    participant DB as MariaDB
    A->>UI: Create or confirm removal of a screening
    UI->>API: Send action with sign-in cookie
    API->>DB: Verify the current role
    alt Role allowed and action valid
        API->>DB: Lock schedule and check overlaps or booking history
        API->>DB: Insert screening or record exclusion and remove screening
        API-->>UI: Success
        UI-->>A: Updated upcoming list
    else Role, time, overlap or booking check fails
        API-->>UI: Error with no schedule change
    end
~~~

### 5.3 Data Flow Diagram

~~~mermaid
flowchart LR
    V[Visitor] -->|Movie, session and seat choices| UI[Vue client]
    UI -->|Catalogue and session requests| API[NestJS API]
    API -->|Catalogue, schedules, reviews, favourites and orders| DB[(MariaDB)]
    DB -->|Movie, session and booking data| API
    API -->|Catalogue and showtime JSON| UI
    UI -->|Draft, guest favourites and local ticket details| LS[(Browser local storage)]
    LS -->|Draft and saved tickets| UI
    UI -->|Showtimes and tickets| V
    M[Maintainer] -->|Run schedule refresh| S[Project script]
    S -->|Schedule updates| DB
    A[Owner or administrator] -->|Manage catalogue and screenings| UI
    UI -->|Protected administrative requests and artwork| API
    API -->|Uploaded images| FS[(Artwork directory)]
~~~

## 6. External Interface Requirements

### 6.1 User Interfaces

Provide catalogue, film and release details, programme, cinema directory, favourites, gift card previews, booking, checkout, tickets, ticket history, profile, registration and sign-in screens. The booking screen shall identify the selected hall and session. The payment screen shall show the countdown, categories and total before confirmation. The admin panel shall expose the actions allowed by the current role. The separate ticket-check screen shall accept a staff key and ticket code.

### 6.2 Hardware Interfaces

Support standard keyboard, pointer and touch input through the browser. Ticket printing shall use the browser print dialog with an available printer or PDF output.

### 6.3 Software Interfaces

- Movie API uses `GET /api/movies`, `GET /api/movies/:id`, `GET /api/movies/:id/sessions` and `GET /api/movies/:id/sessions/:sessionId`.
- Account API uses `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `PUT /api/auth/profile` and `POST /api/auth/logout`.
- Checkout, booking and cancellation use the `checkout`, `bookings` and `bookings/:orderId/cancel` POST routes under `/api/movies/:id/sessions/:sessionId`. Admission uses `POST /api/tickets/admit`.
- The admin overview uses `GET /api/admin/overview`. Owner-only account lookup and role changes use `POST /api/admin/accounts/lookup` and `PUT /api/admin/accounts/role`.
- Film creation and editing use `POST /api/admin/movies` and `PUT /api/admin/movies/:id`. Screening tools use `GET /api/admin/sessions/halls`, `GET /api/admin/sessions?movieId=…`, `POST /api/admin/sessions` and `DELETE /api/admin/sessions/:id`.
- Public discovery uses `GET /api/programme`, `GET /api/cinemas` and `GET /api/cinemas/:cinemaId/halls/:hallId/sessions`. Film reviews use GET and POST under `/api/movies/:id/reviews`.
- Account ticket history uses `GET /api/tickets/my`, `GET /api/tickets/my/:sessionId/:orderId` and `POST /api/tickets/my/:sessionId/:orderId/cancel`. Account favourites use GET on `/api/favorites` and PUT and DELETE on `/api/favorites/:key`.
- Administrators use `GET /api/admin/statistics`, `GET /api/admin/sessions/table`, GET and PUT on `/api/admin/pricing` and `POST /api/tickets/admit/admin`.
- MariaDB persists account orders, favourites, reviews and pricing alongside the catalogue and schedules. Browser storage persists drafts, guest favourites and a local copy of printable ticket details. Uploaded files are served under `/api/movie-artwork/`.

### 6.4 Communication Interfaces

API requests and responses use JSON, with multipart form data for film edits and uploads and image responses for artwork. Local development uses localhost HTTP and the frontend's API proxy. Shared deployments shall serve browser and API traffic over HTTPS.

## 7. Testing and Validation

### 7.1 Test Cases

Use a disposable test database, a clean browser profile, synthetic accounts and future sessions. For deadline tests, control the browser clock or use an expired draft fixture. For load tests, report the host specifications, build and seed size.

| Test | Requirements | Procedure and expected result |
| --- | --- | --- |
| TC-01 | FR-01, FR-02 | Seed two films in different genres plus past and future sessions. Check card fields, mixed-case title and genre search, filter results, date filtering and chronological showtimes. Request past, unknown and wrong-film session IDs and expect 404 for each. |
| TC-02 | FR-03, FR-04 | Select and deselect seats, test a double pair, and verify a seat booked in a second browser is disabled. Check all four ticket categories and their totals. Verify the deadline survives edits and reloads and ends no later than showtime. |
| TC-03 | FR-05, FR-06, NFR-04, NFR-07 | Confirm a signed-in order, inspect the unique codes and print preview, and sign in from a second browser to verify My Tickets. Check that a different account cannot retrieve the order. Test a signed-out attempt, expired draft, started screening and seat conflict. Simulate losing a confirmation response and verify a successful retry returns the same codes. Inspect the checkout UI and network traffic for payment safety. |
| TC-04 | FR-07, NFR-02 | Register a test account, retry the same email, test invalid and valid passwords, inspect the stored hash and cookie attributes, and update and read back the profile. After logout verify the cookie is cleared and both profile operations return 401. |
| TC-05 | FR-08 | Run `node scripts/test-refresh-sessions.mjs` to check the date windows, repeatability, conflict handling and removed-slot exclusions. In a disposable database seeded with the expanded catalogue, run the expansion scheduler twice and verify that all 50 selected films have an upcoming showing with no duplicates or hall overlaps. |
| TC-06 | NFR-01, NFR-05 | Run the sequential and parallel request workloads in §4. Record latency percentiles and response counts and compare with both thresholds. |
| TC-07 | NFR-03 | Complete a demo order at 390 and 1280 CSS pixels. Check page overflow and repeat with keyboard only. Run browser smoke checks in desktop Chrome and Firefox and mobile Safari. |
| TC-08 | NFR-06 | Confirm classroom testing uses synthetic records. For a deployment with real data, review the published notice and exercise access, correction and erasure on a synthetic account before opening registration. |
| TC-09 | FR-09, FR-10 | Open the panel as a guest, a regular user, an administrator and an owner. Check access enforcement in the API. As owner, look up a test account, grant and revoke access, and verify that its old login cookie stops working after each change. Attempt to change the owner role and expect refusal. |
| TC-10 | FR-01, FR-11 | Create a test film with two valid images and verify it appears in the catalogue. Check the short banner and the full detail description. Edit text without replacing either image, then replace only the poster. Test invalid artwork and a runtime increase that would create a hall conflict. |
| TC-11 | FR-12 | Create a future screening in the panel and verify it on the public film page. Attempt a past start, two concurrent overlapping requests, and removal of a screening with booking history. Remove an unbooked screening, refresh the demo schedule, and verify the same slot stays excluded. |
| TC-12 | FR-13, FR-14 | Cancel an unused order before showtime and verify its seats reopen. Within the admission window, check a valid code twice and verify only the first attempt works. Try a cancelled code, an incorrect key and a code outside the window. Verify cancellation fails for an order with an admitted ticket. |
| TC-13 | FR-15, FR-16, NFR-03 | Browse each programme date, combine title and genre filters, and verify cinema and hall showtimes. Open a release preview and inspect gift card details with sales unavailable. Repeat navigation at mobile and desktop widths in English, Estonian and Russian. |
| TC-14 | FR-17 | Read reviews as a guest and verify posting requires sign-in. Post a normal and a spoiler review, verify the rating and author, and reveal the spoiler explicitly. Reject an empty review, more than 2,000 characters and a rating outside 1–5. |
| TC-15 | FR-04, FR-06, FR-18 | Change both seat prices and the discounts through the admin panel. Compare checkout and stored totals for different seat and category combinations. Reject invalid or unauthorised updates and check that previously issued tickets retain their prices. |
| TC-16 | FR-19 | Try a restricted film with no birth date, a customer below the minimum age on the screening date and a customer who reaches the minimum age on that date. Check that an All-rated film allows a purchase without a birth date. |
| TC-17 | FR-20 | Add and remove a film and an upcoming release as a guest and verify persistence after reload. Sign in, save an account favourite, then verify it in a second browser. Sign out and check that the guest list is restored. |
| TC-18 | FR-09, FR-12, FR-13, FR-14 | Check the past and upcoming booking rankings, filter the screening list and prefill a new 3D screening. Check valid admission in the admin panel and reject admission for a regular account. Cancel an eligible order from My Tickets and book the released seats again. |

### 7.2 Validation Criteria

Before accepting the demo release, run TC-01 through TC-18 for the applicable deployment and record the commit, environment, expected and actual results, and pass/fail status. Mark the real-data checks in TC-08 as not applicable for a synthetic-only demo. Acceptance requires all applicable checks to pass. Retest each failed case after the fix and retain its evidence.

## 8. Maintenance and Support

### 8.1 Maintenance Procedures

Use the project guide for setup, first-owner provisioning, schedule commands and schema updates. Back up the database and uploaded artwork together, and verify that both can be restored. Check the catalogue, a future screening and authorized access to the panel after each update. Run TC-05 against a disposable database when refresh logic changes. [Project guide](docs/README.md#english) · [Database upgrade notes](docs/upgrade-notes.md)

### 8.2 Support and Helpdesk

Record defects in [GitHub Issues](https://github.com/klaccdeduska/kino_project/issues) with the affected requirement ID, browser, commit, reproduction steps, and expected and actual behaviour. Keep passwords, cookies and personal data out of public reports.

## 9. Appendices

### 9.1 Glossary

| Term | Meaning |
| --- | --- |
| SRS | Software Requirements Specification |
| GDPR | General Data Protection Regulation |
| Screening / session | A scheduled showing of a film in a specific hall at a specific time. |
| Checkout draft | The selected seats and categories together with their session and expiration time. |
| Demo order | A simulated booking recorded in MariaDB with printable ticket details linked to the purchasing account. |
| FR / NFR / TC | Functional requirement, non-functional requirement and test case. |

### 9.2 Revision History

| Version | Date | Changes |
| --- | --- | --- |
| 1.0 | 2026-11-23 | Initial specification for the BUBLIKI demo release. |
| 1.1 | 2026-12-04 | Expanded catalogue and local artwork, database-backed booking and admission, administrative roles, film and screening management, and updated acceptance tests. |
| 1.2 | 2026-12-14 | Updated cinema and programme discovery, release and gift card previews, favourites, reviews, account ticket history, age checks, pricing, administration, localisation and acceptance tests. |
