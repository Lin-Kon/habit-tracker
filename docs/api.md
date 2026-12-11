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

This is a navigation reference, not a generated API contract. Exact fields, validation, return values, and behavior are defined by the current code and tests. Check those sources before changing or relying on a signature.

## Shared state

`js/state.js` exports two mutable objects:

- `state`: persisted app data, initially including `habits`, `cats`, and `settings`.
- `ui`: transient screen state such as the current view, selected dates, open panels, and timer UI state.

Settings and nested data are normalized and extended at runtime. The initial object in `state.js` is not a complete schema for every field that can appear in saved state. Avoid maintaining a second exhaustive schema in this file unless it is verified against normalization, import/export, sync, and tests.

## Where to look

| Concern | Source |
|---|---|
| Initial shared state | `js/state.js` |
| Domain rules and normalization | `js/core.js`, `js/dates.js`, `js/holidays.js` |
| Screen-ready data | `js/*-logic.js` |
| Habit changes | `js/habit-commands.js` |
| Settings changes | `js/settings-commands.js` |
| Log changes | `js/log-commands.js` |
| Guide/profile changes | `js/guide-commands.js` |
| Timers and timer calculations | `js/timer-logic.js`, `js/timers.js` |
| Persistence | `js/store.js`, `js/commit.js` |
| AI client functions | `js/local-ai.js`, `vendor/@lin-kon/ai-provider/` |
| Sync validation and data records | `js/sync-core.js`, `vendor/@lin-kon/qr-data-share/` |

## Change and observe state

Application command modules generally update `state` and finish through `commit()`. `commit()` invokes the persistence adapter and notifies listeners registered through `onCommit`. Some UI input paths may save without triggering a full redraw to preserve editing behavior; follow the current caller and tests when modifying them.

Prefer existing functions in the relevant command or logic module. Before documenting a signature, inspect its export, callers, and tests. Keep validation and return behavior close to the implementation rather than copying old tables from earlier docs.

## Compatibility and data changes

Data migration, backup import/export, and sync cleaning affect persisted shapes. Before removing or renaming a field, inspect normalization in `js/core.js`, import/export code, and the cleaners in `js/sync-core.js`; add or update tests for the intended compatibility behavior as part of the implementation change.

There is no verified, general migration runner contract in the audited documentation. Do not assume a `tools/migrate.mjs` script exists or that every command signature change requires such a script.
