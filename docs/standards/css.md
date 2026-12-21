---
id: css-system
title: CSS System and UI Engineering Standard
purpose: Explain the Life OS CSS architecture, reusable UI primitives, cascade rules, responsive techniques, and safe maintenance workflow.
type: standard
status: active
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: [css-system]
source_of_truth: true
---

# CSS System and UI Engineering Standard

This document defines how CSS is designed and maintained in Life OS. [Source stylesheets](../../styles/) are the implementation. [CSS audit](../../tools/check-css-audit.mjs) and [CSS conventions](../../tools/check-css.mjs) enforce the mechanical rules. The [CSS optimization plan](../plans/css-architecture-optimization-plan.md) records only in-progress migration work.

## Architecture

Life OS uses native CSS. It does not use Sass, CSS-in-JS, Tailwind, or a component CSS framework.

The cascade has one explicit order:

```css
@layer tokens, base, layout, components, screens, accessibility;
```

| Layer | Responsibility | Canonical file |
|---|---|---|
| Tokens | Semantic values, themes, accent presets, radius, shadow, motion-scale values | `styles/tokens.css` |
| Base | Native element defaults, form primitives, focus, hidden content | `styles/base.css` |
| Layout | App frame, header, navigation, run bar, structural overlays | `styles/layout.css` |
| Components | Reusable UI primitives and domain-neutral variants | `styles/components.css` plus registered component feature files |
| Screens | Screen composition and screen-specific responsive positioning | `styles/screens.css` |
| Accessibility | Text size, contrast, pattern cues, reduced motion, print output | `styles/accessibility.css` |

Every stylesheet must be registered and wrapped in its own named layer. Rules outside a layer, unregistered stylesheets, and inline forbidden styles are build failures.

## Current implementation inventory

This is the implemented CSS inventory, not a proposal.

| Owner file | Implemented responsibility | Boundary |
|---|---|---|
| `styles/tokens.css` | Light/dark and accent theme variables, semantic colors, radii, shadows, warning colors | Values only |
| `styles/base.css` | Root sizing, native typography, forms, focus, details, hidden content | HTML-element defaults |
| `styles/layout.css` | Header, app frame, bottom navigation, run bar, tools, segmented shell, toast | Page and persistent shell |
| `styles/components.css` | Shared cards, buttons, text, badges, forms, lists, rings, notifications, Life OS templates | Reusable UI primitives |
| `styles/habits.css` | Habit cards, check controls, numeric/time controls, streaks, sub-habits, timer controls | Habit component behavior |
| `styles/management.css` | Profile, avatar, forms, category and reorder controls | Management components |
| `styles/overlays.css` | Sync sheet, media, adjustment controls, snackbars | Transient overlays |
| `styles/coach.css` | Mentor chat, AI controls, chat bubbles, model controls | Coach and AI surfaces |
| `styles/screens.css` | Today, Plan, Calendar, Habits, Reports, Life OS, Memory Palace, settings and screen composition | Feature screen layout |
| `styles/accessibility.css` | Text scale, high contrast, pattern cues, dyslexia font, reduced motion, print | Accessibility overrides |

Current measured baseline: 113,716 bytes across 10 source stylesheets, with `styles/screens.css` at 41,196 bytes and `styles/components.css` at 21,771 bytes. The CSS audit currently reports zero orphaned classes, zero exact duplicate-property rules, zero specificity risks, and 21 contextual or intentional repeated declaration-block candidates.

The current implementation is native CSS. It already includes semantic token fallback and `light-dark()` enhancement, cascade layers, semantic state colors, responsive breakpoints, safe-area handling, `color-mix()`, `:has()`, `clamp()`, container-like grid layout, and reduced-motion handling. It does not currently use Sass, a CSS framework, or CSS-in-JS.

## Life OS feature application map

| Domain | Visual model | Primary primitives | Meaning and constraints |
|---|---|---|---|
| Habits | Repeatable action, completion evidence | `.habit`, `.chk`, `.gbadge`, `.numin`, `.streak` | Calm card, habit rail, non-color completion cues; never shame a missed habit |
| Goals | Direction, progress, milestones | `.los-card`, `.los-bar`, `.los-badge`, indigo semantic state | Explain progress and next milestone; avoid overstating achievement |
| Promises | Firm commitment with informed consent | Strong CTA, confirmation copy, `.los-badge-warn`, `.btn-danger` only for true consequences | Consequences and cancellation behavior must be visible before confirmation |
| Tasks | Short executable work | Compact cards, `.btn`, `.nb`, clear due-state text | Prefer one-line decisions and strong title hierarchy; no fake urgency |
| Scheduling | Time, sequence, capacity | Calendar grid, timeline rows, amber/indigo state, whitespace | Represent overload, rest, and off-days without alarm coloring |
| Feed | Shared habit evidence | Card, privacy badge, public/partner/private state | Do not imply social pressure or fabricated peer activity |
| Memory Palace | Spatial mental model | Indigo state, loci cards, guided rows, restrained animation | Keep recall content readable; motion is secondary to orientation |
| Coach/Mentor | Guidance and relationship | Mentor card, chat bubbles, optional limited glass, amber state | Direct labels and no clinical authority; AI is optional |
| Mood | Self-report and context | Five-point mood grid, evidence text, neutral surfaces | Never diagnose or claim certainty; patterns remain qualified |
| Account and sync | Trust and privacy | Clear states, encrypted-backup copy, settings disclosures | Emphasize control, consequence, and offline fallback |

## Brand outline

Life OS is a private, offline-first continuity system with optional intelligence. Its visual identity should communicate:

- Continuity over streak perfection
- Effort over cosmetic achievement
- Calm evidence over alarm
- Firmness only when a user chooses it
- Accessibility and free will as product values

Use Moss for the primary calm brand, Emerald for completion, Indigo for direction and planning, Amber for mentor attention and gentle warning, Pink for schedule or holiday sensitivity, and Danger for genuine error or destructive action.

Typography should remain highly readable. Motion should be brief and interruptible. Brand expression belongs in tokens and a small number of surfaces, not in decorative gradients on every screen.

## Visual system principles

Life OS should feel calm, clear, and personally meaningful. Visual pressure must help a user decide or act, not manufacture anxiety or urgency.

### Whitespace

Use whitespace to express hierarchy:

- Separate unrelated decisions with larger gaps.
- Keep fields and actions in a related group with smaller gaps.
- Preserve `env(safe-area-inset-* )` around fixed controls.
- Avoid adding borders merely to separate content that spacing already separates.

Whitespace is a first-class layout primitive. It should be consistent, token-led when reusable, and reduced rather than duplicated in every screen.

### Visual hierarchy

Present every screen in this order:

1. One clear purpose or current state
2. Primary action or next meaningful step
3. Supporting evidence and context
4. Secondary controls and settings

Prefer size, weight, spacing, and semantic color over excessive containers. A person should understand the next step before noticing decorative detail.

### Tints and shades

Use semantic color at low saturation for surfaces and stronger values only for meaningful state:

- `--emerald` for completion
- `--indigo` for goals and plans
- `--amber` for guidance and caution
- `--pink` for holiday or schedule pressure
- `--danger` for destructive or invalid state

Use `color-mix()` to create soft surfaces, not separate decorative color tokens. Never use habit category color as a full-page background or alarm state.

### Geometry

Use rounded geometry for contained interactive surfaces and sharp geometry only where hierarchy is data-like or editorial.

- Cards: `--r-2xl`
- Inputs and standard buttons: `--r-lg`
- Badges and chips: pill shape
- Progress bars and small status marks: pill or restrained radius
- Tables, timelines, and reports: square or small-radius surfaces

Roundness should communicate affordance, not importance. Do not make every surface heavily rounded.

### Borders

Borders are structural, not decorative defaults:

- Use a border for a field that must be identified as editable.
- Use a border to establish separation on a low-contrast surface.
- Prefer spacing, typography, surface tint, or elevation for grouping.
- Avoid nesting several borders inside one card.

The current flat card pattern uses one `var(--line)` border plus optional semantic left edges or status cues.

### Navigation

Navigation labels should be readable and unmistakable.

- Do not underline navigation links by default.
- Use location, selected state, icon consistency, and whitespace to indicate destination.
- Preserve visible or programmatic selected state.
- Do not rely on color alone.
- Bottom navigation and compact toolbars must maintain sufficient touch targets.

## Brand identity

Life OS is local-first, grounded, adaptive, and continuity-focused. The visual identity should be:

- Quiet rather than noisy
- Evidence-aware rather than gamified
- Firm when commitment matters, compassionate when circumstances change
- Personal rather than social-performance themed
- Progress-first rather than streak-cliff driven

The moss/emerald base expresses calm growth. Indigo expresses direction and planning. Amber expresses mentor attention. Pink expresses holiday or schedule sensitivity. Danger is reserved for genuine error or destructive action.

Every new visual family should document:

1. Its user purpose
2. The brand value it expresses
3. The semantic meaning
4. Light and dark behavior
5. Accessibility fallbacks
6. Which audiences and surfaces may use it

## Calls to action

Primary calls to action should be clear and specific.

- Use `.add` or `.btn.primary` for creation or an important next step.
- Use `.btn` for secondary actions.
- Use `.link` or text controls only for low-emphasis or reversible actions.
- Destructive actions use `.btn-danger`.
- Keep label text outcome-oriented, for example "Add habit", "Start 25-minute timer", or "Review plan".
- Avoid false urgency, hidden controls, and pressure language.
- Consequential actions must explain the effect before execution.

An action should never depend on colour, motion, or a decorative container alone.

## 2027 visual directions

Native CSS supports several current visual directions without importing a liquid-glass framework.

### Liquid glass

A liquid-glass treatment may be used for overlays, coach dialogs, notification surfaces, or focused transient panels. It is optional and must never affect core reading surfaces.

Permitted techniques:

- `backdrop-filter: blur(...)` with a fully legible fallback surface
- `color-mix()` tinted surfaces
- Soft border and shadow tokens
- Small, controlled radius
- Reduced or simplified effects under reduced motion or lower-end devices

Prohibited patterns:

- Glass over dense text
- Low-contrast translucent text
- A blur without a usable opaque fallback
- Broad page or app-shell glass effects
- Repeated blur layers
- Decorative blur that obscures the next action

Glass is a material treatment, not a substitute for hierarchy. If it adds visual complexity without improving focus or context, use the flat card system.

### Surface material states

Use clear surface roles:

- Base: flat page background
- Raised: card or panel surface
- Floating: popover, toast, or dialog
- Transient: notification or temporary coach response
- Selected: tint plus border or indicator
- Destructive: semantic danger tint and clear label

Elevation should increase with interruption or interaction priority, not with every card.

## Audience guidance

The UI system serves several audiences with different information needs.

| Audience | Primary need | CSS implementation rule | UI treatment |
|---|---|---|---|
| End user | Fast understanding and emotional safety | Semantic tokens, clear hierarchy, low-friction states | Calm surfaces, direct labels, visible primary action |
| Keyboard and assistive-technology user | Predictable focus and equivalent state cues | `:focus-visible`, ARIA state styling, patterns, landmarks | Never colour-only or pointer-only interaction |
| Mobile user | Thumb reach, small screens, safe areas | Flex/Grid, clamp, `dvh`, safe-area variables | Stable bottom actions, avoid tiny targets |
| Desktop user | Information density and parallel context | Wider layout, grid, sticky only when useful | Keep content readable; avoid excessive stretch |
| Developer | Reusable and traceable implementation | Component ownership, semantic classes, CSS audits | One primitive, adjacent variants, no cascade repairs |
| AI coding agent | Safe local edits with no guessing | Read this standard and use search before editing | Modify one complete primitive or state block |
| Product reviewer | Understand intent and trade-offs | Document purpose and state in this standard | Separate visual proposal from implemented CSS |

Do not optimize primarily for one audience in a way that removes usability from another.

## AI-assisted design and automation

AI and scheduled work may propose or perform UI changes, but consequential changes require confirmation.

Ask before:

- Changing global visual primitives
- Changing navigation structure
- Changing destructive or irreversible actions
- Changing prompt, mentor, mood, promise, or accountability intensity
- Changing accessibility defaults
- Removing or renaming reusable CSS classes
- Moving styles across owner files
- Adding third-party visual dependencies
- Deploying or changing service-worker asset behavior

AI may perform bounded mechanical work without asking only when the scope is explicit:

- Formatting within an existing block
- Auditing selector usage
- Replacing a confirmed raw value with an existing token
- Removing a verified dead selector
- Adding tests or CSS checks
- Updating generated summaries

Automated or cron-like work must produce evidence:

- Before and after CSS measurements
- Affected selectors and files
- Cascade, theme, and responsive risk
- Unit and browser checks
- A rollback-safe patch

## Ownership

One primitive has one canonical owner.

- `.btn`, `.add`, `.nb`, `.chip`, `.qchip`, cards, badges, lists, bars, and form templates belong in `styles/components.css`.
- `.habit`, `.chk`, `.gbadge`, `.numin`, and habit-session controls belong in the habit component area.
- App shell positioning belongs in `styles/layout.css`.
- Today, Calendar, Reports, Life OS, and Memory Palace composition belongs in `styles/screens.css`.
- Theme and accessibility overrides belong in `styles/tokens.css` or `styles/accessibility.css`.

Do not create a second base rule for a shared primitive. Add variants adjacent to the canonical primitive. Use screen styles only for screen composition, sizing, placement, or context.

## Semantic tokens

Use meaningful tokens rather than copying raw values:

- Surfaces: `--bg`, `--card`, `--miss`
- Text: `--ink`, `--mute`
- Lines and focus: `--line`, `--moss`
- Meaning: `--emerald`, `--indigo`, `--amber`, `--pink`, `--danger`
- Warnings: `--warn-bg`, `--warn-ink`, `--warn-line`
- Shape: `--r-sm` through `--r-3xl`
- Elevation: `--shadow-soft`, `--shadow-lift`

Every shared color, radius, and shadow should originate from [tokens.css](../../styles/tokens.css). Screen and component files use variables. Literal colors are allowed only in the token and accessibility owners.

Theme values should preserve light, dark, accent, high-contrast, forced-color, and reduced-motion behavior. Adding a new token requires a documented meaning and both light and dark values.

## Primitive patterns

### Buttons

Use:

- `.add` for a primary creation action
- `.btn.primary` for a primary semantic action
- `.btn` for a secondary action
- `.nb` for compact toolbar and navigation controls
- `.btn-danger` for destructive actions

All shared base rules live in components. Context sizing belongs in the screen or layout area that uses it.

### Cards

Use `.card` or `.los-card` for a flat card:

- `var(--card)` surface
- `1px solid var(--line)`
- `var(--r-2xl)` radius
- `var(--shadow-soft)` elevation

Nested card content uses `.los-card-head`, `.los-list`, `.los-list-item`, `.los-bar`, or `.los-bar-fill`.

### Badges

Use `.los-badge` for neutral status and `.los-badge-active` or `.los-badge-warn` for semantic state. Do not encode habit completion using badge color alone.

### Text

Use semantic text primitives rather than setting font size and color ad hoc:

- `.name`
- `.meta`
- `.note`
- `.hint`
- `.err`
- `.desc`

### Habit and timer controls

Habit completion controls use habit meaning and state tokens rather than arbitrary backgrounds:

- `.chk` represents yes/no completion
- `.gbadge` represents numeric completion
- `.skipbox` represents skipped or resting behavior
- `.numin` represents numeric or time input
- `.tbtn` represents timer state

The habit rail belongs to the habit surface; completion color belongs to the control fill.

## Cascade techniques

### Layering

Prefer layers over specificity escalation. The later layer wins; it is not an excuse to append overrides. A rule should live in the earliest layer that fully describes its responsibility.

### Specificity

Prefer a stable class selector over an ID, deep descendant selector, or complex `:has()` chain.

Avoid selectors such as:

- Four or more descendant combinators
- A broad ID selector overriding component behavior
- High-specificity state selectors for ordinary variants
- `!important`

`:has()`, `:where()`, `:is()`, and relational selectors are allowed only when their target behavior is browser-tested and their purpose is clear.

### States

Keep state selectors adjacent to their base primitive:

```css
.btn.primary {}
.btn.primary:hover {}
.btn.primary:active {}
.btn.primary:disabled {}
.btn.primary[aria-pressed="true"] {}
```

Do not place a state variant at the end of a stylesheet.

### End-of-file overrides

Append-only CSS is prohibited. It obscures ownership and creates cascade debt. Move a rule beside the primitive or add the screen-specific variant beside its screen section.

## Responsive design

Use container behavior before device assumptions:

- Flex for one-dimensional rows and toolbars
- Grid for two-dimensional page structure
- `clamp()` for constrained fluid type and dimensions
- `minmax(0, ...)` to prevent grid overflow
- `100dvh` for mobile viewport-sensitive surfaces
- `env(safe-area-inset-* )` for device-safe layout
- `overflow-x: clip` only at page-shell boundaries

Use named breakpoints consistently. Do not copy a layout breakpoint into an unrelated component unless the component itself changes.

Preferred responsive order:

1. Base mobile behavior
2. Shared component behavior
3. Layout breakpoint behavior
4. Screen-specific breakpoint behavior

## Modern CSS techniques

Use native modern CSS only when it improves clarity:

- CSS custom properties for runtime theme and habit variables
- `color-mix()` for semantic soft surfaces
- `light-dark()` or existing light/dark fallback variables for themes
- Logical properties for direction-aware layout
- `aspect-ratio` for stable media and control shapes
- `min()`, `max()`, and `clamp()` for constrained geometry
- Container queries for reusable component breakpoints
- `:focus-visible` instead of focus styles on every pointer interaction
- `prefers-reduced-motion` and explicit motion preferences
- `forced-colors` support when it communicates meaningful state

Do not use unsupported features solely for visual novelty. Add browser coverage and fallbacks before introducing a syntax boundary.

## Motion

Micro-interactions should be small and reversible:

- Use short duration for press and color transitions
- Preserve `prefers-reduced-motion`
- Never use motion to communicate essential state
- Never animate layout without an accessibility reason
- Never add a new infinite animation without a pause or off-state

## Accessibility

Every interactive state needs:

- A visible focus indicator
- At least one non-color cue where state is meaningful
- Correct touch target size
- Reduced-motion behavior
- A usable forced-contrast or high-contrast state
- Semantic HTML and accessible labels

Habit pattern cues, text scaling, print mode, and reduced motion belong in `styles/accessibility.css`.

## Granular change workflow

Before editing:

1. Search for an existing primitive or variant.
2. Identify the canonical owner.
3. Record any responsive or state behavior that could change.
4. Edit the smallest complete block.
5. Keep state and pseudo-class rules adjacent to the base rule.
6. Run the CSS audit and project checks.
7. Run Playwright for browser, responsive, and accessibility behavior.

For token-efficient work:

- Default to `npm run css:audit -- --summary`.
- Use `npm run css:audit:json` only when a specific candidate list is needed.
- Use `npm run css:audit:full` only for a detailed manual CSS review.
- Ask the user to run browser or E2E tests for visual changes and report pass/fail summaries.
- Read or emit targeted failure output only for a failing test.

Before removal:

- Verify the selector is absent from JavaScript templates or dynamically assembled class names.
- Verify media-query and fallback behavior.
- Preserve intentional duplicate fallback declarations.
- Run the full browser suite.

## No-append rule

Never solve a cascade problem by adding a rule at the bottom of a file. A later rule is not a component variant unless it is deliberately located in the context owner. Fix ownership, specificity, and state placement instead.

## Development and production loading

- Localhost loads the registered source stylesheets directly, so CSS edits do not require a rebuild.
- Hosted static deployments load `styles/app.css`, generated from the registered stylesheets in cascade-layer order.
- Run `npm run css:build` after source CSS changes before producing or reviewing a hosted artifact.
- Run `npm run build` to rebuild the CSS bundle and service-worker asset shell.
- `npm run stage` creates `_site/`; it is generated output and must not be linted or edited as source.
