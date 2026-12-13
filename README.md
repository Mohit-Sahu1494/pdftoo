# PrintKaro

An automated online print shop built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Neon Postgres + Drizzle ORM**, **Cashfree Payment Gateway** (server-verified webhooks), **Cloudflare R2** (private PDFs + signed URLs), **JWT Admin Auth**, and a lightweight **Node.js Print Agent** for the shop PC.

---

## Architecture Overview

1. **Customer Uploads PDF** (`POST /api/upload`) — Validates PDF signature and size (`max_file_mb` from DB), counts pages on the server with `pdf-lib`, and uploads privately to Cloudflare R2 (or local signed storage in dev).
2. **Order & Checkout** (`POST /api/orders`) — Calculates price server-side from `settings` (`pages × rate × copies`), creates an order (`pending_payment`) with a short pickup code (`PK-XXXX`), and creates a Cashfree PG order (`payment_session_id`). Refreshing the page preserves the uploaded PDF and active payment session so users never lose progress or pay twice.
3. **Webhook Verification** (`POST /api/webhooks/cashfree`) — Verifies `x-webhook-signature` + `x-webhook-timestamp` + raw body HMAC-SHA256 Base64 signature, validates the paid amount, and idempotently marks the order `paid` on `PAYMENT_SUCCESS_WEBHOOK`.
4. **Live Queue & Status** (`/order/[id]`) — Polls order status and displays queue position, pickup code, and a `"Resume Payment"` action if checkout was interrupted.
5. **Shop Print Agent** (`/print-agent`) — Polls `GET /api/agent/next-job` every 5 seconds using `x-agent-key`. Orders are claimed atomically (`FOR UPDATE SKIP LOCKED`), downloaded from a signed URL, printed with `pdf-to-printer`, and reported via `POST /api/agent/job-result`. PDFs are deleted after printing (or after 24 hours).
6. **Admin Console** (`/admin`) — Protected by middleware + bcrypt-hashed credentials + HS256 JWT `HttpOnly` cookie. Features a sidebar dashboard layout with today's metrics in `Asia/Kolkata`, a 7-day performance chart, queue health breakdown, filterable orders table with `"Retry print"`, profit calculation, and pricing settings (`/admin/settings`).

---

## 1. Neon Database Setup & Migrations

1. Create a Postgres project at [neon.tech](https://neon.tech).
2. Create `.env` from `.env.example`:
   ```bash
   cp .env.example .env
   ```
   Fill in `DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `JWT_SECRET`, and `AGENT_KEY`.
3. Install dependencies and push the schema to Neon:
   ```bash
   npm install
   npm run db:push
   ```
4. Seed the default `settings` row and initial admin account:
   ```bash
   npm run db:seed
   ```

---

## 2. Cloudflare R2 Private Storage Setup

1. In Cloudflare Dashboard → **R2 Object Storage**, create a private bucket (e.g. `printkaro-pdfs`). Do **not** enable public access.
2. Create an R2 API Token with **Object Read & Write** permissions for that bucket.
3. Set in `.env`:
   - `R2_ACCOUNT_ID`
   - `R2_ACCESS_KEY_ID`
   - `R2_SECRET_ACCESS_KEY`
   - `R2_BUCKET_NAME`

*(For local development without R2 credentials, PrintKaro falls back to `.printkaro-storage/` served via HMAC-signed short-lived URLs.)*

---

## 3. Cashfree Sandbox & Webhook Setup

1. Log into the [Cashfree Merchant Dashboard](https://merchant.cashfree.com/) and switch to **Sandbox** (Test Mode).
2. Under **Developers → Payment Gateway → API Keys**, copy:
   - `CASHFREE_CLIENT_ID`
   - `CASHFREE_CLIENT_SECRET`
   - Set `CASHFREE_ENV="SANDBOX"` and `NEXT_PUBLIC_CASHFREE_MODE="sandbox"` (use `"PRODUCTION"` / `"production"` when live).
3. Under **Developers → Webhooks**, add a webhook:
   - **Endpoint URL**: `https://your-domain.vercel.app/api/webhooks/cashfree`
     *(For local testing, expose `http://localhost:3000` with `ngrok` or `cloudflared` and use `https://<tunnel>/api/webhooks/cashfree`.)*
   - **Events**: enable **`PAYMENT_SUCCESS_WEBHOOK`** and **`PAYMENT_FAILED_WEBHOOK`**.
   - Signature verification uses `cashfree.PGVerifyWebhookSignature()` with `CASHFREE_CLIENT_SECRET`.

---

## 4. Local Development & Testing

```bash
npm run dev
```

Run tests, typecheck, and lint:

```bash
npm test
npx tsc --noEmit
npm run lint
```

Production build:

```bash
npm run build
```

---

## 5. Deploying to Vercel

1. Import the repo into [Vercel](https://vercel.com) and configure all environment variables from `.env.example`.
2. Deploy and run `npm run db:push` and `npm run db:seed` against your production `DATABASE_URL`.
3. Point your Cashfree webhook URL to `https://your-vercel-domain.vercel.app/api/webhooks/cashfree`.

---

## 6. Running the Print Agent on the Shop PC

1. Install dependencies in `/print-agent`:
   ```bash
   cd print-agent
   npm install
   ```
2. Create `print-agent/.env` from `print-agent/.env.example` and start:
   ```bash
   npm start
   ```
