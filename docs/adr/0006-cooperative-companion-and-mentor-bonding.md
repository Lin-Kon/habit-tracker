---
id: adr-0006-cooperative-companion-and-mentor-bonding
title: ADR 0006 — Cooperative Default Companion and Mentor Bonding
purpose: Record the accepted product direction for a cooperative default mentor, bond-based progression, and mentor-shaped exploration.
type: adr
status: active
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: [decision-cooperative-companion, decision-mentor-bonding]
source_of_truth: true
decision_status: accepted
---

# ADR 0006: Cooperative default companion and mentor bonding

- **Status:** Accepted product direction; implementation work remains planned
- **Date:** 2026-12-22
- **Decision owner:** Product owner
- **Builds on:** [ADR 0002](0002-adaptive-behavioral-conditioning.md), [ADR 0003](0003-life-os-expansion.md), and [ADR 0005](0005-optional-cloud-accounts-and-social-feed.md)

## Context

Life OS already has mentor tone and relationship state, a customizable mentor name/avatar/colour, progression points, local user preferences, and four narrative mentor concepts. These are separate and incomplete parts: the current UI does not provide the four narrative characters as a selectable roster, relationship progression does not yet grow mentor visuals, and mentor-specific hobby/learning recommendations are not established as a complete experience.

The product direction is to make Life OS feel like a personal, living companion. Users should have a cooperative mentor from the start, then be able to grow bonds with mentors and experience more of each mentor's identity over time. This should create belonging and personal meaning while preserving independence and user control.

## Decision

1. **Cooperative character is the default.** The default is a distinct mentor character, not merely a cooperative tone applied to another mentor. The character's final name and complete persona are not yet decided.
2. **Mentors retain distinct identities.** The cooperative character and the narrative mentors have recognizable philosophies and communication styles. Coaching intensity is independent of mentor identity; the Coach may recommend a mentor whose style matches the user's intensity and support preferences, but the user decides whether to switch.
3. **Bond can grow with each mentor, and progression points unlock mentor access.** Meaningful user-chosen effort, conversations, and feedback may contribute to relationship progression. Users may switch among mentors they have unlocked. Exact point sources, thresholds, representation, and stages remain to be designed.
4. **Mentor expression may grow gradually.** A mentor may develop a more personal visual presence as bond grows, using the staged seed/growth metaphor. The user's chosen theme, surface, accent, and accessibility preferences remain in control. Detailed appearance rules belong to the [UI/UX standard](../standards/ui-ux.md).
5. **Recommendations combine mentor perspective and user context.** Mentors may suggest interests and activities such as hobbies, films, sports, techniques, and books. Suggestions must use relevant user-stated preferences and circumstances, explain their fit, and accept correction or dismissal.
6. **The companion supports without claiming a human role.** Life OS may offer a dependable, affirming presence that resonates with supportive sibling or caregiver figures a person needed. It must not claim to be the user's actual family member or therapist, discourage human support, manufacture emotional dependence, or condition bond progress on intimate disclosures.
7. **Cooldown values are not decided.** A candidate trial is no cooldown for the first 48 hours, one hour between switches during days 3–7, unresolved timing on days 8–29, and a possible one-day cooldown from day 30. These are examples for discussion only, not accepted behavior, roadmap acceptance criteria, or implementation instructions.
8. **Coach coordinates; mentor personalizes.** Coach is the central guidance role that connects relevant context across Life OS and routes user-approved actions to domain systems. Mentor is the selected character, voice, and relationship carried by the Coach. A rule-based Coach remains useful without AI.

## Consequences

- Update the [Product](../product.md), [Product vision](../product-vision.md), [Features](../features.md), [Behavioral Engagement](../behavioral-engagement.md), [Narrative Engine](../narrative/engine.md), and [UI/UX standard](../standards/ui-ux.md) to reflect their respective ownership boundaries.
- Roadmap work must distinguish existing tone/closeness/avatar customization from planned mentor identity selection, bond-linked visual growth, switching/unlock progression, and mentor-shaped recommendations.
- The default mentor name, final persona, bond point model, progression thresholds, switching cooldown decision, and recommendation data sources remain open. Do not infer them from this ADR.
- A proposed but not accepted progression design reuses global XP for mentor unlock thresholds and keeps a separate non-spendable per-mentor bond stat for relationship/visual growth. Coach usefulness scoring remains a third, separate measure. Decide whether this separation is worthwhile before implementation.
- A user preference model is not a personality test: it may keep tentative, correctable support preferences from user statements, choices, and feedback, and must not assign fixed types or infer clinical traits.
- Mentor usefulness should be judged against user-valued outcomes and optional feedback, not raw app opens, session length, or streak count. Local evaluation must show uncertainty and avoid unsupported causal claims.
- No code or user data behavior changes are implied by this product decision.

## Revisit when

The product owner chooses the default character's name/persona, confirms or rejects switching cooldowns, or changes how bond progression and mentor recommendations work.
