---
id: post-ecology-handoff-plan
title: Post-Ecology Follow-Ups & Next-Chat Handoff
purpose: Capture the remaining High and Extra High reasoning follow-up tasks after shipping Garden Ecology, Unified Intelligence Core, and Phase 3 closed-loop integration.
type: working
status: working
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: [post-ecology-followups]
source_of_truth: false
created: 2026-12-30
completion_condition: Distill completed follow-ups into docs/history/timeline.md and delete this working plan once the High and Extra High items ship and pass checks.
---

# Post-ecology follow-ups & next-chat handoff

## Current verified baseline (2026-12-30)

- **Shipped & committed:** Phases 0–3 of the Living Garden × Intelligence System upgrade (see Decision #14 in [decisions.md](../history/decisions.md) and [timeline.md](../history/timeline.md)).
- **Checks:** `node tools/check.mjs` (`15/15` passing, 0 ESLint errors/warnings), `styles/app.css` and `sw.js` rebuilt, and `npm run e2e` passing (reported by user on 2026-12-30).
- **Key entry points:**
  - Canonical selectors: `js/domain/selectors.js`
  - Botanical ecology & SVG tree: `js/domain/garden-ecology.js`, `js/application/evidence-seam.js`, `js/ui/views/garden-tree-svg.js`, `js/ui/views/garden-card.js`
  - Local intelligence core: `js/domain/intelligence/` (`state-estimator.js`, `stat-bounds.js`, `lever-bandit.js`, `moment-planner.js`, `evidence-graph.js`, `counterfactual.js`, `context-contract-v2.js`)
  - UI & sync integration: `js/ui/views/intelligence-inspector.js`, `js/ui/views/moment-coach-card.js`, `js/ui/chat/coach-provider.js`, `js/application/ai-proposal-commands.js`, `js/infrastructure/sync-core.js`, `js/infrastructure/sync-feature-validate.js`

---

## High reasoning tasks *(next focused chat)*

1. **Align Coach navigation with Decision #13 (`js/ui/views/view-guide.js`)**
   - Route Coach sub-tab transitions through `navigateTo()` (`#ui/kit/nav.js`) so scroll position resets and transient state (`ui.moreOpen`, `ui.armed`) clears consistently.
   - Verify parent/entity header hierarchy (`<h1>` and no duplicate hero cards on deeper sub-pages) without breaking existing Coach tests.
2. **Visual smoke tuning (light, dark, HUD, mobile viewports)**
   - Inspect **Home → Garden**, **Explore Home**, and **Coach → Today** (`How Coach sees today` sparkline, adaptive lever rows, Banglish evidence search, AI proposal cards).
   - Refine SVG aesthetics, contrast, spacing, and mobile wrap only inside the existing ruleset in `styles/components-widgets.css` (using `tokens.css` variables only). Rebuild CSS/SW (`node tools/build-css.mjs`, `node tools/build-sw.mjs`) after any change.
3. **Discover hub promotion (`docs/plans/discover-hub-plan.md`)**
   - Add 1-tap `Add to Plan` / `Save to Palace` promotion paths and Admin sample catalog seeding.
4. **Weekly Wrapped & Settings Intelligence summary**
   - Surface the 14-day adherence sparkline (`estimatePersonalState()`), Wilson CI feedback summary, and `"What if I take 3 rest days?"` counterfactual preview (`simulateScenario()`) inside Weekly Wrapped / Reviews and optionally Settings.

---

## Extra High reasoning tasks *(separate deep-design chat)*

1. **Taste pattern self-analysis (Discover)**
   - Build multi-signal statistical inference across library items, ratings, shelves, moods, and experiments using `stat-bounds.js` (Wilson CIs, base-rate lift, Benjamini–Hochberg FDR) so correlations never turn into fake claims on small samples.
   - Keep outputs inspectable, dismissible, and framed as tentative hypotheses.
2. **External API adapters (Discover)**
   - Design fault-tolerant, rate-limited, offline-first adapter boundaries in `js/infrastructure/discover-api.js` with local caching, clean fallback to sample catalogs, and zero unplanned network leakage.

---

## Cross-chat handoff checklist

- Run `node tools/check.mjs` after code or doc edits; run `node tools/build-css.mjs` / `node tools/build-sw.mjs` after CSS, asset, or module additions.
- Keep `STATE_VERSION = 8` unless a breaking schema migration is explicitly approved.
- Keep all domain intelligence modules pure, browser-free, clock-injectable, and reading state exclusively through `js/domain/selectors.js`.
- Never allow AI output to mutate `state` directly; keep `scope: "external_ai"` strictly isolated from locked Vault records and unshared `account.shareSlices`.
- Ask the user to run `npm run e2e` manually after UI/navigation changes (do not auto-run Playwright).
