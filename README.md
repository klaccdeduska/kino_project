# BUBLIKI Cinema

**English** · [Eesti](README.et.md) · [Русский](README.ru.md)

## English

BUBLIKI is a student cinema web app. Browse the seeded catalogue of 126 films, sign in to book seats, and print demo tickets. MariaDB tracks booking and seat availability. My Tickets displays printable order details saved in the current browser. Demo checkout charges no money.

### First run

Install Node.js 24.12 or later, Git and Docker Desktop with Compose v2. Start Docker Desktop. Run these commands from the project root after cloning.

```sh
git clone https://github.com/klaccdeduska/kino_project.git
cd kino_project
npm run setup
npm run dev
```

Open [the site](http://localhost:5173). If PowerShell blocks npm, use `npm.cmd`.

### Try the demo

Open a film, pick a future session and choose seats. Sign in to confirm the demo booking and view the printable tickets. The standard demo refresh starts tomorrow in Tallinn time and uses 30-day and 70-day windows. Run `npm run db:refresh-sessions` to refresh it, or `npm run db:schedule-expansion` to schedule one showing for each of 50 selected expansion films without an upcoming showing.

Owners and administrators can manage films and screenings. The owner can also grant and revoke administrator access. Ticket admission uses a separate screen and staff key. [Admin panel](http://localhost:5173/admin) · [Ticket admission](http://localhost:5173/ticket-check) · [First owner and admin instructions](docs/README.md#admin-panel)

[More commands, checks and troubleshooting](docs/README.md#english) · [SRS](SRS.md)

### Load testing

| Participant | Tool | Level | Scenario |
| --- | --- | --- | --- |
| Richard | k6 | API | Concurrent requests for the screenings list |
| Lera | Artillery | API | Concurrent attempts to book the same seat |
| Misha | [sysbench](docs/testing/sysbench.md) | Database | Concurrent upcoming screenings queries by film |
| Dania | mysqlslap | Database | Query performance with and without an index |

## Eesti

[Ava eestikeelne README](README.et.md).

<a id="russian"></a>

## Русский

[Открой README на русском](README.ru.md).
