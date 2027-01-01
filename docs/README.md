---
id: docs-entry
title: Life OS Documentation — Start Here
purpose: Route readers to the right Life OS documentation without duplicating its content.
type: reference
status: active
owner: engineering
audience: [user, developer, agent, maintainer]
authoritative_for: [docs-navigation]
source_of_truth: true
---

# Life OS documentation — Start here

This is the single entry point for maintained Life OS documentation. Each topic has one authoritative owner.

## Choose your path

| I am… | Start with | Then follow… |
|---|---|---|
| **Using Life OS** | [Getting started](guides/getting-started.md) | [Product](product.md) and [Features](features.md) |
| **Developing Life OS** | [Development](development.md) | [Architecture](architecture.md), [API and data](api.md), [Behavioral engagement](behavioral-engagement.md), then the relevant code and tests |
| **An AI coding agent** | [AGENTS.md](../AGENTS.md) | This index, then the task-specific owner docs listed in `AGENTS.md` |
| **Maintaining documentation** | [Documentation standards](standards/documentation.md) | Check the owner tables below; docs validation is wired into `npm run check` and `npm run docs:check` |

## Core docs

| Document | Owns |
|---|---|
| [Product](product.md) | Vision, category, five systems, principles, pillars, boundaries, and open choices |
| [Features](features.md) | Feature map, five systems, implementation boundaries, and target AI architecture |
| [Roadmap](roadmap/README.md) | Capability catalog, deliverables, status definitions, and progress reporting |
| [Behavioral engagement](behavioral-engagement.md) | Behavioral psychology rationale, adaptive response model, and intensity guardrails |
| [Scientific research basis](research-basis.md) | Peer-reviewed citations backing memory/learning features and temporary-pause UX policy |
| [Architecture](architecture.md) | Current code organization and enforced architectural boundaries |
| [API and data](api.md) | Interface map; code and tests define exact behavior |
| [AI integration](ai.md) | Single owner for model-agnostic AI direction, provider implementation, context, and permissions |
| [Project status mirror](status.md) | Living quick-glance mirror of current health, slices, navigation hotspots, and deferred scope |

## Standards, guides & AI

| Document | Owns |
|---|---|
| [Getting started guide](guides/getting-started.md) | User quick-start for offline-first setup, backups/sync, and optional AI settings |
| [Development](development.md) | Setup, scripts, checks, and contribution guidance |
| [AI agent guide (`AGENTS.md`)](../AGENTS.md) | Coding rules, authority order, and task-specific reading paths for agents |
| [AI context contract](ai/context-contract.md) | Exact `coachContextSnapshot()` payload, caps, and privacy exclusions |
| [Documentation standards](standards/documentation.md) | Governance policy, metadata, lifecycle, and checks |
| [CSS system standard](standards/css.md) | Authoritative CSS ownership, primitives, cascade, responsive, motion, and accessibility rules |
| [Structure, API readiness & navigation standard](standards/structure-and-navigation.md) | Domain separation, ownership, JSON-to-API readiness, content-pack seams, and anti-tunnel navigation rules |
| [Life OS Visual and UX Standard](standards/ui-ux.md) | Material depth, typography, spacing, emotional safety, and screen UX rules |
| [UI Implementation Guide](standards/ui-implementation.md) | Agent execution rules, distinct area compositions, decision rules, examples, anti-patterns, and acceptance criteria |
| [Ergonomics & thumb-zone standard](standards/ergonomics-and-thumb-zones.md) | Motor-control psychology, thumb-reach zones, swipe safety, and button placement across phone and laptop viewports |
| [Vendoring & package maturity standard](standards/vendoring.md) | Ongoing promotion gates, contract tests, and migration rules for `@lin-kon/*` packages |

## Life phases & narrative

| Document | Owns |
|---|---|
| [Life phases — Becoming](life-phases/becoming.md) | Reference draft for the Becoming life-phase lens and orientation |
| [Narrative engine](narrative/engine.md) | Mentor personas, character journey arcs, dark-mode story rules, and sensory concepts (draft) |
| [Habit-type vignettes](narrative/vignettes.md) | Short character stories mapped to each habit category (draft) |
| [Mentor dialogue trees](narrative/mentor-dialogues.md) | Coach chat response trees for missed logs, plateaus, burnout, and relapse (draft) |
| [Onboarding narrative script](narrative/onboarding-script.md) | Seven-day first-week narrative progression (draft) |
| [Companion content guidelines](narrative/companion-content-guidelines.md) | Schemas, voice rules, and asset specs for friend/pet dialogue packs and offline Coach replies |

## Plans (`docs/plans/`)

| Plan | Lifecycle | Focus |
|---|---|---|
| [Evidence-first & living UX](plans/evidence-living-ux-plan.md) | Working (one-time) | Remaining online cohort percentile adapter, broader companion reactions, and Day Log swipe polish |
| [Discover hub & cross-tab synergy](plans/discover-hub-plan.md) | Working (one-time) | Coach cleanup, 1-tap `Plan`/`Palace` promotion, Admin sample catalogs, resilient external API adapters, FDR taste self-analysis & Palace SVG bookshelves |
| [Next priorities (by effort)](plans/next-priorities-plan.md) | Working (one-time) | Post-burn-down queue categorized into Extra High Effort, High, Medium, and Low tiers (real-user study, HLC sync, SW budget, remaining splits) |
| [Simple mode (5 primary screens)](plans/simple-mode-plan.md) | Working (one-time) | Temporary, non-destructive beginner-friendly layer across Today, Plan, Discover, Memory Palace, and Coach alongside the existing full screens |
| [Independent universal timer & concurrent background timers](plans/independent-timer-plan.md) | Working (one-time) | Incubate a zero-dependency `@lin-kon/timer` core with injected Life OS host bridge, universal targets, concurrent `backgrounds[]`, standalone UI, and scoped CSS (`TIMER-012`–`TIMER-014`, `PKG-TIMER-001`–`PKG-TIMER-002`) |
| [Offline voice dictation with TinyASR](plans/offline-voice-tinyasr-plan.md) | Working (one-time) | Opt-in, on-device TinyASR WebAssembly layer (Bangla/English on-demand packs, single-threaded WASM, Cache API, optional `tinylid`) keeping built-in Web Speech API as default/fallback (`ACCESS-005`) |
| [Cross-platform wrapper strategy (Tauri v2)](plans/native-wrapper-tauri-plan.md) | Deferred (`draft`) | Zero-fork Tauri v2 desktop/mobile wrapper evaluation, capability-gated native bridge, and optional `libtinyasr.a` / GGUF ASR backend |
| [Companion visual direction & Coach hub](plans/companion-visual-direction.md) | Deferred (`draft`) | Planned personality-to-visual map, Cooperative Companion prototype storyboard, and integrated Today Coach hub |
| [First real-user validation study](plans/user-validation-study.md) | Deferred (`draft`) | 25-minute usability and Day-7 return study protocol (run once 5+ external testers are available) |
| [Step Away — solitude & quiet mode](plans/step-away-plan.md) | Deferred (`draft`) | Psychological/philosophical basis for offline noticing prompts, Step Away presence flow, and reversible Blank/Quiet or defamiliarized UI mode |
| [Conversation prep & thinking toolkit](plans/conversation-prep-plan.md) | Deferred (`draft`) | Structured topic prep (claims, counter-arguments, keywords, mind maps) plus beliefs, questions, allegories, advice, theories, and quotes inside Brain |
| [Hidden easter eggs & playful discovery](plans/easter-eggs-plan.md) | Deferred (`draft`) | Centralized registry and guardrails for non-intrusive hidden easter eggs (building on the shipped toast combo 5×/10× scoreboard) |

## History (`docs/history/`)

| Document | Owns |
|---|---|
| [Accepted decisions](history/decisions.md) | Consolidated record of accepted product & architecture decisions (formerly ADRs 0001–0009) |
| [Timeline](history/timeline.md) | Chronological digest of completed plans, refactors, and snapshots (formerly `docs/archive/`) |
| [Project snapshots](history/snapshots/2026-12-30-project-snapshot.md) | Full point-in-time engineering scorecards preserved for solo-dev progress tracking ([2026-12-26](history/snapshots/2026-12-26-project-snapshot.md), [2026-12-30](history/snapshots/2026-12-30-project-snapshot.md)) |
| [Running benchmark & goal posts](history/benchmarks.md) | Fixed parameters, milestone log table, and reusable scorecard template |

## Authority and maintenance

- **Product intent:** `product.md` and `history/decisions.md`.
- **Implementation:** source code, tests, `package.json`, and CI configuration.
- **Work to do:** GitHub issues (do not maintain a second informal backlog in Markdown).
- **History:** `history/timeline.md` records completed work; git history retains full deleted files.
