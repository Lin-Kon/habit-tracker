---
id: product-direction
title: Product Direction
purpose: Define the current product category, principles, AI constraints, and unresolved product choices.
type: specification
status: active
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: [product-direction]
source_of_truth: true
---

# Product direction

## Meaningful systems

Life OS treats its features as connected psychological and philosophical metaphors, not isolated mechanics. A task can represent agency, a habit can represent continuity, a Memory Palace can represent understanding, roots can represent foundations, and a home can represent belonging. These meanings must be visible in the experience and explainable through the user's records. Metaphor must remain grounded: the product may invite reflection and meaning, but it must not claim certainty about a user's psyche, diagnose them, or turn symbolic states into moral judgments.

Reflection and planning are recurring meaning-making rituals at daily, weekly, monthly, and yearly horizons. Shorter horizons help the user notice lived experience and make the next choice; longer horizons help them see identity, foundations, seasons, and direction. The app should support reflection without planning and planning without forced disclosure.

**Status:** Current product direction. This document records intent; source code and tests determine what is implemented today.

## Purpose

Life OS helps a person track habits and related personal routines in a browser based app. The product is designed to remain useful on its own, with personal data stored in the user's browser and optional device-to-device sharing features.

## Product principles

1. **The core works without AI.** Habit tracking and other core app behavior must not depend on an AI provider, API key, network service, or model being available.
2. **AI is an optional plugin.** AI may improve selected experiences when connected. It is an enhancement, not a prerequisite for using Life OS.
3. **Cloud is the default AI direction.** The default AI experience is intended to use a cloud model, primarily through free tiers for the foreseeable future.
4. **Advanced configuration lives in Settings.** Advanced users may provide their own API key or configure a local model there.
5. **Current local model plan: Qwen 7B.** Qwen 35B is not part of the current plan.

6. **Two audience orientations:** Serve people with a chosen direction who need help organizing and following through, and people still discovering their direction, skills, and potential. They share one core system and may move between these orientations.
7. **Focused scope:** Life OS may use life phases as context, but it should not attempt to become a separate tracker for every possible life phase.
8. **Adaptive behavioral conditioning runs locally:** Life OS adapts motivational framing, accountability intensity, and habit friction using on-device behavioral patterns without requiring AI, cloud telemetry, or external social proof. See [Behavioral engagement](behavioral-engagement.md).
9. **Progressive defaults, optional routine & effort-first:** New users start with sensible defaults and unlockable features so they can explore without friction or mandatory upfront data entry. Sharing a daily routine (work/school, sleep, available windows) is optional and improves schedule adaptation. Effort matters more than results—small logged efforts (e.g., 1–2 push-ups) are always valued.
10. **Evidence-gated promises:** Unlike flexible goals or granular habits, a **promise** is a hard-binding commitment with consequences, and can only be set within what the user's past effort data supports.
11. **Offline zero-server root with opt-in cloud accounts, public feed & free-will family/friend circles:** Life OS keeps the **local persona profile** (customizable identity and preferences for on-device guidance) separate from an **opt-in cloud account** in **Settings** (used strictly for encrypted backup/restore, multi-device sync, public habit feeds, and optional family/friend circles). Users may invite friends or family (such as a child or cousin) with customizable starter details for mutual check-ins and guidance suggestions, while preserving strict individual free will—no member can coerce, lock, or override another person's habits or profile. See [ADR 0005](adr/0005-optional-cloud-accounts-and-social-feed.md).
12. **A growing personal companion:** Coach is the central guidance role; mentors are individual voices and relationships. A distinct cooperative mentor character is the default identity. Users may build bonds with mentors, unlock and switch among them through progression, and receive mentor-shaped suggestions grounded in their own interests and circumstances. Bond progression, visual growth, and recommendation details are owned by [Behavioral Engagement](behavioral-engagement.md) and [Narrative Engine](narrative/engine.md), and accepted direction is recorded in [ADR 0006](adr/0006-cooperative-companion-and-mentor-bonding.md). Unconfirmed cooldown examples are not product rules.
13. **Evidence-first, locale-aware, living companion UX:** Feature guidance and recommendations link to verified peer-reviewed research (with temporary-pause-only controls, never permanently disabled), prefer verified locale-specific data with transparent global fallback, never fabricate cohort percentiles, and favor beginner-friendly, modern touch-first interactions (with full button/keyboard parity). Accepted direction is recorded in [ADR 0009](adr/0009-evidence-first-living-companion.md) and [Scientific Research Basis](research-basis.md).

## Product scope and implementation status

The repository contains habit, goal, timer, reflection, reports, and device sync code, along with AI-assisted coaching and habit creation code. This is an implementation inventory, not a promise that every capability is complete or available in every environment. Confirm behavior in the app and tests before making release claims.

The AI provider implementation does not yet fully express the direction above. In particular, the effective default cloud provider/model and its endpoint need to be made explicit, and the Settings experience needs to reflect the intended advanced-user configuration boundary. Track implementation work as GitHub issues once the owner and acceptance criteria are agreed.

## Open product decisions

- Which cloud provider/model and service endpoint will implement the default free-tier experience?
- What AI context is sent off-device, and what disclosure and user controls should accompany that?
- How should Settings distinguish standard AI use from advanced provider configuration?
- Which AI features, if any, should have a local Qwen 7B mode at launch?

These questions do not change the accepted invariant that the core app works without AI.
