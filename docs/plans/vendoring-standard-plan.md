---
id: vendoring-standard-plan
title: Formal Vendoring & Package Maturity Standard Plan
purpose: Define the contract, quality gates, and migration checklist for promoting incubating Life OS modules into standalone @lin-kon/* GitHub packages.
type: working
status: working
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: []
source_of_truth: false
created: 2026-12-25
completion_condition: Standard adopted across @lin-kon/ai-provider, @lin-kon/qr-data-share, and the first extracted @lin-kon/companion-chat release.
---

# Formal vendoring & package maturity standard plan

## Why this plan exists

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

## 3. Target Extraction Checklist (`@lin-kon/companion-chat`)

- [x] Zero host-app imports under `js/ui/chat/core/`
- [x] Dedicated `styles/chat.css` synced with `index.html` and `tools/check-css.mjs`
- [x] Plug-and-play `createActionBridge`, `createChatMemory`, and `chat-locale.js` packs
- [ ] Downloadable central & locale intelligence pack loader
- [ ] Standalone `package.json`, `CHANGELOG.md`, and GitHub Packages publish workflow
