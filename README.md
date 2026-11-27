# T-World Module Service

Backend for the Tongston full stack assessment: a TypeScript Express API on MongoDB with
content CRUD, and the foundation for the AI summarisation, token ledger and media flows.

This branch (`foundation-and-content`) delivers stage 1 and 2 of the build plan: the app
skeleton, environment config, the six data models with their indexes, JWT auth with roles,
the seed script, and the content module with search, tags, pagination, soft delete and
ownership rules.

## Stack

- Node 22, TypeScript, Express 4, Mongoose 8
- MongoDB 7 running as a single node replica set (`rs0`) so transactions work
- zod for env, body, query and param validation
- JWT access and refresh tokens, bcrypt password hashes at cost 12
- pino structured logs with a request id per request
- Jest and Supertest against a real in-memory MongoDB replica set

## Layout

```
api/
  src/
    core/
      config.ts        zod env parsing, fail fast
      db.ts            connection, index creation, ping
      errors.ts        AppError and the frozen error code table
      logger.ts        pino logger with redaction
      http/            async handler, response envelope helpers
      middleware/      request id, request log, auth, role, validate, rate limit, errors
      auth/            token signing, password hashing, ownership helper
    modules/
      auth/            register, login, refresh, me
      users/           admin user list and manual token grant
      content/         the content module (model, repo, service, controller, routes)
      ai/              ai_runs model (the run flow lands in stage 3)
      tokens/          token_transactions and contract_conversions models, ledger helpers
      media/           media_assets model (upload and promote land in stage 4)
      health/          liveness and readiness
    app.ts             middleware order and routers
    server.ts          bootstrap, indexes, graceful shutdown
  scripts/seed.ts      idempotent demo seed
  tests/               integration and unit suites
  Dockerfile
docker-compose.yml     mongo replica set, init step and the API
.env.example           every variable the app reads
```

`web/` (the Vite React admin UI) is stage 5 of the plan. Task 1 suggests starting the
frontend from `nextjs-boilerplate`; the build plan resolves that by using the boilerplate
only for palette and Tailwind conventions while the app itself stays Vite + React.

## Quick start

```bash
cp .env.example .env          # replace the two JWT secrets with 32+ byte values
docker compose up -d mongo mongo-init
cd api && npm ci
npm run seed
npm run dev                   # http://localhost:4000
```

Or run the whole stack in Docker:

```bash
cp .env.example .env
docker compose up --build -d
docker compose run --rm api node dist/scripts/seed.js
```

Check it:

```bash
curl http://localhost:4000/health/live
curl http://localhost:4000/health/ready
curl -X POST http://localhost:4000/api/v1/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"admin@tworld.test","password":"change-me"}'
```

Seeded accounts: `admin@tworld.test` (admin, 100 tokens) and `tunde@tworld.test` (user,
25 tokens). Passwords come from `DEMO_ADMIN_PASSWORD` and `DEMO_USER_PASSWORD`.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | tsx watch server |
| `npm run build` | compile to `dist/` |
| `npm start` | run the compiled server |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | eslint over src, scripts and tests |
| `npm test` | jest, in band, with an in-memory replica set |
| `npm run seed` | reset the demo data |

## API

Base path `/api/v1`. Success is `{ data, meta: { requestId, ... } }`, failure is
`{ error: { code, message, details, requestId } }`. List responses add `page`, `limit`,
`total` and `totalPages` to `meta`. Every response carries `X-Request-Id`.

| Method | Path | Role | Purpose |
| --- | --- | --- | --- |
| POST | `/auth/register` | public | create a user, return tokens |
| POST | `/auth/login` | public | email and password, return tokens |
| POST | `/auth/refresh` | public | rotate the refresh token |
| GET | `/auth/me` | any | profile and balance |
| GET | `/admin/users` | admin | list users with balances, page and search |
| POST | `/admin/users/:id/tokens` | admin | manual token grant (source MANUAL) |
| POST | `/content` | admin | create an item |
| GET | `/content` | any | list with `q`, `tag`, `page`, `limit`, `sort` |
| GET | `/content/:id` | any | one item plus its latest AI run summary |
| PATCH | `/content/:id` | admin or owner | edit title, body or tags |
| DELETE | `/content/:id` | admin | soft delete |
| GET | `/health/live` | public | process is up |
| GET | `/health/ready` | public | pings Mongo, 503 when it is down |

Error codes are fixed by the spec (appendix A): `VALIDATION_ERROR 422`, `UNAUTHENTICATED
401`, `FORBIDDEN 403`, `NOT_FOUND 404`, `EMAIL_IN_USE 409`, `INSUFFICIENT_TOKENS 409`,
`RATE_LIMITED 429`, `INTERNAL_ERROR 500`, and the rest of the table in `core/errors.ts`.

### Content list

```
GET /content?q=ledger&tag=engineering&page=1&limit=20&sort=-createdAt
```

`q` uses the Mongo text index over `title` (weight 5) and `body`. `tag` is an exact,
lowercased match. `sort` accepts `-createdAt`, `createdAt`, `-updatedAt`, `updatedAt`,
`title`, `-title`. Every sort ends with `_id` ascending so paging is deterministic.
Soft deleted rows are excluded everywhere; `DELETE` only sets `deletedAt`.

### Auth

Access tokens last 30 minutes, refresh tokens 7 days. The refresh token is stored as a
sha256 digest and rotated on every use, so a replayed token is refused. The role is read
from the database on every request, never trusted from the token.

## Data model and indexes

All collections use `createdAt` and `updatedAt`. Object ids are exposed as `id`.

| Collection | Key indexes |
| --- | --- |
| `users` | unique `email`, `role` |
| `content_items` | text on `title` and `body`, `tags + createdAt`, `createdBy + createdAt`, partial index on live rows (`deletedAt: null`) |
| `ai_runs` | `userId + createdAt`, `contentId + createdAt`, `status + createdAt` |
| `token_transactions` | unique sparse `idempotencyKey`, `userId + createdAt`, `referenceId` |
| `contract_conversions` | unique `txHashMock`, `userId + createdAt`, `status` |
| `media_assets` | `ownerId + createdAt`, `status + purgeAfter` |

Indexes are created explicitly by `ensureIndexes()` on boot and in the seed, and the test
suite asserts every one of them from `getIndexes()`.

## Ledger foundation

`modules/tokens/ledger.service.ts` exposes `awardTokens()` and `debitTokens()`. Both move
the cached balance and insert the ledger row inside one MongoDB transaction, and both take
an idempotency key so a retry returns the stored result instead of writing twice.
`debitTokens` uses a conditional update (`tokenBalance >= amount`) which is the concurrency
guard the conversion flow will rely on. The admin manual grant is the first consumer.

## Environment

Every variable is validated by zod at boot; a bad value stops the process with a readable
message. See `.env.example` for the full list. The two JWT secrets must be at least 32
characters, and `MONGODB_URI` must point at a replica set for the token flows.

## Tests

```bash
cd api && npm test
```

The suite boots one in-memory MongoDB replica set per file (`mongodb-memory-server`), so it
needs no local Docker and no cloud keys. It covers the auth flows and role changes,
content CRUD and search, index creation, the seed, the ledger helpers (including two
parallel full-balance debits where only one can win) and the request log line.

## Known limitations

- The AI summarisation, conversion, withdrawal and media flows are later stages; their
  models and indexes exist now so those stages do not migrate anything.
- The seed covers the foundation slice (two users, twelve content items). Runs, ledger rows,
  conversions and media seed data arrive with their modules.
- The frontend (`web/`) is stage 5.
