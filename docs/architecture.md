---
id: system-architecture
title: System Architecture
purpose: Explain the current system structure, state flow, and enforced architectural boundaries.
type: explanation
status: active
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: [system-architecture]
source_of_truth: true
---

# Architecture

This document describes the current code organization on the audited `main` branch. The repository's layer checker is the authority for enforced import boundaries; see `tools/check-layers.mjs`.

## Runtime shape

Life OS is a static browser app built from native JavaScript modules. It has no required application server. `tools/serve.mjs` serves it locally for development, and source CSS loads directly on localhost. `npm run build` is an optional production asset step that bundles registered source stylesheets into `styles/app.css` and regenerates the service-worker shell; GitHub Actions runs checks, browser tests, and production staging before publishing to GitHub Pages.

App data is held in the shared mutable `state` object from `js/domain/state.js` (`STATE_VERSION = 8`). Domain slices (`habits`, `cats`, `badges`, `plan`, `reflections`, `rough`, `rest`, `adjLog`, `periods`, `profile`) live at the top level of `state`, separate from user preferences in `state.settings`. Legacy v6 payloads and v7 `settings.account` peer-sync profiles are upgraded automatically (`settings.account` → `settings.syncAccount`, keeping wire key `a|me`) by `migrateState()` in `js/domain/core.js` during startup (`js/application/start.js`), storage load (`js/infrastructure/store.js`), and import (`js/application/data-commands.js`). `ui` holds transient screen state. `js/infrastructure/store.js` persists app state in IndexedDB and has a browser-storage fallback. A service worker caches the app assets for offline use; `npm run sw` regenerates its asset list.

## Enforced code layers

`tools/check-layers.mjs` defines four layers, from inner to outer. A module can import from its own layer or an inner layer, not an outer one.

| Layer | Main responsibilities | Examples |
|---|---|---|
| `domain` | Rules, state, dates, and screen-independent computations; modules are checked for Node importability and browser API use | `core.js`, `state.js`, `selectors.js`, `contracts/*.js`, `garden-ecology.js`, `intelligence/*.js`, `*-logic.js`, `coach.js`, `memory-palace.js`, `palace-{srs,bulk,props}.js`, `discover-catalog.js`, `self-discovery.js`, `global-search.js` |
| `application` | Actions that change app data and coordinate commits | `commit.js`, `dispatcher.js`, `register-commands.js`, `evidence-seam.js`, `ai-proposal-commands.js`, `garden-commands.js`, `promises-commands.js`, `review-commands.js`, `knowledge-commands.js`, `focus-commands.js`, `intelligence-commands.js`, `*-commands.js` |
| `infrastructure` | Storage, AI provider access, encryption, external metadata, and sync adapters | `store.js`, `local-ai.js`, `vault.js`, `sync-core.js`, `sync-validate.js`, `sync-feature-validate.js`, `sync-slice-validate.js`, `discover-api.js`, `discover-{resilience,previews}.js`, `cohort-benchmarks-adapter.js`, `peer-discovery.js` |
| `ui` | Browser rendering, event handling, navigation, and screen modules | `ui.js`, `view-*.js`, `home-cards.js`, `plan-cards.js`, `mentor-cards.js`, `social-cards.js`, `garden-tree-svg.js`, `intelligence-inspector.js`, `view-memory-palace.js`, `palace-gallery.js`, `palace-zones*.js`, `discover-{state,clip-lookup,library,patterns,handlers}.js`, `chat.js`, `app.js`, `kit/{celebrate,command-palette,media-icons,feature-slots}.js` |

The architecture spans `js/domain/`, `js/application/`, `js/infrastructure/`, and `js/ui/` (plus `js/shared/` where present) under `tools/check-layers.mjs`, with zero `KNOWN` layer violations. Update that checker when files move or are added; do not use older layer diagrams in archived context documents as the current definition.

## State change flow

The intended path for a user change is a UI handler calling a command or application function, followed by `commit()`. `js/application/commit.js` saves through the registered persistence callback and then notifies `onCommit` listeners. `js/application/dispatcher.js` provides a centralized command router (`dispatch(command)` -> validate -> handler -> emit domain events -> `commit()`) and event bus (`onEvent` / `emitEvent`) for cross-slice communication without direct imports. `js/application/register-commands.js` registers both Life OS commands and existing `*-commands.js` handlers with the dispatcher at startup. Scoped UI state containers are available via `getViewState()` and `getModalState()` in `js/domain/state.js` alongside legacy flat `ui.*` flags. The UI listens to commit notifications and renders the current view.

The state object is mutable. The architecture checker enforces imports and other checks, but it does not make state immutable. Some UI-owned state changes and input flows may have special handling. Do not claim that every mutation is already isolated in a command without checking the current source.

## AI and other optional integrations

`js/infrastructure/local-ai.js` is the app-facing adapter to the separately vendored provider package. Coach chat is opened from the UI and receives context assembled by `coachContextSnapshot()` in `js/domain/coach.js`. AI calls happen through the selected provider. The product requirement is that core use does not require these calls; see [AI integration](ai.md) for current provider gaps and [the product direction](product.md) for intent.

The target product separates the **Core Engine** (data and rules), an **Intelligence Layer** (context building, memory retrieval, tool execution, and response generation), and an **AI Provider Layer** (cloud, custom API, or local model). In current code, `js/domain/selectors.js` defines the canonical state read contract, `js/domain/intelligence-context.js` provides the shared pure context snapshot (`buildAppContext()` / `getContextSignals()`), and `js/domain/intelligence/` houses the local, pure, clock-injectable intelligence modules (`state-estimator.js`, `stat-bounds.js`, `lever-bandit.js`, `moment-planner.js`, `evidence-graph.js`, `counterfactual.js`, `context-contract-v2.js`, `taste-analysis.js`). Live AI writes remain reversible through `ai-proposal-commands.js` and require explicit user approval before execution.

The repository also contains browser storage, vault encryption, QR sharing, and LAN sync modules. Their exact data formats and security behavior should be documented from the implementation when a detailed protocol reference is needed; older context files contain unverified or guessed specifics.

## Optional cloud accounts and public habit feed

The static browser client on GitHub Pages remains the zero-server default runtime ([ADR 0005](history/decisions.md)). `state.account` and `state.circles` persist alongside `FEATURE_OBJECT_SLICES` (excluded from peer QR/LAN sync `SYNC_SET`), while **Settings** and **Habits** provide opt-in account sign-up/sign-in/sign-out (`ACCT-001`), end-to-end encrypted backup controls (`PLAT-005`), slice-level data-sharing toggles (`AI-006`), per-habit visibility and community habit feed browsing/cloning (`SOC-001`, `SOC-002`), and non-coercive family/friend guidance circles (`SOC-003`) backed by `js/domain/account-rules.js`, `js/application/account-commands.js` (with startup session restoration in `js/application/start.js`), `js/ui/views/view-habits.js`, `js/ui/views/view-lifeos.js`, and `js/ui/views/view-settings.js`. Optional cloud services—account authentication, client-side PBKDF2/AES-GCM encrypted snapshot sync (`js/infrastructure/cloud-backup-crypto.js`), guidance circles, and public habit feed APIs—attach strictly through the `getCloud()` / `registerCloud()` port implemented by `js/infrastructure/cloud-adapter.js` (defaulting to an offline noop adapter), keeping `js/domain/` pure and private vault notes (`js/infrastructure/vault.js`) excluded while locked.

## Checks that protect the architecture

`npm run check` invokes scripts that check vendored files, service worker assets, import cycles, layer boundaries, CSS conventions, and state-change conventions, then runs Node tests. The workflow in `.github/workflows/pages.yml` also runs Playwright browser tests before deployment.

## Not yet established

A Vue or Svelte adapter is not present. The architecture's possible future front-end replacement is a design direction, not a demonstrated portable interface. Likewise, RAG, a server-side database, and model routing are proposals unless separately accepted and implemented.
