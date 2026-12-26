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

This is the single entry point for maintained Life OS documentation. Choose the path that matches what you are trying to do; each path links to the same authoritative documents rather than maintaining audience-specific copies.

## Choose your path

| I am… | Start with | Then follow… |
|---|---|---|
| **Using Life OS** | [Product vision](product-vision.md) | [Features](features.md); user guides as they are written |
| **Developing Life OS** | [Development](development.md) | [Architecture](architecture.md), [API and data](api.md), [Behavioral engagement](behavioral-engagement.md), [Narrative engine](narrative/engine.md), then the relevant code and tests |
| **An AI coding agent** | [AI agent reading guide](ai/agent-guide.md) | This index, then the task-specific owner docs and source files listed in the guide |
| **Maintaining documentation** | [Documentation standards](standards/documentation.md) | Check the owner table below; docs validation must be wired into `npm run check` in the repository |

For a quick orientation: Life OS is a **Personal Life Management System**. Product vision explains why; Features maps the five systems; Architecture describes the implementation; AI integration describes the optional intelligence path.

## Document owners

| Document | Owns |
|---|---|
| [Product](product.md) | Current product definition and constraints |
| [Product vision](product-vision.md) | Long-term direction, user promise, pillars, and continuity thesis |
| [Behavioral engagement](behavioral-engagement.md) | Behavioral psychology rationale, adaptive response model, and intensity guardrails |
| [Scientific research basis](research-basis.md) | Peer-reviewed citations backing Life OS memory/learning features and temporary-pause UX policy |
| [Features](features.md) | Feature map, five systems, implementation boundaries, and target AI architecture |
| [Roadmap](roadmap/README.md) | Reusable capability catalog, deliverables, status definitions, acceptance criteria, and progress reporting |
| [Architecture](architecture.md) | Current code organization and enforced architectural boundaries |
| [Target architecture plan](plans/life-os-architecture-plan.md) | Draft vertical-slice target architecture, domain engines, and phased migration plan |
| [Knowledge Brain integration plan](plans/knowledge-brain-integration-plan.md) | Working plan unifying Knowledge Bank, Memory Palace, web link capture, manual/auto lists, SVG graph visuals, and Coach Focus Profile |
| [Optional cloud accounts plan](plans/optional-cloud-accounts-plan.md) | Draft implementation blueprint, state slice boundaries, and adapter ports for ADR 0005 |
| [Phase 3 modularization plan](plans/phase3-modularization-plan.md) | Working plan for splitting `view-lifeos.js`, `life-os-commands.js`, and scaling IndexedDB persistence |
| [Snapshot pitfall remediation plan](plans/pitfall-remediation-plan.md) | Working plan fixing security, durability, build-tooling, doc-drift, and UX pitfalls from the 2026-12-26 snapshot |
| [Multimedia & lazy packs plan](plans/multimedia-architecture-plan.md) | Working plan for content-addressed media storage (OPFS/IDB), Vault media encryption, lazy sample/locale/transcript packs, and offline AI weights |
| [Evidence-first & living UX plan](plans/evidence-living-ux-plan.md) | Working plan executing ADR 0009 across all features: verified research notes, locale-first statistics, opt-in cohort benchmarks, living companion reactions, and modern gesture UX |
| [CSS system standard](standards/css.md) | Authoritative CSS ownership, primitives, cascade, responsive, motion, and accessibility rules |
| [Life OS 2027 Visual & UX Design Standard](standards/ui-ux.md) — 2027 material depth, typography, spacing, emotional safety, and screen UX rules |
| [API and data](api.md) | Interface map; code and tests define exact behavior |
| [Development](development.md) | Setup, checks, and contribution guidance |
| [AI integration](ai.md) | AI direction, provider implementation, context, and permissions |
| [AI agent reading guide](ai/agent-guide.md) | Task-specific reading paths and authority order for coding agents |
| [Documentation standards](standards/documentation.md) | Governance policy, metadata, lifecycle, and checks |
| [ADR 0001](adr/0001-optional-ai-plugin.md) | Accepted optional-AI decision and rationale |
| [ADR 0002](adr/0002-adaptive-behavioral-conditioning.md) | Accepted local-first adaptive behavioral conditioning decision and rationale |
| [ADR 0003](adr/0003-life-os-expansion.md) | Accepted Life OS expansion, evidence-gated promises, and vertical-slice architecture decision |
| [ADR 0004](adr/0004-state-v7-and-dispatcher.md) | Accepted and implemented state v7 slices, unified dispatcher, and Life OS engine architecture |
| [ADR 0005](adr/0005-optional-cloud-accounts-and-social-feed.md) | Accepted offline-first zero-server root with opt-in cloud accounts and public habit feed decision |
| [ADR 0006](adr/0006-cooperative-companion-and-mentor-bonding.md) | Accepted cooperative default companion, mentor bonding, and mentor-shaped exploration direction |
| [ADR 0007](adr/0007-living-companion-home-and-meaningful-progression.md) | Accepted living home, garden, companions, meaningful progression, and fair commerce boundaries |
| [ADR 0008](adr/0008-modular-package-incubation.md) | Accepted modular package incubation lifecycle and vendoring direction for `@lin-kon/*` packages |
| [ADR 0009](adr/0009-evidence-first-living-companion.md) | Accepted evidence-first research backing, locale-aware statistics, temporary-pause research notes, living companion warmth, and modern interaction patterns |
| [Chat module improvements plan](plans/chat-module-improvements.md) | Working plan for decoupling and maturing the rich UI smart companion chatting system in-repo |
| [Vendoring standard plan](plans/vendoring-standard-plan.md) | Formal promotion gates, contract tests, and migration path for `@lin-kon/*` GitHub packages |
| [Archive](archive/README.md) | Rules for historical and non-authoritative records |
| [Narrative engine](narrative/engine.md) | Mentor personas, character journey arcs, dark-mode story rules, and sensory concepts (draft) |
| [Habit-type vignettes](narrative/vignettes.md) | Short character stories mapped to each habit category (draft) |
| [Mentor dialogue trees](narrative/mentor-dialogues.md) | Coach chat response trees for missed logs, plateaus, burnout, and relapse (draft) |
| [Onboarding narrative script](narrative/onboarding-script.md) | Seven-day first-week narrative progression (draft) |

The root [README](../README.md) is the short repository overview and links here. New detailed content belongs with the owner above; add a document only when the standards policy's justification rule is met.

## Authority and maintenance

- **Product intent:** `product.md` and accepted ADRs. A newer explicit product decision supersedes an older proposal.
- **Implementation:** source code, tests, `package.json`, and CI configuration. Prose references those files but does not override them.
- **Work to do:** GitHub issues. Do not maintain a second informal backlog in Markdown.
- **Historical reviews:** archived records only; they are not specifications or implementation evidence.

When code changes, update the relevant reference in the same change. Mark claims as planned, implemented, or unverified when those states differ. Remove claims that cannot be traced to a current decision or implementation. This index is the only navigation hub; role paths should point into it and its owner documents.
