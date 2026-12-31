---
id: independent-timer-plan
title: Independent Universal Timer & Concurrent Background Timers
purpose: Plan the migration from habit-locked timers to a zero-dependency incubating @lin-kon/timer core with an injected Life OS host bridge, universal targets, and concurrent background timers.
type: working
status: working
owner: engineering
audience: [developer, agent]
authoritative_for: []
source_of_truth: false
created: 2026-12-31
completion_condition: Remove and distill into docs/history/timeline.md after TIMER-012, TIMER-013, TIMER-014, and PKG-TIMER-001 are implemented and verified.
---

# Independent Universal Timer & Concurrent Background Timers

> **Lifecycle:** One-time working plan (`docs/plans/`). Recorded in [Decision #17](../history/decisions.md#17-independent-universal-timer-and-concurrent-background-timers-2026-12-31) and tracked under `TIMERS` in `docs/roadmap/catalog/timers.yml` (`TIMER-012`–`TIMER-014`) and `INCUBATING-TIMER` in `docs/roadmap/catalog/packages.yml` (`PKG-TIMER-001`–`PKG-TIMER-002`). Mirrors the zero-dependency package incubation model established by `@lin-kon/companion-chat` ([Vendoring standard](../standards/vendoring.md)).

## Problem Statement (Verified Habit-Coupling)

Today the timer subsystem is tightly coupled to `state.habits` and Life OS globals:

- `js/domain/core.js:143` and `tNorm()` in `js/domain/timer-logic.js:27` wipe `state.settings.run` / `state.settings.bg` if `id` is not found in `state.habits`.
- `runH()` (`js/domain/stats.js:146`) and `bgH()` (`js/domain/timer-logic.js:14`) only search `state.habits`.
- `startBg()` (`js/domain/timer-logic.js:168`) refuses to start without an active `state.settings.run` or `pomo.brk`, and `orphDue()` forces a 2-minute promote/stop prompt when the main timer stops.
- `state.settings.pomo.bgPaused` (`js/domain/timer-logic.js:55-60`) stores only a single habit ID string rather than multiple concurrent background timer keys.
- `endPrimaryRun()` and `stopBg()` always write to `h.ent` via `addEntry()`.
- `overlapData()` (`js/domain/timer-logic.js:267`) keys live intervals by habit ID (`{ h, a, b, s }`).
- `js/ui/views/view-home.js` (`readyCard`, `backgroundCard`, `#xhsel`, `#xbgsel`) only offers `state.habits.filter(canTime)`.
- `js/domain/timer-logic.js`, `js/application/timer-commands.js`, `js/ui/timers.js`, and `js/ui/timer-adjust.js` import Life OS globals directly (`state`, `save()`, `commit()`, `dispatch()`, `addEntry()`, `ui.timerAdjust`, `toast()`, `ic()`).

Patching these globals in place would deepen coupling and block future reuse. Instead, the timer subsystem will be rebuilt around an incubating, zero-dependency `@lin-kon/timer` core with an injected host bridge.

## Product Decisions

1. **Universal targets:** Both main and background timers can track either a **freeform custom label** or **any searchable/pickable app item** (habits, tasks, goals, promises, Memory Palaces, Knowledge Bank notes, experiments). The core treats targets as opaque `{ kind, id, label, color?, icon?, meta? }`.
2. **Multitasking background timers:** Keep **1 optional main timer** (focus/Pomodoro-compatible) plus **multiple concurrent background timers** (`backgrounds[]`) that can start and continue independently without requiring a main timer or triggering a forced promote/stop prompt.
   - **UX guardrail:** Keep the mobile/mini run bar calm—show active rows compactly and collapse/summarize beyond 2–3 concurrent background timers.
3. **Rich standalone feature + future package:** Design the timer as a standalone rich feature (stopwatch, countdown, Pomodoro rounds, concurrent background tracks, laps/notes, session log, overlap insights) incubated with **zero host-app imports** so it can later be extracted into `@lin-kon/timer`.
4. **Backward compatibility:** When `target.kind === "habit"`, the Life OS adapter continues writing to `h.ent` via `addEntry(h, ...)` so existing streaks, badges, reports, and timeline tracks stay intact. Non-habit and custom sessions persist in a generic time log (`state.timeLogs`).

## Three-Layer Architecture (Layer-Safe & Mirroring `@lin-kon/companion-chat`)

> **Layer-boundary note (`tools/check-layers.mjs`):** Unlike `@lin-kon/companion-chat` (which is imported only by UI), the timer engine is shared by `domain` (`timer-logic.js`), `application` (`timer-commands.js`), and `ui` (`timers.js`, standalone Timer view). Because `tools/check-layers.mjs` ranks folders `domain: 0 < application: 1 < infrastructure: 2 < ui: 3`, putting the engine inside `js/ui/` would trigger a layer violation. Split the incubating package into a **pure `domain`-rank engine (`js/domain/timer-core/`)** and a **standalone UI shell (`js/ui/timer/`)**—both with zero host-app imports.

### Layer 1 — Zero-Dependency Incubating Core

**Pure engine (`js/domain/timer-core/`)** — Node-importable, browser-free, zero host-app imports (`#domain/*`, `#application/*`, `#infrastructure/*`, `#ui/*`, or host globals):

- **`timer-core.js`** — Public barrel export (future `@lin-kon/timer` `exports["."]` entry point).
- **`timer-engine.js`** — Pure, clock-injected (`now = () => Date.now()`) state machine:
  - Optional main timer (`main`: stopwatch, countdown, or Pomodoro focus/break rounds).
  - Multiple concurrent background timers (`backgrounds[]`), each with its own opaque `target`, `key`, `at`, `mode`, `laps[]`, `notes[]`, and auto-pause state (`ackAt`, `warned`).
  - Independent background lifecycle: start, pause/stop, or promote any specific background timer (`stopBackground(key)`, `switchBackgroundToMain(key)`) with no forced orphan prompt.
  - **Duplicate-target policy:** Attempting to start a target whose `targetKey` is already running in `main` or `backgrounds[]` is a no-op that returns `{ status: "already_running", slot, key }` so the host can focus the existing row or show an info toast (never silently double-start). Starting a running background target as `main` promotes it in place via `switchBackgroundToMain(key)`.
  - **Pomodoro multi-background pause:** Replace single `bgPaused` with `bgPausedKeys[]`. When `bgKeep: false` at break start, pause all active `backgrounds[]` entries and store their keys/targets in `bgPausedKeys[]`; restore them automatically when the next focus round starts.
  - Per-timer `±` time adjustments (`1`, `5`, `10`, `15`, `30` min) sharing a rolling 30-min / 2-hour adjustment budget with undo refunds.
  - Auto-pause safety (`Off`, `2h`, `4h`, `6h`, `8h` thresholds, 15-min pre-pause warning, capped logged duration).
  - Laps and quick session notes recorded per running timer.
- **`timer-overlap.js`** — Pure interval tracker and overlap math keyed by opaque target key (`targetKey(target)` → e.g. `"habit:abc"`, `"task:t1"`, `"custom:laundry"`), pairing `p` (primary/main) vs `b` (background) intervals with read fallback to legacy `{ h, a, b, s }` rows.
- **`timer-target.js`** — Opaque target helpers: `normalizeTarget(ref)`, `targetKey(target)`, `formatTargetLabel(target)`.
- **`README.md`** — Package contract, bridge options, CSS token list, and standalone extraction guide.

**Standalone UI components (`js/ui/timer/`)** — zero host-app imports, accepts callbacks and semantic CSS tokens (future `@lin-kon/timer/ui` export):

- **`timer-view.js`** — Standalone Timer workspace (stopwatch, countdown, Pomodoro controls, concurrent background tracks, laps/notes, session log, overlap insights).
- **`timer-picker.js`** — Universal searchable target picker with instant freeform custom-label start.

### Layer 2 — Injected Host Bridge + Thin Life OS Adapter

Lives in Life OS (`js/domain/timer-logic.js` and `js/application/timer-commands.js`) and injects host capabilities into the core:

```js
// Host bridge contract passed to createTimerCore / createTimerShell
{
  now: () => Date.now(),
  searchTargets(query),          // habits, tasks, goals, promises, Memory Palaces, notes, experiments + "Start as custom"
  onSessionComplete(session),    // routes habit → addEntry(h, ...), non-habit/custom → state.timeLogs
  persist(snapshot),             // writes snapshot via dispatch()/commit()/save()
  notify(event),                 // maps to toast() and optional browser notifications
  onTick?(snapshot),             // optional lightweight subscriber for live elapsed clocks
  formatTime?(hhmm),             // injected #domain/time-math.js formatter
  formatDate?(iso),              // injected #domain/time-math.js formatter (Decision #15)
  resolveAccent?(target),        // optional semantic accent lookup
}
```

Adapter responsibilities:
- **Legacy migration (keep `STATE_VERSION = 8` additive):**
  - Normalize legacy `{ id, at }` main timer entries to `{ target: { kind: "habit", id, label: h.name }, at }`.
  - Migrate single `state.settings.bg` into `backgrounds[]` and legacy `pomo.bgPaused` string into `pomo.bgPausedKeys[]`.
  - Only drop a habit-targeted active timer on normalize when `target.kind === "habit"` and the habit no longer exists; non-habit and custom targets persist safely.
- **State, sample, and sync registration:**
  - Register `timeLogs` in `FEATURE_ARRAY_SLICES` / `FEATURE_SLICES` (`js/domain/state.js`) keeping `STATE_VERSION = 8` additive.
  - Register a sample builder in `SAMPLE_BUILDERS` (or add `"timeLogs"` to `SAMPLE_OMITTED_SLICES`) in `js/domain/sample.js` so `tools/check-sample.mjs` passes.
  - Add `timeLogs` to `SYNC_FEATURES` / `KEYRE` with field-by-field sanitization (`cleanTimeLogs()`) in `js/infrastructure/sync-feature-validate.js` (mirroring `cleanGarden()` from Decision #14).
- **Persistence routing & `dayStart` attribution:**
  - When `session.target.kind === "habit"`, write to `h.ent` via `addEntry(h, ...)` so streaks, badges, reports, and timeline tracks remain unchanged.
  - Route all non-habit and custom sessions to `state.timeLogs`.
  - Attribute session dates using the app's configured `state.settings.dayStart` hour so overnight sessions land on the active logical day, and format all displayed dates/times via `formatDate()` / `formatTime()` from `#domain/time-math.js` (Decision #15).
- **Retention & compaction:**
  - Keep `state.settings.ivs` pruned at 180 days (`timer-logic.js:35`).
  - Mirror `state.settings.keepDays` for `state.timeLogs`: keep full detailed rows (with `laps[]` and `notes[]`) inside `keepDays`, then compact older entries into per-day/per-`targetKey` duration summaries (dropping raw per-lap noise while preserving total duration and latest label snapshot).
- **Multi-tab & sync merge rule:**
  - Keep `at` timestamps authoritative. When merging `backgrounds[]` across concurrent tabs or sync restores, deduplicate by `targetKey` and keep the entry with the newest `at` timestamp.
- **Cross-app target search & compatibility selectors:**
  - Query existing slices (`habits`, `tasks`, `settings.goals`, `promises`, `memoryPalaces`, `knowledgeBank`, `experiments`) and always include an instant `"Start as custom: <query>"` result.
  - Keep `selectActiveTimer()` (`js/domain/selectors.js`) exposing `backgrounds[]` alongside derived legacy fields during rollout.

### Layer 3 — Standalone Timer View Routing, Scoped CSS & Thin Slots

- **Standalone Timer view routing (Decision #13 compliant):**
  - Keep the primary 5-slot bottom bar unchanged. Open the standalone Timer view via `navigateTo()` (`#ui/kit/nav.js`, resetting scroll and clearing transient UI state) from:
    1. Tapping the persistent mini run bar (`js/ui/timers.js`).
    2. Quick-launch links inside Home's `readyCard` / `backgroundCard`.
    3. `#app-menu` and the Command Palette (`#cmd-btn`).
  - Set the top header `<h1>` to `Timer` on the standalone view (auto-restoring `Life OS` when leaving, per Decision #13).
- **Scoped stylesheet (`styles/timer.css`) & build pipeline:**
  - Wrap all rules in `@layer components`, using only semantic custom properties from `styles/tokens.css` with zero literal hex/RGB/HSL values and zero `!important`.
  - Register `styles/timer.css` in `js/ui/load-styles.js`, `tools/build-css.mjs`, and `tools/check-css.mjs`, then rebuild assets (`node tools/build-css.mjs` and `npm run sw`).
- **Thin Life OS launchers & summaries:**
  - `js/ui/views/view-home.js` (`readyCard`, `backgroundCard`) uses the universal searchable picker and acts as a quick launcher into the timer bridge.
  - `js/ui/timers.js` persistent mini run bar stays calm across non-Today tabs: shows the active main timer (or Pomodoro break) plus compact background rows, collapsing/summarizing into a `+N more` indicator beyond 2–3 concurrent background timers.
  - `js/ui/timer-adjust.js` keys adjustment chip drawers by `(which, key)` so adjusting one background timer never toggles others.
  - `js/ui/views/view-day.js` and `js/ui/views/view-reports.js` render `state.timeLogs` sessions alongside `h.ent` on the daily timeline, Time Log, and overlap pairs (using `formatDate()` / `formatTime()`).

## Proposed Data Model (Additive & Backward-Compatible)

```js
// Opaque TimerTarget passed into the core and stored on timers/logs:
{
  kind: "habit" | "task" | "goal" | "promise" | "palace" | "note" | "experiment" | "custom",
  id: string | null,     // null for "custom"
  label: string,         // display snapshot (survives rename/delete)
  color?: string,        // optional semantic token / entity color
  icon?: string,         // optional emoji/icon snapshot
  meta?: object          // optional host-defined metadata (never inspected by core)
}
```

- **Main timer (`state.settings.run`):** `{ target, at, mode?, durationSecs?, laps?, notes?, ackAt?, warned? }` (legacy `{ id, at }` normalized on load).
- **Concurrent background timers (`state.settings.bgs`):** Array of `{ key, target, at, mode?, laps?, notes?, ackAt?, warned? }` (legacy single `state.settings.bg` migrated into `bgs[]` on load).
- **Pomodoro state (`state.settings.pomo`):** Extend with `bgPausedKeys: string[]` (migrating legacy string `bgPaused` into `[bgPaused]` if non-empty).
- **Non-habit session log (`state.timeLogs`):** Array of `{ id, date, start, secs, side: "p" | "b", target, laps?, notes?, man?: 1 }` (registered in `state.js`, `sample.js`, and `sync-feature-validate.js`; stays on `STATE_VERSION = 8`).
- **Overlap intervals (`state.settings.ivs`):** Add optional `k` (target key) alongside legacy `h` so `overlapData()` handles habit and cross-app pairs seamlessly.

## Phased Rollout

### Phase 1 — Zero-Dependency Core (`TIMER-012`, `PKG-TIMER-001`)
- Create `js/domain/timer-core/` (`timer-core.js`, `timer-engine.js`, `timer-overlap.js`, `timer-target.js`, `README.md`) with clock injection (`now()`) and zero host-app imports (keeps `tools/check-layers.mjs` green).
- Implement stopwatch, countdown, Pomodoro rounds (`bgPausedKeys[]`), concurrent `backgrounds[]`, duplicate-target guard, laps/notes, auto-pause safety, shared rolling `±` adjustment budget, and target-keyed overlap math (`p` vs `b`).

### Phase 2 — Host Bridge & Thin Life OS Adapter (`TIMER-012`, `TIMER-013`)
- Refactor `js/domain/timer-logic.js` and `js/application/timer-commands.js` into a thin adapter implementing `{ searchTargets, onSessionComplete, persist, notify, onTick, formatTime, formatDate }`.
- Register `timeLogs` in `js/domain/state.js` (`FEATURE_ARRAY_SLICES`), `js/domain/sample.js` (`SAMPLE_BUILDERS` / `SAMPLE_OMITTED_SLICES`), and `js/infrastructure/sync-feature-validate.js` (`SYNC_FEATURES`, `cleanTimeLogs()`), keeping `STATE_VERSION = 8`.
- Migrate legacy `{ id, at }`, single `settings.bg` → `backgrounds[]`, and `pomo.bgPaused` → `pomo.bgPausedKeys[]`; preserve non-habit and custom active timers in `js/domain/core.js:143` and `tNorm()`.
- Route `target.kind === "habit"` sessions to `h.ent` via `addEntry(h, ...)` and non-habit/custom sessions to `state.timeLogs`, honoring `dayStart` attribution, `keepDays` compaction, and `backgrounds[]` dedupe-by-`targetKey` on merge.
- Expose `backgrounds[]` via `selectActiveTimer()` (`js/domain/selectors.js`).
- Remove the main-timer prerequisite from `startBg()` and retire the forced 2-minute `orphDue()` promote/stop prompt.

### Phase 3 — Standalone Timer UI, Scoped CSS & Thin Slots (`TIMER-014`, `PKG-TIMER-001`)
- Add `styles/timer.css` (`@layer components`, `styles/tokens.css` tokens only) and register it in `js/ui/load-styles.js`, `tools/build-css.mjs`, and `tools/check-css.mjs`.
- Build `js/ui/timer/` (`timer-view.js`, `timer-picker.js`) with zero host-app imports and wire entry points via `navigateTo()` (`<h1>` = `Timer`).
- Simplify Home (`readyCard`, `backgroundCard`) into universal searchable launchers and update the persistent mini run bar (`js/ui/timers.js`) to summarize/collapse beyond 2–3 concurrent background timers.
- Update `js/ui/timer-adjust.js`, `js/ui/views/view-day.js`, and `js/ui/views/view-reports.js` to handle keyed background adjustments and `state.timeLogs` entries formatted with `formatDate()` / `formatTime()`.
- Run `node tools/build-css.mjs` and `npm run sw` after adding new JS/CSS assets.

### Phase 4 — Unit Tests & Verification
- Update `tests/timer-logic.test.js` and `tests/timer-commands.test.js`:
  - Core clock-injected state transitions (stopwatch, countdown, Pomodoro rounds with `bgPausedKeys[]`, laps/notes) with **no host-app imports**.
  - Duplicate-target policy (already running in `main` or `backgrounds[]`, promoting running background to `main`).
  - Legacy `{ id, at }`, single `settings.bg` → `backgrounds[]`, and `pomo.bgPaused` → `pomo.bgPausedKeys[]` migration.
  - Custom freeform and non-habit entity timers preserved across normalization.
  - Starting/stopping 2+ concurrent background timers with and without a main timer (no forced orphan prompt).
  - Promoting one background timer to main without disturbing other running background timers.
  - Shared rolling 30-min / 2-hour `±` adjustment budget across main and multiple background timers, with undo refunds.
  - Auto-pause warnings, capped session durations, `dayStart` overnight attribution, and `keepDays` compaction for `state.timeLogs`.
  - Multi-tab/sync `backgrounds[]` merge deduplicating by `targetKey` (keeping newest `at`).
  - Overlap math mixing `p` and `b` intervals across habit (`h`) and non-habit/custom (`k`) keys.
  - Persistence routing: `kind: "habit"` → `h.ent`, non-habit/custom → `state.timeLogs`.
- Run `npm run check` (`node tools/check.mjs`, including `check-layers.mjs`, `check-sample.mjs`, `check-css.mjs`, and `check-docs.mjs`), `npm run css:audit -- --summary`, and ask the user to run `npm run e2e` manually for browser verification.

### Phase 5 — Future Package Extraction (`PKG-TIMER-002`, Deferred)
- Extract `js/domain/timer-core/*`, `js/ui/timer/*`, and `styles/timer.css` to `@lin-kon/timer` once mature and verified in Life OS.

## Extraction Readiness Checklist (`docs/standards/vendoring.md` Gates)

- [ ] **Gate 1 — Zero host-app imports:** No `#domain/*`, `#application/*`, `#infrastructure/*`, `#ui/*`, or host globals inside `js/domain/timer-core/` or `js/ui/timer/`.
- [ ] **Gate 2 — Explicit host adapter contract:** All reads/writes, target search, notifications, clock (`now()`), `formatTime`/`formatDate`, and accents injected via bridge options.
- [ ] **Gate 3 — Standalone stylesheet & token contract:** Dedicated `styles/timer.css` wrapped in `@layer components`, using only documented `styles/tokens.css` custom properties, zero literal hex/RGB/HSL values, and zero `!important`.
- [ ] **Gate 4 — Automated tests:** Pure Node unit tests covering every exported helper and bridge contract, plus at least one E2E smoke test for primary timer flows.
- [ ] **Gate 5 — Versioning & docs:** Semantic versioning (`major.minor.patch`), `CHANGELOG.md`, minimal `package.json` `exports` map, `README.md` integration example, GitHub Packages publish workflow, and sync via `vendor/vendor-manifest.json` (`npm run sync:vendor`).

## Out of Scope (for this plan)
- Sub-second live timer tick sync across devices (timestamp-based `at` elapsed calculation stays authoritative).
- Extracting the GitHub repository before Life OS incubation validates Gates 1–4 (`PKG-TIMER-002` remains `tier: horizon`).
- Adding a new primary bottom-bar navigation slot without separate navigation approval.
