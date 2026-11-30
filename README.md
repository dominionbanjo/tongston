# T-World Module Service

A TypeScript Express API on MongoDB and a React admin UI for the Tongston full
stack assessment: content CRUD, AI summarisation with a real timeout and an
honest fallback, a five-token award written once inside a transaction, an
append-only token ledger with convert and withdraw, and a Cloudinary-to-S3
storage flow that uses real cloud providers by default with a mock switch for
the offline demo.



## Scope

**In scope in this repository**

- T-World content operations, AI summarisation, token ledger, conversions,
  withdrawals, media storage and the admin/staff web console.
- Optional Firebase identity exchange that syncs a verified Firebase account into
  MongoDB while keeping the local JWT session contract.
- Optional Web3 ownership proof (nonce + signed message), background job
  simulation, OpenAPI, CI, CodeQL, Dependabot and deployment blueprints.

**Deliberately outside this repository**

- Real chain custody, gas, wallets, fiat settlement, email verification,
  multi-tenancy, virus scanning and CDN invalidation. These are named in
  [Known limitations](#known-limitations-and-next-steps).

**Role mapping** — Node/Express/MongoDB API, React/Vite/Tailwind UI, TanStack
Query + Zustand, Firebase sync, Cloudinary → S3, GitHub Actions, CodeQL,
Dependabot, OWASP-aligned middleware, AI fallback/latency/rate-limit/caching,
prompt versioning, background jobs, Web3 signing exposure.

> **Live demo:** web at <https://tongston-psi.vercel.app>, API at
> <https://t-world-api-2wha.onrender.com> (Swagger at `/docs`, health at
> `/health/ready`). The API runs on a free Render instance, so the first request
> after an idle period can take up to a minute. The manual checklist is in
> [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md).

## Stack

| Layer | Choice |
| --- | --- |
| API | Node 22, TypeScript, Express 4, Mongoose 8 |
| Database | MongoDB 7, single node replica set `rs0` so transactions work |
| Validation | zod on every body, query and param |
| Auth | Local JWT access (30m) and rotating refresh (7d); optional Firebase ID-token exchange synced to MongoDB |
| AI | Provider interface: deterministic mock (default), OpenAI adapter behind env |
| Storage | StorageProvider interface: real Cloudinary → S3 by default, disk-backed mock switch |
| Jobs | In-process timers/interval runner: conversion settlement, AI award sweeper, media retention |
| Web | Vite 6, React 18, TypeScript, Tailwind, shadcn/ui, Radix, TanStack Query, Zustand, React Router |
| Tests | Jest, Supertest, `mongodb-memory-server` replica set |

## Quick start

```bash
cp .env.example .env          # replace the two JWT secrets with 32+ byte values
# Offline demo: set STORAGE_DRIVER=mock. Real storage needs Cloudinary + S3 keys.
docker compose up --build -d  # mongo replica set + init + API + web
docker compose run --rm api node dist/scripts/seed.js
```

Open `http://localhost:8080` (web), `http://localhost:4000/health/ready` (API) and
`http://localhost:4000/docs` (Swagger UI).

Run the API directly instead:

```bash
docker compose up -d mongo mongo-init
cd api && npm ci && npm run seed && npm run dev
cd web && npm ci && npm run dev   # http://localhost:5173, proxies /api and /mock-media
```

Seeded accounts:

| Account | Email | Password | Role | Starting balance |
| --- | --- | --- | --- | --- |
| Ada | `admin@tworld.test` | `change-me` (`DEMO_ADMIN_PASSWORD`) | admin | 4,700 |
| Tunde | `tunde@tworld.test` | `change-me` (`DEMO_USER_PASSWORD`) | user | 1,200 |

The seed also loads 12 content items (three owned by Tunde), 14 AI runs (10
succeeded, 2 fallback, 2 timeout), 20 ledger rows including two withdrawals, 5
conversions (confirmed, pending and withdrawn states) and 4 media assets (three
short term, one long term). Re-running it resets that state.

## Architecture

```
web (Vite SPA, shadcn/ui, TanStack Query)
        |  HTTPS, Bearer JWT, x-request-id
        v
Express app
  helmet + CSP · CORS allowlist · compression · request id · pino
  per-user response cache · rate limit · auth · role · zod · controller
        |
        v
  services (content, ai, tokens, media, auth, users)
     |                 |                  |
     v                 v                  v
  Mongo           AI provider        Storage provider
  (replica set)   mock | openai      cloudinary | s3 | mock
        |
        v
  in-process jobs (settle conversion, award sweeper, media retention)
```

### API layout

```
api/src/
  core/
    config.ts        zod env parsing, fail fast
    db.ts            connection, index creation, ping
    cache.ts         per-user GET cache + invalidation
    transaction.ts   withTransaction + transient retry
    money.ts         integer minor units and decimal formatting
    errors.ts        AppError and the frozen error code table
    http/            async handler, response envelope
    middleware/      request id, log, auth, role, validate, rate limit, errors
  modules/
    auth/            register, login, refresh, me
    users/           admin users and manual grant
    content/         content model, repo, service, controller, routes
    ai/              run model, providers, prompts, service
    tokens/          ledger, conversions, service, admin audit
    media/           assets, providers, promote, retention
    health/          live and ready
  jobs/              settlement timer + periodic job runner
  scripts/seed.ts    idempotent demo state
  scripts/reconcile.ts  ledger proof, non-zero exit on drift
  openapi.yaml       OpenAPI 3.1 contract, served at /openapi.yaml and /docs
```

### Web layout

```
web/src/
  components/ui/           shadcn primitives (button, card, dialog, select, tabs, table…)
  components/shared/
    layout/                AppShell, Sidebar, Header, mobile Sheet nav, Logo
    data-display/          DataTable (table → cards), StatusBadge, StatCard, EmptyData
    navigation/            PageHeader, Pagination, route guards
    form/                  FormField
    modals/                ConfirmDialog
  modules/
    auth/                  AuthProvider, authApi, LoginPage
    content/               contentApi, ContentTable, ContentFormDialog, list/detail pages
    ai/                    aiApi, AiPanel, RunTable, RunsPage
    tokens/                tokensApi, LedgerTable, ConversionTable, wallet/convert/withdraw
    media/                 mediaApi, MediaTable, upload + promote page
    admin/                 adminApi, UsersPage, GrantTokensDialog
  lib/                     api-client, query-client keys, formatters, cn
  types/api.ts             the one typed contract
  app/                     router, providers, 404
```

## API

Base path `/api/v1`. Success is `{ data, meta: { requestId, ...pagination } }`;
failure is `{ error: { code, message, details, requestId } }`. Every response
carries `X-Request-Id`; cached reads add `X-Cache: HIT|MISS` and `Age`.

| Method | Path | Role | Purpose |
| --- | --- | --- | --- |
| POST | `/auth/register` | public | create a user, return tokens |
| POST | `/auth/login` | public | email and password, return tokens |
| POST | `/auth/refresh` | public | rotate the refresh token |
| GET | `/auth/me` | any | profile and balance |
| GET | `/admin/users` | admin | users with balances, page and search |
| POST | `/admin/users/:id/tokens` | admin | manual grant, source MANUAL |
| POST | `/content` | admin | create content |
| GET | `/content` | any | list with `q`, `tag`, `page`, `limit`, `sort` |
| GET | `/content/:id` | any | one item plus its latest AI run |
| PATCH | `/content/:id` | admin or owner | edit title, body or tags |
| DELETE | `/content/:id` | admin | soft delete |
| POST | `/content/:id/ai/summarize` | any | summary, fallback and 5-token award |
| GET | `/ai/runs` | any | run history (admin may filter by `userId`) |
| GET | `/ai/runs/:id` | owner or admin | one run |
| GET | `/tokens/balance` | any | balance, lifetime earned, lifetime converted |
| GET | `/tokens/history` | any | ledger page, filter by type and date |
| GET | `/tokens/conversions` | any | conversion list with statuses |
| POST | `/tokens/convert` | any | convert tokens to `MOCK_USDT` or `MOCK_ETH` |
| POST | `/tokens/withdraw` | any | withdraw part or all of a confirmed conversion |
| GET | `/admin/tokens/ledger` | admin | all users, for audit |
| POST | `/admin/tokens/reconcile` | admin | compare cached balances to the ledger |
| POST | `/media/upload` | any | multipart upload to short term storage |
| GET | `/media?contentId=` | any | assets for a content item |
| GET | `/media/:id` | owner or admin | asset metadata |
| POST | `/media/:id/promote` | admin | copy to long term storage |
| GET | `/web3/nonce` | any | single-use nonce and exact message to sign (stretch) |
| POST | `/web3/verify-signature` | any | verify a signed message and bind the address (stretch) |
| GET | `/health/live` · `/health/ready` | public | liveness · Mongo ping |

Full contract: [`api/openapi.yaml`](api/openapi.yaml), served at `/docs` and
`/openapi.yaml`.

Error codes are fixed by the spec appendix A: `VALIDATION_ERROR 422`,
`UNAUTHENTICATED 401`, `FORBIDDEN 403`, `NOT_FOUND 404`, `EMAIL_IN_USE 409`,
`INSUFFICIENT_TOKENS 409`, `BELOW_MIN_CONVERSION 422`,
`CONVERSION_NOT_SETTLED 409`, `ALREADY_WITHDRAWN 409`, `AI_QUOTA_EXCEEDED 429`,
`AI_PROVIDER_ERROR 502`, `MEDIA_TOO_LARGE 413`, `UNSUPPORTED_MEDIA_TYPE 415`,
`CHECKSUM_MISMATCH 500`, `NONCE_USED 409`, `RATE_LIMITED 429`, `CONFLICT 409`,
`INTERNAL_ERROR 500`.

## Token economy

- Tokens are integers and can never go negative.
- A successful AI run pays a flat 5 tokens once, inside a transaction, with one
  `EARN` ledger row and idempotency key `ai:<runId>`.
- Timeout and provider 5xx return an extractive fallback with `tokensAwarded: 0`
  and `degraded: true`; a provider 4xx is `FAILED` and HTTP 502.
- Rates live in config: `MOCK_USDT` 100 tokens/unit, `MOCK_ETH` 20,000. Minimum
  conversion 100 tokens. Amounts are computed in integer minor units and
  formatted as strings (USDT 2 places, ETH 6).
- Conversion conditionally debits (`tokenBalance >= amount`) inside a
  transaction, writes the `CONVERT` row and the conversion, and settles
  PENDING → CONFIRMED after about a second.
- Withdrawal is allowed only for the owner's `CONFIRMED` conversion. The caller
  can withdraw part of the remaining asset amount or all of it; the status stays
  `CONFIRMED` until the remaining balance reaches zero, then becomes
  `WITHDRAWN`. A replay of a fully withdrawn conversion returns
  `409 ALREADY_WITHDRAWN` with the last hash, never a second hash.
- `WITHDRAW` rows are `unit: ASSET`, carry amount in asset minor units, and
  leave `balanceAfter` at the unchanged token balance. This is the one place the
  ledger mixes units, written down so nobody "fixes" it into a double debit.

### Proof of ownership (optional stretch)

`GET /web3/nonce` issues a single-use nonce and the exact message to sign.
`POST /web3/verify-signature` recovers the signer with `ethers.verifyMessage`,
compares it with the supplied address and binds the address to the caller on the
user document. The nonce is consumed atomically, so a replay is `409 NONCE_USED`;
an expired nonce, wrong message or mismatched signature is `422`. This is a
basic signed-message proof, not a wallet or custody integration.

### Background jobs

Three in-process jobs run from `jobs/runner.ts`: conversion settlement
(PENDING → CONFIRMED after about a second), the AI award sweeper (retries a
successful run whose 5-token award failed, idempotently) and media retention
(deletes short term copies after `purgeAfter`). They are intentionally in-process
for the assessment and documented as a single-instance choice.

### Caching

Read endpoints use a small per-user, per-URL in-process cache with a short TTL
(`core/cache.ts`): balance 5s, history and runs 10s, content and admin ledger
15s, media 20–30s. The cache key includes the user id, so one wallet can never
serve another. Any successful write clears the cache after the response is sent.
Cached responses still carry the current request id and expose `X-Cache: HIT`.
The browser is told `Cache-Control: no-store`, so the copy on the wire is never
reused by a proxy.

### Rate limits and security

| Surface | Budget |
| --- | --- |
| Register | 5 per IP per hour |
| Login | 10 per IP+email per 15 minutes |
| Refresh | 30 per IP per 15 minutes |
| General API | 300 per 15 minutes per IP |
| AI runs | `AI_HOURLY_QUOTA` (20) per user per hour, plus a service check |
| Convert / withdraw | 10 per user per minute |
| Media upload | 30 per user per hour |
| Admin audit | 60 per admin per minute |

Helmet (CSP for Swagger UI, cross-origin resource policy for mock media), CORS
allowlist, 1 MB JSON body limit, 10 MB upload limit with a MIME allowlist,
`express-mongo-sanitize`, `hpp` for parameter pollution, zod validation on every
input, bcrypt cost 12, rotating refresh tokens stored as sha256 digests, role read
from the database on every request, ownership checks in the service, and an error
handler that never leaks internals.

## Data model and indexes

| Collection | Key indexes |
| --- | --- |
| `users` | unique `email`, `role` |
| `content_items` | text on `title` and `body`; `tags + createdAt`; `createdBy + createdAt`; partial live-only |
| `ai_runs` | `userId + createdAt`, `contentId + createdAt`, `status + createdAt` |
| `token_transactions` | unique sparse `idempotencyKey`, `userId + createdAt`, `referenceId` |
| `contract_conversions` | unique `txHashMock`, unique sparse `idempotencyKey`, `userId + createdAt`, `status` |
| `media_assets` | `ownerId + createdAt`, `status + purgeAfter` |

`ensureIndexes()` runs on boot and in the seed, and the test suite asserts every
index from `getIndexes()`.

## Scripts

API (`cd api`):

| Script | What it does |
| --- | --- |
| `npm run dev` | tsx watch server |
| `npm run build` / `npm start` | compile / run the build |
| `npm run typecheck` / `npm run lint` | gates |
| `npm test` | jest, in band, in-memory replica set |
| `npm run test:coverage` | the same with coverage |
| `npm run seed` / `npm run reset-demo` | reset the demo state |
| `npm run reconcile` | prove balances; exits 1 on drift |

Web (`cd web`): `npm run dev`, `npm run typecheck`, `npm run build`,
`npm run preview`.

## Tests

```bash
cd api && npm test
```

15 suites, 110 tests: auth and role changes, content CRUD/search/pagination/RBAC,
every model index, the seed, the ledger race, conversion and settlement,
withdraw replay, reconcile drift, AI success/timeout/fallback/4xx/quota, the
award sweeper, media upload/MIME/size/promote/checksum/retention, the response
cache and its invalidation, Web3 nonce replay, security headers, and the OpenAPI
contract.

CI (`.github/workflows/ci.yml`) runs install, typecheck, lint, unit,
integration, build for the API, then seeds and reconciles against a real replica
set; the web job runs typecheck and build.

## Guides

### Storage: real Cloudinary → S3, or the demo switch

`STORAGE_DRIVER` is the switch:

| Value | Short term | Long term | Use |
| --- | --- | --- | --- |
| `s3` (default) | Real Cloudinary | Real AWS S3 | Production / full cloud |
| `cloudinary` | Real Cloudinary | Local mock S3 | Cloudinary credentials only; promote still works |
| `mock` | Disk `.data/mock-cloudinary` | Disk `.data/mock-s3` | Offline demo, no keys |

For real storage set:

```env
STORAGE_DRIVER=s3
CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...
AWS_REGION=eu-west-1
AWS_S3_BUCKET=...
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
# Optional CDN or custom S3 public host; otherwise the AWS URL is used.
S3_PUBLIC_BASE_URL=
PUBLIC_BASE_URL=https://your-api-host
```

If you only have Cloudinary credentials, use `STORAGE_DRIVER=cloudinary`. Uploads
still go to real Cloudinary and promote copies to a **local** mock S3 folder, so
it works without AWS keys. On Render that long-term copy is ephemeral; switch to
`s3` when you need durable long-term storage.

The driver is resolved at boot and logged as `storage stack resolved`. A mode that
cannot be honoured degrades to one that works instead of failing the upload:
`s3` without `AWS_S3_BUCKET` becomes `cloudinary` when Cloudinary keys exist, and
anything without cloud keys becomes `mock`. Both cases log a warning naming the
missing variable.

Upload returns the Cloudinary URL and status `SHORT_TERM`. Promote copies the
bytes to S3, verifies the sha256 and updates the asset to the S3 URL and
`LONG_TERM`. `MEDIA_PURGE_SOURCE=true` removes the short term copy immediately;
otherwise the retention job removes it after `MEDIA_PURGE_AFTER_DAYS`.

For the self-contained demo set `STORAGE_DRIVER=mock`. The local `.env` in this
workspace uses `mock` so the running demo works without cloud credentials; the
committed `.env.example` defaults to real `s3`.

### Firebase authentication (optional)

The local email/password JWT flow is the default. To exchange a Firebase ID
token for the same local session contract:

```env
FIREBASE_PROJECT_ID=your-project-id
# Optional, only needed if you extend the verifier to a service-account flow.
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY=
```

`POST /api/v1/auth/firebase` with `{ "idToken": "..." }` verifies the token
against Google's published RS256 certificates, upserts the account by verified
email into MongoDB, preserves an existing role and ledger balance, and returns
the normal access/refresh pair. A missing `FIREBASE_PROJECT_ID` returns `503`
rather than pretending to verify.

### Security and CI

- **CodeQL:** `.github/workflows/codeql.yml` runs security-extended analysis on
  every push and pull request.
- **Dependabot:** `.github/dependabot.yml` updates API, web and GitHub Actions
  dependencies weekly/monthly.
- **OWASP-aligned API:** helmet/CSP, CORS allowlist, JSON and upload limits, zod
  validation, mongo sanitize, HPP protection, bcrypt cost 12, rotating refresh
  tokens, role from the database, ownership checks in services, no-store
  responses and layered rate limits.
- **Tests:** Jest/Supertest integration tests use a real in-memory Mongo replica
  set; CI runs typecheck, lint, unit, integration, build and a seeded reconcile.

### Withdrawing part of a conversion

`POST /api/v1/tokens/withdraw` accepts:

```json
{ "conversionId": "...", "network": "ethereum", "amount": "0.50" }
```

`amount` is an asset decimal string with the asset's precision (2 places for
`MOCK_USDT`, 6 for `MOCK_ETH`). Omit it to withdraw the whole remaining balance.
The conversion stays `CONFIRMED` until the remaining amount is zero, then becomes
`WITHDRAWN`. Each partial withdrawal writes its own `WITHDRAW` ledger row with
`unit: ASSET`, and a fully withdrawn conversion returns `409 ALREADY_WITHDRAWN`
with the last hash on replay.

## Deployment

1. **Database:** MongoDB Atlas M0 with `MONGODB_URI` including `replicaSet=...`.
2. **API:** Render blueprint [`render.yaml`](render.yaml) (Docker, `api/Dockerfile`,
   health `/health/ready`). Set `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`,
   `MONGODB_URI`, `CORS_ORIGINS`, `PUBLIC_BASE_URL`, demo passwords.
   Run `npm run seed:prod` once from the Render shell.
3. **Web:** Vercel with root `web/`, or the nginx image from `web/Dockerfile`.
   Set `VITE_API_BASE_URL=https://<api-host>/api/v1` on Vercel (the nginx image
   proxies `/api` itself, so it can stay empty).
4. Set `PUBLIC_BASE_URL` on the API to its public URL so mock media links resolve.

Never commit `.env`; every secret is read from the environment and validated by
zod at boot.

## Known limitations and next steps

- No real chain, wallets, custody or gas. Conversion and withdrawal write local
  records with a correctly shaped mock hash.
- No email verification, password reset or multi-tenancy.
- The cache and the job runner are in-process, which is fine for one instance
  and stated rather than hidden. A multi-instance deploy would move the cache to
  Redis and the jobs to a queue.
- Real Cloudinary → S3 is the default storage path. `STORAGE_DRIVER=mock` keeps
  bytes on the API's disk and serves them from `/mock-media` for the offline
  demo; the service code, checksum verification and promote flow are identical.
- Virus scanning, CDN invalidation and reverse conversion are out of scope.
- The Web3 stretch is a basic signed-message proof (nonce + `ethers.verifyMessage`), not a wallet, custody or gas flow.
- See [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) for a manual reviewer checklist.

## Decisions

- [ADR 0001: append-only ledger](docs/adr/0001-append-only-ledger.md)
- [ADR 0002: provider adapters and honest mocks](docs/adr/0002-provider-adapters.md)
- [ADR 0003: transaction strategy](docs/adr/0003-transaction-strategy.md)
- [ADR 0004: idempotency keys](docs/adr/0004-idempotency.md)
- [ADR 0005: Vite SPA with shadcn/ui](docs/adr/0005-frontend-stack.md)
