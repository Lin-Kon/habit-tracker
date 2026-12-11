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

Life OS is a static browser app built from native JavaScript modules. It has no required application server or build step. `tools/serve.mjs` serves it locally for development; GitHub Actions runs checks and browser tests before publishing the static site to GitHub Pages.

App data is held in the shared mutable `state` object from `js/state.js`. `ui` holds transient screen state. `js/store.js` persists app state in IndexedDB and has a browser-storage fallback. A service worker caches the app assets for offline use; `npm run sw` regenerates its asset list.

## Enforced code layers

`tools/check-layers.mjs` defines four layers, from inner to outer. A module can import from its own layer or an inner layer, not an outer one.

| Layer | Main responsibilities | Examples |
|---|---|---|
| `domain` | Rules, state, dates, and screen-independent computations; modules are checked for Node importability and browser API use | `core.js`, `state.js`, `*-logic.js`, `timer-logic.js`, `coach.js` |
| `application` | Actions that change app data and coordinate commits | `commit.js`, `*-commands.js` |
| `infrastructure` | Storage, AI provider access, encryption, and sync adapters | `store.js`, `local-ai.js`, `vault.js`, `sync-core.js` |
| `ui` | Browser rendering, event handling, navigation, and screen modules | `ui.js`, `view-*.js`, `coach-chat.js`, `app.js` |

The source checker currently lists 17 domain modules, 5 application modules, 4 infrastructure modules, and the UI modules in its mapping. Update that checker when files move or are added; do not use older layer diagrams in archived context documents as the current definition.

## State change flow

The intended path for a user change is a UI handler calling a command or application function, followed by `commit()`. `js/commit.js` saves through the registered persistence callback and then notifies `onCommit` listeners. The UI listens to those notifications and renders the current view.

The state object is mutable. The architecture checker enforces imports and other checks, but it does not make state immutable. Some UI-owned state changes and input flows may have special handling. Do not claim that every mutation is already isolated in a command without checking the current source.

## AI and other optional integrations

`js/local-ai.js` is the app-facing adapter to the separately vendored provider package. Coach chat is opened from the UI and receives context assembled by `coachContextSnapshot()` in `js/coach.js`. AI calls happen through the selected provider. The product requirement is that core use does not require these calls; see [AI integration](ai.md) for current provider gaps and [the product direction](product.md) for intent.

The target product separates the **Core Engine** (data and rules), an **Intelligence Layer** (context building, memory retrieval, tool execution, and response generation), and an **AI Provider Layer** (cloud, custom API, or local model). Only the provider adapter and narrower coach context path are established in current code; the full intelligence layer remains a target. AI initiated writes must use normal core commands and require explicit user approval before execution.

The repository also contains browser storage, vault encryption, QR sharing, and LAN sync modules. Their exact data formats and security behavior should be documented from the implementation when a detailed protocol reference is needed; older context files contain unverified or guessed specifics.

## Checks that protect the architecture

`npm run check` invokes scripts that check vendored files, service worker assets, import cycles, layer boundaries, CSS conventions, and state-change conventions, then runs Node tests. The workflow in `.github/workflows/pages.yml` also runs Playwright browser tests before deployment.

## Not yet established

A Vue or Svelte adapter is not present. The architecture's possible future front-end replacement is a design direction, not a demonstrated portable interface. Likewise, RAG, a server-side database, and model routing are proposals unless separately accepted and implemented.
