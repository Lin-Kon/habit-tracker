---
id: css-architecture-optimization-plan
title: CSS Architecture Optimization Plan
purpose: Define the read-only CSS audit and phased native-CSS modernization for Life OS.
type: working
status: superseded
replacement: ../standards/css.md
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: []
source_of_truth: false
created: 2026-12-21
completion_condition: Complete the CSS audit, implement the approved low-risk consolidation phases, and verify responsive, theme, accessibility, unit, and browser behavior.
---

# CSS Architecture Optimization Plan

This is a temporary working plan for CSS-only modernization. It does not change product behavior or documentation ownership.

## Handoff checkpoint

Last verified state:

- CSS source baseline: 113,716 bytes across 10 registered stylesheets
- Screensheet: `styles/screens.css` is 41,196 bytes
- Production bundle: `styles/app.css` is 66,194 bytes
- Orphaned CSS classes: 0
- Exact duplicate-property rules: 0
- Specificity-risk selectors: 0
- Repeated declaration blocks: 21 contextual or intentional candidates
- P1, P2, and P3: implemented
- P4: responsive visual baseline implemented; all E2E tests passed
- P5: liquid-glass fallback implemented
- P6: production CSS bundle implemented

Authoritative files for a new chat:

- [CSS system standard](../standards/css.md)
- [AI agent guide](../ai/agent-guide.md)
- [Architecture](../architecture.md)
- This working plan

New-chat start conditions:

1. Read this handoff, CSS standard, and agent guide.
2. Do not rerun or reimplement P1-P3.
3. Continue at P4.
4. Run only focused CSS or targeted browser checks unless the user requests broad verification.
5. Preserve native CSS and the offline/static GitHub Pages architecture.

Current P4 command:

```text
npm run e2e:css-baseline
```

User handoff format for P4:

- Pass count or failure count
- First failing test name
- One concise error or screenshot description

## Baseline

The current stylesheet entry is 113,542 bytes across 10 files:

| File | Bytes | Approximate lines |
|---|---:|---:|
| [screens.css](../../styles/screens.css) | 41,196 | 1,596 |
| [components.css](../../styles/components.css) | 21,952 | 956 |
| [layout.css](../../styles/layout.css) | 10,114 | 396 |
| [coach.css](../../styles/coach.css) | 9,174 | 229 |
| [habits.css](../../styles/habits.css) | 7,789 | 310 |
| [management.css](../../styles/management.css) | 6,139 | 259 |
| [tokens.css](../../styles/tokens.css) | 5,536 | 110 |
| [overlays.css](../../styles/overlays.css) | 4,767 | 172 |
| [accessibility.css](../../styles/accessibility.css) | 3,888 | 111 |
| [base.css](../../styles/base.css) | 2,987 | 119 |

Current audit status:

- 0 orphaned classes
- 0 exact duplicate-property rules
- 21 repeated declaration blocks
- 0 specificity-risk selectors
- 0 deep-combinator selector risks

## Implementation progress

| Phase | Status | Evidence |
|---|---|---|
| Native layer and token baseline | Implemented | Registered cascade-layer CSS and token checker |
| CSS audit command | Implemented | `npm run css:audit`, `npm run css:audit:json`, and unit tests |
| CSS size budgets | Implemented | 50 KB file budget and 180 KB total budget in `tools/check-css.mjs` |
| AI and developer CSS rules | Implemented | `AGENTS.md` and the CSS system standard |
| Proven dead-block removal | Implemented | Obsolete Today, slot, profile, timer, and overlay blocks removed |
| `.nb` component ownership cleanup | Implemented | `.nb` canonicalized in `styles/components.css` |
| Bottom-navigation duplicate cleanup | Implemented | Mobile/desktop duplicate declarations removed |
| Numeric/time habit control state cleanup | Implemented | Hover, focus, and completed-state selectors combined in `styles/habits.css` |
| Muted text and selected-picker cleanup | Implemented | Shared muted text and selected picker/tone states combined in `styles/components.css` |
| Management row alignment cleanup | Implemented | Checkbox rows and report headings share an adjacent alignment primitive in `styles/management.css` |
| Life OS and category dot cleanup | Implemented | Mood/Memory Palace toolbar and category dot geometry combined in `styles/screens.css` |
| Shared header-row ownership cleanup | Implemented | `.mh` and notification headers share the canonical component header-row block |
| Habit rail specificity cleanup | Implemented | Last goal habit rule uses a direct-child combinator instead of redundant descendant levels |
| Stale runbar ID selector removal | Implemented | Removed `.runbar #runel`; no current markup creates `#runel` |
| Stale message and forward selector removal | Implemented | Removed unused `#msg` and commented-out `#fwd` selectors |
| P2 specificity completion | Implemented | Toast and print selectors use semantic classes; habit rail and view-mode relational selectors were simplified |
| Repeated declaration review | Implemented | 21 remaining candidates are contextual or accessibility exceptions; no exact duplicate-property rule remains |
| Specificity review | Implemented | The audit reports zero specificity-risk selectors |
| Visual baseline | Implemented | `tests/e2e/css-baseline.spec.js` passed; all Playwright E2E tests were reported passing |
| Production CSS bundle | Implemented | `styles/app.css`, the local/production stylesheet entry, and service-worker rebuild tooling are in place |

## Next implementation roadmap

### P1: Repeated declaration review

Status: implemented.

The remaining 21 repeated declaration-block candidates were classified as one of:

- Named shared primitive: `.mh`, `.meta`, `.chkrow`, habit control states, and header patterns
- Intentional variant: selected `.tab`, `.nb`, `.chip`, and notification/date states
- Screen context: Today/Mood/Memory Palace/Calendar layout
- Accessibility or fallback: reduced motion and high contrast
- Theme implementation: existing manual and `light-dark()` theme branches

No exact duplicate-property rule remains. Further merging is deferred unless a primitive name improves ownership or a measured byte reduction exceeds repeated-selector risk.

Acceptance:

- No visual, selector-specificity, theme, or media-query changes are merged into a block with different behavior.
- Shared declarations receive a documented primitive or component name.
- The audit reports fewer repeated blocks or records an explicit justified exception.

### P2: Specificity surgery

Status: implemented.

Completed outcomes:

- Structural toast and print IDs retain JavaScript compatibility and now use semantic classes in CSS.
- Broad habit-row and runbar selectors were removed or reduced.
- Complex habit-list `:has()` patterns were replaced by the `.hv-list` mode class.
- The orphan and stale-selector audit found no remaining candidates.

Acceptance:

- No new selector exceeds 3 IDs/classes/elements as a conservative implementation baseline.
- Existing justified exceptions are documented beside the rule.
- The audit risk count is reduced or each remaining exception is acknowledged.

### P3: Primitive and screen boundaries

Status: implemented.

Consolidate the canonical UI primitives into `styles/components.css`:

- Button families
- Form fields and rows
- Cards and panels
- Badges and status pills
- Lists and bars
- Progress rings
- Mood controls
- Notification surfaces

Keep feature composition in `styles/screens.css` and structural shell rules in `styles/layout.css`.

Acceptance:

- One base rule per canonical primitive.
- Variants remain adjacent to the primitive.
- Screen files contain layout and context, not duplicate primitive base declarations.
- Ownership guard passes for buttons, cards, badges, chips, and Life OS primitives.

### P4: Responsive visual baseline

Status: implemented.

The focused computed-style baseline is [css-baseline.spec.js](../../tests/e2e/css-baseline.spec.js). It covers:

- Light, dark, and accent surfaces
- Text scaling
- High contrast
- Reduced motion
- Mobile and desktop fixed navigation

Verified browser result:

- `npm run e2e:css-baseline`: 3 passed
- The baseline setup waits for the app navigation shell before assertions.
- Accessibility settings are exercised through the Settings UI.

Acceptance:

- Required visual states have a repeatable screenshot or computed-style assertion.
- No CSS merge ships without baseline, unit, and Playwright verification.
- Browser output remains unchanged for a base-surface equivalence pass.

### P5: 2027 material proposals

Status: implemented.

Evaluate liquid-glass treatment only for transient surfaces:

- Coach dialog
- Notification panel
- Toast or floating confirmation
- Quick adjustment sheet

Acceptance:

- An opaque fallback exists.
- Blur is not applied to dense reading surfaces.
- Reduced-motion and low-end behavior are usable.
- No repeated blur stack or page-wide translucent shell is introduced.
- Product benefit is demonstrable; otherwise the flat card remains the default.

Verified P5 outcome:

- The coach dialog is the only transient surface using glass.
- `var(--card)` is the default opaque fallback.
- Glass is scoped to browsers supporting `backdrop-filter`.
- Dialog entrance motion is covered by the existing reduced-motion accessibility rule.
- Toasts, notifications, menus, and quick adjustment surfaces remain flat.

### P6: GitHub Pages production optimization

Status: implemented.

After ownership cleanup:

1. Bundle source stylesheets in declared cascade-layer order.
2. Minify and validate production CSS.
3. Preserve source CSS for development and audit tooling.

Verified P6 outcome:

- `npm run css:build` generates `styles/app.css` in cascade-layer order.
- `index.html` loads source stylesheets on localhost and the production bundle on hosted origins.
- Source stylesheets remain available for development and CSS audits; edits do not require rebuilding locally.
- `npm run build` rebuilds the CSS bundle and service-worker shell.
4. Regenerate the service-worker asset list.
5. Stage and test the GitHub Pages artifact.
6. Record bundle size and repeatable CSS budgets.

Final P6 verification:

- Production bundle: `styles/app.css`, 66,194 bytes.
- Source CSS inventory: 113,716 bytes.
- Service-worker shell: 108 files cached.
- CSS baseline: 3 Playwright tests passed.
- Repository check: 11 of 11 checks passed.

Acceptance:

- Static deployment remains offline-first.
- No runtime framework or server dependency is added.
- Production CSS is smaller or semantically equivalent.
- Source ownership remains readable and enforceable.

## Strategy

- Preserve the static, offline-first browser architecture.
- Preserve the existing native CSS cascade-layer system.
- Use no UI framework, Sass, CSS-in-JS, or new browser runtime dependency.
- Keep semantic design values in `tokens.css`.
- Keep reusable UI primitives in component-owned styles.
- Keep feature-specific states close to their feature while avoiding premature file splitting.
- Keep screen composition in `screens.css` until the audit identifies stable domain boundaries.
- Add static build-time optimization only after source ownership and visual behavior are understood.
- Maintain the authoritative UI rules in [CSS system standard](../standards/css.md); implementation remains in `styles/` and executable guards remain in `tools/check-css.mjs`.
- Apply visual hierarchy, whitespace, brand, CTA, audience, and material-direction guidance from [CSS system standard](../standards/css.md) before introducing new visual effects.

## Phase 1: Read-only inventory

1. Map selectors to JavaScript templates and view models.
2. Identify exact and near-duplicate declarations.
3. Identify redundant selectors and override chains.
4. Identify selectors with excessive specificity.
5. Identify orphaned classes and dynamic class allowances.
6. Identify repeated non-token values.
7. Map CSS coverage to Habits, Goals, Promises, Tasks, Scheduling, Feed, Memory Palace, Coach, and Mood.
8. Record responsive and theme risk for each proposed change.

No CSS file will be changed during this phase.

## Phase 2: Checker upgrades

Extend `tools/check-css.mjs` with:

- Exact duplicate selector and declaration reporting
- Orphaned class detection with dynamic-class allowances
- Selector complexity and specificity limits
- Undefined and redundant custom-property detection
- CSS size budgets
- Required stylesheet registration
- Existing layer, colour, inline-style, and `!important` restrictions
- Focus, motion, and theme coverage assertions where practical

Warnings may be introduced before blocking rules. Every new blocking rule must have an automated test or a representative repository fixture.

## Phase 3: Low-risk consolidation

Only remove or consolidate patterns with clear evidence:

- Exact duplicate declarations
- Proven dead selectors
- Repeated raw values that can become existing semantic tokens
- Safe component-name normalization
- Stable shared layout primitives
- Theme/contrast declarations that duplicate one another without meaning

Do not rename classes or split files merely to reduce line count.

## Phase 4: Ownership cleanup

After usage evidence is complete:

- Merge feature styles that lack independent ownership.
- Split only stable, sufficiently large domain surfaces.
- Reduce screen stylesheet overrides.
- Prevent component classes from becoming screen-specific variants.
- Keep all styles inside registered cascade layers.

## Phase 5: Static optimization

Add a build-time CSS bundle only after the checker and ownership rules pass. Candidate output processing is:

1. Concatenate registered stylesheets in their declared layer order.
2. Validate browser-targeted syntax.
3. Minify and deduplicate declarations.
4. Update the staged GitHub Pages artifact.
5. Regenerate the service-worker asset list.
6. Preserve source stylesheets for maintainability.

No Sass or framework runtime is included.

## Verification

Every implementation phase must preserve:

- Existing responsive layouts
- Light and dark themes
- Accent presets
- High contrast and text size settings
- Reduced motion
- Pattern-based habit cues
- Keyboard focus
- Print behavior
- Offline service-worker reload behavior
- Existing unit and browser flows

Minimum verification:

```text
npm run css:audit
npm run check
```

Browser verification is user-run unless the user explicitly asks the agent to investigate a visual regression:

```text
npm run e2e
npm run e2e -- --grep "affected flow"
```

## Completion

Close this plan only after the audit report is resolved, CSS budgets are enforced, approved consolidation is complete, and visual verification is recorded.
