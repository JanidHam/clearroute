# ClearRoute — auto-transport quote landing page

A mobile-first, conversion-focused landing page for an auto-transport lead
marketplace, built on Astro 6 (SSR) with a single React island and a 2-step
ping-post API integration.

## Stack

- **Astro 6** in SSR mode (`output: "server"`, `@astrojs/node` standalone).
- **React 19** for the one interactive island (`QuoteForm`).
- **Tailwind CSS v4** via `@tailwindcss/vite`. Tokens live in
  `src/styles/global.css` under `@theme` — there is no `tailwind.config.js`.
- **react-hook-form + zod** for form state and validation. The zod schema in
  `src/lib/leadSchema.ts` is the single source of truth, shared by the client
  island and the server API routes.

## Architecture

- The landing page is **prerendered** (`export const prerender = true` in
  `src/pages/index.astro`). Every section is a static `.astro` component.
- **Exactly one** React island ships client JS: `QuoteForm.tsx`, hydrated
  `client:load`. Everything else is static.
- The **browser never calls the mock directly.** All `/ping` and `/post` traffic
  is proxied through our own Astro API routes (`/api/ping`, `/api/lead`), which
  read the mock base URL server-side from `PINGPOST_BASE_URL`.

```
src/
  styles/global.css        # @theme tokens + ported component CSS
  layouts/Base.astro        # html shell
  components/               # static sections + QuoteForm.tsx (the island)
  lib/leadSchema.ts         # shared zod schemas (client + server)
  lib/pingPost.ts           # server-only mock client with timeout
  pages/index.astro         # prerendered landing page
  pages/api/ping.ts         # POST -> mock /ping
  pages/api/lead.ts         # POST -> mock /post
```

## Setup & run

```bash
npm install

# Terminal 1 — the mock ping-post backend (listens on :9000)
node mock-ping-post.mjs

# Terminal 2 — the app
npm run dev          # dev server
npm run build        # production build (verifies prerender + island split)
npm run preview      # serve the built output
```

`PINGPOST_BASE_URL` is set in `.env` (default `http://localhost:9000`).

## The price caveat (lead economics, not a consumer quote)

The `/ping` response returns a `price` of **$35–$74**. This is the
**lead-marketplace value** — what a carrier pays for the lead — **NOT** a
consumer shipping quote (a real car-shipping quote is typically $1,000+).

Because of that:

- The price is **never shown mid-flow.** The Step 1 success signal is an
  *acceptance* message only ("Carriers are available for your route"), never a
  dollar figure.
- The price is surfaced **only on the final confirmation state**, framed as an
  estimate with the caveat "Final price confirmed by your assigned carrier."

Showing the lead price as a "quote" would destroy user trust, so the funnel is
deliberately built around the acceptance signal instead.

## Ping-post flow

1. **Step 1 (shipment).** On submit, the client validates the four shipment
   fields, then `POST /api/ping`. The route validates with `shipmentSchema` and
   calls the mock `/ping`.
   - `{ accepted: true, price, pingId }` → advance to Step 2 with the acceptance
     banner; store `pingId` and `price`.
   - `{ accepted: false }` (the **boat** path) → advance to Step 2 with neutral
     copy and **no** `pingId`; the post will be skipped.
2. **Step 2 (contact).** On submit, the client validates the three contact
   fields.
   - If the lead was rejected or there is no `pingId`, the post is skipped and we
     go straight to a generic confirmation.
   - Otherwise `POST /api/lead` with `{ pingId, ...allFields }`. The route
     validates with `postSchema` and calls the mock `/post`.
   - `{ confirmed: true, leadId }` → done state shows the stored price + `leadId`.
   - `409` duplicate → done state with an "already requested" message, no new
     `leadId`.

## Timeout, retry & idempotency reasoning

- The server-side mock client (`src/lib/pingPost.ts`) wraps every call in
  `fetchWithTimeout` with an **8000ms** budget via `AbortController`; the abort
  timer is cleared in a `finally` so a completed request never leaks it.
- The mock's "slow" email path delays the `/post` response by **10s**. Our 8s
  timeout therefore trips on purpose — this is the intended demonstration of
  timeout handling. The route returns `504 { error: "post_timeout" }` and the UI
  shows an inline retry while staying on Step 2.
- **No automatic retries** are built into the routes. Auto-retrying a POST is
  unsafe without idempotency, and a blind retry could double-submit a lead.
- **Idempotency** is anchored on `pingId`: each lead is tied to a single ping, so
  a real backend can dedupe on it. The mock models this by returning `409`
  duplicate for emails containing `"dupe"`, which the UI treats as a soft
  success ("We'll be in touch").

## Mock trigger reference

| Trigger                         | Endpoint | Result |
| ------------------------------- | -------- | ------ |
| `vehicleType: "boat"`           | `/ping`  | `200 { accepted: false, reason: "no_buyers" }` |
| any other vehicle               | `/ping`  | `200 { accepted: true, price: 35–74, pingId }` |
| email contains `"dupe"`         | `/post`  | `409 { confirmed: false, reason: "duplicate" }` |
| email contains `"slow"`         | `/post`  | `200` after 10s → trips our 8s timeout → `504` |
| any other email                 | `/post`  | `200 { confirmed: true, leadId }` |
