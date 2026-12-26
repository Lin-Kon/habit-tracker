---
id: project-history-timeline
title: Project History & Milestone Timeline
purpose: Preserve a concise chronological record of completed plans, refactors, and project snapshots without cluttering docs/ with dead plan files.
type: reference
status: active
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: [project-history]
source_of_truth: true
---

# Project history & milestone timeline

Reverse-chronological digest of completed plans and point-in-time reviews formerly stored in `docs/archive/`. Full original files remain recoverable from git history.

## 2026-12-26 — Hardening, Memory Palace overhaul, media/packs & docs reset

- **Project snapshot ([`2026-12-26-project-snapshot.md`](snapshots/2026-12-26-project-snapshot.md)):** Senior engineering blank-canvas audit scored Life OS **7.4 / 10** across code, architecture, docs, psychology, UX, and future readiness, flagging defects that drove the same-day hardening sprint.
- **Security, durability & media (`892f2ef`, `2a2a478`):** Upgraded Vault to **Format v3** (mood notes, period reflections, friend messages, knowledge notes, sealed media refs, `rehydratePlain()`). Added Web Locks cross-tab manifest rev guard and Vault-aware slice reconciliation, strict sync v2 sanitizers + zip-bomb cap + QR checksum guard, content-addressed `media-store` (DB v2 ref-counting), OPFS/WebP/Opus `media-pipeline.js`, `LOSM1` `media-archive.js`, SHA-256 lazy `pack-loader.js`, and **schema v8** (`settings.account` → `settings.syncAccount`).
- **Memory Palace & living UX (`bf7b2d6`, `7748ab6`, `2d45c23`, `be1941d`, `c41ac57`):** Split `palace-scene.js` and `view-memory-palace.js` into focused modules (`palace-scene-art`, `palace-scene-interactions`, `palace-recall`, `palace-zones`, `palace-state`), shipped Bangladesh locale room templates, share packs, `media-store`-backed photo backdrops, effort-first garden nourishment from recall, `science-notes.js` + BD PMC studies, `benchmarks.js` (`MIN_COHORT_SIZE = 30`) + Reports Personal pace, and universal `swipe.js`.
- **Platform ergonomics (`e6963de`, `c1cf209`, `dd81e0c`):** Added `tsconfig.domain.json` domain typecheck, `crypto-util.js`, `Ctrl+K` command palette, Web Share Target, optional Web Speech API voice-to-log dictation, unique name enforcement, and Settings/social/routine UI upgrades.
- **Docs consolidation reset:** Merged ADRs 0001–0009 into [Decisions](decisions.md), merged `product.md` + `product-vision.md` into [Product](../product.md), distilled all archived plans into this timeline, created `docs/guides/getting-started.md` and `docs/ai/context-contract.md`, merged `docs/ai/agent-guide.md` into root `AGENTS.md`, aligned AI framing to model-agnostic (`docs/ai.md`), removed hardcoded module counts from `architecture.md`, and expanded `tools/check-docs.mjs` with table, index-coverage, and stale-path checks.
- **Completed plans distilled into this timeline:**
  - **`pitfall-remediation-plan.md` (Phases 1–4 complete, 53/55):** Backup KDF `envelope.iter` compatibility, chunked Vault base64 + decrypt-error tracking, `worker/proxy.js` hardening, Web Locks cross-tab store conflict guard, safe CSS minifier, sync decompression cap & QR checksum guard, Vault Format v3, peer sync v2 sanitizers, `crypto-util.js`, Today 3-zone disclosure, `Ctrl+K` palette, Web Share Target, voice-to-log, `tsconfig.domain.json` (0 errors), `styles/chat.css` 3-file split, and Memory Palace monolith split. (Remaining open item: execute `docs/plans/user-validation-study.md`.)
  - **`knowledge-brain-integration-plan.md` (Phases 1–3 complete):** Unified Knowledge Bank + Memory Palace data contract (`parseLinkMetadata`, `applications[]`, `autoListEnabled`, bidirectional `knowledgeId`/`palaceLink`), SVG Connected Brain graph (`knowledge-graph.js`, `MAX_GRAPH_NODES = 18`), live URL paste preview, smart-list pills, weighted `knowledge-retrieval.js`, and prop-pinned loci with `PROP_RENDERERS`.
  - **`living-companion-home-plan.md` (foundation complete):** Persistent seed-to-tree garden with evidence history, Explore Home non-productive mode, selectable pets/friends with deterministic offline chat (`coach-offline.js`), unified chat dialog (`styles/chat.css`), period reflections/plans with record linking, cosmetic-only inventory (`cosmetics.js`, `createCosmeticCheckoutIntent()`), and unit/E2E coverage.
  - **`multimedia-architecture-plan.md` (client architecture complete, E2E passing):** Built `js/application/media-commands.js` (`classifyStorageBucket`, `getMediaStorageReport`, `runMediaGc`, `scheduleIdleMediaGc`), Settings → **Storage & media** (`js/ui/views/settings-storage.js`) with `Palace`/`Voice`/`Garden`/`Other` quota meters, `chatAudio` GC protection, cached-pack deletion controls, and idle cleanup; converted `loadSampleData()` to dynamic import (`#domain/sample.js`); wired `.losm` `LOSM1` archive export/import into Settings → **Backup & restore**; added `js/infrastructure/media-sync.js` + `cloud-adapter.js` blob sync stubs; and seeded `packs/locales/en.json` + SHA-256-verified `packs/manifest.json` outside `sw.js` precache. (External follow-ups: wire a real cloud blob endpoint URL when deployed; add extra locale JSON packs such as `bn`/`bn-roman` as needed.)

## 2026-12-25 — Chat module improvements *(formerly `chat-module-improvements.md`)*

- **Goal:** Harden `js/ui/chat/core/` and `styles/chat.css` toward standalone `@lin-kon/companion-chat` readiness.
- **Outcome (14/14 complete):** Moved `.cchat-*` rules into `styles/chat.css` (later split into `chat`, `chat-thread`, `chat-composer`), moved in-dialog toasts/confirms inside `<dialog class="cchat-dlg">`, added live Microphone permission check, extracted `chat-icons.js`, `chat-view-home.js`, `chat-view-settings.js`, and `chat-view-thread.js` (shrinking `chat-shell.js` from 1,459 to ~495 lines), added `chat-audio-store.js` IndexedDB persistence, unit tests, and E2E coverage in `tests/e2e/ai-chat.spec.js`.

## 2026-12-24 — Modularization & persistence scaling *(formerly `phase3-modularization-plan.md`)*

- **Goal:** Break up monolithic hub/command files and retire app-name-prefixed filenames.
- **Outcome:** Split `view-lifeos.js` into 4 concrete-noun card modules (`home-cards`, `plan-cards`, `mentor-cards`, `social-cards`) and split `life-os-commands.js` into domain-scoped `*-commands.js` modules. Deferred per-slice IndexedDB persistence until multi-year logs warrant it.

## 2026-12-21 — CSS architecture optimization *(formerly `css-architecture-optimization-plan.md`)*

- **Goal:** Run a read-only CSS audit and modernize stylesheets with native CSS layers and semantic tokens.
- **Outcome:** Enforced `@layer` ordering, semantic-token-only color rules, `tools/check-css.mjs`, and `tools/check-css-audit.mjs` inside `npm run check`, plus `tools/build-css.mjs` bundling for production.

## 2026-12-20 — Optional cloud accounts & social feed *(formerly `optional-cloud-accounts-plan.md`)*

- **Goal:** Deliver opt-in cloud accounts, encrypted snapshot backups, public habit feed, and non-coercive guidance circles while keeping the zero-server offline root intact.
- **Outcome:** Implemented `ACCT-001`, `PLAT-005`, `SOC-001`–`003`, `AI-006`, `cloud-adapter.js`, `cloud-backup-crypto.js`, `account-rules.js`, and `account-commands.js` with unit and E2E coverage.

## 2026-12-17 — Life OS target architecture & migration *(formerly `life-os-architecture-plan.md`)*

- **Goal:** Evolve from a flat `js/` habit tracker to a 4-layer vertical-slice architecture with top-level state slices and a unified command dispatcher.
- **Outcome:** Completed migration to `js/domain/`, `js/application/`, `js/infrastructure/`, and `js/ui/` with zero `KNOWN` layer violations, `STATE_VERSION = 7` (now v8), `dispatcher.js`, pure domain engines, and `tools/check-layers.mjs`.
