# AI Agent Instructions (Life OS)

Multiple AI coding agents work on this repository. Follow these rules before editing any file so work stays consistent and conflict-free.

> **Windows PowerShell note:** If script execution policy blocks `npm`, use `npm.cmd <script>` or `node tools/<script>.mjs`.

## 1. Entry Point & Reading Map

Start at [docs/README.md](docs/README.md). Follow [docs/standards/documentation.md](docs/standards/documentation.md) (`DOC-001`–`DOC-010`, including the Routine Docs Consolidation Reset process).

### Authority order

1. User's latest explicit product decision (product intent).
2. Source code, tests, `package.json`, and CI (implemented behavior).
3. Active owner documents under `docs/`.
4. [docs/history/decisions.md](docs/history/decisions.md) (accepted decisions & brief history notes).
5. [docs/history/timeline.md](docs/history/timeline.md) (historical context only).

If an active doc conflicts with code/tests, report the mismatch rather than inventing implementation claims.

### Read by task

| Task | Read first | Then inspect |
|---|---|---|
| Product feature or direction | [docs/product.md](docs/product.md), [docs/features.md](docs/features.md), [docs/roadmap/README.md](docs/roadmap/README.md) | `docs/roadmap/catalog/*.yml`, [docs/history/decisions.md](docs/history/decisions.md), code & tests |
| Architecture or refactor | [docs/architecture.md](docs/architecture.md), [docs/api.md](docs/api.md) | `tools/check-layers.mjs`, modules, tests |
| AI / provider work | [docs/ai.md](docs/ai.md), [docs/ai/context-contract.md](docs/ai/context-contract.md), [docs/features.md](docs/features.md) | `js/infrastructure/local-ai.js`, `js/domain/coach.js`, provider package, tests |
| Bug fix or data change | [docs/api.md](docs/api.md), [docs/architecture.md](docs/architecture.md) | Code, normalization/import/sync paths, tests |
| Setup, checks, or CI | [docs/development.md](docs/development.md), [docs/standards/documentation.md](docs/standards/documentation.md) | `package.json`, `tools/`, `.github/workflows/` |
| CSS, UI design, or screen UX | [docs/standards/ui-ux.md](docs/standards/ui-ux.md), [docs/standards/ui-implementation.md](docs/standards/ui-implementation.md), [docs/standards/css.md](docs/standards/css.md) | `styles/`, `js/ui/`, `tools/check-css.mjs`, `tools/check-css-audit.mjs` |
| Documentation or roadmap | [docs/standards/documentation.md](docs/standards/documentation.md), [docs/README.md](docs/README.md) | Run `node tools/check-docs.mjs --json` for compact roadmap state |
| Narrative / mentor / pet copy | [docs/narrative/engine.md](docs/narrative/engine.md), [docs/behavioral-engagement.md](docs/behavioral-engagement.md), [docs/ai.md](docs/ai.md) | Relevant file under `docs/narrative/` |

## 2. Coordination & Documentation Rules

- **Check active plans & decisions first:** Read `docs/plans/` and [docs/history/decisions.md](docs/history/decisions.md) before proposing a competing design.
- **Persist durable plans & snapshots:** Follow the 3-lifecycle rule in [docs/standards/documentation.md](docs/standards/documentation.md): one-time plans (`working` → distill to [timeline.md](docs/history/timeline.md) and delete), deferred plans (`draft` + *Trigger*), and continuous standards (`docs/standards/`). Keep `docs/history/snapshots/` verbatim—create only when requested, and never auto-delete them.
- **One owner per topic (`DOC-001`, `DOC-003`):** Update the owner doc and link to it—never copy rules across files. Keep `docs/architecture.md` strictly for implemented code and mark planned work as `planned`.
- **Product direction & roadmap changes:** Update owning docs (`docs/product.md`, `docs/features.md`, `docs/ai.md` for AI), update `docs/roadmap/catalog/*.yml`, record durable decisions in [docs/history/decisions.md](docs/history/decisions.md), then run `node tools/check-docs.mjs --write-markdown` and `node tools/check-docs.mjs`.
- **Package incubation ([Decision #8](docs/history/decisions.md)):** Keep incubating `@lin-kon/*` cores (e.g., `js/ui/chat/core/`) free of host-app imports until mature; track in `docs/roadmap/catalog/packages.yml`.

## 3. Code & UI Guardrails

- **Layer boundaries (`tools/check-layers.mjs`):** `domain` → `application` → `infrastructure` → `ui`. Domain and application modules must stay pure, browser-free, and Node-importable.
- **Sample coverage (`tools/check-sample.mjs`):** Register builders under `js/domain/sample/` and `SAMPLE_BUILDERS` in `js/domain/sample.js` when adding/updating `DOMAIN_SLICES` or `FEATURE_SLICES` (or list in `SAMPLE_OMITTED_SLICES`).
- **Clock time & date display:** Store times internally as 24-hour `"HH:MM"` and dates as ISO `"YYYY-MM-DD"` (or ISO timestamps). **Always** format user-facing times via `formatTime(hhmm)` and readable dates via `formatDate(iso)` (e.g., `"May 5"` in short mode, honoring `state.settings.dateFormat`) from `#domain/time-math.js`—never raw `.slice(0, 10)` in UI.
- **Shared UI feedback primitives:**
  - `confirmDialog(message, { title, confirmLabel, cancelLabel, tone })` (`js/ui/kit/confirm.js`) instead of native `confirm()`.
  - `runBusy(el, fn)` (`js/ui/kit/ui-kit.js`) to guard async actions (`disabled` + `[aria-busy="true"]`).
  - `toast(text, undo, { tone, duration, onUndo })` (`js/ui/kit/toast.js`, tone: `"ok"` | `"warn"` | `"err"` | `"info"`).
  - `openFormDialog({ title, bodyHtml, focusSelector })` / `closeActiveFormDialog()` (`js/ui/kit/dialog.js`) to mount existing forms in-place instead of duplicating markup or redirecting to another screen.
  - `listToolbar(config)` / `applyListQuery(items, opts)` (`js/ui/kit/list-toolbar.js`, `.los-toolbar` in `styles/components.css`) for calm borderless search, filter popover, sort select, and view toggle controls (see [docs/standards/ui-ux.md](docs/standards/ui-ux.md) §10).
- **Calm modern UI & CSS guardrails ([docs/standards/ui-ux.md](docs/standards/ui-ux.md) §10, [docs/standards/css.md](docs/standards/css.md)):**
  - **Do not repeat bordered button soup:** keep color scarce (max 1 filled `.btn.primary`/`.add` per screen), default menus/links/utilities to borderless `.btn-ghost`/`.link-btn` (`icon + text`, no box), and use icon-only `.btn-ghost` (`aria-label` + `title`) for universal icons (search, filter, collapse, close, send, `⋯`).
  - Reuse existing primitives (`.los-card`/`.card`, `.add`/`.btn`, `.nb`, `.btn-ghost`, `.link-btn`, `.btn-danger`, `.los-badge`, `.los-bar`, `.los-list`, `.los-form-panel`) and semantic tokens from `styles/tokens.css`.
  - No append-only tail overrides, no `!important` cascade hacks, no duplicate base definitions, no colour literals outside `tokens.css`/`accessibility.css`, no `box-shadow: ... currentColor`, no undefined `var(--token)`, and no forbidden inline styles (gradients, colours, `box-shadow`, `backdrop-filter`) in `js/ui/**/*.js`.
  - Ask before changing global primitives, navigation, destructive actions, accessibility defaults, CSS ownership, or third-party visual dependencies.

## 4. Verification

- Run `npm run check` (`node tools/check.mjs`) after code or doc changes (unless asked to skip). Run `npm run sw` after adding/removing app assets.
- For CSS changes, run `npm run css:audit -- --summary` and relevant static checks.
- **Do not run Playwright / E2E tests automatically:** They are slow and expensive in tokens. When UI or browser flows change, ask the user to run `npm run e2e` manually and inspect a failing trace/screenshot only if shared.
