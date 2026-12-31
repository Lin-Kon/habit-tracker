# Timer Core (`@lin-kon/timer` — Incubating)

Everything inside `js/domain/timer-core/` has **zero host-app dependencies** (no `#domain/*`, `#application/*`, `#infrastructure/*`, `#ui/*`, or host globals) and is pure, browser-free, and Node-importable.

Because `tools/check-layers.mjs` ranks `domain` (0) below `application` (1) and `ui` (3), the pure engine lives here (`js/domain/timer-core/`) so domain adapters, application commands, and UI views can all import it safely. Standalone UI components live separately under `js/ui/timer/` (Phase 3) with zero host-app imports.

## Included Modules

- **`timer-core.js`** — Public barrel export (future `package.json` `exports["."]` entry point).
- **`timer-target.js`** — Opaque target helpers (`createCustomTarget`, `normalizeTarget`, `targetKey`, `formatTargetLabel`).
- **`timer-overlap.js`** — Target-keyed overlap interval math (`createInterval`, `intervalKey`, `pruneIntervals`, `computeOverlap`) with read fallback to legacy `h` rows.
- **`timer-engine.js`** — Clock-injected (`now()`) state machine (`createTimerEngine`) supporting:
  - Optional main timer (`stopwatch`, `countdown`, `pomodoro` focus/break rounds)
  - Multiple concurrent `backgrounds[]` with no main-timer prerequisite and no forced orphan prompt
  - Duplicate-target policy (`already_running` no-op, or promote running background to `main`)
  - Pomodoro `bgPausedKeys[]` pausing/restoring all active background timers when `bgKeep: false`
  - Per-timer `laps[]` and `notes[]`
  - Shared rolling 30-min / 2-hour `±` adjustment budget with undo refunds
  - Auto-pause safety (`warn` → 15-min grace → capped `paused`)
  - Multi-tab/sync `mergeBackgrounds()` deduplicating by `targetKey` (newest `at` wins)

## Host Bridge Contract

```js
import { createTimerEngine } from "./timer-core.js";

const engine = createTimerEngine({
    now: () => Date.now(),
    dayKey: ts => new Date(ts).toISOString().slice(0, 10),
    onSessionComplete(session) { /* route habit vs. generic log */ },
    persist(snapshot) { /* write snapshot to storage */ },
    notify(event) { /* toast / browser notification */ },
    onTick(snapshot) { /* optional UI subscription */ },
});
```

## Extraction Readiness

See [`docs/plans/independent-timer-plan.md`](../../../docs/plans/independent-timer-plan.md) and [`docs/standards/vendoring.md`](../../../docs/standards/vendoring.md) Gates 1–5.
