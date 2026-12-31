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

AI is an optional, model-agnostic plugin that adds capabilities to Life OS. This document is the single authoritative owner for AI model direction and provider boundaries. Core app use must continue to work with AI disconnected, unavailable, or unconfigured. Life OS is not tied to any specific model vendor or size: free-tier cloud models (such as Google models during development) and small OpenAI-compatible local models (such as Qwen 7B, which is rarely used and only offered as an optional testing preset) are not the main or permanent model. Advanced users can configure their own API key or an OpenAI-compatible local server through Settings.

These are product decisions. See [ADR 0001](history/decisions.md) for the historical optional-AI plugin decision; this document governs current model-agnostic direction and supersedes older notes that tie the product to a single specific model.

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

The repository includes an app adapter in `js/infrastructure/local-ai.js` and a vendored provider package with three modes: proxy, BYOK, and a local OpenAI-compatible server. Settings (`js/ui/views/settings-ai.js`) renders model-agnostic provider configuration, optional testing presets, and connection/test controls. Coach chat builds context in `js/domain/coach.js` and submits messages through the active provider.

Current configuration alignment:

- Provider client mode defaults to `proxy`, with an editable Cloud Proxy URL field in Settings (no default proxy URL is bundled).
- Cloud and local model fields are optional and editable; free/development cloud models (e.g. `gemma-4-31b-it`, `gemini-2.5-flash`) and local 7B models (e.g. `qwen2.5-7b-instruct`) are offered only as optional `<datalist>` testing presets, not locked as the main model.
- Leaving the local model blank lets the configured OpenAI-compatible server choose its loaded model.
- Both BYOK and Local AI Server modes are clearly labeled as advanced configuration in Settings.

Do not describe the default cloud proxy service as ready for users until a deployed proxy URL is configured.

## Data and user control

When a cloud provider is selected, coach messages and the context supplied by the app may be sent to that provider. Before expanding AI features, document the exact data sent, provider retention implications, and the user's controls. Local provider use sends requests to the user's configured local server. Core features must not silently fall back to cloud AI when a local provider is unavailable.

## Implementation references

- Provider selection and Settings UI: `js/ui/views/settings-ai.js`, `js/ui/views/view-settings.js`
- App-facing provider adapter and AI operations: `js/infrastructure/local-ai.js`
- Provider client and settings persistence: `vendor/@lin-kon/ai-provider/client.js`
- Provider implementations: `vendor/@lin-kon/ai-provider/providers.js`
- Coach context assembly and chat UI: `js/domain/coach.js`, `js/ui/chat.js`
- Optional Cloudflare Worker proxy: `worker/proxy.js` (allowlists `gemma-4-31b-it`, `gemma-4-27b-it`, and `gemini-2.5-flash`; supports `PROXY_AUTH_TOKEN` Bearer auth with `REQUIRE_AUTH="true"` fail-closed mode, distributed rate limiting via `RATE_LIMITER` binding or `RATE_LIMIT_KV` with `REQUIRE_DISTRIBUTED_LIMIT="true"` fail-closed mode and `RATE_LIMIT_MAX`, plus optional Cloudflare Turnstile via `TURNSTILE_SECRET`)

Provider behavior is defined by those files and tests. Recheck them when updating this document.

## Mentor Persona Integration (Planned)

- Coach chat can apply a selected mentor persona (`Kael`, `Dr. Aris Vane`, `Lila`, or `Silas`) defined in [Narrative engine](narrative/engine.md) and scenario branches from [Mentor dialogue trees](narrative/mentor-dialogues.md).
- Persona prompts must still obey existing provider privacy notices and fall back cleanly when no AI endpoint is configured or reachable.
