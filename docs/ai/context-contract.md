---
id: ai-context-contract
title: AI Context Contract
purpose: Document the exact context payload assembled for AI providers, its caps, and what stays excluded.
type: reference
status: active
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: [ai-context-contract]
source_of_truth: true
---

# AI context contract

This document defines what `coachContextSnapshot()` in `js/domain/coach.js` currently sends through `js/infrastructure/local-ai.js` when a user enables an optional AI provider. For model-agnostic policy and provider configuration rules, see [AI integration](../ai.md).

## Current payload (`coachContextSnapshot()`)

`coachContextSnapshot()` builds a plain-text, compact summary from in-memory `state` (no DOM or network reads):

| Field / Line | Source | Limit / Cap |
|---|---|---|
| Coach name & tone | `state.settings.mentor.name` (default `"Big Bro"`), `state.profile.tone` (default `"warm"`) | Single line |
| User name | `state.profile.name` | Omitted if empty |
| Life stage | `state.profile.role` | Omitted if empty |
| Life phase | `state.settings.lifePhase` | Omitted if empty |
| Latest mood | Most recent `YYYY-MM-DD` score in `state.moods` (numeric score `/5`, no notes) | Single line; omitted if empty |
| Rough / rest day flag | `state.rough[today]` (`2` = rest day, truthy = rough day) | Omitted on normal days |
| Today summary | Count of due habits done vs. total due (`YYYY-MM-DD`) | Single line |
| Remaining today | Names of due habits not done and not skipped | Max **6** names |
| Open tasks | Count of open tasks (`isoDateOf(tk.dueAt) <= today` count) + due/overdue task titles | Max **5** titles |
| Active goals | Count of active goals + titles | Max **4** titles |
| Active promises | Count of active promises + titles | Max **4** titles |
| Habit & goal history | Active non-group habits: target/unit (or `yes/no`), today status (`done`, `skipped`, `partial(v)`, `pending`, `not-due`), 7-day & 30-day completion ratios, current streak, best streak | Max **15** habits |

## Excluded from context by default

The snapshot does **not** include:

- Private reflections or daily notes protected by the encrypted Vault (`js/infrastructure/vault.js`).
- Sync credentials, peer IDs (`settings.syncAccount`), cloud account tokens, or backup files.
- Full historical completion logs beyond the computed 7-day, 30-day, and streak aggregates.
- Memory Palace items, backdrop images, or raw audio clips.

## Provider transport & limits

- Calls route through `aiClient.sendMessage(messages, systemPrompt, { temperature, maxTokens })` in `js/infrastructure/local-ai.js` (`vendor/@lin-kon/ai-provider/`).
- Helper `chatCompletion()` defaults to `temperature = 0.2` and `maxTokens = 120` (callers may override).
- Provider settings persist locally under the `ai_plugin_` storage prefix (`ai_show_model` separately controls showing the active model tag in chat).
- No default proxy URL is bundled (`DEFAULT_PROXY_URL = ""`). Local mode defaults to `http://127.0.0.1:8080`.
- When a provider is unreachable or unconfigured, requests fail cleanly without modifying `state` or falling back silently from local to cloud.
