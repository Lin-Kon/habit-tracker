---
id: adr-0003-life-os-expansion
title: ADR 0003 — Life OS Expansion, Evidence-Gated Promises, and Vertical-Slice Architecture
purpose: Record the accepted product and architectural decisions expanding Life OS from a habit tracker into an adaptive personal life system.
type: adr
status: active
owner: product
audience: [developer, agent, maintainer]
authoritative_for: [decision-life-os-expansion]
source_of_truth: true
decision_status: accepted
---

# ADR 0003: Life OS expansion, evidence-gated promises, and vertical-slice architecture

- **Status:** Accepted product and architecture direction
- **Date:** 2026-12-17
- **Decision owner:** Product owner

## Context

Life OS evolved beyond a habit-centric tracker into a broader Personal Life Management System. Existing documentation left the "promise" concept exploratory (`PROMISE-001`), treated Home primarily as a habit list, lacked explicit support for daily life shocks, progressive feature unlocks, interactive learning/memory workspaces, Wrapped-style plan-revising reviews, and witty dark humor in mentor personas, and relied on a flat `js/` directory with a shared mutable `state` singleton (`js/state.js`) where `settings` held unrelated domain state.

## Decision

1. **Progressive defaults and optional routine baseline:** New users start with sensible defaults and unlock (or purchase) features over time so onboarding stays friction-free. Sharing a daily routine (work/school hours, sleep window) is optional and refines adaptive scheduling.
2. **Life-centered Home & adaptive planning:** Home centers on schedules, tasks, habits, promises, goals, life progress, and comparative/research-backed statistics (e.g., condition-weighted effort and category percentiles) rather than a long habit list. Plans dynamically adapt to mood, energy, available time, and life shocks (rushes, free days, breakups, grief), treating pivotal and steady/mundane life phases equally.
3. **Goals, granular habits, and evidence-gated promises:**
   - **Goals** target outcomes; **habits** are granular actions where **efforts matter more than results** (even 1–2 push-ups count).
   - **Promises** are hard-binding commitments with firm, bounded consequences (e.g., a 1-week cooldown on adding new habits or a 1-day timer freeze) that are strictly gated by past demonstrated effort so users cannot over-promise beyond their history, while protecting normal rough days from churn-inducing punishment.
4. **Mentor evolution, optional witty dark humor, and adaptive honesty:** Mentors/friends combine a strong philosophical foundation with unlockable companions, deepening closeness and inner secrets, optional user-selectable **witty dark humor** alongside strict/neutral/compassionate tones (never forced on users who dislike it), and adaptive honesty calibrated to user reactions.
5. **Interactive Memory Palace, Wrapped-style reviews, and Focus Mode:**
   - Provide an interactive **Memory Palace** and spaced-repetition workspace (`MEM-001`) plus situational techniques/tips (`INTEL-004`).
   - Deliver Spotify-Wrapped-style weekly, monthly, and yearly reviews (`REVIEW-001`) that drive concrete plan revisions.
   - Add a notification system with **Focus Mode** (`FOCUS-001`), **mood/energy & personal likings** (`UNDER-002`), **game-like celebratory UX** (`ENGAGE-012`), **base-building space customization** (`ENGAGE-010`), and **opt-in peer auto-discovery** (`ENGAGE-011`).
6. **Target vertical-slice architecture:** Refactor the flat `js/` directory into domain-grouped vertical slices (`shared/`, `domain/`, `application/`, `infrastructure/`, `ui/`) with a single `dispatch()` command pipeline, separated top-level state slices (removing domain data from `state.settings`), and view-model selectors eliminating `KNOWN_VIEW_CORE` in `tools/check-layers.mjs`.

## Consequences

- Revisits [ADR 0002](0002-adaptive-behavioral-conditioning.md) by allowing strictly **opt-in** peer auto-discovery while keeping core tracking and behavioral adaptation local-first.
- `product-vision.md`, `product.md`, `features.md`, `narrative/engine.md`, and `docs/roadmap/catalog/*.yml` are updated to reflect these capabilities and deliverables.
- Application code refactors should proceed incrementally along the 4-phase vertical-slice plan in [Life OS target architecture and migration plan](../archive/life-os-architecture-plan.md) (now implemented and superseded by [ADR 0004](0004-state-v7-and-dispatcher.md) and [Architecture](../architecture.md)) while keeping `tools/check-layers.mjs` and `tools/check-docs.mjs` green.

## Revisit when

The product owner changes the promise effort-gating model, removes opt-in peer discovery, or adopts a different front-end/state framework. Record a new ADR rather than rewriting this history.
