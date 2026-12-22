---
id: css-system
title: CSS System and Engineering Standard
purpose: Define the Life OS native CSS architecture, cascade layers, token rules, primitive ownership, and safe maintenance workflow.
type: standard
status: active
owner: engineering
audience: [user, developer, agent, maintainer]
authoritative_for: [css-system]
source_of_truth: true
---

# CSS System and Engineering Standard

This document defines how CSS is engineered and maintained in Life OS. For visual craft, typography, spacing, 2027 material depth, and screen UX rules, see [Life OS 2027 Visual & UX Design Standard](./ui-ux.md). [Source stylesheets](../../styles/) are the implementation, enforced by [CSS audit](../../tools/check-css-audit.mjs) and [CSS conventions](../../tools/check-css.mjs). The archived [CSS optimization plan](../plans/css-architecture-optimization-plan.md) records the completed migration ledger.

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

The current implementation spans 10 registered source stylesheets (compiled into `styles/app.css` for production), enforced within the `50 KB` per-file and `180 KB` total budgets in `tools/check-css.mjs`. To inspect live sizes or rule counts at any time, run `npm run css:audit -- --summary`.

## Ownership

One primitive has one canonical owner:

- `.btn`, `.add`, `.nb`, `.chip`, `.qchip`, cards, badges, lists, bars, and form templates belong in `styles/components.css`.
- `.habit`, `.chk`, `.gbadge`, `.numin`, and habit-session controls belong in `styles/habits.css`.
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
- Surface & material presets: `--bg-fx`, `--bg-size`, `--card-bg`, `--card-border`, `--card-rim`, `--card-blur`, `--card-tint`, `--card-fx`, `--r-card`, `--r-cta`, `--accent-glow`
- Tactile button states: `--btn-bg`, `--btn-bg-hover`, `--btn-border`, `--btn-shadow`, `--btn-shadow-hover`, `--btn-pressed-bg`, `--btn-pressed-shadow`, `--btn-press-y`, `--r-btn`

Every shared color, radius, and shadow should originate from [tokens.css](../../styles/tokens.css). Screen and component files use variables. Literal colors are allowed only in `styles/tokens.css` and `styles/accessibility.css`.

Theme values must preserve light, dark, accent, high-contrast, forced-color, and reduced-motion behavior. Adding a new token requires a documented meaning and both light and dark values.

## Primitive patterns

### Buttons
- `.add` for a primary creation action
- `.btn.primary` for a primary semantic action
- `.btn` for a secondary action
- `.nb` for compact toolbar and navigation controls
- `.btn-danger` for destructive actions

### Cards & Badges
- Use `.card` or `.los-card` for a flat card (`var(--card)`, `1px solid var(--line)`, `var(--r-2xl)`, `var(--shadow-soft)`).
- Use `.los-badge` for neutral status and `.los-badge-active` or `.los-badge-warn` for semantic state.

### Text
Use semantic text primitives rather than setting font size and color ad hoc: `.name`, `.meta`, `.note`, `.hint`, `.err`, `.desc`.

### Habit and timer controls
- `.chk` represents yes/no completion
- `.gbadge` represents numeric completion
- `.skipbox` represents skipped or resting behavior
- `.numin` represents numeric or time input
- `.tbtn` represents timer state

## Cascade & Specificity Rules

- **Layering:** Prefer layers over specificity escalation. A rule must live in the earliest layer that fully describes its responsibility.
- **Specificity:** Prefer a stable class selector over an ID, deep descendant selector (4+ combinators), or complex `:has()` chain. `!important` is allowed only in `styles/base.css` and `styles/accessibility.css`.
- **Adjacent States:** Keep `:hover`, `:active`, `:disabled`, `[aria-pressed="true"]`, and `[aria-selected="true"]` immediately adjacent to their base primitive.
- **No-Append Rule:** Never solve a cascade problem by adding a rule at the bottom of a file. Fix ownership, specificity, and state placement at the source.

## Responsive & Modern Native CSS

- Use Flex for 1D rows/toolbars, Grid for 2D layouts, `clamp()` for fluid geometry, `minmax(0, ...)` to prevent grid overflow, `100dvh` for mobile viewports, and `env(safe-area-inset-*)` for device-safe clearance.
- Preferred responsive order: (1) Base mobile behavior, (2) Shared component behavior, (3) Layout breakpoints, (4) Screen-specific breakpoints.
- Native modern features (`color-mix()`, `light-dark()`, `:has()`, container queries, `:focus-visible`, `prefers-reduced-motion`, `forced-colors`) are encouraged when browser-tested with safe fallbacks.

## Granular change workflow

1. Search for an existing primitive or variant and identify the canonical owner.
2. Edit the smallest complete block, keeping state and pseudo-class rules adjacent.
3. Verify the selector is absent from JS templates or dynamic class strings before removing any rule.
4. Run `npm run css:audit -- --summary` and `npm run check`.
5. Ask the user to run `npm run e2e` or `npm run e2e:css-baseline` for visual verification and report pass/fail summaries.

## AI-assisted UI boundaries

- **Ask before:** changing global visual primitives, navigation structure, destructive/irreversible actions, accountability intensity, accessibility defaults, reusable class names, CSS file ownership, or service-worker asset behavior.
- **Bounded work allowed without asking:** formatting within an existing block, auditing selector usage, replacing a confirmed raw value with an existing token, removing a verified dead selector, or adding tests/CSS checks.

## Development and production loading

- Localhost loads the registered source stylesheets directly, so CSS edits do not require a rebuild.
- Hosted static deployments load `styles/app.css`, generated from the registered stylesheets in cascade-layer order.
- Run `npm run css:build` after source CSS changes before producing or reviewing a hosted artifact.
- Run `npm run build` to rebuild the CSS bundle and service-worker asset shell.
- `npm run stage` creates `_site/`; it is generated output and must not be linted or edited as source.
