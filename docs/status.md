---
id: project-status-mirror
title: Project Status Mirror (Current Condition)
purpose: Give developers and agents a single quick-glance mirror of Life OS's current architecture, health metrics, known gaps, and deferred scope without duplicating authoritative specs.
type: reference
status: active
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: [project-status-mirror]
source_of_truth: false
---

# Project status mirror

This is a **living, quick-glance mirror** of the current condition of Life OS (last audited **2026-12-30**). It owns no policy and never overrides source code, tests, or owner docs. For immutable historical benchmarks see [`docs/history/snapshots/`](history/snapshots/); for completed refactoring milestones see [`docs/history/timeline.md`](history/timeline.md).

## 1. Snapshot at a glance

| Area | Current state | Source / Owner |
|---|---|---|
| Hosting & runtime | Static browser app on **GitHub Pages** (zero paid server) | [Architecture](architecture.md) |
| State schema | `STATE_VERSION = 8` (IndexedDB + fallback storage) | `js/domain/state.js` |
| Roadmap progress | **142/144** scoped deliverables implemented (**99%**) across 35 capabilities (1 exploratory: `DISC-003`) | [Roadmap](roadmap/README.md) |
| CSS health | 18 source files, 280,639 bytes (largest: `brain.css` 44,375 bytes; 0 exact dupes, 105 repeated blocks, 23 specificity risks, 21 dynamic orphan candidates) | [CSS standard](standards/css.md) |
| Managed docs | Validated via `node tools/check-docs.mjs` (metadata, links, table columns, roadmap paths) | [Documentation standards](standards/documentation.md) |
| Codebase shape | 113 `js/domain/**/*.js`, 30 `js/application/*.js`, 24 `js/infrastructure/*.js`, 133 `js/ui/**/*.js` (0 JS ≥ 1,000 lines; 0 cross-feature edges; 0 runtime TS errors) | [API & data](api.md) |

## 2. State slices & domain separation

| Group | Count / Slices | Notes |
|---|---|---|
| Core top-level | `habits`, `cats`, `settings` | Persisted local-first state |
| `DOMAIN_MAP_SLICES` | 5 (`badges`, `plan`, `reflections`, `rough`, `rest`) | Keyed date/item maps |
| `DOMAIN_SLICES` | 8 (`DOMAIN_MAP_SLICES` + `adjLog`, `periods`, `profile`) | Core habit-tracker domain |
| `FEATURE_ARRAY_SLICES` | 14 (`moodLogs`, `likings`, `promises`, `cooldowns`, `memoryPalaces`, `reviews`, `notifications`, `tasks`, `knowledgeBank`, `friends`, `friendMessages`, `periodReflections`, `periodPlans`, `experiments`) | Primary future API collection candidates |
| `FEATURE_OBJECT_SLICES` | 8 (`focusMode`, `mentorState`, `baseProgression`, `account`, `circles`, `garden`, `routine`, `cosmetics`) | Singleton/feature-state slices |

**Layer enforcement:** `domain` → `application` → `infrastructure` → `ui` (checked by `tools/check-layers.mjs`), plus horizontal feature isolation (`0` cross-feature edges, `0` `chat/core` leaks via `tools/check-boundaries.mjs`). **Guardrails:** `tools/check-js.mjs` enforces `selectors.js` for canonical goal/due reads (zero remaining schema-drift callers), `intelligence-commands.js` routes UI intelligence & `bottom-pager.js` writes through `dispatch()`, `tools/check-typecheck-ratchet.mjs` holds runtime TS at `0/0` errors, and peer sync covers **19 / 22** feature slices (excluding transient `notifications` and cloud-only `account`/`circles`) plus 4 settings slices. Next prioritized work lives in [`docs/plans/next-priorities-plan.md`](plans/next-priorities-plan.md).

## 3. Navigation & UX health (all High/Medium hotspots resolved)

| Status | Area | Current state |
|---|---|---|
| **Resolved (Depth 3 → 2)** | Plan → Habits | `HAB_MANAGE_TABS` flattened into `<details>` disclosures; `HV_MODES` marked as `role="group"` toolbar toggle |
| **Resolved** | Memory Studio & Palace | Template catalog sub-tabs converted to `<details>` disclosures; inner filter rails converted to `role="group"`/`aria-pressed` |
| **Resolved** | Plan → Calendar & Insights → Reports | `Week`/`Month` and `RANGES` marked as explicit `role="group"` toolbar toggles |
| **Resolved** | `badgesView()` | Canonical owner is `Insights → Badges`; `Profile → Badges` links via `data-view="badges"` |
| **Resolved** | Profile → Companions | 12 cards grouped into 4 collapsible `<details>` disclosures |
| **Healthy baseline** | Settings | Uses `<details data-sec="...">` disclosures instead of nested tabs |

Rules: max 1 level of in-page tabs, primary daily actions in 1–2 taps — see [Structure, API readiness & navigation standard](standards/structure-and-navigation.md).

## 4. Static-first readiness (future API, admin & premium)

- **Ready today:** `dispatch()` command router (`js/application/dispatcher.js`), pure browser-free `js/domain/pack-manifest.js` (manifest validation, `sha256`, `version`, locale fallback chains), and `getCloud()` offline-noop adapter pattern.
- **Hardcoded content candidates:** `mentor-recommendations.js` (31 KB), `coach-catalog.js` (17.6 KB), `onboarding-beats.js` (12.8 KB), `science-notes.js` (12.2 KB), `palace-template-catalog.js` (11.9 KB), `story-library.js` (10.9 KB), `routine.js` (10.1 KB), `templates.js` (6.5 KB), `holidays.js` (5.2 KB). *(Default `friends` personas extracted from `state.js` into `js/domain/friends.js`.)*
- **API-readiness:** **14/14 `FEATURE_ARRAY_SLICES`** hardened with collision-safe/opaque IDs, timestamps, and cross-entity ID refs (mapped in [API & data](api.md)).
- **Legacy cleanup debt:** ~33 flat `ui.*` flags remain alongside scoped `getViewState()` / `getModalState()`.

## 5. Deferred / next handoff

- **Next priorities queue:** Prioritized post-burn-down queue categorized into Extra High Effort, High, Medium, and Low tiers lives in [`docs/plans/next-priorities-plan.md`](plans/next-priorities-plan.md).
- **Hosted backend API & database:** Deferred until financially viable; zero-server GitHub Pages stays default.
- **Admin panel & dynamic remote updates:** Local dev-mode **Admin Console** (`js/ui/views/view-admin.js`, gated by `js/infrastructure/admin-access.js`) now manages `maxPalaces` (`3`/`5`/`10`), plan caps (`maxActiveHabits`, `maxActiveGoals`, `maxOpenTasks`, `maxActivePromises`), display thresholds (`statusDropdownThreshold`, `agendaPreviewLimit`), retention policies and pruning (`retentionNoiseDays`, `retentionClosedDays`, `pruneExpiredRecords`), and system diagnostics; real auth, server-side enforcement, and remote pack publishing remain deferred.
- **Premium / optional packages:** Deferred; keep future checks at one adapter/command seam and aligned with [Accepted decisions](history/decisions.md) §7 (cosmetics only).
- **Planned companion UX:** Storyboard and Today Coach hub specs live in [`docs/plans/companion-visual-direction.md`](plans/companion-visual-direction.md).
- **Package extraction (`@lin-kon/companion-chat`):** Open items tracked in [`docs/roadmap/catalog/packages.yml`](roadmap/catalog/packages.yml) (`PKG-CHAT-002`).

## 6. How to keep this mirror fresh

Update this file only when a major architectural count, hotspot status, or phase changes (do not duplicate step-by-step checklists or policy text). Run `node tools/check-docs.mjs` after editing.
