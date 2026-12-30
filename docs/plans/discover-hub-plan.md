---
id: discover-hub-plan
title: Discover Hub, Cross-Tab Synergy & Insights Evolution Plan
purpose: Multi-phase working plan executing Decision #12—evolving Discover from the baseline hub into a curiosity-first space with Admin-managed sample catalogs, external API adapters, taste self-analysis, visual Memory Palace SVG bookshelves, and Coach/Insights cleanup.
type: working
status: working
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: [plan-discover-hub]
source_of_truth: false
created: 2026-12-28
completion_condition: Supersede this plan when Phases 1–4 are implemented, verified with checks/tests, and reflected in docs/standards/structure-and-navigation.md and docs/features.md.
---

# Discover hub, cross-tab synergy & Insights evolution plan

This working plan executes [Decision #12](../history/decisions.md) and [Structure, API readiness & navigation architecture standard §8](../standards/structure-and-navigation.md).

## Guiding invariants

- **Curiosity over obligation:** Discover is a zero-streak, low-pressure space for when users don't want to work—open to any mental, physical, creative, or everyday hobby domain (books, movies/shows, sports, music, gardening, techniques, wiki-style concepts).
- **Bidirectional tab loop (`Plan ← Discover → Palace`):** Signals from **Habits/Plan**, **Palace**, and **Insights** inform suggestions inside **Discover**. From **Discover**, any item promotes left to **Plan** (*Limbs*: habit, task, goal, or experiment) or right to **Palace** (*Brain*: note, concept, or visual shelf cue).
- **Universal hub reuse:** Reuse `#ui/kit/` primitives (`listToolbar`, `unifiedSearchView`, `itemGrid`/`itemCard`, `overflowMenu`, `.los-plan-*`)—no duplicate grid systems or bespoke tab layouts.
- **Static-first, API-ready:** Seed media/hobby/wiki catalogs as sample data managed through the **Admin / Developer Console** (`view-admin.js`) before dropping in external API adapters behind `js/infrastructure/`.
- **Nothing lost from Insights:** Keep `ui.view = "insights"` working via `#app-menu` until any permanent redistribution (Reports/Overlap → Plan, Weekly Reviews → Coach This week, Badges/XP → Profile) is accepted.

## Phases

### Phase 1 — Navigation swap & baseline Discover hub (Implemented)
- Replaced **Insights** in the bottom bar with **Discover**, and swapped **Palace** beside **Discover** with **Coach** on the right edge: `Today · Plan · Discover · Palace · Coach` (`index.html`, `js/ui/ui.js`, `js/ui/views/view-plan.js`).
- Moved **Insights** (`data-view="insights"`) into `#app-menu` alongside Profile, Settings, and Admin Console.
- Added `js/ui/views/view-discover.js` reusing Plan's hub shell, universal search (`/` shortcut, scope pills, layout toggle), 2×2 tiles (**Picks**, **Saved**, **Experiments**, **Patterns**), **Your interests** strip, and split **Fresh picks** / **Active experiments** snapshots.
- Rebuilt `sw.js` and documented §8 cross-tab synergy and Decision #12.

### Phase 2 — Bidirectional promotion & Coach cleanup (Implemented baseline)
- **Removed duplicate `Explore` sub-tab in Coach (`view-guide.js`)** so Coach focuses strictly on **Today**, **My plan**, **This week**, and **Chat**.
- **Refactored Coach (`view-guide.js`) to the universal Overview hub pattern** (matching `view-plan.js` and `view-discover.js`), keeping the calm `.los-coach-note` banner at the top of Overview, universal search (`listToolbar` + `unifiedSearchView`), 2×2 tiles (**Today**, **My plan**, **This week**, **Discover**), split snapshots, and drill-in `← Coach` headers.
- **Wired 1-tap promotion actions in Discover (`view-discover.js`):**
  - `+ Plan` (`data-disc-to-plan`) → opens `openPlanCreator()` pre-filled with the item title.
  - `Save note` (`data-disc-to-brain`) → saves the item directly into Knowledge Bank via `dispatch("knowledge/create", ...)`.
- **Remaining:** Evaluate permanent Insights placement (keep in `#app-menu` vs. distribute Reports/Overlap → **Plan**, Weekly Reviews → **Coach → This week**, Badges/XP → **Profile**).

### Phase 3 — Sample catalogs, habit linking & Admin / Developer Console seeding (Implemented)
- Added pure domain module `js/domain/discover-catalog.js` covering `book`, `movie`, `show` (including ongoing progress), `song`, `hobby`, `technique`, and `wiki`, plus `resolveHabitLink()` (explicit link or keyword auto-suggestion).
- Added sample generator `js/domain/sample/discover-sample.js` (`makeSampleDiscoverCatalog(habits)` exported via `js/domain/sample.js`) with unit tests (`tests/discover-catalog.test.js`).
- Added Discover library commands (`addDiscoverCatalogItem`, `updateDiscoverCatalogItem`, `removeDiscoverCatalogItem`, `resetDiscoverCatalog`) in `js/application/settings-commands.js`.
- Exposed **Discover Library (Dev Seeder)** inside **Admin Console → Templates** (`js/ui/views/view-admin.js`) and **Library** drill-in + universal search + habit linking inside `js/ui/views/view-discover.js`.

### Phase 4 — External APIs, taste self-analysis & Palace SVG bookshelves (Implemented)
- **Pluggable resilient API adapters (`js/infrastructure/discover-api.js`):** Offline-first adapter interface (`registerDiscoverAdapter`, `resetDiscoverAdapter`, `getDiscoverAdapter`, `searchDiscoverRemote`, `getDiscoverHealth`, `clearDiscoverCache`) with bounded LRU fresh/stale caching, singleflight dedup, per-provider token-bucket rate limits + `Retry-After`, circuit breakers, partial `searchAll()` degradation, strict offline gating across URL preview helpers, `credentials: "omit"` / `referrerPolicy: "no-referrer"`, and unit tests (`tests/discover-api.test.js`). Live lookups stay strictly opt-in via Settings (with cache count + clear action).
- **Multi-signal taste & pattern self-analysis (`js/domain/intelligence/taste-analysis.js`):** Builds on `stat-bounds.js` (Wilson 95% CIs, base-rate lift, single-pool Benjamini–Hochberg FDR, non-overlapping type comparisons) across library items, ratings, shelves, deduplicated mood/energy days, experiments, and linked habits—framed as inspectable, dismissible, user-correctable tentative hypotheses inside **Discover → Patterns** (`view-discover.js`, `tests/taste-analysis.test.js`), reusing `observationPrefs`.
- **Visual bookshelf synergy:** Added a compact, theme-aware inline SVG **Book shelf** preview in **Discover → Library** (`discoverBookshelfSvg()` in `view-discover.js`) linking straight to **Palace →**, plus bidirectional **Linked Library** display inside **Plan**'s `habitDetailView()` (`js/ui/views/plan-detail.js`).

## Exit criteria

- Coach no longer duplicates **Discover**'s `Explore` picks and reuses the shared Overview hub pattern.
- Users can promote any Discover item straight to **Plan** or **Palace** in 1–2 taps.
- Sample catalogs for books, movies/shows, hobbies, techniques, and wiki concepts are editable via `view-admin.js` and covered by `check-sample.mjs` and unit tests.
- Optional external API adapters sit cleanly in `js/infrastructure/` and fail gracefully to local/sample data.
- `npm run check` and `node tools/check-docs.mjs` pass cleanly; user verifies browser flows via `npm run e2e`.
