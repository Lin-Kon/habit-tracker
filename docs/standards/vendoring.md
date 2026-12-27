---
id: vendoring-standard
title: Formal Vendoring & Package Maturity Standard
purpose: Define the ongoing contract, promotion gates, and migration checklist for extracting incubating Life OS modules into standalone @lin-kon/* packages.
type: standard
status: active
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: [vendoring-standard]
source_of_truth: true
---

# Formal vendoring & package maturity standard

## Why this standard exists

`@lin-kon/ai-provider` and `@lin-kon/qr-data-share` are **early baseline vendors**, not yet the ideal or final standard for reusable packages. Life OS now serves as ground zero for incubating richer modules (starting with the rich UI smart companion chatting system in `js/ui/chat/core/`). Before shifting any incubating module to GitHub Packages, every package must meet one consistent maturity bar.

## 1. Promotion Gates (Incubating → Standalone Package)

1. **Zero host-app imports:** No `#domain/*`, `#application/*`, `#infrastructure/*`, or `#ui/kit/*` imports anywhere inside the package core.
2. **Explicit host adapter contract:** All app-specific reads/writes, theming, time formatting, and navigation hooks are passed via options (e.g., `createChatShell({ bridge, formatTime, resolveAccent })`).
3. **Standalone stylesheet & token contract:** Dedicated CSS file wrapped in `@layer components`, using only documented semantic CSS custom properties with zero literal hex/RGB/HSL values and zero `!important`.
4. **Automated tests:** Pure Node unit tests covering every exported helper and adapter contract, plus at least one E2E smoke test for primary user flows.
5. **Versioning & docs:** Semantic versioning (`major.minor.patch`), `CHANGELOG.md`, minimal `package.json` `exports` map, and a short `README.md` with integration example.

## 2. Migration Path for Early Baseline Vendors

- Audit `@lin-kon/ai-provider` and `@lin-kon/qr-data-share` against Gates 1–5 when their next feature cycle begins.
- Add contract tests and explicit token docs where missing before bumping to `2.0.0`.
- Keep `vendor/vendor-manifest.json` updated exclusively via `npm run sync:vendor`.

## 3. Incubating Module Status (`@lin-kon/companion-chat`)

Completed baseline prerequisites:

- Zero host-app imports under `js/ui/chat/core/`
- Dedicated `styles/chat.css`, `styles/chat-thread.css`, and `styles/chat-composer.css` synced with `js/ui/load-styles.js` and `tools/check-css.mjs`
- Plug-and-play `createActionBridge`, `createChatMemory`, and `chat-locale.js` packs

Open extraction work (downloadable central/locale intelligence pack loader, standalone `package.json`, `CHANGELOG.md`, and GitHub Packages publish workflow) is tracked in [`docs/roadmap/catalog/packages.yml`](../roadmap/catalog/packages.yml) under `INCUBATING-CHAT` (`PKG-CHAT-002`).
