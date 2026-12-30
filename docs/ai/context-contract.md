---
id: ai-context-contract
title: AI Context Contract
purpose: Document the exact context payload assembled for AI providers, its tiered token budgets, citation verification, and privacy exclusions.
type: reference
status: active
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: [ai-context-contract]
source_of_truth: true
---

# AI context contract

This document defines what Life OS sends through `js/infrastructure/local-ai.js` when a user enables an optional AI provider. Live Coach chat uses **`coachContextSnapshotV2()`** in `js/domain/intelligence/context-contract-v2.js` (while `coachContextSnapshot()` in `js/domain/coach.js` remains available as a compact legacy helper). For model-agnostic policy and provider configuration rules, see [AI integration](../ai.md).

## Tiered payload (`coachContextSnapshotV2()`)

`selectContextTier(prompt)` chooses a bounded tier automatically (`micro`, `standard`, or `deep`), and `coachContextSnapshotV2()` enforces hard character budgets on line boundaries:

| Tier | Char / Approx Token Budget | Included Lines |
|---|---|---|
| `micro` | `720` chars (~`180` tokens) | Scope/Vault header, date, EMA regime, energy bucket, rest/rough flag, latest mood/energy from `state.moodLogs[]` (if shared), today habit completion ratio, Living Garden snapshot (stage, season, root depth, vigor, harmony). |
| `standard` *(default)* | `1800` chars (~`450` tokens) | `micro` + up to 3 active goals, Brain ↔ Limbs balance summary, up to 6 active habits (`done`/`open`), and up to 4 connected items from `queryEvidenceGraph()` tagged `[ev:...]`. |
| `deep` | `3800` chars (~`950` tokens) | `standard` + up to 12 habits, up to 8 graph evidence items, 7d/30d EMA stats & divergence z-score, selective-friction habits, and Wilson 95% CI feedback summary. |

Every external call uses `scope: "external_ai"` and respects `state.account.shareSlices` (`habits`, `goals`, `mood`, `reflections`). Tasks, promises, Knowledge Bank items, and Memory Palace pins are excluded from `external_ai` snapshots unless explicitly brought in by the approved local flow.

## Citation verification (`verifyCitations()`)

Each context line referencing a specific record carries an opaque allowlisted tag such as `[ev:hab-...]`, `[ev:goa-...]`, or `[ev:moo-YYYY-MM-DD]`. After a provider returns a reply, `verifyCitations(replyText, ctxV2.allowedCitations)` in `js/ui/chat/coach-provider.js`:

- keeps tags present in `allowedCitations`,
- strips any invented or unverified `[ev:...]` tag, and
- appends a brief notice noting how many unverified tags were removed.

## Excluded from context by default

The snapshot does **not** include:

- Private reflections or daily notes protected by the encrypted Vault (`js/infrastructure/vault.js`).
- Mood note text or raw historical completion logs beyond computed aggregates.
- Sync credentials, peer IDs (`settings.syncAccount`), cloud account tokens, or backup files.
- Raw tasks, promises, Memory Palace items, backdrop images, or audio clips under `scope: "external_ai"`.

## Reversible AI proposals (`js/domain/ai-proposals.js`)

AI text output never mutates `state` directly. Proposals queue in `js/application/ai-proposal-commands.js` (`ai/propose`) with:

- `riskTier` (`"low"` or `"medium"`),
- dry-run `diffPreview` (`before → after`),
- optional `counterfactualNote` from `simulateScenario()` (e.g. task load projection), and
- inverse `undoCommand` descriptors executed via `ai/undoProposal` or the confirmation toast's Undo button.

Allowed proposal commands: `tasks/create`, `habits/add`, `knowledge/create`, `garden/setSpecies`, `reflections/createPeriod`, `focus/set`, `mood/log`, and `plans/createPeriod`.

## Provider transport & limits

- Calls route through `aiClient.sendMessage(messages, systemPrompt, { temperature, maxTokens })` in `js/infrastructure/local-ai.js` (`vendor/@lin-kon/ai-provider/`).
- Helper `chatCompletion()` defaults to `temperature = 0.2` and `maxTokens = 120` (callers may override).
- Provider settings persist locally under the `ai_plugin_` storage prefix (`ai_show_model` separately controls showing the active model tag in chat).
- No default proxy URL is bundled (`DEFAULT_PROXY_URL = ""`). Local mode defaults to `http://127.0.0.1:8080`.
- When a provider is unreachable or unconfigured, requests fail cleanly without modifying `state` or falling back silently from local to cloud.
