---
id: life-os-architecture-plan
title: Life OS Target Architecture and Migration Plan
purpose: Define the scalable vertical-slice architecture, state model, domain engines, and phased coding plan for evolving the repository into Life OS.
type: working
status: superseded
replacement: ../architecture.md
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: []
source_of_truth: false
created: 2026-12-17
completion_condition: Archive or supersede into docs/architecture.md once Phases 1-4 are implemented
---

# Life OS target architecture and migration plan

**Status:** Superseded — Phases 1–4 core implementation is complete on `main`. See [Architecture](../architecture.md) for current implemented code, and [ADR 0003](../adr/0003-life-os-expansion.md) for the accepted product and architecture decisions.

## Why a revamp is needed

The current repository holds 59 flat files in `js/`, a shared mutable `state` singleton in `js/state.js` (where `badges`, `plan`, `reflections`, `rough`, `rest`, `adjLog`, `periods`, and `profile` are nested inside `state.settings`), 35+ flat flags in `ui`, and 7 views importing `core.js` directly (`KNOWN_VIEW_CORE` in `tools/check-layers.mjs`). Scaling to Life OS requires clear domain boundaries without breaking offline, browser-native ES module execution.

## 1. Target directory and module layout

Refactor `js/` into feature-bounded vertical slices inside the existing 4-layer rule (`domain` -> `application` -> `infrastructure` -> `ui`), updating `tools/check-layers.mjs` and `sw.js` asset generation at each step:

```text
js/
├── shared/                  # Pure utilities (dates, holidays, id, event-bus, result types)
├── domain/                  # Pure JS, zero DOM/browser APIs (Node-testable); flat concrete-noun files (promote to subfolder only when 3+ files)
│   ├── core.js              # State schema, migrations, versioned snapshots, domain events
│   ├── habits.js            # Habits, completions, streaks, rough/rest days
│   ├── routines.js          # Routine baselines, time blocks, tasks, timers
│   ├── scheduler.js         # Adaptive daily schedule & micro-effort scaling
│   ├── goals.js             # Goals, life phases
│   ├── promises.js          # Evidence-gated promises & bounded cooldowns
│   ├── mood.js              # Mood/energy logs, reflections, personal likings
│   ├── memory-palace.js     # Spatial loci rooms, vivid cues, spaced repetition
│   ├── reviews.js           # Weekly/monthly/yearly Wrapped reviews & plan revisions
│   ├── techniques.js        # Situational memory, focus, and execution methods
│   ├── mentor.js            # Persona, tone (incl. witty dark humor), closeness, honesty
│   ├── base.js              # Effort XP, personal-space upgrades, unlocks, celebrations
│   └── focus.js             # Notifications queue & Focus Mode silencing
├── application/             # Use-case command handlers + event-driven dispatcher + commit
│   ├── dispatcher.js        # Single command entry point: dispatch(command) -> validate -> mutate -> emit events -> commit
│   └── *.commands.js        # Concrete-noun command modules matching domain slices (e.g. habits.commands.js, promises.commands.js, reviews.commands.js)
├── infrastructure/          # Side effects & adapters only
│   ├── store.js             # IndexedDB + schema migration runner
│   ├── vault.js             # Encryption for private reflections/secrets
│   ├── notifications.js     # OS/app notification delivery adapter
│   ├── ai-provider.js       # Optional local/cloud AI adapter
│   ├── sync.js              # QR / LAN sync
│   └── peer-discovery.js    # Opt-in peer matching adapter
└── ui/                      # Views read ONLY via view-models/selectors, write ONLY via dispatch()
    ├── kit/                 # Reusable components, celebration/party-flush FX, modal/sheet manager, toast
    ├── view-models/         # Pure selectors transforming state -> screen props (eliminates KNOWN_VIEW_CORE)
    └── views/               # Home (life dashboard), Day, Calendar, Goals/Promises, Memory Palace, Reviews, Mentor, Profile/Home, Focus, Settings
```

## 2. State and mutation architecture

- **Separate domain slices from `settings`:** Move `habits`, `routines`, `tasks`, `goals`, `promises`, `moodLogs`, `likings`, `memoryPalaces`, `reviews`, `mentorState` (persona, tone, closeness, secrets, unlocked companions), `baseProgression`, `unlocks`, `notifications`, and `focusMode` into top-level versioned state slices. Keep `settings` strictly for user preferences.
- **Command-only mutations via `dispatch()`:** Replace ad-hoc direct mutations on `state` with pure reducer/command handlers routed through `application/dispatcher.js`, which validates invariants (e.g., promise effort-gating, bounded cooldowns), records continuity/audit events, and calls `commit()`.
- **Scoped UI state:** Replace the 35+ flat `ui.*` flags with per-view and modal state containers so new screens (Notifications, Focus Mode, Memory Palace, Wrapped Reviews, Personal Home, Peer Discovery) stay isolated.
- **Event-driven concrete-noun slices:** Use concrete-noun slices (`habits`, `promises`, `reviews`, `mentor`, `base`, etc.) instead of abstract thematic buckets so features can be added, split, or removed without reorganizing folders. Slices communicate via domain events emitted through `application/dispatcher.js` rather than direct imports.
- **Explicit port/callback pattern in `application/`:** `application/` must not import `infrastructure/` (`store.js`, `vault.js`, `ai-provider.js`) directly. Keep `infrastructure/` registering callbacks/ports with `application/` (the same pattern `commit.js` uses for `store.js`) so `application/` stays testable without IndexedDB or Web Crypto.
- **Service Worker (`sw.js`) cache size and reload flow:** Keep `npm run sw` automated in `npm run check` and verify `sw.js` cache-busting on deploy, especially as `js/` grows past ~80–100 small files.

## 3. Key new domain engines (pure and Node-testable)

1. **Adaptive Schedule Engine (`domain/scheduler.js`):**
   - Uses optional `routineBaseline` (sleep, work/school blocks) plus daily `mood`, `energy`, `availableMinutes`, and life-shock context (sudden rush, completely free day, breakup, grief).
   - Outputs adjusted daily time slots and scaled micro-efforts (e.g., 1–2 push-ups) without erasing streaks or history.
2. **Evidence-Gated Promise Engine (`domain/promises.js`):**
   - Computes `maxAllowedPromiseTarget(history)` from past logged effort; rejects over-promising at creation time.
   - Evaluates promise completion at period end and applies firm, bounded consequences (e.g., 1-week new-habit creation cooldown or 1-day timer freeze) without punishing normal rough days.
3. **Interactive Memory Palace & Spaced-Repetition Engine (`domain/memory-palace.js`):**
   - Models customizable spatial loci rooms, anchored vivid cues, and spaced-repetition recall intervals (`MEM-001`) with effort-first tracking.
4. **Wrapped-Style Plan-Revising Review Engine (`domain/reviews.js`):**
   - Generates Weekly, Monthly, and Yearly narrative reviews (`REVIEW-001`) that synthesize wins, blind spots, and effort patterns into concrete, user-approvable schedule and goal revisions.
5. **Situational Techniques Engine (`domain/techniques.js`):**
   - Recommends contextual memory, focus, and execution methods (`INTEL-004`) when users report struggles, integrated with mentor chat.
6. **Mentor & Honesty Engine (`domain/mentor.js`):**
   - Tracks `persona` (philosophical foundation), `tone` (including **witty dark humor** alongside strict, neutral, and compassionate), `closeness`, `sharedSecrets`, and `honestyCalibration` (adapting between candid truth and gentler framing based on user reaction history).
7. **Contextual Stats & Base Progression (`domain/stats.js`, `domain/base.js`):**
   - Applies condition-weighted effort multipliers (e.g., depressed vs. baseline) and comparative category percentiles (`INTEL-003`).
   - Maps effort points to customizable personal-space upgrades (`ENGAGE-010`), progressive feature unlocks (`ENGAGE-011`), and triggers game-like celebratory UI feedback (`ENGAGE-012`: confetti/party-flush pop-ups, dopamine micro-wins, UI upgrades).

## 4. Phased migration path (zero big-bang rewrite)

1. **Phase 1 — State and layer cleanup (Small–Medium, ~1–2 PRs — do this first):**
   - Split domain data (`badges`, `plan`, `reflections`, `rough`, `rest`, `adjLog`, `periods`, `profile`) out of `state.settings` in `js/state.js` into top-level slices, with a versioned IndexedDB migration in `js/store.js` and normalization updates in `js/core.js` / `js/sync-core.js`.
   - Eliminate `KNOWN_VIEW_CORE` in `tools/check-layers.mjs` by routing the 7 views (`view-calendar`, `view-day`, `view-guide`, `view-habits`, `view-home`, `view-reports`, `view-today`) through `*-logic.js` view-models.
   - Replace the 35+ flat `ui.*` flags in `js/state.js` with scoped per-view/modal state containers.
2. **Phase 2 — Command dispatcher and vertical folders (Medium, ~2–3 PRs):**
   - Introduce `application/dispatcher.js` (`dispatch(command) -> validate -> mutate -> commit()`) so mutations, continuity events, and celebratory triggers stay centralized.
   - Reorganize existing files into `shared/`, `domain/`, `application/`, `infrastructure/`, and `ui/` while keeping `tools/check-layers.mjs` and `npm run sw` green at every step.
3. **Phase 3 — Core Life OS engines (Large, ~1 PR per engine):**
   - Implement `scheduler.js`, `promises.js`, `memory-palace.js`, `reviews.js`, `techniques.js`, mood/likings, and `notifications/focusMode` as pure, browser-free domain modules with `node --test` coverage before wiring them to the life-centered `view-home.js`.
4. **Phase 4 — Mentor evolution, celebratory UX, unlocks, and peer discovery (Large, ~1 PR per feature):**
   - Add `mentor.js` (optional witty dark humor, closeness, adaptive honesty), `base.js` (customization + progressive unlocks), game-like celebratory FX (`ui/kit/`), and opt-in `peer-discovery.js`.

## 5. Product and UX execution guardrails

- **Zero-friction first 5 minutes:** Keep initial onboarding ultra-light with sensible defaults; reveal Promises, Memory Palace, Focus Mode, and Peer Auto-Discovery progressively (`ENGAGE-011`) so new users are never overwhelmed.
- **Explicit consent for bounded consequences:** Make promise consequences (e.g., 1-week new-habit cooldown or 1-day timer freeze) unmistakably clear at promise creation time, and never apply them to normal flexible habits or rough/grief days.
- **Signature differentiators first:** Prioritize interactive Memory Palace (`MEM-001`), Wrapped-style reviews that propose one-click schedule/goal revisions (`REVIEW-001`), and selectable witty dark humor (`MENTOR-007`) as standout Life OS experiences.
