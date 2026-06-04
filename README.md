# ClearRoute: auto-transport quote landing page

A mobile-first, conversion-focused landing page for an auto-transport lead
marketplace, built on Astro 6 (SSR) with a single React island and a 2-step
ping-post API integration.

## Stack

- **Astro 6** in SSR mode (`output: "server"`, `@astrojs/node` standalone).
- **React 19** for the one interactive island (`QuoteForm`).
- **Tailwind CSS v4** via `@tailwindcss/vite`. Tokens live in
  `src/styles/global.css` under `@theme`. There is no `tailwind.config.js`.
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
cp .env.example .env

npm install

# Terminal 1: the mock ping-post backend (listens on :9000)
node mock-ping-post.mjs

# Terminal 2: the app
npm run dev          # dev server
npm run build        # production build (verifies prerender + island split)
npm run preview      # serve the built output
```

`PINGPOST_BASE_URL` is set in `.env` (default `http://localhost:9000`).

## The price caveat (lead economics, not a consumer quote)

The `/ping` response returns a `price` of **$35–$74**. This is the
**lead-marketplace value** (what a carrier pays for the lead), **NOT** a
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

## Production resiliency

The happy path is built. Here is how the failure handling would scale in
production.

Ping rejected (no buyers): the lead still has value, so it is captured
server-side and routed to a fallback (an alternate buyer pool or a manual-match
queue) rather than discarded, while the UI keeps the user in the funnel with an
honest message.

Post duplicate: treated as a soft success in the UI. Server-side, the lead is
deduped on a stable key so a resubmission never creates or re-sells a second
lead.

Post timeout or network error: this is the one to handle carefully. The ping is
effectively a safe, idempotent read and can be retried with exponential backoff
and jitter. The post is not safe to blind-retry, because a retry after a timeout
can double-submit and double-sell the lead while the original request may still
have succeeded upstream. The production approach:

Send an idempotency key with every post (generated per submission; `pingId` is a
natural anchor). The backend dedupes on it, so retrying a request that already
landed is a no-op that returns the original result. With idempotency in place,
retry the post with capped exponential backoff plus jitter, then fall back to
enqueuing the lead for out-of-band async retry so a slow downstream never loses
a captured lead. Add per-buyer timeouts and a circuit breaker so one slow or
failing buyer cannot stall the whole funnel. Correlate `pingId` and `leadId` in
logs and alert on elevated 504 and duplicate rates, since those are the earliest
signals of an upstream problem.

In the current implementation, the server-side mock client
(`src/lib/pingPost.ts`) wraps every call in `fetchWithTimeout` with an 8000ms
budget via `AbortController`; the abort timer is cleared in a `finally` so a
completed request never leaks it. The mock's "slow" email path delays the
`/post` response by 10s, so the 8s timeout trips on purpose, the route returns
`504 { error: "post_timeout" }`, and the UI shows an inline retry while staying
on Step 2. The route ships no automatic retry today for exactly the reason
above: retrying a post without idempotency causes duplicate leads and
double-billing. The safe version requires the idempotency key and dedupe
described here.

## Mock trigger reference

| Trigger                         | Endpoint | Result |
| ------------------------------- | -------- | ------ |
| `vehicleType: "boat"`           | `/ping`  | `200 { accepted: false, reason: "no_buyers" }` |
| any other vehicle               | `/ping`  | `200 { accepted: true, price: 35–74, pingId }` |
| email contains `"dupe"`         | `/post`  | `409 { confirmed: false, reason: "duplicate" }` |
| email contains `"slow"`         | `/post`  | `200` after 10s → trips our 8s timeout → `504` |
| any other email                 | `/post`  | `200 { confirmed: true, leadId }` |

## Design direction

I committed to one direction: a calm, premium, trust-forward aesthetic built
around a decisive, route-first hero. The page's only job is form completion on
paid mobile traffic, so it leads with the route (origin to destination ZIP) as
the single decisive action and keeps everything else in service of getting the
visitor through the form.

System fonts, no web font. A self-hosted or Google font costs a download, risks
a font-swap layout shift, and delays text paint. The native system stack paints
instantly, removes that CLS source entirely, and reads clean and trustworthy on
each device. Warmth comes from spacing, the type scale, and the palette, not the
typeface.

No stock imagery. Generic car-carrier photography reads as cheap in this
vertical, and a large hero image is the most common LCP regression on
paid-traffic pages. Cutting it removes an asset-weight and asset-quality
liability and forces the visual quality to come from craft. The result is that
LCP is the server-rendered hero text, which is as fast as it gets.

No top navigation. A paid click should have no exit above the form; the header
carries only the brand and a tap-to-call link. Trust badges sit next to the CTA
rather than in the footer, because trust is the conversion lever in a vertical
where visitors are wary of scams and hidden fees.

What I cut for time: a custom display typeface for the H1, a richer trust band,
and an animated FAQ (replaced by native `<details>`). What I would do next: real
user monitoring, a few route-specific landing variants per ad group, and an A/B
test of the acceptance-signal copy against a price range computed from an actual
rating engine.

## Islands and the cost of hydration

Every section is static, server-rendered `.astro` and ships zero JavaScript:
header, hero copy, trust badges, how-it-works, trust band, value props, FAQ
(native `<details>`), final CTA, and footer. The only interactive piece, the
two-step quote form, is a single React island (`QuoteForm`) hydrated
`client:load`.

The island ships the React 19 runtime plus the component, `react-hook-form`, and
`zod` (the same schema used server-side). The form chunk is ~29 KB gzipped, plus
~57 KB for the React runtime. That cost is paid as download, parse, and execute
on the main thread, and it affects INP and TBT, not LCP. The hero headline,
subhead, and trust badges are static HTML, so they paint before and
independently of hydration; the largest contentful paint is text, never the
island.

I chose `client:load` over `client:idle` or `client:visible` because the form is
the primary CTA above the fold and must accept a tap within the first second.
Deferring hydration risks a dead CTA on a loaded mobile main thread, which is a
direct conversion loss. The cost is kept down deliberately: one island so shared
form state hydrates once, no component library, native inputs including the date
field, and `react-hook-form`'s uncontrolled inputs to minimize re-renders.

## Performance: what I would watch and measure first

LCP: the hero text and form region. Keep the largest element server-rendered so
it paints on HTML, never gated on hydration or a font swap. Watch that no
late-loading content or third-party tag pushes the hero down.

CLS: reserve space for the form card, the inline validation error lines, and the
acceptance banner, so revealing them does not shift layout. No web font means no
swap shift, and the native date input avoids a JS picker mounting and shifting
the form.

INP: this is the island, so it is where interaction latency lives. Keep handlers
light, avoid heavy re-renders, and make the ping round-trip's loading state
immediate so the first tap always feels responsive.

First thing I would measure: field-level real user monitoring on the form on
mid-tier mobile, specifically the form island's time-to-interactive and the INP
on the first field tap, alongside hero LCP from CrUX or RUM rather than a single
lab Lighthouse run. I would pair that with funnel analytics (Step 1 completion,
ping acceptance rate, Step 2 completion) so performance regressions and
conversion drops are visible together. The biggest real-world risk is
third-party ad and tracking scripts competing with island hydration for the main
thread; I would budget and monitor that explicitly.
