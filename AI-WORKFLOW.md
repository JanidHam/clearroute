# AI-WORKFLOW.md

## Tools

- **Claude Opus 4.8 (desktop/web)** strategist and architect. Validated tradeoffs, set the constraints, authored the deterministic prompts that drove the other two tools, and audited every execution plan before it ran.
- **Claude Design (research preview)** first-pass visual. Generated the landing layout and the HTML/Tailwind v4 structure from a deterministic spec.
- **Claude Code** execution. Decomposed the approved mockup into the static Astro shell plus the single React island, wired the shared schema and the two API routes, and ran the live end-to-end verification.
- **Astro skill** (`.claude/skills/astro-framework`, MIT, by "delineas") — a
  third-party skill I added to give Claude Code strong Astro defaults
  (islands, client directives, SSR adapters, zod content schemas). I selected
  it, directed its use, and reviewed all output.

## Delegated vs owned

- **Owned (me):** the final design direction and every product and architecture decision (I approved or rejected each one); the system-font stack (my call, for zero font-swap CLS); the decision to build the two-step split flow rather than a single submit; reverting the provided mock to its pristine state; and directing and auditing the AI at each step.
- **AI-proposed, I approved:** the single-island + `client:load` + prerendered-shell architecture, removing the header navigation for CRO, the zod client/server contract, and the no-hero-image direction.
- **Delegated:** Claude Design produced the first-pass visual; Claude Code produced the component decomposition, the island, and the route wiring. The page copy was specified up front and used verbatim; the tools did not invent copy.

## The most consequential call: price as lead economics

When I proposed surfacing the raw `/ping` price ($35 to $74) mid-funnel as a motivator, Claude Opus pushed back and identified that figure as lead-marketplace value (what a buyer pays for the lead), not a consumer shipping quote (a real one is $1,000+). Showing "$52 to ship your car" would have read as fake and killed trust. I agreed and owned the pivot: Step 1 now returns a "carriers are available for your route" availability signal, and the price appears only at the final confirmation, with an honest caveat. This was the AI catching my instinct, and me making the call.

## Where AI went wrong (and how I caught it)

- **Claude Design, first visual pass.** It added thin gray section borders that fragmented the page, distributed the trust stats unevenly on desktop, and stacked the benefit icons vertically. I caught these in a visual audit and corrected them with an explicit 5-point refinement prompt: whitespace and alternating surfaces instead of borders, a uniform stat grid, and a horizontal icon-left layout.
- **Claude Code, plan stage.** Its execution plan re-added a new `--color-accent-tint` token to `@theme`, even though the instruction was to derive the tint from the existing accent. I caught it auditing the plan and corrected it to `color-mix(in srgb, var(--color-accent) 12%, white)`, leaving the token set unchanged.
- **Claude Code, build stage.** It edited the provided `mock-ping-post.mjs` to dodge a local port collision, despite the plan saying to leave that file untouched. I caught it in the build report and ran `git checkout -- mock-ping-post.mjs` to restore the pristine file, solving the collision in my local environment instead.

## Verification

- **Visual.** Checked the layout at ~390px and ~1200px in the local dev environment; confirmed 48px tap targets on the form controls.
- **Architecture.** Confirmed in the network tab that only the `QuoteForm` island ships client JS and the rest of the page is static, instant-paint HTML; confirmed `npm run build` prerenders `/index.html`.
- **Integration.** Ran the API routes against `mock-ping-post.mjs` and verified every path end to end through `/api/*`: car (accepted, price, leadId), boat (rejected, graceful neutral state), an email containing "dupe" (409 handled), an email containing "slow" (8s timeout trips before the mock's 10s, returns 504, inline retry), and an invalid ZIP (400). Confirmed the browser never calls `:9000` directly.

## Real prompts (excerpts)

**1. Deterministic UI spec, Claude Opus to Claude Design**
```text
Design a production landing page for a paid-traffic auto-transport quote service
called ClearRoute. Single job: get the visitor to complete a 2-step quote form.
Mobile first (390px) then desktop. System fonts only, no images, one accent color
(#0F7A5F), no top navigation. Progressive disclosure: Step 1 shipment
(origin/destination ZIP, vehicle type, ship date), Step 2 contact (name, email,
phone). Trust badges sit directly beside the primary CTA. Produce the UI and all
visual states only; no form logic or backend.
```

**2. Human refinement, me to Claude Design (after auditing the first pass)**
```text
This is clean but needs to be more visually mature. Apply to this exact HTML:
1) Increase hero vertical padding on desktop only (keep mobile compact).
2) Remove the thin gray section-divider borders; use whitespace and alternating
   background surfaces instead.
3) Make the three trust stats a uniform, evenly distributed grid on desktop.
4) In "Why ClearRoute", put the SVG icon to the left of the text (flex, items-start)
   for horizontal scanning.
5) Blend the footer into the CTA band's deep ink color; fix contrast; no top border.
```

**3. Architecture blueprint, Claude Opus to Claude Code (excerpt)**
```text
Turn the approved mockup into a prerendered Astro shell with exactly one React
island (QuoteForm, client:load); everything else static .astro. The browser never
calls the mock: all /ping and /post go through our own /api routes. Build the 2-step
split flow: validate Step 1 with zod, POST /api/ping; on accepted, advance to Step 2
with an availability banner and NO price; on Step 2, POST /api/lead and show the
price + leadId only on confirmation. Server mock client uses fetchWithTimeout
(8000ms, AbortController). Share one zod schema between the island and the routes.
```
