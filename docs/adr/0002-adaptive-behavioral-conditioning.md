---
id: adr-0002-adaptive-behavioral-conditioning
title: ADR 0002 — Local-First Adaptive Behavioral Conditioning
purpose: Record the accepted product decision to use local-first, user-tunable behavioral conditioning rather than static nudges or cloud-based engagement analytics.
type: adr
status: active
owner: product
audience: [developer, agent, maintainer]
authoritative_for: [decision-adaptive-behavioral-conditioning]
source_of_truth: true
decision_status: accepted
---

# ADR 0002: Local-first adaptive behavioral conditioning

- **Status:** Accepted product direction
- **Date:** 2026-12-14
- **Decision owner:** Product owner

## Context

Earlier documentation framed user engagement around passive, one-size-fits-all reminders and generic prohibitions against pressure. In practice, static nudges lose effectiveness through habituation, and different users respond to different motivational levers (ego and status, loss tension, self-reflection, or candid accountability). At the same time, Life OS is a local-first, offline-capable application without a central telemetry backend.

## Decision

1. Life OS uses high-leverage behavioral conditioning (visual vitality/cooling, variable insights, identity framing, self-echoes, and candid accountability) to drive user-chosen skill mastery.
2. Motivational adaptation runs locally on-device using completion and dismissal signals—without external telemetry, cloud behavioral profiling, or fabricated peer social proof.
3. Guidance intensity is calibrated across three user-controllable tiers (`Supportive`, `Balanced`, and `Challenging`) alongside rigid anchor commitments vs. fluid secondary habits.
4. Behavioral mechanics must never erase lifetime history, fabricate urgency, or trap users with deceptive UI controls.

See [Behavioral engagement](../behavioral-engagement.md) for the authoritative conditioning model and implementation matrix.

## Consequences

- Retention mechanics (`data-vitality` states, local lever scoring, 3-tier intensity, and `weekLetter` pattern discoveries) must be implemented deterministically in local app code without requiring AI or network access.
- Users must be able to inspect, lock, or reset their active intensity tier and adaptive preferences in Settings.
- All active product documents (`product.md`, `product-vision.md`, `features.md`, `ai.md`) and roadmap deliverables (`ENGAGE-001` through `ENGAGE-005`) align to this direction without duplicating `behavioral-engagement.md`.

## Revisit when

The product owner changes the offline-first constraint, introduces opt-in multi-user social features, or alters the 3-tier intensity model. Record a new decision rather than rewriting this history without explanation.
