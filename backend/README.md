# BUBLIKI backend

[English](#english) · [Eesti](#eesti) · [Русский](#русский)

## English

The NestJS API serves movies, sessions and accounts. See the [Prisma practice guide](../docs/prisma.md) for schema, relations and typed query exercises, or the [project README](../README.md#english) to start the full project.

### Ticket admission

Open `/ticket-check` on the cinema site and enter the staff key from `TICKET_STAFF_KEY` in the backend environment. Local setup generates a key in `backend/.env`. Use a keyboard-mode QR scanner or paste the code printed under the ticket. Admission opens 30 minutes before showtime and closes when the screening ends. Only tickets issued after migration 7 have admission codes.

## Eesti

NestJS API teenindab filmikataloogi, seansse ja kasutajakontosid. Vaata [projekti käivitusjuhendit](../README.md#eesti) või [Prisma harjutust](../docs/prisma.md).

## Русский

API на NestJS обслуживает каталог, сеансы и аккаунты. См. [запуск проекта](../README.md#russian) и [практику Prisma](../docs/prisma.md).
