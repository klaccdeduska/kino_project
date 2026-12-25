# BUBLIKI Cinema

**English** · [Eesti](README.et.md) · [Русский](README.ru.md)

## English

BUBLIKI is a student cinema web app available in English, Estonian and Russian. Explore the seeded catalogue of 126 films, browse the seven-day programme and find showtimes by cinema and hall. The site also shows upcoming release previews and supports demo gift cards.

### First run

Install Node.js 24.12 or later, Git and Docker Desktop with Compose v2. Start Docker Desktop. Run these commands from the project root after cloning.

```sh
git clone https://github.com/klaccdeduska/kino_project.git
cd kino_project
npm run setup
npm run dev
```

Open [the site](http://localhost:5173). If PowerShell blocks npm, use `npm.cmd`.

**On subsequent starts**, open Docker Desktop and run just `npm run dev` from the project root. The first start each day refreshes the demo schedule. Run `npm run db:refresh-sessions` to refresh it manually.

After dependency or migration changes, stop the servers and run `npm run setup`. It skips packages already up to date. Run `npm run setup -- --clean` to reinstall both dependency trees.

### Try the demo

Sign in and open Gift cards to buy a €10, €20 or €50 demo card. Use one card per booking and pay any difference at demo checkout. Cancellations restore the amount to the original card without extending its six-month validity. To give an unused card to someone else, create a single-use code and share it privately. The card stays reserved until the recipient claims it or you revoke the code.

Open a film, pick a future screening and choose seats and ticket categories. Sign in to confirm the demo booking. For age-restricted films, the app checks your profile date of birth against the screening date. My Tickets shows orders linked to your account, including when you sign in from another browser. Print tickets with individual admission QR codes, or cancel an eligible unused order before showtime. Demo checkout charges no money.

Save catalogue films and upcoming releases to Favourites. Guest favourites stay in the current browser and signed-in favourites follow the account. Anyone can read reviews. Sign in to post a review with a star rating and an optional spoiler warning.

The standard demo refresh starts tomorrow in Tallinn time and uses 30-day and 70-day windows. Run `npm run db:refresh-sessions` to refresh it, or `npm run db:schedule-expansion` to schedule one showing for each of 50 selected expansion films without an upcoming showing.

Owners and administrators can manage films and screenings, set Standard and VIP ticket prices and category discounts, and view booking rankings by film, hall and start time. The owner can also grant and revoke administrator access. Check admission in the admin panel or use the separate ticket-check screen with a staff key. [Admin panel](http://localhost:5173/admin) · [Ticket admission](http://localhost:5173/ticket-check) · [First owner and admin instructions](docs/README.md#admin-panel)

[More commands, checks and troubleshooting](docs/README.md#english) · [SRS (Markdown)](SRS.md) · [SRS (PDF)](SRS.pdf)

## Eesti

[Ava eestikeelne README](README.et.md).

<a id="russian"></a>

## Русский

[Открой README на русском](README.ru.md).
