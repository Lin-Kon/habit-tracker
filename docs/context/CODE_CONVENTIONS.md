# Life OS: Code Conventions & Enforcement

**Purpose:** Complete reference for writing code that passes `npm run check`. Every rule is explained with rationale and examples.

---

## 1. Layer Discipline (Enforced by `check-layers.mjs`)

### The Rule
A module may import from its own layer and any inner layer, never from an outer layer.

```
Domain → Infrastructure → Presentation → Application → UI
```

### How It Works
Each file has a metadata comment at the top:
```javascript
/* Layer: domain */  // or "infrastructure", "presentation", "application", "ui"
import "./core.js";  // ✅ Same layer
import "../dates.js";  // ✅ Inner layer
import "../../view-home.js";  // ❌ Outer layer → fails check-layers.mjs
```

### Violation Examples & Fixes

**❌ Domain importing UI:**
```javascript
// core.js (domain)
import { render } from "./ui-kit.js";  // VIOLATION: ui-kit is presentation layer
export function formatHabit(h) { return render(h); }  // Should return plain data
```

**✅ Fixed:**
```javascript
// core.js (domain)
export function formatHabit(h) { 
    return `${h.icon}${h.name}`;  // Plain string, no DOM
}
```

### Why This Matters
- Prevents circular dependencies between layers
- Ensures domain logic is testable in Node (no browser APIs)
- Makes refactoring safer: you know exactly which files can change

---

## 2. State Mutation Discipline (Enforced by `check-js.mjs`)

### The Golden Rule
**One way to finish a change:** call `commit()`. It saves, then notifies every listener. Nothing else saves or redraws.

```javascript
// ✅ CORRECT: All changes go through commit()
export function setHabitField(id, field, value) {
    const habit = state.habits.find(h => h.id === id);
    if (!habit) return { error: "Habit not found" };
    
    habit[field] = value;  // Direct mutation (allowed in command functions)
    commit();              // Single save + notify point
}

// ❌ VIOLATION: Save followed by render outside commit()
export function badFunction(id) {
    state.habits[0].name = "Test";
    save();      // Bypasses commit()'s notification pattern
    render();    // Direct DOM update → race condition during save
}
```

### Why This Matters
- Prevents data loss: if `save()` fails, listeners aren't notified
- Ensures consistent state: UI always reflects saved data
- Makes testing predictable: no hidden side effects

---

## 3. Styling Conventions (Enforced by `check-css.mjs`)

### Rule 1: Use Tokens, Never Literal Colors
```css
/* ❌ VIOLATION */
.habit-card { color: #2f9e6e; }

/* ✅ CORRECT */
.habit-card { --c: var(--emerald); color: var(--c); }
```

**Rationale:** One place to change a color (light/dark theme support). Colours have meaning: emerald=done, indigo=goals, amber=warnings.

### Rule 2: No `!important` Except Where Allowed
```css
/* ❌ VIOLATION */
.btn { display: block !important; }

/* ✅ CORRECT (base.css only) */
.hidden { display: none; }  /* Hidden attribute is the one exception */

/* ✅ CORRECT (accessibility.css overrides) */
[data-text-size="large"] body { font-size: 18px !important; }
```

**Rationale:** Cascade order (`@layer`) handles specificity. `!important` breaks this and makes styles brittle.

### Rule 3: File Responsibilities
| File | What Goes Here |
|------|----------------|
| `tokens.css` | All color, radius, shadow definitions |
| `base.css` | Element defaults (type, forms, details) |
| `layout.css` | Page frame, nav bar, run bar, toast |
| `components.css` | Shared text, buttons, chips, cards and rings |
| `habits.css` | Habit rows, cards and completion controls |
| `management.css` | Profile, forms, categories and reorder controls |
| `overlays.css` | Sync media and adjustment toasts |
| `coach.css` | AI coach chat and assisted habit-creation controls |
| `screens.css` | Rules for one screen only |

**Rationale:** Prevents "style spaghetti" where a single component's styles are scattered across files.

---

## 4. Import Graph Rules (Enforced by `check-cycles.mjs`)

### The Rule: No Circular Dependencies
```javascript
// ✅ OK: A → B → C (linear)
import "./b.js";  // a.js
import "./c.js";  // b.js
import "./d.js";  // c.js

// ❌ VIOLATION: A → B → A (cycle)
// a.js imports b.js, b.js imports a.js
```

### Why This Matters
- Circular imports cause modules to load partially, leading to `undefined` references
- Makes debugging harder (stack traces show cycles)
- Prevents infinite loops during module resolution

**Tool behavior:** Fails build if any cycle detected across 53 modules.

---

## 5. Naming Conventions

### Files
- **Domain logic:** `<feature>-logic.js` (e.g., `timer-logic.js`, `habits-logic.js`)
- **Screens:** `view-<name>.js` (e.g., `view-home.js`, `view-calendar.js`)
- **Commands:** `<domain>-commands.js` (e.g., `habit-commands.js`, `settings-commands.js`)

### Functions
- **Exported public API:** PascalCase or camelCase with clear intent
  - `toggleDone()`, `setHabitField()`, `commit()`
- **Internal helpers:** prefixed with `_` if not exported
  - `_computeStreak()`, `_normalizeInput()`

### Variables & State
- **Shared mutable state:** Only in `state.js` (`state.habits`, `state.settings`)
- **UI transient state:** In `ui` object (`ui.view`, `ui.sel`)
- **Local function scope:** Single-letter or descriptive short names
  - `h` for habit, `d` for date, `i` for id

---

## 6. Error Handling Patterns

### Return Objects Instead of Throwing
```javascript
export function deleteHabit(id) {
    const idx = state.habits.findIndex(h => h.id === id);
    if (idx === -1) return { error: "Habit not found" };
    
    // ... validation ...
    
    state.habits.splice(idx, 1);
    commit();
}

// UI handles the result
const result = deleteHabit(id);
if (result.error) toast(result.error, true);
```

**Rationale:** Users make mistakes. The app should guide them back, not crash or block progress.

### Graceful Degradation Examples
- Storage full → fall back to localStorage with warning
- Network offline → sync queue data locally, retry on reconnect
- Invalid input → return descriptive error string instead of crashing

---

## 7. Performance Guidelines

### Rendering
- **Debounce rapid changes:** Typing in input → save without redraw; blur → commit + render
- **Morph DOM:** Only replace changed elements, not entire screen (`ui.js` morphChildren function)
- **Avoid inline styles for dynamic values:** Use CSS variables instead

```javascript
// ❌ Avoid: Inline style updates on every tick
element.style.left = position + "px";  // Triggers layout recalculation

// ✅ Prefer: CSS variable update
document.documentElement.style.setProperty('--x', position);
```

### Data Structures
- **Flat arrays over nested objects:** `state.habits` is a simple array, not `{habits: [...]}`
- **Use indices for lookups when possible:** Avoid repeated `.find()` in hot paths
- **Memoize computed values:** Use closure variables or module-level caches

---

## 8. Testing Guidelines

### Rule Tests (Node)
```javascript
// tests/timer-logic.test.js
import * as timerLogic from "../js/timer-logic.js";
import { reset, H } from "./helpers.js";

reset({ habits: [H()] });
const result = timerLogic.runStart(H(), "2026-12-10");
expect(result.mode).toBe("running");
```

**Rules:**
- Import modules directly (no browser needed)
- Use `reset()` to set known state before each test
- Test edge cases: empty input, invalid dates, boundary conditions

### E2E Tests (Playwright)
```javascript
// tests/e2e/smoke.spec.js
await page.locator('[data-id="m"].chk').first().click();
await expect(page.locator(".tdaytxt b")).not.toHaveText(before);
```

**Rules:**
- Seed data once per session via init script
- Block external fonts/network to ensure tests are self-contained
- Test every main screen opens and core actions work

---

## 9. Documentation Standards

### Module Comments (Required)
Every file must have a comment at the top explaining:
1. What it does (one sentence)
2. Its constraints/rules (what it may/must not do)
3. Data structures it uses/returns

```javascript
/* timer-logic.js: state machine for habit timers (running, break, ready modes). 
   No DOM access; all rules are pure functions returning plain data. */
```

### Public API Documentation
Exported functions should have JSDoc comments:
```javascript
/**
 * Toggles a habit's done status for today.
 * @param {string} id - Habit ID to toggle
 * @returns {{error?: string, wasDone?: boolean}} Result object
 */
export function toggleDone(id) { ... }
```

---

## 10. Version Control Guidelines

### Commit Messages
- Use present tense: "Add AI coach chat" not "Added..."
- Reference issue/feature if applicable: "Fixes #42"
- Keep under 72 characters for first line

### Branch Naming
- `bionic/<feature>` prefix (per project policy)
- Example: `bionic/ai-coach-integration`

---

## Quick Checklist Before Committing

- [ ] Runs `npm run check` without errors
- [ ] No direct state mutations outside command functions
- [ ] All colors use tokens, not literals
- [ ] Module imports respect layer boundaries
- [ ] File has required comment header
- [ ] Tests cover new/changed functionality
- [ ] E2E tests pass for affected screens

---

**End of Code Conventions Document**