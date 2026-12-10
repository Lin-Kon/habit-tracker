# Life OS: Known Improvements & Technical Debt

**Last reviewed:** 2026-12-10  
**Purpose:** Single source of truth for all known improvements, technical debt, and architectural gaps. Use this to prioritize work and avoid re-discovering issues in new chat sessions.

---

## High Priority (Should Address Soon)

### 1. Migrate Remaining State Mutations from View Files
**Status:** Incomplete  
**Impact:** Violates "one way to change state" principle; makes framework port harder

**Current State:**
- `view-home.js`: 7 direct state assignments (`state.settings.sleep`, etc.)
- `view-day.js`: 1 mutation (private note handling)
- `view-lock.js`: 1 mutation (vault state)
- Total: ~10 mutations scattered across presentation layer

**Target State:** Zero direct state changes in view files. All mutations go through command functions.

**Action Plan:**
```javascript
// Before (in view-home.js):
checkbox.addEventListener("click", () => {
    state.settings.sleep.active = !state.settings.sleep.active;
    save();  // Bypasses commit() pattern
});

// After:
export function toggleSleepMode() {
    const active = !state.settings.sleep.active;
    state.settings.sleep.active = active;
    commit();  // Saves + notifies listeners
}

// In view-home.js handler:
checkbox.addEventListener("click", () => toggleSleepMode());
```

**Why Important:** This is the final step to a pure, framework-agnostic core. Once done, any UI layer can consume the same domain logic without touching state management.

---

### 2. Replace Rule Imports with View-Model Functions
**Status:** Partially complete  
**Impact:** Layer boundary violations; mixes business rules with presentation code

**Current State:**
Files import directly from `core.js`:
- `view-day.js`: 20 rule imports (`isDue()`, `TODAY()`, etc.)
- `view-calendar.js`: 13 rule imports
- `view-habits.js`: 9 rule imports
- Total: ~42 direct rule calls in presentation layer

**Target State:** All view files call domain-layer helpers instead of importing rules directly.

**Action Plan:**
```javascript
// Before (in view-day.js):
import { isDue, TODAY } from "../core.js";

function dayView() {
    return habits.map(h => ({
        name: h.name,
        due: isDue(h, TODAY())  // Rule logic mixed with rendering
    }));
}

// After:
import { resolveIsDue } from "../today-logic.js";  // Domain layer helper

function dayView() {
    return habits.map(h => ({
        name: h.name,
        due: resolveIsDue(h)  // Pure data transformation
    }));
}
```

**Why Important:** Maintains the four-layer architecture. View-models should be pure functions of state, not rule evaluators mixed with DOM rendering.

---

### 3. Extract Boot/Startup into Explicit Adapter Module
**Status:** Not started  
**Impact:** Start-up logic is in UI layer (`app.js`), making framework port less clean

**Current State:**
```javascript
// app.js (UI layer)
export function boot() {
    loadStored();  // store.js
    norm();        // core.js
    setPersistence(persistState);  // core.js
}
```

**Target State:** Create `js/boot-adapter.js` that encapsulates all start-up wiring:
```javascript
// boot-adapter.js
import { loadStored, norm } from "./store.js";
import { setPersistence } from "./core.js";

export function initApp() {
    loadStored();
    norm();
    setPersistence(persistState);
}
```

**Why Important:** Makes the boundary between "app-specific startup" and "framework integration" explicit. Vue/Svelte port would just replace this file, not touch core modules.

---

## Medium Priority (Should Address When Time Permits)

### 4. Document Sync Protocol (`docs/sync.md`)
**Status:** Not documented  
**Impact:** New contributors don't understand how QR/LAN sync works; hard to debug sync issues

**What's Missing:**
- QR data format structure (what fields are encoded?)
- LAN heartbeat mechanism details (packet format, timeout values)
- Conflict resolution strategy (currently timestamp-based but not explicitly documented)
- Recovery process if device loses connection mid-sync

**Action Plan:** Create `docs/sync.md` with:
```markdown
## QR Code Share Format
{
  "version": 1,
  "habits": [...],
  "settings": {...},
  "timestamp": 1702345678901
}

## LAN Broadcast Protocol
- UDP port: 5000
- Heartbeat interval: 5 seconds
- Packet format: [device_id(4 bytes)][timestamp(8 bytes)][sync_token(16 bytes)]
```

**Why Important:** Sync is a core feature. Without documentation, debugging sync issues requires reverse-engineering the vendor library instead of understanding the protocol design.

---

### 5. Vault Encryption Documentation (`docs/vault.md`)
**Status:** Not documented  
**Impact:** Security audit impossible; users don't know what protects their private notes

**What's Missing:**
- Algorithm used (likely AES-GCM or similar)
- Key derivation method (password-based? random?)
- Recovery process if user forgets password/pattern
- Whether encryption is client-side only or involves server (it's client-only, but should be explicit)

**Action Plan:** Create `docs/vault.md` explaining:
```markdown
## Encryption Overview
- Algorithm: AES-GCM with 256-bit key
- Key derivation: PBKDF2 with 100k iterations
- Storage: Encrypted blob in IndexedDB under key "vault_data"
- Recovery: User must remember password/pattern; no reset mechanism (by design)
```

**Why Important:** Privacy is a core selling point. Users should understand what protects their data and how to recover it if needed.

---

### 6. Add CHANGELOG.md
**Status:** Not started  
**Impact:** Hard to track breaking changes across versions; new users don't know what changed from v1.0 → v1.1

**Current State:** Version is in `package.json` but no history of changes.

**Action Plan:** Create `CHANGELOG.md` with semantic versioning:
```markdown
## [1.1.0] - 2026-12-XX
### Added
- Local AI Coach chat with streaming responses
- Natural language habit parsing ("Read 20 pages every weekday")
- Sub-habit breakdown via AI

### Changed
- Improved timer focus round tracking

## [1.0.0] - 2026-XX-XX
### Initial release
```

**Why Important:** Professional standard for open-source and commercial projects. Helps users decide whether to upgrade or migrate data.

---

### 7. Dockerfile for Local Development
**Status:** Not started  
**Impact:** Spin-up requires manual Node.js installation; less portable across environments

**Action Plan:** Create `Dockerfile`:
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY . .
EXPOSE 8000
CMD ["node", "tools/serve.mjs", "8000"]
```

Build and run:
```bash
docker build -t lifeos .
docker run -p 8000:8000 lifeos
# Visit http://localhost:8000
```

**Why Important:** Aligns with "no dependencies" philosophy (single image, no npm install needed). Makes it trivial to share the app with others or deploy anywhere.

---

## Nice to Have (Low Priority)

### 8. Framework Adapter Layer Refinement
**Status:** Partially complete  
**Impact:** Vue/Svelte port would require copying `boot()` and state loading code

**Current State:** Start-up is in `app.js` (UI layer), so a new front end would duplicate this logic.

**Target State:** Create explicit adapter module that any framework can import:
```javascript
// js/framework-adapter.js
export { initApp } from "./boot-adapter.js";
export { state, ui } from "./state.js";
export * as core from "./core.js";
```

Vue example:
```javascript
import { initApp } from "./framework-adapter.js";
initApp();  // Loads data, sets up persistence

const app = createApp(App);
app.mount("#app");
```

**Why Important:** Makes the "framework-agnostic core" claim real. Any UI layer would just import this adapter and replace `ui-kit.js` / `ui.js`.

---

### 9. TypeScript Migration (Gradual)
**Status:** Not started  
**Impact:** No compile-time type checking; types are implicit in code

**Recommended Approach:** Don't do all at once. Start with core modules:
1. `core.js` - Habit, Settings, Date structures
2. `state.js` - State and UI objects
3. All `*-commands.js` files
4. `commit.js`, `store.js`

**Why Gradual?** TypeScript adds build complexity (even if minimal). Doing it incrementally means:
- Types are added where they matter most first
- Existing code continues to work during transition
- Team can learn TS patterns while working on real features

---

### 10. Virtual List for Long Habits Lists
**Status:** Not implemented  
**Impact:** Rendering 200+ habits at once is fine now, but will slow as app grows

**Current State:** Simple array map in `view-habits.js`:
```javascript
export function habitsScreen() {
    return habits.map(h => html`<div class="hcard">${renderCard(h)}</div>`);
}
```

**Target State:** Virtual scrolling for lists > 100 items:
- Only render visible + buffer rows (~30 DOM nodes)
- Scroll position tracked in `ui.scrollOffset`
- Reuse DOM elements as user scrolls

**Why Important:** Performance optimization for power users with hundreds of habits. Not critical until the list grows large enough to cause lag.

---

## Architectural Gaps (Design Decisions to Make)

### 1. Notification Permissions Strategy
**Current State:** `state.settings.notify` is a boolean, but browser API requires explicit user permission each time.

**Decision Needed:** Should the app:
- Request permission on first run only?
- Request per-habit notification (e.g., "Remind me about English grammar")?
- Batch notifications to avoid spamming users?

### 2. Data Export/Import Format
**Current State:** Implicit JSON via localStorage backup. No official export format documented.

**Decision Needed:** Define a stable schema for:
- CSV export (for spreadsheet analysis)
- JSON export (for backup/migration)
- Version compatibility (what happens if user upgrades from v1.0 to v2.0?)

### 3. Offline Sync Conflict Resolution
**Current State:** Timestamp-based ("newest wins"). Simple but not documented.

**Decision Needed:** Should we implement:
- Last-write-wins (current, simplest)
- Merge strategies for habits with same name?
- User confirmation dialogs for conflicts?

---

## Metrics & Monitoring (Future Enhancement)

### 1. App Health Dashboard
Track these metrics internally (not shown to users):
- Daily active users (DAU) / Monthly active users (MAU)
- Average session duration
- Most used features (timer vs. logging vs. reports)
- Error rates per module

**Why Important:** Helps prioritize feature development and identify bugs that affect real users.

### 2. Performance Budgets
Define acceptable thresholds:
- Initial page load: < 3 seconds on 4G
- Habit list render (< 100 items): < 50ms
- Timer tick update: < 16ms (60 FPS)
- Save operation: < 200ms

**Why Important:** Catch regressions early. Add to `npm run check` as performance tests.

---

## End of Known Improvements Document

This document is **living**. As you work on features or refactor, update it with:
- New issues discovered during implementation
- Completed items (move to "Resolved" section)
- Trade-offs made and why

**Tip:** When starting a new chat session, paste this file's content along with `PROJECT_CONTEXT.md` for complete background knowledge.