---
id: phase3-modularization-plan
title: Phase 3 Modularization & Persistence Scaling Plan
purpose: Break up view-lifeos.js and life-os-commands.js into concrete-noun slice modules, retire app-name-prefixed filenames, and plan per-slice IndexedDB persistence.
type: working
status: superseded
replacement: ../architecture.md
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: []
source_of_truth: false
created: 2026-12-24
completion_condition: Archive or supersede into docs/architecture.md once Steps 1–4 are implemented on main
---

# Phase 3 modularization & persistence scaling plan

## Why this refactor matters

`js/ui/views/view-lifeos.js` (59.5 KB, 19 exported card builders) acts as a shared cross-screen card library imported by 5 separate views (`view-guide.js`, `view-home.js`, `view-plan.js`, `view-profile.js`, `view-settings.js`), while `js/application/life-os-commands.js` (33.6 KB) bundles all hub command registrations inside a single `registerLifeOsCommands()` function. Several source and test filenames also carry the app name (`lifeos` / `life-os`), which should be retired in favor of concrete domain nouns. Meanwhile, `js/infrastructure/store.js` still writes the full `state` object into a single IndexedDB row (`DB_ROW = "state"`) on every `commit()`.

## Step 1 — Split `js/ui/views/view-lifeos.js` into 4 concrete-noun card modules

Move each group of exported cards into a focused module under `js/ui/views/cards/` (or flat `js/ui/views/*-cards.js`) without any `lifeos-` prefix. Keep `view-lifeos.js` only as a temporary re-export barrel while migrating importers, then delete it.

| New module | Exported functions (current lines in `view-lifeos.js`) | Importers to update |
|---|---|---|
| `home-cards.js` | `adaptiveDayCard` (177), `gardenCard` (356), `gardenMetricsCard` (380), `periodReflectionCard` (385), `periodPlanCard` (390), `knowledgeBankCard` (400), `knowledgeEditCard` (405), `reflectionSuggestionActions` (422), `welcomeReturnCard` (691) | `view-home.js` |
| `plan-cards.js` | `wrappedReviewsCard` (44), `promisesCard` (502) | `view-plan.js` |
| `mentor-cards.js` | `focusModeCard` (243), `suggestedTechniquesCard` (265), `mentorToneCard` (289), `baseProgressionCard` (317), `friendTranscriptCard` (414) | `view-guide.js`, `view-profile.js`, `view-settings.js` |
| `social-cards.js` | `peerDiscoveryCard` (469), `communityFeedCard` (645), `guidanceCirclesCard` (723) | `view-settings.js` |

### Execution guardrails
1. Update `tools/check-layers.mjs` for every new file added under `js/ui/views/`.
2. Run `node tools/build-sw.mjs` after adding/moving modules so `sw.js` stays aligned.
3. Migrate importers one view at a time, then delete `view-lifeos.js`.

## Step 2 — Split `js/application/life-os-commands.js`

Split `registerLifeOsCommands()` (33.6 KB) into concrete-noun command modules:
- `garden-commands.js` (garden, pet state, cosmetics, companion interactions)
- `promises-commands.js` (evidence-gated promises & cooldowns)
- `review-commands.js` (wrapped reviews, period reflections, period plans)
- `knowledge-commands.js` (knowledge bank CRUD & editing)
- `focus-commands.js` (focus mode, notifications, quiet hours)

Register each module directly from `js/application/register-commands.js` and retire `life-os-commands.js` once all handlers move.

## Step 3 — Retire remaining app-name-prefixed source & test files

| Current file | Target action |
|---|---|
| `js/ui/views/view-lifeos.js` | Split into the 4 card modules in Step 1, then delete |
| `js/application/life-os-commands.js` | Split into the 5 command modules in Step 2, then delete |
| `js/domain/lifeos-logic.js` | Rename by domain (e.g., `hub-logic.js`) or split alongside Step 1 cards |
| `tests/life-os-engines.test.js` | Rename to `engines.test.js` or split by engine slice |
| `tests/e2e/lifeos.spec.js` | Rename by feature/flow (e.g., `hub.spec.js`) |

Note: Historical docs (`docs/adr/0003-life-os-expansion.md`, `docs/plans/life-os-architecture-plan.md`) keep their original filenames for link stability; `_site/` updates automatically on rebuild.

## Step 4 — Per-slice IndexedDB persistence (when multi-year logs grow)

In `js/infrastructure/store.js`, evolve `persistState(state)` from writing one monolithic `DB_ROW = "state"` record on every `commit()` to storing versioned slice keys (`state:habits`, `state:logs`, `state:reflections`, `state:settings`, etc.) using dirty-slice tracking from `dispatcher.js` / `commit.js`. Keep a one-way migration path that reads the legacy `DB_ROW = "state"` entry and falls back cleanly to `localStorage` if IndexedDB is unavailable.

## Verification

Run after each step:
- `node tools/check.mjs` (covers layer boundaries, import cycles, SW list, CSS, docs, ESLint, and unit tests)
- `npm.cmd run e2e` when moving UI card modules or changing `view-home.js`, `view-plan.js`, `view-guide.js`, `view-profile.js`, or `view-settings.js`
