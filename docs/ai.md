---
id: ai-integration
title: AI Integration
purpose: Define AI product constraints and map the target intelligence architecture to current provider implementation.
type: explanation
status: active
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: [ai-integration]
source_of_truth: true
---

# AI integration

## Product direction

AI is an optional plugin that adds capabilities to Life OS. Core app use must continue to work with AI disconnected, unavailable, or unconfigured. The default AI direction is a cloud model with primarily free-tier use for the foreseeable future. Advanced users should be able to configure their own API key or a local model through Settings. The current local model plan is Qwen 7B. Qwen 35B is not the current plan.

These are product decisions. See [ADR 0001](adr/0001-optional-ai-plugin.md). They supersede older documents that recommend Qwen 35B or describe local-only AI as the product plan.

## Target intelligence architecture

The intended structure separates three responsibilities:

1. **Core Engine:** owns Life OS data and rules, including habits, goals, tasks, journal, and analytics. Essential app behavior works without AI.
2. **Intelligence Layer:** builds request-specific context, retrieves relevant memories, calls permitted tools, and forms an AI response based on the user's Life OS data.
3. **AI Provider Layer:** routes model requests to the default Google cloud model, an advanced user's custom API, or a local model.

This is the target architecture. Current code has an app-facing provider adapter, provider switching, and coach context assembly, but the complete context, memory-retrieval, and authorized tool-execution layers are not established as implemented. The current provider modes also do not exactly match the target names; see the implementation notes below.

**Coach** names the cross-system coordination and guidance role; **mentor** names the selected character/persona voice and relationship. The Coach may work through deterministic rules or an optional AI provider. A mentor is not a model, provider, or separate owner of habits/goals. Provider changes or outages must not silently change the selected mentor or interrupt core domain workflows.

AI is not the product differentiator. The differentiator is accumulated personal context and actionable intelligence across a person's changing goals, routines, pauses, and life stages. The intelligence layer should use AI only when it adds value; the product's continuity should remain useful without a model.

## Data-informed assistance and actions

AI should help interpret relevant Life OS records, not respond as a generic chatbot detached from the user's situation. For example, when a user says they have neglected their studies, a future intelligence layer could compare planned and completed sessions, identify when the routine changed, consider recorded competing commitments, and suggest a realistic adjustment.

Any write action—such as changing a schedule—requires explicit user permission. The AI may propose an action, but the proposal itself does not authorize a write. After approval, the app should apply the action through the core's normal command path and clearly report the result. Core workflows must remain available if any AI layer or provider is unavailable.

## Role boundaries

Life OS is not an AI therapist, motivational guru, or generic chatbot. Its companion role is grounded in the user's own accumulated context: help interpret patterns, surface candid insights, and propose user-chosen actions. Coaching tone should follow the user's active intensity tier (`Supportive`, `Balanced`, or `Challenging`)—allowing direct accountability when enabled while avoiding clinical diagnosis, inflated claims of human emotion, or uncontrollable pressure; see [Behavioral engagement](behavioral-engagement.md).


## Current repository implementation

The repository includes an app adapter in `js/local-ai.js` and a vendored provider package with three modes: proxy, Google BYOK, and a local OpenAI-compatible server. Settings renders provider configuration and connection/test controls. Coach chat builds context in `js/coach.js` and submits messages through the active provider.

The checked-in implementation does not yet clearly complete the current direction:

- Provider client mode defaults to `proxy`, while its default proxy URL is empty unless supplied or saved.
- Settings describes a default Google Gemini cloud model, but provider code describes proxy mode as the default. The effective cloud model and endpoint therefore need confirmation in implementation.
- Local server configuration exists, but the code does not establish Qwen 7B as the default local model.
- Settings contains provider selection and configuration, but the advanced-user boundary is not clearly enforced in the UI.

Do not describe the default cloud service as ready for users until its endpoint/model configuration is verified in code and deployment settings. Do not describe Qwen 35B as current.

## Data and user control

When a cloud provider is selected, coach messages and the context supplied by the app may be sent to that provider. Before expanding AI features, document the exact data sent, provider retention implications, and the user's controls. Local provider use sends requests to the user's configured local server. Core features must not silently fall back to cloud AI when a local provider is unavailable.

## Implementation references

- Provider selection and Settings UI: `js/view-settings.js`
- App-facing provider adapter and AI operations: `js/local-ai.js`
- Provider client and settings persistence: `vendor/@lin-kon/ai-provider/client.js`
- Provider implementations: `vendor/@lin-kon/ai-provider/providers.js`
- Coach context assembly and chat UI: `js/coach.js`, `js/coach-chat.js`

Provider behavior is defined by those files and tests. Recheck them when updating this document.

## Mentor Persona Integration (Planned)

- Coach chat can apply a selected mentor persona (`Kael`, `Dr. Aris Vane`, `Lila`, or `Silas`) defined in [Narrative engine](narrative/engine.md) and scenario branches from [Mentor dialogue trees](narrative/mentor-dialogues.md).
- Persona prompts must still obey existing provider privacy notices and fall back cleanly when no AI endpoint is configured or reachable.
