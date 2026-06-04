# DECISIONS

Engineering decision log for the ClearRoute auto-transport quote landing page. Each entry captures a significant product, UX, performance, or architecture decision.

Format per entry: Decision, Reasoning, Alternatives considered, Why rejected, Impact.

---

## 001 — Design and conversion quality as the primary investment; performance as an architectural constraint

**Decision**
Invest engineering effort primarily in conversion design quality (layout, hierarchy, copy, trust). Treat performance (LCP, CLS, INP) as a hard constraint satisfied by the architecture (static server-rendered HTML plus a single React island, plus asset restraint) rather than as the product's differentiator.

**Reasoning**
For a page running on paid traffic, conversion is the business outcome, and trust and polish are direct conversion inputs in a vertical where visitors are wary of scams and hidden fees. The chosen stack makes performance cheap, so performance is a floor to protect, not where the product wins. A fast but cheap-looking page suppresses completion; the goal is fast and trustworthy.

**Alternatives considered**
(a) A performance-first plain page leaning on speed alone.
(b) An authority/comparison-heavy content page.

**Why rejected**
(a) "Plain" is not "effective"; a cheap-looking page reads as low trust and suppresses completion. (b) Comparison cards imply showing ranked results, which conflicts with a single-quote capture page, and the content volume is not justified.

**Impact**
Effort goes to visual hierarchy, copy, spacing, type scale, and trust placement. Performance is protected structurally (one island, no heavy hero asset, native inputs, reserved space) rather than by lowering design quality.

---

## 002 — Design direction: decisive route-first hero, calm premium aesthetic

**Decision**
Commit to one direction: a calm, premium, trust-forward aesthetic built around a decisive, route-first hero. Lead with origin ZIP to destination ZIP as the single decisive action above the fold. Keep the surrounding page restrained: generous whitespace, a tight type scale, reassurance microcopy beside the form, and trust badges next to the CTA.

**Reasoning**
A decisive primary action maximizes form starts, while premium restraint builds the trust needed to convert a cold visitor. Trust placed next to the action, not in the footer, is where it influences the decision. Committing to one coherent direction avoids a hedged, generic result.

**Alternatives considered**
(a) A pure utility/decisive layout with minimal styling.
(b) An authority/comparison layout with ranked cards.

**Why rejected**
(a) Low design ceiling; reads as untrustworthy. (b) Comparison cards are the wrong pattern for single-quote capture and add unjustified content. Only the trust-badge pattern is worth borrowing.

**Impact**
One coherent direction fixes the hero, type scale, palette, and copy voice. No large image is required, which keeps LCP low.

---

## 003 — No hero photograph; warmth through UI craft

**Decision**
No large hero photograph or stock imagery. Build warmth and trust through UI: a premium color palette, careful typography, generous whitespace, and prominent trust badges (BBB, DOT, Fully Insured) beside the CTA above the fold.

**Reasoning**
Generic car-carrier stock photography reads as cheap in this vertical and undercuts the premium positioning. A large hero image is also the most common LCP regression on paid-traffic pages. Removing it eliminates that risk and forces visual quality to come from craft.

**Alternatives considered**
(a) A large hero photograph of a vehicle on a transport trailer.
(b) An abstract illustration or background graphic.

**Why rejected**
(a) Cheap-looking risk plus LCP cost for little conversion gain. (b) Still an asset to design and load; adds weight and another path to looking generic.

**Impact**
LCP becomes server-rendered hero text, near-zero image risk; warmth rests on palette, type, and spacing.

---

## 004 — Island architecture: one island, client:load

**Decision**
Exactly one React island, `QuoteForm`, holding both steps and all form state, hydrated `client:load`. Everything else is static `.astro`.

**Reasoning**
The two steps share state and validation, so this is a single state machine; multiple islands would fragment that state and pay hydration cost more than once. The form is the primary CTA above the fold, so it must be interactive on first interaction.

**Alternatives considered**
Multiple islands (one per step); `client:idle` or `client:visible`; a progressively-enhanced static Step 1.

**Why rejected**
Multiple islands fragment shared state. `client:idle` defers interactivity and risks a dead CTA on a loaded mobile main thread; `client:visible` is already in-viewport at load, adding machinery for no gain. A static fallback is pointless for an inherently JS-driven multi-step form.

**Impact**
Static hero text and badges paint immediately, so LCP is HTML paint, not gated on hydration; the island affects only the form's INP. This is the core performance property of the architecture.

---

## 005 — Bespoke components, no third-party UI library

**Decision**
Build bespoke UI components rather than adopt a third-party component library (for example shadcn/Radix).

**Reasoning**
A component library imposes its own visual language and ships primitives the page does not need, adding weight to the only hydrated island. Bespoke components keep full control of the premium aesthetic (002, 003) and a lean bundle.

**Alternatives considered**
shadcn/ui (Radix-based); other component kits.

**Why rejected**
The library defaults fight the custom aesthetic and add island weight for primitives not needed at this scope.

**Impact**
Full control of the look and a smaller hydrated bundle.

---

## 006 — Form state and validation: react-hook-form + zod, schema shared with the API routes

**Decision**
react-hook-form for form state, zod for validation, with the zod schema shared between the client island and the server API routes as the single source of truth for the lead shape.

**Reasoning**
A two-step form with per-step validation and a mid-flow gate (validate Step 1 before pinging) is where react-hook-form and zod earn their cost; react-hook-form's uncontrolled inputs keep re-renders low. Sharing the schema server-side removes client/server validation drift.

**Cost**
Adds roughly 20 to 25 KB gzipped on top of React in the only island. Affects INP/TBT, not LCP, since the island does not block paint. Acceptable for one small island.

**Alternatives considered**
Hand-rolled state plus manual validators; react-hook-form with a lighter resolver.

**Why rejected**
Hand-rolled validation across two steps is comparable effort with more correctness risk and no shared-schema benefit.

**Impact**
Schema-driven validation; one lead-shape definition for client and server; a bounded, known bundle cost.

---

## 007 — Integration flow: split (ping after Step 1), routed through our API

**Decision**
Two-step split flow. After Step 1, the client calls our own API route, which calls the lead-distribution ping; on acceptance the user advances to Step 2; on final submit the client calls our API route, which calls the post; the price and confirmation appear at the end. The browser never calls the distribution backend directly.

**Reasoning**
The ping needs only Step-1 data (origin, destination, vehicle), so the architecture naturally supports pinging after Step 1 and using the result as a motivation lever before asking for contact details. This raises completion versus collecting everything before any feedback.

**Added cost versus single-submit**
A second server route; a between-steps loading state; two client round-trips and more island states; and a minimal rejected branch, because boat is a selectable vehicle type that returns a non-acceptance mid-flow, so the UI must handle it gracefully.

**Alternatives considered**
Single-submit: collect all fields, one POST, server pings then posts.

**Why rejected (as the target)**
Leaves the mid-flow availability lever unused. Retained as a fallback if delivery scope tightens.

**Impact**
A higher-conversion funnel and a clean separation between the browser and the distribution backend, at the cost of additional server and client surface that is sequenced and bounded.

---

## 008 — The ping price is lead economics, not a consumer quote; the lever is acceptance

**Decision**
The ping price ($35 to $74) is treated as lead-marketplace economics, not a consumer quote. It is never shown as a dollar figure mid-flow. The Step-1 motivation lever is the acceptance signal ("carriers are available for your route"). The price returned by the ping is surfaced only at the final confirmation, framed honestly with the caveat that the assigned carrier confirms the final price.

**Reasoning**
The ping price models what a buyer pays for the lead, not the consumer's cost to ship a vehicle (a real Seattle to Miami move is roughly $1,000 to $1,400). Showing a double-digit dollar figure as a shipping quote mid-funnel would read as not credible at the most fragile moment in the flow and undercut the premium, trust-forward positioning (002, 003).

**Alternatives considered**
Show the dollar figure as the mid-flow lever; fabricate a distance-based estimate; surface no price at all.

**Why rejected**
The raw figure is not credible as a shipping price and damages trust; a fabricated quote has no backing data and is dishonest; surfacing no price removes a useful reassurance at confirmation.

**Impact**
The mid-flow lever stays credible (acceptance, not a wrong number); the confirmation still surfaces a price with an honest caveat. A production consumer estimate would come from a rating engine or carrier bids, shown as a range.

---

## 009 — Design foundation: brand, IA, copy, visual tokens, system fonts

**Decision**

Brand: ClearRoute, shown as "ClearRoute Auto Transport" in the footer and legal.

Information architecture (conversion-first, mobile-first). No top navigation and no outbound links above the form. Above the fold: a slim header (logo plus one trust microcue), the hero (H1, one-line subhead, the form card hosting Step 1's four fields with the two ZIP fields leading, primary CTA), and a trust badge row (BBB, FMCSA/DOT, Fully Insured). Below the fold: How it works (3 steps), a trust band (rating, cars-shipped, vetting line, two testimonials), Why ClearRoute (transparent pricing, no upfront deposit, vetted and insured), a short FAQ, a final CTA band, and a minimal footer (DOT/MC, copyright, privacy/terms, contact). If delivery scope tightens, trim in this order: FAQ, testimonials, final CTA band. The minimum core is hero plus form, trust badges, how-it-works, one trust band, and footer.

Copy direction: calm, plain, confident. Anchors include H1 "Ship your car, door to door."; the form prompt "Where are you shipping your car?"; the Step-1 acceptance lever "Carriers are available for your route. Add your details to get your quote."; and the confirmation "You're matched." No wording that promises an instant on-screen price (aligns with 008).

Visual tokens (one accent only), defined as Tailwind v4 `@theme` variables in `global.css`, with no `tailwind.config.js`: ink #0E2438, background #F8F7F3, surface #FFFFFF, accent #0F7A5F (emerald; fallback deep blue #1B4D8F), secondary text #5A6675, border #E4E2DB. Cards radius ~1rem, controls ~0.625rem, 48px minimum tap target, one soft shadow on the form card only, flat elsewhere.

Typography: a pure system font stack (system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif). No self-hosted or web fonts. Scale (mobile / desktop): H1 2.25rem / 3.25rem at line-height 1.1; H2 1.5rem / 2rem; body 1rem at 1.55; microcopy 0.875rem. Tabular numerals for the price.

**Reasoning**
ClearRoute answers the vertical's core objection: pricing opacity and broker-scam fear. Removing navigation removes exit points on paid traffic. Trust content is conversion content, so "minimal" trims chrome, not trust. System fonts paint instantly, remove font-swap CLS, and read native and trustworthy; warmth comes from whitespace and the type scale.

**Alternatives considered**
A network-metaphor brand name; self-hosted web fonts; a serif display H1; a blue accent.

**Why rejected**
A neutral brand ignores the trust objection. Web fonts add a download and CLS risk for marginal brand gain. A serif H1 adds a second font and CLS risk. Blue is the category cliche; emerald is distinctive but trustworthy, with blue kept only as a fallback.

**Impact**
One coherent content and visual system, fixed before implementation. Instant text paint, zero web-font CLS, no exit points above the form, trust adjacent to the CTA.

---

## 010 — Implementation strategy: port component CSS to tokens, keep one island, native FAQ

**Decision**
Port the component CSS into `global.css` (below `@import "tailwindcss";` and the `@theme` block), refactoring every hardcoded color literal to the `@theme` CSS variables so the tokens remain the single source of truth. The React island is limited to the quote card only; trust badges, FAQ, and the final CTA stay static. FAQ uses native `<details>/<summary>` (zero JS); the final CTA is an anchor link to the form.

**Reasoning**
The visual design is settled, so re-expressing every styled component as utility classes risks drift for no functional gain. Refactoring color literals to tokens keeps one source of truth without rebuilding the design. Native `<details>` and an anchor link keep interactivity out of the bundle, preserving the single-island design (004).

**Alternatives considered**
Rebuild all styling as utility classes; make the FAQ accordion a second island.

**Why rejected**
A utility rebuild risks visual drift for no functional gain. A second island adds hydration cost for an interaction that is trivially native.

**Impact**
The settled visual is preserved, tokens stay authoritative, only the form hydrates, and FAQ plus the final CTA add zero JavaScript.
