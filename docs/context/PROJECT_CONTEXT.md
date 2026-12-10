# Life OS: Project Context & Single Source of Truth

**Last reviewed:** 2026-12-10  
**Version:** 1.1.0 (AI Coach features added)

## 🎯 What This Document Is

This is the **single source of truth** for project context. Use it to:
- Start a new chat session with full background knowledge
- Onboard new developers
- Make architectural decisions without re-explaining history
- Track known improvements and technical debt

---

## 📦 Project Overview

| Attribute | Value |
|-----------|-------|
| **Type** | Offline-first habit tracker (habits, goals, timers, reflections) |
| **Stack** | Plain ES modules, no build step, no framework |
| **Hosting** | GitHub Pages static site |
| **Data Storage** | IndexedDB (`store.js`) + localStorage fallback |
| **Sync** | QR codes + LAN broadcast (vendor library) |
| **AI** | Local LLM via `llama-server` at `http://127.0.0.1:8080` |

### Core Philosophy
- No backend, no accounts, no paid service
- Data stays on device; syncs between your own devices on same Wi-Fi
- Every file is in the offline cache list (service worker)
- Testable rules, scales by layers not size

---

## 🏗️ Architecture: Four Layers

Modules may import from their own layer and inner layers only. `tools/check-layers.mjs` enforces this.

| Layer | Files | Purpose | Rule |
|-------|-------|---------|------|
| **Domain** | `dates`, `holidays`, `state`, `core`, `today-logic`, `log-logic`, `home-logic`, `habits-logic`, `reports-logic`, `calendar-logic`, `goals-logic`, `habit-form-logic`, `timer-logic`, `badges`, `coach`, `templates`, `sample` | Rules + data. No DOM, no storage, no browser. Loads in plain Node. Testable here. | Pure functions, no side effects |
| **Infrastructure** | `local-ai` | Optional local LLM client (`/health`, `/v1/models`, streaming chat, subtask generation) | May use browser APIs but never screens |
| **Presentation** | `coach-chat`, `view-*` (57 files) | Screen rendering + `<dialog>` UI. `coach-chat` connects AI context with streaming chat | Consumes view-models from domain layer |
| **Application** | `commit`, `habit-commands`, `settings-commands`, `log-commands`, `guide-commands` | What happens when user does something. Each is a function returning plain result | Changes state → calls `commit()` → notifies listeners |
| **Infrastructure (I/O)** | `store`, `sync-core`, `vault`, `qr` | Adapters to outside world: storage, encryption, sync, QR codes | May use domain layer, never screens directly |
| **UI** | `template`, `ui-kit`, `ui`, `nav`, `toast`, `app`, `main`, `actions`, `goals`, `mentor`, `insights`, `timers`, `lan-sync` | Template front end: draws screens, handles clicks. A Vue/Svelte front end would replace this layer | The only place that touches DOM |

### Data Flow Pattern
```
User Action → View Handler → Command Function → commit() → save() + onCommit listeners → render()
```

**Golden Rule:** One way to finish a change: `commit()` saves, then tells every listener. Nothing else saves or redraws.

---

## 📊 Core Data Structures

### Habit Object
```javascript
{
  id: string,              // timestamp(36) + counter for uniqueness
  name: string,            // must be unique (case-insensitive)
  desc?: string,           // optional description
  icon?: string,           // emoji from ICONS array or guessIcon()
  cat: string,             // category id (from state.cats)
  parent?: string,         // group id if sub-habit; null otherwise
  type: "yes" | "num" | "time" | "group",
  unit?: string,           // e.g., "pages", "km", "mins"
  mpu?: number,            // minutes per unit (for timed habits)
  target?: number,         // daily goal amount
  freq: { t: "daily" | "weekdays" | "weekends" | "days" | "weekly", n?: number },
  by?: string,             // finish-by time "HH:MM"
  slots?: [{ id, name, by }], // for habits done multiple times/day
  need?: boolean,          // needs verification flag
  color: string,           // from PAL array (stable mapping)
  created: DateString,     // habit's start date; window = 66 days × cycles
  cycles: number,          // how many windows to count
  archived: boolean,       // hidden but preserved
  done: { [date]: value }, // completion data per day
  skip: { [date]: 1 },     // skipped dates (removes logged value)
  notes: { [date]: text }  // private vault-protected notes
}
```

### State Object (`state.js`)
```javascript
{
  habits: [],              // all habit objects
  cats: [],                // categories [{id, name, color, icon}]
  settings: {
    periods: [...],        // time-of-day segments for Log
    profile: null,         // Guide questionnaire result
    notify: boolean,       // browser notifications enabled?
    hideDone: boolean,     // hide completed habits in list
    coachOn: boolean,      // AI coach chat enabled
    weekStart: 1-7,        // calendar start day
    weekend: [5,6],        // Saturday/Sunday indices
    rollover: 4,           // "new day" hour (04:00 = 240 min)
    avatarSize: "medium",   // small|medium|large
    collapsed: {},         // UI state per habit
    hcollapsed: {},        // habits list sections folded
    badges: {},            // earned badge records
    plan: {},              // Guide starter plan steps
    reflections: {},       // user journal entries
    rough: {},             // rough draft notes
    rest: {},              // rest day flags
    adjLog: []             // adjustment history log
  }
}
```

### UI State (`ui` object)
Screen-specific transient state. Frameworks keep their own copy.
```javascript
{
  view: "home",            // current tab (today, home, habits, reports, etc.)
  sel: null,               // selected habit id after startup
  calMode: "week",         // calendar zoom level
  repScope: "all",         // report scope filter
  showNew: boolean,        // new habit modal open?
  habManage: string,       // habits management panel active?
  timerAdjust: null,       // currently adjusting timer minutes
  badgeQuiet: boolean      // suppress badges during critical ops
}
```

---

## 🎨 Styling Conventions

Six CSS files, one concern each. Order enforced by `@layer` directive:

| File | Layer | Responsibility |
|------|-------|----------------|
| `tokens.css` | tokens | All colors, radii, shadows. Light/dark palettes via cascade variables |
| `base.css` | base | Element defaults: type, forms, details, focus states |
| `layout.css` | layout | Page frame, bottom nav bar, segmented controls, run bar, toast, sheet |
| `components.css` | components | Reusable parts: buttons, chips, habit cards, rings, meters, mentor card |
| `screens.css` | screens | Per-screen rules (Today, Home, Calendar, Reports, Badges, Guide) |
| `accessibility.css` | accessibility | User-chosen overrides: text size, contrast, motion, dyslexia font, print |

**Rules:**
- Use tokens (`--c`, `--bg`, etc.), never literal colors
- No `!important` except for hidden attribute and accessibility overrides
- A rule for one screen → `screens.css`; reusable part → `components.css`
- Colours have meaning: emerald=done, indigo=goals, amber=mentor/warnings

---

## 🛠️ Tooling & Checks (`npm run check`)

| Check | Purpose | Fails On |
|-------|---------|----------|
| `check-vendor.mjs` | Vendor library integrity | Missing/modified files |
| `check-sw.mjs` | Service worker cache list | Outdated file list vs actual files |
| `check-cycles.mjs` | Import graph acyclicity | Any circular dependency across 53 modules |
| `check-layers.mjs` | Layer boundary rules | Module importing from outer layer |
| `check-css.mjs` | Styling conventions | Literal colors, forbidden `!important` |
| `check-js.mjs` | One-way state changes | Direct save() + render() outside commit() |

Run all with: `npm run check`

---

## 🧪 Testing Strategy

### Rule Tests (Node)
```bash
npm test              # runs tests/*.test.js
```
- 50+ unit tests covering timer logic, streak math, holiday rules, grace days
- Seed data once per session for realism
- No browser needed; pure function testing

### E2E Tests (Playwright)
```bash
npx playwright install chromium   # once: the browser binary
npm run e2e                       # runs tests/e2e/*.spec.js
```
- Every main screen opens and core actions work
- Timer flow, offline mode, sync UI tested
- Seeds data via init script for consistency

---

## 🤖 AI Coach Features (Local Only)

### Setup
- Local server: `llama-server` at `http://127.0.0.1:8080`
- No cloud calls; everything stays on device
- Start via VS Code task "Start Local AI (Qwen 2.5 Coder 1.5B)"

### Features
1. **Coach Chat** (`coach-chat.js`, `coach.js`)
   - Streaming `<dialog>` chat grounded in `coachContextSnapshot()`
   - Context includes: today's due habits, rough/rest day status, per-habit goals, 7d/30d completion rates, current/best streaks

2. **Habit Parser** (`local-ai.js`)
   - Parses natural language → full habit object
   - Example: `"Read 20 pages every weekday morning"` → `{name, cat, type, target, unit, freq, by}`

3. **Sub-habit Breakdown**
   - `generateSubtasks()` creates 3 actionable steps via LLM
   - One-click add as sub-habits under a group

### API Endpoints Used
- `/health` → availability check
- `/v1/models` → fallback model info when health fails
- SSE stream for chat deltas (ignores `[DONE]`)

---

## 🔄 Sync & Data Sharing

### QR Code Share (`qr-data-share` vendor)
- Encodes habits, goals, settings into shareable QR code
- Used for quick backup or sharing with another device on same network

### LAN Broadcast Sync
- Devices on same Wi-Fi discover each other via UDP broadcast
- Heartbeat mechanism keeps connection alive
- Conflict resolution: timestamp-based (newest wins)

### Vault Encryption
- Private notes encrypted at rest before IndexedDB storage
- Algorithm not exposed in code; key derived from user password/pattern
- `vaultLock()` / `vaultUnlock()` guard all note reads/writes

---

## 📈 Key Metrics & Stats (Computed, Not Stored)

| Metric | Formula/Logic |
|--------|---------------|
| **Streak** | Consecutive days with `done[date]` set; resets on miss |
| **Completion Rate** | `completedDays / totalDaysInWindow` for 7d and 30d scopes |
| **Time Spent** | Sum of all `done[date]` values (for numeric habits) |
| **Best Streak** | Maximum consecutive run in history |
| **Rough Day Score** | Ratio of rough notes to total logged entries |

---

## 🚧 Known Improvements & Technical Debt

### High Priority
1. **Migrate remaining state mutations from view files**
   - `view-home.js`: 7 direct state assignments → move to `habit-commands.js` / `timer-logic.js`
   - `view-day.js`: 1 mutation → move to `log-commands.js`
   - Goal: zero direct state changes in presentation layer

2. **Replace rule imports with view-model functions**
   - Files like `view-day.js`, `view-habits.js` import directly from `core.js`
   - Should call domain-layer helpers (e.g., `todayLogic.isDue()`) instead
   - Maintains layer boundary discipline

3. **TypeScript migration (gradual)**
   - Start with: `core.js`, `state.js`, `commit.js`, all `*-commands.js`
   - Types are already implicit; just make explicit without changing behavior

### Medium Priority
4. **Document sync protocol** (`docs/sync.md`)
   - QR data format structure
   - LAN heartbeat mechanism details
   - Conflict resolution strategy (currently timestamp-based)

5. **Vault encryption documentation**
   - Algorithm used (likely AES-GCM or similar)
   - Key derivation method
   - Recovery process flow

6. **Add CHANGELOG.md**
   - Track breaking changes and new features
   - Current version: 1.1.0 with AI Coach integration

### Nice to Have
7. **Dockerfile for local dev**
   - Single image serving static files
   - Aligns with "no dependencies" philosophy (just Node.js base)

8. **Framework adapter layer**
   - Extract `boot()` and state loading into explicit adapter module
   - Makes Vue/Svelte port cleaner (currently in `app.js`)

---

## 📚 File Organization Quick Reference

```
js/
├── main.js                    # Entry point, imports all modules in load order
├── state.js                   # Shared mutable state + ui object
├── core.js                    # Constants, date helpers, rules, streak math (no DOM)
├── commit.js                  # Save → notify listeners pattern
├── habit-commands.js          # All habit mutations as pure functions
├── settings-commands.js       # Settings/Guide mutations
├── log-commands.js            # Log entries and habit value changes
├── timer-logic.js             # Timer state machine, rounds, background mode
├── store.js                   # IndexedDB + localStorage adapter
├── sync-core.js               # Sync protocol abstraction (vendor-independent)
├── vault.js                   # Encryption wrapper for private notes
├── ui-kit.js                  # render(), handler registry, chip rows
└── view-*.js                  # 57 screen files; each is a function returning HTML

styles/
├── tokens.css                 # Design system colors + cascade variables
├── base.css                   # Element defaults
├── layout.css                 # Page frame, nav bar, run bar
├── components.css             # Reusable UI parts
└── screens.css                # Per-screen rules

tests/
├── e2e/                       # Playwright browser tests
└── *.test.js                  # Node rule tests (50+)

tools/
├── check-*.mjs                # Static analysis suite
├── build-sw.mjs               # Generates sw.js cache list
└── serve.mjs                  # Local static server for dev
```

---

## 🎯 Design Decisions Rationale

| Decision | Why? |
|----------|------|
| No framework | Avoids bundler dependency; simpler offline caching; easier to test rules in Node |
| Single state object | Makes data flow explicit; no hidden closures or module-scoped variables |
| One commit per change | Prevents race conditions during save + render; predictable side effects |
| View-models instead of direct DOM | Screens are pure functions of state; framework-agnostic core |
| IndexedDB over localStorage | 10MB+ capacity vs ~5MB; better for structured data |
| Plain CSS with layers | No build step needed; cascade order enforced by file structure, not link order |

---

## 🔍 How to Use This Document

### For New Chat Sessions
Paste the entire content of this file (or relevant sections) into your new chat prompt:
```
Context: I'm working on Life OS, an offline-first habit tracker. Here's the project context... [paste PROJECT_CONTEXT.md]
Current task: ...
```

### For Onboarding Developers
- Give them `PROJECT_CONTEXT.md` + `ARCHITECTURE_SUMMARY.md`
- Have them run `npm run check` to understand conventions immediately
- Point them to specific layers in architecture docs

### For Making Changes
1. Identify which layer your change touches
2. Check if existing commands cover it (e.g., `habit-commands.js`)
3. If adding new feature, add module in correct layer only
4. Run `npm run check` before committing

---

**End of Project Context Document**