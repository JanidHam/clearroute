# CLAUDE.md — iRelo Technical Assessment (ClearRoute)

## Core Objective
Maximize lead conversion for an auto-transport quote landing page within a strict 2-hour time box. Optimize for taste, visual hierarchy, mobile-first UX, and a flawless ping-post API integration. Design quality is the primary axis; performance is a hard constraint met by architecture, not by stripping design.

## Stack Requirements
- Framework: Astro 6 in SSR mode (`output: 'server'`, `@astrojs/node` standalone).
- UI/Islands: React 19 (`@astrojs/react`).
- Styling: Tailwind CSS v4 via `@tailwindcss/vite` (NO `tailwind.config.js`; tokens live in `src/styles/global.css` under `@theme`).
- Package Manager: npm.

## Architectural Decisions (Locked)
- **Islands:** Exactly one React island, `<QuoteForm client:load />`. Everything else MUST stay static `.astro`. The landing page is prerendered (`export const prerender = true`); only the API routes run on demand.
- **Components:** Bespoke, AI-assisted components. No component library (no shadcn). First-draft visuals come from Claude Design, then are rewritten into our Astro + Tailwind structure.
- **Form state/validation:** `react-hook-form` + `zod`. The Zod schema is the single source of truth, shared between the client island and the server API route.
- **Visual direction:** No hero image. Warmth via system fonts, premium palette, generous whitespace, and trust badges beside the CTA. One accent color.
- **API flow:** 2-step ping-post split. The BROWSER NEVER CALLS THE MOCK DIRECTLY. All calls go through our own Astro server-side API routes (`/api/ping`, `/api/lead`). Ping after Step 1 for an acceptance signal (NOT a price). Post after Step 2 for confirmation.
- **Price handling:** The `/ping` price ($35–$74) is lead marketplace value, NOT a consumer shipping quote. Never show it mid-flow. Surface it only at final confirmation, with the lead-economics caveat documented in the README.

## Constraints
- Never add unnecessary dependencies. Approved set: react, react-dom, react-hook-form, zod, @hookform/resolvers.
- Never write "lorem ipsum." Use the approved ClearRoute copy from DECISIONS.md entry 009.
- Always implement mobile input ergonomics: `inputMode="numeric"` for ZIP and phone, `type="email"`, `autoComplete` attributes, 48px minimum tap targets.
- Build order under time pressure: page first, integration last. If the window gets tight, degrade to single-submit (server pings then posts on one submit) and document the split flow as intended.