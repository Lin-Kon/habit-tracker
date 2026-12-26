---
id: adr-0004-state-v7-and-dispatcher
title: ADR 0004 — Top-Level State v7 Slices, Unified Dispatcher, and Life OS Engines
purpose: Record the implemented state schema v7 migration, unified command dispatcher, and Life OS vertical-slice module decisions.
type: adr
status: active
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: [decision-state-v7-dispatcher]
source_of_truth: true
decision_status: accepted
---

# ADR 0004: Top-level state v7 slices, unified dispatcher, and Life OS engines

- **Status:** Accepted and implemented
- **Date:** 2026-12-19
- **Decision owner:** Engineering
- **Builds on:** [ADR 0003](0003-life-os-expansion.md) and [Architecture](../architecture.md)

## Context

Following the folder migration into `js/domain/`, `js/application/`, `js/infrastructure/`, and `js/ui/`, domain data (`badges`, `plan`, `reflections`, `rough`, `rest`, `adjLog`, `periods`, `profile`) still lived inside `state.settings`, mutations ran through direct module calls with no shared command/event pipeline, and the Phase 3–4 Life OS engines had not yet been implemented in code.

## Decision

1. **Top-level `STATE_VERSION = 7` schema (`js/domain/state.js`):**
   - Hoist `badges`, `plan`, `reflections`, `rough`, `rest`, `adjLog`, `periods`, and `profile` out of `state.settings` to top-level `state`.
   - Add top-level Life OS slices: `moodLogs`, `likings`, `promises`, `cooldowns`, `memoryPalaces`, `reviews`, `notifications`, `focusMode`, `mentorState`, and `baseProgression`.
   - Provide an idempotent `migrateState()` (and `hoistLegacySlices()` inside `norm()`) in `js/domain/core.js`, invoked during startup (`js/application/start.js`), storage load (`js/infrastructure/store.js`), and import (`js/application/data-commands.js`).
   - Keep `sync-core.js` wire record keys (`s|profile`, `m|plan|...`, etc.) unchanged while syncing durable top-level Life OS slices (`notifications` and active `focusMode` stay device-local).
2. **Unified command dispatcher & event bus (`js/application/dispatcher.js`, `js/application/register-commands.js`):**
   - Route commands through `dispatch(command)` → validate → execute handler → `commit()` (unless `skipCommit: true`) → emit domain events (`onEvent` / `emitEvent`).
   - Register both new Life OS commands (`js/application/life-os-commands.js`) and existing `*-commands.js` modules (wrapped with `skipCommit: true` to preserve backward compatibility and avoid double commits) via `registerAllCommands()` at startup (`js/ui/app.js`).
3. **Pure Life OS engines & UI boundaries:**
   - Implement browser-free, Node-testable domain engines: `scheduler.js`, `promises.js`, `mood.js`, `memory-palace.js`, `reviews.js`, `techniques.js`, `focus.js`, `mentor-engine.js`, and `base.js`.
   - Note: the domain mentor module is named `mentor-engine.js` (not `mentor.js`) to keep unique module names across layers alongside `js/ui/mentor.js`, as enforced by `tools/check-layers.mjs`.
   - Expose screen-ready state through `js/domain/lifeos-logic.js` (`buildLifeOsViewModel()`) and render the interactive **Life OS Hub** in `js/ui/views/view-lifeos.js` (accessible from the bottom navigation bar and `?view=lifeos`), writing only through `dispatch()`.
   - Add `getViewState()` and `getModalState()` scoped UI helpers backed by `ui.views` / `ui.modals` in `js/domain/state.js` without breaking legacy flat `ui.*` flags.
4. **Optional peer discovery & celebratory UX:**
   - Keep `js/infrastructure/peer-discovery.js` strictly opt-in with a pluggable relay transport (offline-safe by default; live multi-user relay deferred).
   - Trigger `js/ui/kit/celebrate.js` from `celebration/triggered` dispatcher events, respecting `prefers-reduced-motion`.

## Consequences

- [Life OS target architecture and migration plan](../archive/life-os-architecture-plan.md) is superseded by [Architecture](../architecture.md).
- Legacy flat `ui.*` flags remain supported until views migrate incrementally to `getViewState()` / `getModalState()`.
- Older v6 exports and IndexedDB snapshots automatically upgrade to v7 on load/import.

## Revisit when

A live relay transport is chosen for peer discovery, or the app replaces the mutable `state` singleton with an external store/framework. Record a new ADR rather than rewriting this history.
