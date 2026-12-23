---
id: adr-0007-living-companion-home-and-meaningful-progression
title: ADR 0007 — Living Companion Home and Meaningful Progression
purpose: Record the accepted direction for a psychologically meaningful home, garden, companions, learning, and multi-horizon reflection.
type: adr
status: active
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: [decision-living-companion-home, decision-meaningful-progression]
source_of_truth: true
decision_status: accepted
---

# ADR 0007: Living companion home and meaningful progression

- **Status:** Accepted product direction; core companion-home foundation implemented (garden season/pet state, Knowledge Bank edit/apply/delete confirmation, period-plan record linking, friend-specific recommendation styles)
- **Date:** 2026-12-22
- **Updated:** 2026-12-23
- **Decision owner:** Product owner
- **Builds on:** [ADR 0003](0003-life-os-expansion.md) and [ADR 0006](0006-cooperative-companion-and-mentor-bonding.md)

## Context

Life OS is intended to be a personal home as well as an execution tool. A user should be able to return for belonging, curiosity, conversation, reflection, or rest even when they complete no habit or task. Numeric XP alone cannot express that experience, so the product needs connected visual metaphors and companions grounded in the user's history.

## Decision

1. The Coach coordinates the system; mentors, friends, pets, the garden, and Memory Palace are expressive surfaces with clear domain ownership.
2. A personal garden begins as a seed and grows from evidence across habits, tasks, learning, recovery, and continuity. XP remains a numeric ledger; the garden expresses accumulated care.
3. Roots represent foundations: sustained habit continuation, foundational knowledge, recovery capacity, and returning to valued intentions. Roots grow slowly and are never determined by one perfect day or one large score.
4. Explore Home is a valid non-productive mode. Users may look around, talk, care for a pet, visit Memory Palace, browse ideas, decorate, or rest without being prompted by missed work first.
5. Pets and friends are optional. Pets use playful, species-specific language and forgiving care rituals. Friends have authored personalities, local chat history, and user-controlled selection. Neither may punish absence, threaten loss, or silently alter records.
6. Reflection and planning are supported at daily, weekly, monthly, and yearly horizons. Reflection may exist without planning; planning may exist without forced disclosure. Coach suggestions remain drafts until accepted.
7. Optional commerce may offer cosmetic pets, outfits, rooms, trees, lighting, and decorations. It must not sell productivity, emotional access, essential records, faster trust, or relief from punishment mechanics.

## Consequences

Feature specifications belong in [Features](../features.md) and behavioral rules belong in [Behavioral Engagement](../behavioral-engagement.md). Implementation work belongs in the roadmap catalog and the companion-home plan. Visual rules belong in the [UI/UX standard](../standards/ui-ux.md); CSS mechanics belong in the [CSS standard](../standards/css.md).

The product must explain visible changes through evidence, preserve progress across breaks, provide pause/reduced-motion/quiet-hour controls, and measure meaningful chosen interaction rather than raw opens or time in app.

## Revisit when

The product owner chooses final garden growth formulas, pet/friend roster rules, commerce details, or changes the boundary between ambient presence and proactive guidance.
