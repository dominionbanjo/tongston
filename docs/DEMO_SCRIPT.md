# Reviewer walkthrough (about five minutes)

The assessment asks for a recorded walkthrough. This script is the recording
plan; if no recorder is available, run it live and tick each line.

## 0. Start

```bash
cp .env.example .env
docker compose up --build -d
cd api && npm run seed
```

Open `http://localhost:8080`, read the landing page, choose **Admin**, then sign
in as the admin (`admin@tworld.test`, password from `DEMO_ADMIN_PASSWORD`,
default `change-me`). Point out the seeded balance (4,700 tokens) and the twelve
content items.

## 1. Content and search

1. Create a content item with two tags.
2. Search for it by `q` and filter by tag.
3. Open it. The detail screen shows the body, author and the AI panel.

## 2. AI run and award

1. Run a formal short summary. Show the timer, then latency, output and `+5`.
2. Watch the wallet balance rise in the sidebar.
3. Run a second summary. With the mock provider it succeeds again; to show the
   degraded path use the test `AI_TIMEOUT` fixture or set `AI_TIMEOUT_MS=1` and
   restart. Show the amber "no tokens were awarded" note.
4. Open **AI runs**, filter `FALLBACK`/`TIMEOUT`. Latency and status are visible.

## 3. Wallet, convert, withdraw

1. Open **Wallet**. The ledger shows the AI awards and seeded conversions.
2. **Convert tokens**, 100 to `MOCK_USDT`. The review panel shows the exact
   receive amount before submit.
3. Show the PENDING badge, then the conversion turns CONFIRMED after about a
   second.
4. **Withdraw**, choose Ethereum, confirm. Show the mock hash and network.
5. Withdraw the same conversion again. Show `409 ALREADY_WITHDRAWN` with the
   same hash. That is the idempotency proof.

## 4. Media

1. Upload a PNG. Show the short term URL under `/mock-media/mock-cloudinary`.
2. Promote it. Show the URL move to `/mock-media/mock-s3` and the status become
   `LONG_TERM`.

## 5. Roles and docs

1. Sign out, sign in as Staff. The Users and Media items disappear; opening
   `/users` is refused by both the UI and the API.
2. Finish on `http://localhost:4000/docs` or the deployed `/docs`. The OpenAPI
   3.1 file is served at `/openapi.yaml`.
3. Point at the CI badge in the README.

## 6. Optional stretch: proof of ownership

1. `GET /api/v1/web3/nonce`, sign the returned message with any wallet, then
   `POST /api/v1/web3/verify-signature`. The address is bound to the caller.
2. Replay the same nonce and show `409 NONCE_USED`.

## Deployment gate

A live URL needs a Render/Railway account and an Atlas M0 cluster. The blueprint
(`render.yaml`), the Vercel config (`web/vercel.json`), the env list and the
Docker images are prepared. If credentials are not available, report the gate as
blocked and show the local Docker stack instead of a fake URL.
