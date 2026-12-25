# AI Agent Instructions (Life OS)

Multiple AI coding agents (Claude, Antigravity, ChatGPT, local models, etc.) work on this repository. Follow these rules before editing any file so work stays consistent and conflict-free.

## 1. Mandatory Entry Point

1. Start at [docs/README.md](docs/README.md) and [docs/ai/agent-guide.md](docs/ai/agent-guide.md).
2. Read the task-specific owner documents listed in `docs/ai/agent-guide.md` before making changes.
3. Follow [docs/standards/documentation.md](docs/standards/documentation.md) for all documentation rules (`DOC-001`–`DOC-010`).

## 2. Multi-Agent Coordination Rules

- **Check active plans first:** Before proposing a new architecture or refactor, read `docs/plans/` (e.g., [docs/plans/life-os-architecture-plan.md](docs/plans/life-os-architecture-plan.md)) and `docs/adr/` so you build on accepted decisions instead of inventing a competing design.
- **Never leave durable plans only in chat:** Persist any multi-phase coding or architectural plan under `docs/plans/<plan-name>.md` as `type: working` (`status: working`, `source_of_truth: false`, `created`, `completion_condition` or `expires`), register it in `docs/README.md`, and link it from the governing ADR.
- **One authoritative owner per topic (`DOC-001`, `DOC-003`):** Update the owning document and link to it—never copy rules across files.
- **Package incubation & vendoring ([ADR 0008](docs/adr/0008-modular-package-incubation.md)):** Life OS serves as ground zero for incubating reusable `@lin-kon/*` packages (tracked in `docs/roadmap/catalog/packages.yml`). Keep incubating cores (e.g., `js/ui/chat/core/`) free of host-app imports until mature. Existing vendored packages (`@lin-kon/ai-provider`, `@lin-kon/qr-data-share`) are early baselines, not the final standard.
- **Keep `architecture.md` vs. `docs/plans/` separate:** `docs/architecture.md` describes *current implemented code* on `main`; `docs/plans/` holds *future/in-progress* migration plans.
- **Do not invent implementation claims:** Source code, `package.json`, and tests are authoritative for what is implemented today. Mark planned work as `planned`.

## 3. Product Direction & Roadmap Changes

Whenever a user changes product direction, vision, or architecture:
1. Update the owning product docs (`docs/product.md`, `docs/product-vision.md`, `docs/features.md`).
2. Update bounded deliverables in `docs/roadmap/catalog/*.yml`.
3. Record accepted durable decisions in a new ADR under `docs/adr/NNNN-*.md` and register it in `docs/README.md`.
4. Sync generated summaries and validate (unless the user explicitly asks not to run checks):
   - `npm run docs:sync` (`node tools/check-docs.mjs --write-markdown`)
   - `npm run docs:check` (`node tools/check-docs.mjs`)

## 4. Code, UI Template & Verification Rules

- **Central UI template:** Every screen must reuse the existing CSS template (`styles/tokens.css` → `styles/components.css` → `styles/screens.css`). Do **not** add inline colour/gradient/shadow styles in views, do **not** invent undefined variables (`--accent`, `--shadow`, `--surface-2`), and do **not** append rules outside a stylesheet's `@layer { ... }` block.
  - Cards: `.los-card` / `.card` / `.gcard` (flat `--card` surface, `1px solid var(--line)`, `--r-2xl`, `--shadow-soft`).
  - Buttons: `.add` or `.btn.primary` for primary actions, `.btn` for secondary, `.nb` for compact toolbar actions, `.btn-danger` for destructive actions.
  - Badges & progress: `.los-badge` / `.los-badge-active` / `.los-badge-warn`, `.los-bar` + `.los-bar-fill`, `.los-list` + `.los-list-item`, `.los-form-panel`.
  - Colours: Use semantic tokens from `styles/tokens.css` (`--moss`, `--emerald`, `--indigo`, `--amber`, `--pink`, `--danger`) and shadows (`--shadow-soft`, `--shadow-lift`). Never use `box-shadow: ... currentColor`.
  - Enforced automatically by `tools/check-css.mjs` (part of `npm run check`): rejects unregistered `styles/*.css` files, rules outside `@layer { ... }`, colour literals outside `tokens.css`/`accessibility.css`, `box-shadow: ... currentColor`, undefined `var(--token)` references in CSS or inline styles, and forbidden inline styles (gradients, colour literals, `box-shadow`, `backdrop-filter`) in `js/ui/**/*.js`.
- Respect the 4-layer boundary enforced by `tools/check-layers.mjs` (`domain` -> `application` -> `infrastructure` -> `ui`). Domain and application modules must remain pure Node-importable ES modules with zero browser APIs.
- **Sample data coverage (`tools/check-sample.mjs`):** Keep seeded fixtures under `js/domain/sample/` and register them in `SAMPLE_BUILDERS` in `js/domain/sample.js`. Whenever a feature adds or updates a slice in `DOMAIN_SLICES` or `LIFE_OS_SLICES` (`js/domain/state.js`), add or update its deterministic builder in `js/domain/sample/` and `SAMPLE_BUILDERS`—or explicitly list it in `SAMPLE_OMITTED_SLICES` if it should stay empty/default. Do not hardcode sample fixtures inline in `js/application/data-commands.js`.
- **Single source of truth for clock time display (`state.settings.timeFormat` & `formatTime()`):** Store clock times internally as 24-hour ISO `"HH:MM"` strings (required for sorting, math, and `<input type="time">`), and **always** format user-facing clock times with `formatTime(hhmm)` from `#domain/time-math.js` (never interpolate raw `HH:MM`, `tstr()`, or hardcoded AM/PM helpers directly into UI text, alerts, or error messages).
- **Shared UI feedback primitives:**
  - `confirmDialog(message, { title, confirmLabel, cancelLabel, tone })` in `js/ui/kit/confirm.js` for destructive/irreversible confirmations instead of native `confirm()`.
  - `runBusy(el, fn)` in `js/ui/kit/ui-kit.js` to guard async buttons/forms with `disabled` and `[aria-busy="true"]` (styled globally in `styles/overlays.css`).
  - Unified `toast(text, undo, { tone, duration, onUndo })` in `js/ui/kit/toast.js` (stackable queue inside `#toast`; `tone`: `"ok"` | `"warn"` | `"err"` | `"info"`).
- Run `npm run check` (`node tools/check.mjs`) after code or documentation changes (unless the user asks to skip checks), and `npm run e2e` when UI or browser flows change.
- Run `npm run sw` after adding or removing app assets.

## 5. CSS Brain Surgery Rules

- **No append-only CSS:** Never place a new override at the end of a stylesheet merely because it is convenient. Update the component or feature section that owns the class.
- **One owner per primitive:** Shared cards, badges, buttons, fields, lists, bars, and form panels belong in `styles/components.css`; element defaults belong in `styles/base.css`; page shell and structural grids belong in `styles/layout.css`; screen composition belongs in `styles/screens.css`; theme and accessibility overrides belong in `styles/accessibility.css`.
- **Base rule before variants:** Define `.btn`, `.add`, `.nb`, `.card`, `.los-card`, and similar primitives once in their owning section. Add variants as adjacent selectors in the same section. Screen-only sizing and positioning belongs in `styles/screens.css`, never as a second base definition.
- **Granular edits only:** Preserve fallback declarations, theme selectors, state selectors, and responsive blocks. Do not merge rules that change specificity, media behavior, pseudo-elements, or selector target semantics.
- **No blanket selector rewrites:** Do not replace multiple selectors or declarations in one pass unless a usage audit confirms every target and fallback.
- **No duplicate colour or shape values:** Use semantic tokens from `styles/tokens.css`. Do not copy literal hex, RGB, HSL, radius, or shadow values into component or screen files.
- **No cascade repairs at the file tail:** Do not use `!important`, another stylesheet position, or a later rule to defeat specificity. Fix selector ownership and specificity at the source.
- **State and context stay local:** Add `:hover`, `:active`, `:disabled`, `[aria-*]`, and responsive rules adjacent to the canonical primitive and its variants.
- **Verify CSS changes efficiently:** Run `npm run css:audit -- --summary` and targeted/static checks that cover the changed file. Do not run or report the full Playwright suite unless the user provides test results or explicitly asks for direct browser verification.
- **User-run test reporting:** Ask the user to run browser/E2E tests when visual validation would add tool-output cost. Accept pass/fail summaries and only inspect a failing trace or screenshot when needed.
- **Read the visual standard:** Follow `docs/standards/css.md` for visual hierarchy, whitespace, brand, CTA, 2027 material treatments, and audience-specific requirements.
- **Ask before consequential UI changes:** Confirm before changing global primitives, navigation, destructive actions, accessibility defaults, CSS ownership, or third-party visual dependencies.
