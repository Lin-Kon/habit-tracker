---
id: api-data-map
title: State and Code Interface Map
purpose: Route maintainers to the implementation and tests that define Life OS data and code interfaces.
type: reference
status: active
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: [api-data-map]
source_of_truth: true
---

# State and code interface map

This is a navigation reference, not a generated API contract. Exact fields, validation, return values, and behavior are defined by the current code and tests. Check those sources before changing or relying on a signature. For forward-looking rules on domain ownership, stable IDs, ID-based relationships, serializable command boundaries, and versioned data packs for a future backend API and admin panel, see [Structure, API readiness & navigation architecture standard](standards/structure-and-navigation.md).

## Shared state

`js/domain/state.js` exports `STATE_VERSION` (`8`), slice constants (`DOMAIN_SLICES`, `FEATURE_SLICES`), scoped UI helpers (`getViewState()`, `getModalState()`), and two mutable objects:

- `state`: persisted app data, including top-level `habits`, `cats`, `badges`, `plan`, `reflections`, `rough`, `rest`, `adjLog`, `periods`, `profile`, Life OS slices (`moodLogs`, `likings`, `promises`, `cooldowns`, `memoryPalaces`, `reviews`, `notifications`, `focusMode`, `mentorState`, `baseProgression`), and user preferences in `settings`.
- `ui`: transient screen state including the `views` and `modals` scoped containers alongside legacy flat flags.

Settings and nested data are normalized and upgraded from legacy v6/v7 payloads to v8 at runtime via `migrateState()` and `norm()` in `js/domain/core.js`. Avoid maintaining a second exhaustive schema in this file unless it is verified against normalization, import/export, sync, and tests.

## Where to look

| Concern | Source |
|---|---|
| Initial shared state & scoped UI helpers | `js/domain/state.js` |
| Domain rules, v6/v7→v8 migration, snapshots | `js/domain/core.js`, `js/domain/dates.js`, `js/domain/holidays.js` |
| Screen-ready view-models | `js/domain/*-logic.js`, `js/domain/hub-logic.js` |
| Life OS domain engines | `js/domain/scheduler.js`, `js/domain/promises.js`, `js/domain/mood.js`, `js/domain/memory-palace.js` (`palace-srs.js`, `palace-bulk.js`, `palace-props.js`), `js/domain/contracts/` (`catalog-schema.js`, `habit-vitality.js`, `ecology-kernel.js`), `js/domain/reviews.js`, `js/domain/techniques.js`, `js/domain/focus.js`, `js/domain/mentor-engine.js`, `js/domain/base.js` |
| Unified command dispatcher & registration | `js/application/dispatcher.js`, `js/application/register-commands.js` |
| Domain command modules | `js/application/habit-commands.js`, `js/application/settings-commands.js`, `js/application/log-commands.js`, `js/application/guide-commands.js`, `js/application/goals-commands.js`, `js/application/home-commands.js`, `js/application/data-commands.js`, `js/application/garden-commands.js`, `js/application/promises-commands.js`, `js/application/review-commands.js`, `js/application/knowledge-commands.js`, `js/application/focus-commands.js`, `js/application/intelligence-commands.js` |
| Timers and timer calculations | `js/domain/timer-logic.js`, `js/application/timer-commands.js`, `js/ui/timers.js` |
| Persistence | `js/infrastructure/store.js`, `js/application/commit.js`, `js/application/start.js` |
| Canonical selectors & ecology | `js/domain/selectors.js`, `js/domain/garden-ecology.js`, `js/application/evidence-seam.js` |
| Local intelligence core | `js/domain/intelligence/` (`state-estimator.js`, `stat-bounds.js`, `lever-bandit.js`, `moment-planner.js`, `evidence-graph.js`, `counterfactual.js`, `context-contract-v2.js`, `taste-analysis.js`, `sleep-routine-analysis.js`) |
| Discover catalog, benchmarks & resilient API adapters | `js/domain/discover-catalog.js`, `js/infrastructure/discover-api.js`, `js/infrastructure/cohort-benchmarks-adapter.js`, `js/application/ports.js` |
| AI client & peer adapters | `js/infrastructure/local-ai.js`, `js/infrastructure/peer-discovery.js`, `vendor/@lin-kon/ai-provider/` |
| Sync validation and data records | `js/infrastructure/sync-core.js`, `js/infrastructure/sync-feature-validate.js`, `js/infrastructure/sync-slice-validate.js`, `vendor/@lin-kon/qr-data-share/` |
| Hub cards & celebrations | `js/ui/views/home-cards.js`, `js/ui/views/plan-cards.js`, `js/ui/views/mentor-cards.js`, `js/ui/views/social-cards.js`, `js/ui/kit/celebrate.js` |

## Change and observe state

Application command modules update `state` and finish through `commit()` (`js/application/commit.js`), which invokes the persistence adapter and notifies listeners registered through `onCommit`. New Life OS workflows and unified callers route through `dispatch()` (`js/application/dispatcher.js`), which validates input, executes the handler, commits (unless `skipCommit: true`), and emits domain events (`onEvent` / `emitEvent`).

Prefer existing functions in the relevant command or logic module. Before documenting a signature, inspect its export, callers, and tests.

## Compatibility and data changes

Data migration, backup import/export, and sync cleaning affect persisted shapes. Before removing or renaming a field, inspect `migrateState()` and `norm()` in `js/domain/core.js`, import/export code in `js/application/data-commands.js`, and the cleaners in `js/infrastructure/sync-core.js`; add or update tests for the intended compatibility behavior as part of the implementation change.

## Future API resource map (`FEATURE_ARRAY_SLICES`)

The 14 top-level feature array slices in `js/domain/state.js` map directly to their owning domain module, command module, and planned future REST resource (no backend exists yet; GitHub Pages stays zero-server per [Accepted decisions](history/decisions.md) §10):

| State slice | Domain module | Command module / prefix | Future API resource |
|---|---|---|---|
| `tasks` | `js/domain/tasks.js` | `tasks/*` (`register-commands.js`) | `/api/tasks` |
| `periodReflections` | `js/domain/period-reflections.js` | `reflections/*` (`review-commands.js`) | `/api/reflections` |
| `periodPlans` | `js/domain/period-plans.js` | `plans/*` (`review-commands.js`) | `/api/plans` |
| `knowledgeBank` | `js/domain/knowledge-bank.js` | `knowledge/*` (`knowledge-commands.js`) | `/api/knowledge` |
| `promises` | `js/domain/promises.js` | `promises/*` (`promises-commands.js`) | `/api/promises` |
| `cooldowns` | `js/domain/promises.js` | `promises/*` (`promises-commands.js`) | `/api/cooldowns` |
| `likings` | `js/domain/mood.js` | `mood/*` (`promises-commands.js`) | `/api/likings` |
| `moodLogs` | `js/domain/mood.js` | `mood/*` (`promises-commands.js`) | `/api/mood-logs` |
| `experiments` | `js/domain/self-discovery.js` | `settings-commands.js` | `/api/experiments` |
| `memoryPalaces` | `js/domain/memory-palace.js` | `knowledge-commands.js` | `/api/memory-palaces` |
| `reviews` | `js/domain/reviews.js` | `reviews/*` (`review-commands.js`) | `/api/reviews` |
| `notifications` | `js/domain/focus.js` | `notifications/*` (`focus-commands.js`) | `/api/notifications` |
| `friends` | `js/domain/friends.js` | `friends/*` (`garden-commands.js`) | `/api/friends` |
| `friendMessages` | `js/domain/friends.js` | `friends/*` (`garden-commands.js`) | `/api/friend-messages` |
