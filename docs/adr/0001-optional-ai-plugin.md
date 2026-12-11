---
id: adr-0001-optional-ai-plugin
title: ADR 0001 — AI Is an Optional Plugin
purpose: Record the accepted product decision that AI is optional and the core app works without it.
type: adr
status: active
owner: product
audience: [developer, agent, maintainer]
authoritative_for: [decision-optional-ai-plugin]
source_of_truth: true
decision_status: accepted
---

# ADR 0001: AI is an optional plugin

- **Status:** Accepted product direction
- **Date:** 2026-12-11
- **Decision owner:** Product owner

## Context

Earlier documentation described conflicting AI plans: local-only inference, Qwen 35B as the local model, and cloud escalation for selected conversations. Those plans were not a consistent product direction and did not match the current constraint that the main app should remain useful without AI.

## Decision

1. The core application works without AI.
2. AI is an optional plugin that can improve selected functionality when connected.
3. The default AI experience is cloud based, with primarily free-tier use for the foreseeable future.
4. Advanced users can configure their own API key or a local model in Settings.
5. The current local model is Qwen 7B. Qwen 35B is not the current plan.

## Consequences

- Core habit tracking and essential app data flows must not require an AI provider, network access, or an API key.
- AI provider failure must not make the core app unusable.
- AI requests need an explicit provider boundary and user-visible configuration.
- The cloud endpoint/model and the advanced-user Settings experience need implementation verification; current code has provider defaults and UI text that do not fully agree.
- Cloud use may send user-provided messages and app context to a provider. Data handling and disclosure need to be clear before expanding those requests.

## Revisit when

The product owner changes the default AI strategy, free-tier assumption, advanced configuration boundary, or supported local model. Record a new decision rather than rewriting this history without explanation.
