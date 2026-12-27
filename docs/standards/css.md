---
id: css-system
title: CSS System and Engineering Standard
purpose: Define the CSS architecture, configuration contract, token ownership, and validation workflow for Life OS.
type: standard
status: active
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: [css-system]
source_of_truth: true
---

# CSS System and Engineering Standard

This document owns CSS implementation rules (layers, tokens, stylesheet ownership, selectors, and audits). User-facing visual meaning and UX contracts belong to the [UI/UX standard](ui-ux.md). Agent execution rules, area compositions, concrete examples, anti-patterns, and acceptance checklists belong to the [UI Implementation Guide](ui-implementation.md). Source code, registered stylesheets, tests, and package scripts remain authoritative for implementation. The inspected application uses native CSS without Sass, CSS-in-JS, Tailwind, or a component CSS framework.

## 1. Architecture and stylesheet ownership

The cascade order is `@layer tokens, base, layout, components, screens, accessibility;`. Every source stylesheet must be registered and placed in its named layer. Unlayered rules, unregistered stylesheets, and forbidden inline styles are audit failures. Local development loads registered sources; production uses `styles/app.css` built from those sources.

| Layer | Canonical owner | Responsibility |
|---|---|---|
| `tokens` | `styles/tokens.css` | Semantic values, themes, accents, radius, shadow, and surface configuration variables. |
| `base` | `styles/base.css` | Element defaults, native forms, focus, hidden content, and global behavior. |
| `layout` | `styles/layout.css` | App frame, header, navigation, run bar, shell tools, and persistent structural overlays. |
| `components` | `styles/components.css` plus registered component files | Reusable primitives and domain components. |
| `screens` | `styles/screens.css` | Screen composition, placement, sizing, and screen-specific responsive layout. |
| `accessibility` | `styles/accessibility.css` | Text scale, contrast, patterns, dyslexia font, reduced motion, and print overrides. |

Inspected registered stylesheet inventory: `tokens.css`, `base.css`, `layout.css`, `components.css`, `habits.css`, `management.css`, `overlays.css`, `chat.css`, `chat-thread.css`, `chat-composer.css`, `coach.css`, `brain.css`, `screens.css`, and `accessibility.css` (14 files). Per-file and total budgets currently enforced by `tools/check-css.mjs` are 60 KB (`60_000` bytes) and 260 KB (`260_000` bytes). Confirm the live audit output before relying on current sizes.

Canonical component ownership:

| Owner | Examples |
|---|---|
| `components.css` | `.btn`, `.add`, `.nb`, `.chip`, `.qchip`, shared cards, badges, lists, bars, forms, and shared Life OS templates. |
| `habits.css` | `.habit`, `.chk`, `.gbadge`, `.numin`, streak/sub-habit and timer controls. |
| `management.css` | Profile, avatar, category, management forms, reorder controls. |
| `overlays.css` | Sync sheet, media, adjustment controls, snackbars. |
| `chat.css` | Companion chat shell, header, inbox home, and pinned banner. |
| `chat-thread.css` | Companion chat message stream, empty state, bubbles, markdown, audio notes, and streaming indicators. |
| `chat-composer.css` | Companion chat composer dock, filters, settings, pet stage, overlays, cards, and responsive rules. |
| `coach.css` | Mentor chat, AI controls, chat bubbles, model controls. |
| `brain.css` | Knowledge Bank, Connected Brain graph, Brain ↔ Limbs meter, Memory Palace studio and animated scenes. |
| `layout.css` | Persistent app shell and navigation positioning. |
| `screens.css` | Today, Plan, Calendar, Habits, Reports, Life OS, Settings composition. |

One primitive has one canonical owner. Add variants beside that primitive. Screen CSS may place, size, or compose existing components but must not redefine their shared base appearance. Search templates and dynamic class strings before removing a selector.

## 2. Configuration contract

Settings currently stores appearance under `state.settings.a11y`. `view-settings.js` exposes these exact values; `applyA11y()` applies root attributes/classes and defaults:

| Setting | Accepted UI values / default | Root behavior |
|---|---|---|
| Theme | `auto` / default, `light`, `dark`, `hud` | `auto` removes `data-theme`; the others set it. |
| Surface | `bento` / default, `glass`, `hardware` | `bento` removes `data-surface`; others set it. |
| Accent | `moss` / default, `ocean`, `plum`, `terracotta`, `slate` | `moss` removes `data-accent`; others set it. |
| Contrast | boolean | Sets `data-contrast="high"` or `normal`; toggles body `.hc`. |
| Motion | `auto` / default, `reduce`, `full` | Sets `data-motion`; body `.reduce` is on for explicit reduce or system reduce unless explicit full. |
| Patterns | boolean | Toggles body `.pat`. |
| Dyslexia font | boolean | Toggles body `.dys`. |
| Text size | 90, 100, 115, 130 / default 100 | Sets `data-text` and root inline font-size percentage. |

The root-attribute application shown above does not validate arbitrary stored strings before assigning surface/accent. CSS must use safe base declarations so unknown values degrade to defaults. Defaults in `tokens.css` are the fallback contract. Do not change stored values, labels, or application behavior as part of CSS work without an approved implementation change.

Theme/surface/accent compose independently at the configuration boundary, but their CSS effects can overlap. In particular, HUD sets palette and also overrides `--bg-fx`, `--bg-size`, `--card-rim`, and glow variables, while Glass sets `--bg-fx`, card variables, and button variables. Because both selectors target the root, whichever rule wins by cascade order for a shared variable owns the result. This is a real overlap, not an inferred product rule. Do not silently refactor it: document it, test all combinations, and propose any behavior change separately.

## 3. Token hierarchy and ownership

`styles/tokens.css` is the only ordinary owner of shared theme values. Component and screen CSS consume semantic tokens rather than copying literal colours, radii, or shadows. `styles/accessibility.css` may use literal values for accessibility-specific overrides. A new shared token needs a stable meaning, a fallback, and evidence for every supported theme state before adoption.

| Token family | Inspected examples | Contract |
|---|---|---|
| Core surfaces and text | `--bg`, `--card`, `--ink`, `--mute`, `--line`, `--miss`, `--on` | Resolve to readable palette values in light and dark modes. |
| Semantic meaning | `--moss`, `--emerald`, `--indigo`, `--amber`, `--pink`, `--danger`, `--warn-*` | Preserve their documented user-facing meaning; accent presets currently replace `--moss`, not all semantics. |
| Shape and depth | `--r-sm` through `--r-3xl`, `--shadow-soft`, `--shadow-lift` | Shared shape/elevation values originate in tokens. |
| Surface/component variables | `--bg-fx`, `--bg-size`, `--card-bg`, `--card-border`, `--card-rim`, `--card-blur`, `--card-tint`, `--card-fx*`, `--r-card`, `--r-cta`, `--r-btn`, `--btn-*` | Defaults are safe and usable; theme/surface selectors may override intentionally. |
| Theme helpers | `--is-light`, `--is-dark`, `--accent-glow` | Internal composition values; consumers should prefer semantic tokens. |

Do not create duplicate aliases for an existing semantic value without a concrete component contract. Avoid using an appearance token as a semantic status token.

Mentor-linked appearance is not part of the current CSS configuration contract. If approved for implementation, define its stored setting and root/component scope first. Persona styling must consume existing semantic state tokens and must not override contrast, focus, forced-colour, or reduced-motion behavior. Add persona-specific tokens only for stable, reusable identity details; keep them separate from status colours and surface-material variables.

## 4. Defaults and fallbacks

The root declarations establish the default Bento surface and Moss accent. `auto` follows `prefers-color-scheme`; explicit light/dark set color scheme. HUD explicitly sets a dark palette. Existing `@supports (color: light-dark(...))` declarations provide a modern path alongside the `--is-light`/`--is-dark` fallback path. Preserve both until browser verification supports removing the fallback.

Surface effects must not make content unusable when unsupported. Keep ordinary card/button fills, borders, and focus behavior available if `backdrop-filter`, `color-mix()`, or other enhancements are unavailable. Avoid depending on transparent fill alone to separate text from a background. New selector values must not leave essential tokens undefined.

## 5. Component variants and interaction states

Shared component variants live beside their base selector in the canonical owner file. Keep `:hover`, `:active`, `:disabled`, `[aria-pressed="true"]`, `[aria-selected="true"]`, and focus rules adjacent to the owning primitive. Use native state attributes where available; do not infer selected state from color alone. Ensure disabled state is both visually clear and non-interactive where semantics require it.

`:focus-visible` must remain conspicuous across themes and surfaces. Press feedback may use transform, inset shadow, or fill, but must retain a static state cue and honor reduced motion. Do not remove outlines without an equally visible replacement.

## 6. Material and effect implementation

Material effects are configuration variables owned in tokens and consumed by components. Glass currently applies to broad component selectors and overlays; HUD also supplies background effects and rim/glow variables; Hardware changes card/button borders, geometry, gradients, inset depth, and decorative card dots. Keep those effects in the surface configuration and canonical component consumers. Do not add blur to a full content area by default. Provide opaque fallback and avoid effects that impair text contrast or create large repaints.

## 7. Cascade and selector rules

- Put a rule in the earliest layer that fully owns its responsibility.
- Prefer stable class selectors over IDs, deep descendant selectors (four or more combinators), and complex `:has()` chains.
- `!important` is allowed only in `base.css` and `accessibility.css`.
- Resolve a cascade issue at the owning rule. Do not append a late override to the bottom of a file.
- Keep screen composition selectors in `screens.css`; shared appearance stays in the component owner.
- Do not add unregistered files, unlayered rules, or forbidden inline style declarations.

## 8. Responsive and accessibility overrides

Use Flex for one-dimensional groups, Grid for two-dimensional layouts, `minmax(0, ...)` to constrain grid children, `clamp()` for fluid geometry, and `100dvh` plus safe-area environment variables when viewport/safe-area behavior requires them. Prefer mobile-capable base behavior, then shared component rules, shell breakpoints, and screen-specific breakpoints. Avoid fixed widths that cause page overflow.

Accessibility overrides belong in `accessibility.css`; they may adjust text, contrast, patterns, font, motion, forced colours, and print. Preserve state/labels as well as appearance. Honor `prefers-reduced-motion` and the user preference in the applied `.reduce` class. Test high contrast and forced-colour behavior after surface effects are applied.

## 9. Performance and browser compatibility

Prefer native CSS and existing tokens. Use modern features (`color-mix()`, `light-dark()`, `:has()`, container queries, `backdrop-filter`) only with a usable fallback where the feature materially affects rendering. Avoid repeated large-area blur, expensive animated gradients, layout-triggering animation, and duplicate override chains. Consider memory and paint costs on mobile. Browser support is not specified by this document; verify the project’s actual supported browser matrix before claiming compatibility.

## 10. Automated CSS and visual verification

`tools/check-css.mjs` enforces conventions, registration/layer rules, forbidden style patterns, and current size budgets. `tools/check-css-audit.mjs` reports inventory and rule metrics. `npm run css:audit` is the requested concise audit command. `npm run check` includes CSS checks in the project workflow. Automated checks do not prove visual correctness.

For a CSS change, run the requested static checks, then browser-based `npm run e2e:css-baseline` and relevant `npm run e2e` coverage when available. Review screenshots across theme, surface, accent, viewport, focus, contrast, text size, and motion combinations affected by the change. Record browser checks as unverified if they were not run. For docs-only work, do not alter source or claim browser visual verification.

## 11. Maintenance workflow

1. Identify the canonical owner and inspect selector usage in templates and dynamic class construction.
2. Edit the smallest complete block, keeping states adjacent to the base selector.
3. Use existing semantic tokens; update token ownership only when the meaning is genuinely shared.
4. Run `npm run css:audit` and `npm run check` after implementation changes.
5. Rebuild `styles/app.css` and the service-worker asset shell using project build scripts when producing a hosted artifact; do not treat generated output as source.
6. Complete browser visual verification and report combinations not tested.
