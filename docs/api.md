# API Reference — Data Model & Command Surface

This file is the source of truth for all data shapes and command signatures. It lives in design docs, not chat context.

## 1. State objects

### `state` (app data)

```js
export const state = {
  habits: [],          // Habit[]
  cats: [],            // Category[]
  settings: {
    periods: null,     // Period[] | null
    profile: null,     // ProfileData | null
    notify: false,
    hideDone: false,
    coachOn: true,
    promptSeen: false,
    weekStart: 6,      // 0=Sun .. 6=Sat
    weekend: [5, 6],   // [Fri, Sat]
    rollover: 4,       // hour (24h) when a new log day starts
    avatarSize: "medium", // "small" | "medium" | "large"
    collapsed: {},     // { sectionId: boolean }
    hcollapsed: {},    // { habitId: boolean }
    badges: {},        // { badgeKey: true }
    plan: {},          // PlanData
    reflections: {},   // ReflectionsData
    rough: {},         // RoughDaysData
    rest: {},          // RestDaysData
    adjLog: []         // Adjustment[]
  },
};
```

### `ui` (screen state)

```js
export const ui = {
  armed: null,        // TimerId | null
  view: "home",       // Current screen/tab
  rng: 30,            // Random seed for daily picks
  sel: null,          // Selected habit id (set after startup: TODAY())
  repScope: "all",    // Report scope ("all" | "week" | "month")
  snap: null,         // Snapshot for diffing
  calMode: "week",    // Calendar mode
  calScope: "all",    // Calendar scope
  calDate: null,      // Current calendar date (set after startup)
  calPick: null,      // Date being selected in picker
  editing: null,      // Habit id currently being edited
  showNew: false,     // New habit dialog open?
  habManage: "",      // Manage habits modal target
  showOff: false,     // Off days panel visible?
  reorder: false,     // Reorder mode active?
  noteOpen: {},       // { habitId: boolean }
  iconEdit: null,     // Icon picker id
  badgeQuiet: false,  // Mute badge toast this session?
  storeReady: false,  // IndexedDB ready flag
  ovStop: null,       // Overlay stop handle
  ovTimer: null,      // Overlay timer handle
  recvFin: null,      // Sync receive finish callback
  viaLan: false,      // Data arrived via LAN sync?
  vaultRecovery: "",  // Vault recovery string
  gOpen: null,        // Goals modal state
  gNew: false,        // New goal dialog open?
  gEdit: null,        // Goal id being edited
  gObjNew: null,      // New objective id
  gObjEdit: null,    // Objective id being edited
  gArm: null,         // Arm state for goals
  roughOpen: false,   // Rough days panel open?
  moreOpen: false,    // More options sheet open?
  timerAdjust: null,  // Timer adjustment handle
};
```

## 2. Data shapes

### Habit

```js
type Habit = {
  id: string;              // Unique identifier
  name: string;            // Display name (lowercase, trimmed)
  desc?: string;           // Optional description
  icon?: string;           // Emoji or custom icon
  cat: string;             // Category id
  parent?: string;         // Group id if this is a sub-habit
  type: "yes" | "num" | "time" | "group";
  unit?: string;           // e.g. "min", "pages", "sessions"
  mpu?: number;            // Minimum period of use (for streak calc)
  target?: number;         // Daily/weekly target value
  freq: Frequency;         // See below
  by?: string;             // "HH:MM" finish-by time
  slots?: Slot[];          // For multi-session habits
  need?: number;           // Sessions needed (for groups)
  color: string;           // Theme color
  created: DateString;     // YYYY-MM-DD of habit creation
  cycles: number;          // Number of cycles remaining
  archived: boolean;
  bg: boolean;             // Background timer allowed?
  timer: boolean;          // Pomodoro timer attached?
  holPause: boolean;       // Pause on national holidays?
  weekPause: boolean;      // Lower weekly goal on off days?

  // Log entries (date strings, YYYY-MM-DD)
  done: { [date: string]: number | true };   // Value or true for yes-type
  skip: { [date: string]: 1 };               // Grace skips
  notes: { [date: string]: string };         // Small steps / notes
};

type Frequency =
  | { t: "daily" }
  | { t: "weekdays" }
  | { t: "weekends" }
  | { t: "days"; days: number[]; }   // [0-6]
  | { t: "weekly"; n: number; };    // nth day of week (1-7)

type Slot = { id: string; name: string; by?: string };
```

### Category

```js
type Category = {
  id: string;             // lowercase, unique
  name: string;           // Display name
  color: string;          // Theme color (from tokens)
  icon: string;           // Emoji
};
```

### Settings (selected fields)

```js
type Period = {
  id: string;             // e.g. "morning", "evening"
  name: string;
  from: string;           // "HH:MM"
  to: string;             // "HH:MM"
};

type ProfileData = {
  questionnaire: QuestionnaireAnswers;
  starterPlan: PlanStep[];
};

type PlanStep = {
  id: string;
  text: string;
  done: boolean;
};
```

## 3. Command API

All commands mutate `state`, end with `commit()`, and return a plain result object. They never touch the DOM or storage directly (storage is in `store.js`).

### Habit commands (`habit-commands.js`)

| Function | Signature | Returns | Notes |
|---|---|---|---|
| `setHabitField` | `(id, field, text)` | `{ok}` \| `{error}\|{restore}` \| `{value}` | Fields: name/desc/unit/cat/freq/target/mpu/by/obj. Validates uniqueness and constraints. |
| `setHabitFlag` | `(id, flag, on)` | `{ok}` \| `{ok:false}` | Flags: bg/timer/holPause/weekPause. Stops timers if needed. |
| `toggleArchived` | `(id)` | `{ok}` \| `{restore}` | Moves habit in/out of archived list. |
| `deleteHabit` | `(id)` | `{ok}` \| `{error}\|{restore}` | Removes habit; refuses if referenced by active timer/session. |
| `addHabit` | `(habitObj)` | `{ok}` \| `{error}` | Creates a new habit with validation (name taken, freq shape). |
| `toggleWeekday` | `(id, day)` | `{ok}` \| `{restore}` | Toggles a weekday in the custom frequency array. |
| `extendCycle` | `(id)` | `{ok}` | Increments cycles and resets window counters. |

### Settings commands (`settings-commands.js`)

| Function | Signature | Returns | Notes |
|---|---|---|---|
| `setWeekStart` | `(day: 0-6)` | `{ok}` \| `{error}` | Changes week start; updates calendar logic. |
| `setKeepDays` | `(days: number[])` | `{ok}` \| `{restore}` | Which days to keep in reports (e.g., weekdays only). |
| `setAccessibility` | `(key, value)` | `{ok}` | Text size, contrast, motion, patterns, dyslexia font. |
| `addCategory` / `deleteCategory` | `(id, name, color, icon)` | `{ok}` \| `{error}` | Category CRUD with uniqueness checks. |
| `setPeriodField` | `(field, value)` | `{ok}` \| `{restore}` | Period name/time edits; validated for overlaps/gaps. |
| `addOffDays` / `toggleOffDay` / `removeOffDay` | `(dateStr)` | `{ok}` \| `{error}` | Off days affect weekly goal scaling and Log skip rules. |
| `setBudget` | `(amount)` | `{ok}` \| `{restore}` | Optional spending budget for habits with monetary targets. |

### Log commands (`log-commands.js`)

| Function | Signature | Returns | Notes |
|---|---|---|---|
| `toggleDone` | `(id, date, slotId?)` | `{ok}` \| `{error}\|{restore}` \| `{was}` | Marks a day as done/skipped. `was` indicates if already done before change. |
| `setAmount` | `(id, date, value)` | `{value}` \| `{error}` | Updates numeric/time amount; clamps to valid range. |
| `setTimeOfDay` | `(id, date, periodId)` | `{ok}` \| `{restore}` | Assigns log entry to a time-of-day bucket for reports. |
| `takeSmallStep` | `(id, date, note?)` | `{ok}` \| `{notice}` | Records micro-progress without full completion. |
| `toggleSkip` | `(id, date)` | `{was}` \| `{error}` | Grace skip; enforced per-habit skip limit. |
| `useGraceDay` | `(id, date)` | `{ok}` \| `{restore}` | Consumes a grace day for that date. |
| `undoGraceDay` | `(id, date)` | `{ok}` \| `{error}` | Reverts a grace-day usage. |
| `toggleSectionCollapsed` | `(scope)` | `{ok}` | UI-only; collapses Today/Home/etc. sections in the Log. |

### Timer commands (`timer-logic.js`)

| Function | Signature | Returns | Notes |
|---|---|---|---|
| `runStart` | `(habId)` | `{ok}` \| `{error}` | Starts a Pomodoro-style session; sets internal intervals. |
| `runStop` | `(habId)` | `{ok}` | Stops active timer; cleans up intervals and state. |
| `startBg` | `(habId)` | `{ok}` | Background tick for persistent sessions (tab hidden). |
| `stopBg` | `(habId)` | `{ok}` | Cancels background session. |
| `getTimerState` | `(habId)` | Snapshot object | Running, remaining, phase; read-only. |

### Goal commands (`goals.js`)

| Function | Signature | Returns | Notes |
|---|---|---|---|
| `addGoal` | `(goalObj)` | `{ok}` \| `{error}` | Creates goal with id, habitRef, targetValue, type ("count"/"duration"), deadline, priority. |
| `updateGoal` | `(id, field, value)` | `{value}` \| `{error}` | Modifies fields; validates constraints and clamps values. |
| `deleteGoal` | `(id)` | `{ok}` \| `{restore}` | Removes goal; refuses if tied to active timer/session. |
| `getGoalsForHabit` | `(habId)` | Goal[] | Read-only list of goals for this habit. |

### Guide commands (`guide-commands.js`)

| Function | Signature | Returns | Notes |
|---|---|---|---|
| `saveProfile` | `(profileData)` | `{ok}` \| `{error}` | Stores questionnaire answers and starter plan. |
| `dismissQuestionnaire` | `()` | `{ok}` | Marks onboarding as completed; hides screens. |
| `addPlanStep` | `(stepObj)` | `{ok}` | Appends a step to the user’s personal plan. |
| `skipPlanStep` / `unskipPlanStep` | `(id)` | `{ok}` | Manages active vs skipped steps. |
| `removeProfile` | `()` | `{ok}` | Clears profile data; intended for destroy() cleanup. |

## 4. Commit & observe contract

### `commit()` (`commit.js`)

- **Behavior**: Writes current `state` to IndexedDB via the registered persistence layer, then calls all listeners registered via `onCommit(fn)`.
- **Usage**: Every command ends with `commit()` unless it must avoid a redraw (e.g., while editing a field).
- **Result shape**: Commands return `{ok}`, `{error|restore}`, `{value}`, or `{notice}`. The UI reads this and shows messages, toasts, or restores fields as needed.

### Listeners (`core.js`)

```js
export const onCommit = fn => { /* registers a callback */ };
export const onSave   = fn => { /* called during save */ };
export const onNormalize = fn => { /* called after data is cleaned */ };
```

## 5. Error & result codes

All commands use consistent shapes:

- `{ok}` — Success; no extra info needed.
- `{error: string}` — Change refused; UI shows the message and may restore the field.
- `{restore: value}` — The original text/value to put back in the input.
- `{value: number|string}` — The normalized/kept value (e.g., clamped target).
- `{was: boolean}` — Whether a habit was already done before this change (used by coach messages).
- `{notice: string}` — Side effect info; UI shows a toast or inline notice.

## 6. Using another front end (Vue, Svelte)

1. **Read**: Use `*-logic` modules to compute view-models from `state`. They return plain objects/arrays (`resolveScope`, `weeklyCompletion`, etc.).
2. **Change**: Call the command functions above; they mutate state and call `commit()`.
3. **Observe**: Subscribe via `onCommit(fn)` or use a store pattern:
   - Svelte: `export const app = { subscribe(run) { run(state); return onCommit(() => run(state)); } };`
   - Vue: `const tick = shallowRef(0); onCommit(() => { tick.value++; });` and read `tick.value` in computed values.

This contract is checked by the layer rule (`tools/check-layers.mjs`). New front ends must implement their own handlers for Settings, Log, and Timer screens; existing view-* files are not reusable yet.

## 7. Migration notes (schema & behavior changes)

*Last updated: 2026-12-11*

| Version | Date       | Change |
|---|---|---|
| v5+    | —          | `settings.weekStart` introduced; auto-migrated on first load. |
| groups | —          | Added `parent` and `need`; group completion rule implemented. |
| grace  | —          | Separated `skip:{date:1}` from `done`; per-habit grace rules via dedicated commands. |
| periods| —          | Time-of-day buckets moved into settings; log entries tagged with period id. |
| bg     | —          | New `bg` flag for background timer sessions without UI focus loss. |

Future changes will be versioned here when they require data migration or alter command signatures.

### Breaking changes (require user action)

- **Schema reset**: If a new field is added to `Habit`/`Category`/`Settings` and existing users’ data lacks it, the app auto-fills defaults on load. No manual step needed unless you’re exporting/importing JSON backups.
- **Command signature change**: Any refactor that changes argument names or return shapes will be accompanied by a migration script in `tools/migrate.mjs`. Users should run this once after upgrading.

### Backwards compatibility

- **New fields**: Always add new fields to data shapes with defaults; never remove or rename existing fields without a migration script.
- **Command API**: Keep argument names stable. If a refactor is unavoidable, deprecate the old signature in one minor version and ship the migration script in the next patch release.
- **Storage keys**: IndexedDB stores use fixed prefixes (`habit_os_`, `cat_os_`, `settings_os_`). New versions must not change these prefixes to avoid orphaned data.

### Testing checklist (before landing changes)

- **Schema**: Run `node --test tests/schema.test.js` with both old and new shapes; ensure no crashes on mixed data.
- **Commands**: Verify each command returns a valid result shape (`{ok}`, `{error|restore}`, `{value}`, or `{notice}`) and calls `commit()` exactly once.
- **Storage**: Confirm IndexedDB entries load correctly after a fresh install, after an upgrade, and after running the migration script (if any).
- **Layers**: Run `npm run check` to ensure no new layer violations were introduced by the change.