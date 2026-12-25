---
id: adr-0008-modular-package-incubation
title: ADR 0008 — Modular Package Incubation and Vendoring
purpose: Record the accepted architecture direction where Life OS serves as ground zero for incubating reusable standalone @lin-kon/* GitHub packages.
type: adr
status: active
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: [decision-package-incubation]
source_of_truth: true
decision_status: accepted
---

# ADR 0008: Modular package incubation and vendoring

- **Status:** Accepted architectural direction; `@lin-kon/ai-provider` and `@lin-kon/qr-data-share` exist as early baseline vendors (not yet the mature standard); the rich UI smart companion chatting system is incubating in-repo
- **Date:** 2026-12-25
- **Decision owner:** Product owner

## Context

Life OS already consumes two early standalone GitHub packages vendored under `vendor/@lin-kon/` and tracked in `vendor/vendor-manifest.json`:

- `@lin-kon/ai-provider` (`1.0.0`) — early baseline provider abstraction and streaming client
- `@lin-kon/qr-data-share` (`1.0.0`) — early baseline QR encoding, LAN sync, and transfer UI

These two packages are **early baselines, not the ideal or final vendoring standard**. A dedicated vendoring standard plan (versioning, contract tests, CSS theming, changelogs, and extraction checklist) is required before shifting new mature modules into GitHub Packages.

## Decision

1. **Life OS is ground zero for package incubation.** Reusable capabilities are built, tested, and matured inside Life OS first with strict zero-host-import boundaries before being published as standalone `@lin-kon/*` GitHub packages.
2. **Lifecycle stages:**
   - **Incubating (in-repo):** Zero imports from `#domain/*`, `#application/*`, `#infrastructure/*`, or `#ui/kit/*`. Host integration happens strictly through injected adapters (`bridge.queries`, `bridge.actions`, `resolveAccent`, `formatTime`). CSS lives in a dedicated stylesheet inside `@layer components` using semantic CSS tokens only.
   - **Stabilizing:** Pure Node unit tests, E2E checks, clean public barrel export, and a defined vendoring standard.
   - **Vendored (published):** Once mature, extracted to a standalone GitHub repo, published to GitHub Packages under `@lin-kon/*`, installed as a dependency, and mirrored into `vendor/@lin-kon/` via `npm run sync:vendor`.
3. **Central + Locale Intelligence Model:** The **rich UI smart companion chatting system** is designed around a personal, home-like experience (not social media or consumerist feeds). It pairs a central intelligence core with extensible **locale intelligence packs** (currently tiny built-in `en` and `bn` packs supporting cultural address forms such as Bengali `তুই` / `তুমি` / `আপনি`, with downloadable packs planned later when packs grow large).
4. **Do not extract prematurely.** Keep incubating modules in-repo while they evolve rapidly to avoid cross-repo churn.
5. **Track all vendored and incubating packages** in [docs/roadmap/catalog/packages.yml](../roadmap/catalog/packages.yml).

## Active Incubating Packages

- **Rich UI Smart Companion Chatting System** (incubating, planned extraction)
  - Core path: `js/ui/chat/core/` (`chat-core.js` barrel)
  - Locale packs: `js/ui/chat/core/chat-locale.js` (built-in `en`, `bn`)
  - Memory store: `js/ui/chat/core/chat-memory.js`
  - Styles path: `styles/chat.css`
  - Host adapter: `js/ui/chat.js`
  - Working plan: [Chat module improvements plan](../plans/chat-module-improvements.md)
