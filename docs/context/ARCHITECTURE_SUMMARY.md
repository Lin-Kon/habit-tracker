# Life OS: Architecture Summary

**Purpose:** Technical decision log for future sessions. Captures why things are built this way, not just how.

---

## Core Design Philosophy

### 1. Offline-First as Primary Concern
Every architectural choice serves offline capability:
- **No build step** → fewer files to cache; service worker list is trivially maintainable
- **Plain ES modules** → native browser support since 2019; no polyfills needed
- **Single state object** → entire app can be serialized and restored in one JSON blob

### 2. Framework-Agnostic Core
The goal: any front end (Vue, Svelte, React) could replace the UI layer without touching business logic. This is achieved through:
- **View-models:** `*-logic.js` files return plain data, never HTML
- **Explicit ports:** `onCommit()`, `onAction()`, `setRenderer()` are small interfaces filled by the UI layer

### 3. Testable Rules
All domain logic must load in Node and pass tests without a browser:
```javascript
// core.js loads fine in Node because it has no DOM calls
import { TODAY, isDue } from "./core.js"; // ✅ Works in Node
```

---

## Data Flow Patterns

### The Single Commit Pattern
Every state change follows this exact sequence:

```
1. Handler (e.g., checkbox click) → 2. Command function → 3. commit() → 4. save() + notify listeners → 5. render()
```

**Why?** Prevents two common bugs:
- Saving without notifying → data changes but screen doesn't update
- Rendering before saving → user sees intermediate state during network call

### Example: Ticking a Habit
```javascript
// In view-today.js handler
checkbox.addEventListener("click", () => {
    toggleDone(habitId);  // Command function (habit-commands.js)
});

// In habit-commands.js
export function toggleDone(id, date = TODAY()) {
    const wasDone = !!state.habits.find(h => h.id === id)?.done[date];
    state.habits.forEach(h => {
        if (h.id !== id) return;
        delete h.done[date];  // Clear old value
        h.done[date] = !wasDone ? 1 : null;  // Set new
    });
    commit();  // Save + notify
}

// In commit.js
export function commit() {
    save();  // IndexedDB write
    onCommit.forEach(fn => fn());  // ui.js's render(), etc.
}
```

---

## Layer Boundaries (Enforced by Tools)

### Domain Layer Rules
- **May import:** Other domain modules, constants
- **Must NOT import:** DOM APIs (`document`, `window`), storage APIs, event handlers
- **Returns:** Pure data structures or boolean results
- **Tests:** Run in Node with `node --test tests/*.test.js`

### Infrastructure Layer Rules
- **May import:** Domain layer for business rules
- **Must NOT import:** Presentation screens (`view-*`)
- **Purpose:** Bridge to outside world (DB, network, encryption)
- **Examples:** `store.js`, `sync-core.js`, `vault.js`

### UI Layer Rules
- **May import:** Everything (it's the template front end)
- **Must NOT modify:** Domain logic; only reads state and calls commands
- **Purpose:** Draw screens, handle clicks, show toasts
- **Examples:** `ui.js`, all `view-*` files

### Violation Example & Fix
```javascript
// ❌ VIOLATION: view-day.js importing core rules directly
import { isDue } from "../core.js";  // Domain rule in presentation layer

function dayView() {
    return habits.map(h => ({
        name: h.name,
        due: isDue(h, TODAY())  // Rule logic mixed with rendering
    }));
}

// ✅ CORRECT: Use view-model function instead
import { resolveIsDue } from "../today-logic.js";  // Domain layer helper

function dayView() {
    return habits.map(h => ({
        name: h.name,
        due: resolveIsDue(h)  // Pure data transformation
    }));
}
```

---

## State Management Details

### Why No Framework?
A reactive framework would add:
- Build step (bundle + tree-shaking)
- Dependency graph maintenance
- Learning curve for team members

Plain JS achieves the same with explicit patterns:
```javascript
// Manual reactivity via commit() notification
export function onCommit(fn) {
    if (!onCommitList) onCommitList = [];
    onCommitList.push(fn);
    return () => onCommitList = onCommitList.filter(f => f !== fn);
}

// ui.js subscribes once at boot
onCommit(render);  // Every save triggers redraw
```

### State Immutability Trade-off
The app uses **mutable state** for performance and simplicity:
- Single object reference everywhere → no deep clone overhead
- Frameworks do this too (Redux, Vuex), but with more ceremony
- Trade-off: Must discipline changes through `commit()` to avoid race conditions

---

### CSS organization
The former 41 KB `components.css` was split into smaller feature-focused stylesheets:
- `components.css`: shared UI elements
- `habits.css`: habit cards and controls
- `management.css`: profile, forms, categories, and reordering
- `overlays.css`: sync media and adjustment toasts
- `coach.css`: AI coach chat and related controls

Stylesheets remain in cascade layers. `index.html` loads the component files before `screens.css`, and the service-worker asset list is regenerated with `npm run sw`. Keep the file responsibilities documented in `CODE_CONVENTIONS.md` and the stylesheet list in `tools/check-css.mjs` in sync when adding or moving styles.

### Verification
`npm.cmd run check` passed after the stylesheet split, including all 180 Node tests. The browser test for hiding the AI model selector failed: the Settings checkbox handler is registered with `onInput`, but the checkbox is attribute-based and needs attribute-based change dispatch. That issue was identified but left unchanged.

### Other reviewed fixes
- Vault note and reflection encryption writes use per-key generations and a lock epoch to prevent stale asynchronous encryptions from overwriting newer edits.
- Sync application deletes tombstoned scalar settings instead of silently ignoring them.

---

## Service Worker Strategy

### Why Auto-Maintained List?
Manual cache lists break when you add/remove files. The solution:
```javascript
// tools/build-sw.mjs
const fs = require("fs");
const path = require("path");

const files = [
    "index.html",
    ...glob.sync("js/**/*.js"),
    ...glob.sync("styles/*.css")
];

fs.writeFileSync(
    "sw.js",
    swTemplate.replace(/\[FILES\]/g, () => JSON.stringify(files))
);
```

**Result:** `npm run sw` regenerates the cache list. Any file change triggers regeneration. No human error possible.

---

## Error Handling Philosophy

### Graceful Degradation Over Strict Validation
Instead of throwing on invalid input:
- Return descriptive error strings
- Provide `restore()` function to revert changes
- Let UI decide how to show it (toast, inline message, modal)

```javascript
export function addHabit(name, freq) {
    if (!name.trim()) return { error: "Name required" };
    
    const existing = state.habits.find(h => normName(h.name) === normName(name));
    if (existing) return { error: nameMsg(name, existing) };
    
    // ... create habit ...
}
```

**Why?** Users make mistakes. The app should guide them back, not crash or block progress.

---

## Timer Architecture

### Three Modes
1. **Running:** Habit clock ticking; focus rounds tracked
2. **Break:** Countdown between rounds; next round previewed
3. **Ready:** No active timer; quick-pick chips to start

### Background Mode
- Runs while tab is open but not focused
- Uses `requestAnimationFrame` for smooth UI updates
- Stops when page hidden (browser policy)
- Data persists via IndexedDB even if browser closes

---

## Sync Protocol Overview

### QR Code Share
```javascript
// Simplified flow
1. User taps "Share" → app serializes state to JSON
2. qr-data-share encodes as matrix barcode
3. Another device scans → decodes JSON blob
4. App loads from localStorage, user continues where they left off
```

### LAN Broadcast
- UDP packets sent every 5 seconds (heartbeat)
- Contains: device ID, timestamp, sync token
- Other devices listen on same subnet; when new device detected, offer QR code for pairing
- Conflict resolution: higher timestamp wins (simple, effective)

---

## Performance Considerations

### Rendering Strategy
- **Morph DOM:** Only replace changed elements, not entire screen
- **Debounce rapid changes:** Typing in input → save without redraw; blur → commit + render
- **Virtual list for long habits lists:** Not implemented yet (current approach works for <200 habits)

### Memory Footprint
- Entire state (~50KB max) in memory
- No event listeners leaked (handlers removed via `onCommit` return value)
- Service worker cache: ~1MB for full app + offline assets

---

## Future-Proofing Decisions

### 1. Template Front End, Not Hardcoded
The current UI is a "template" that could be replaced:
```javascript
// In main.js, QR plugin initialization passes all needed functions
initSyncUI({
    core: syncCore,
    commit,
    toast,
    render,  // ← ui-kit.js's render() function
    onAction,
    onInput,
});
```

### 2. Versioned State Snapshots
Before major changes, app saves snapshot to localStorage:
```javascript
ui.snap = JSON.stringify({ habits, cats, settings });
kvPut("backup", { at: Date.now(), data: ui.snap });
```

Allows rolling back if migration breaks data.

### 3. Extensible via Plugins
QR sync and LAN sync are loaded as ES modules after core boot:
```javascript
import "qr-data-share/qr";
import { initSyncUI } from "qr-data-share";
```

New features can follow same pattern without touching main.js load order.

---

## End of Architecture Summary