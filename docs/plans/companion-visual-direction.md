---
id: companion-visual-direction-plan
title: Companion Visual Direction & Today Coach Hub (Planned)
purpose: Hold planned visual-direction specs for mentor-linked styling, the Cooperative Companion prototype, and the integrated Today Coach hub until implementation begins.
type: working
status: draft
owner: product
audience: [developer, agent, maintainer]
authoritative_for: []
source_of_truth: false
created: 2026-12-27
completion_condition: Promote approved patterns into docs/standards/ui-ux.md and docs/history/timeline.md, then remove this file once implemented or superseded.
---

# Companion visual direction & Today Coach hub (planned)

> **Trigger:** Revisit when implementing selectable mentor identities in Settings, the Cooperative Companion prototype, or the integrated Coach hub on Today. Active UX and accessibility contracts live in [Life OS Visual and UX Standard](../standards/ui-ux.md).

## Personality-to-visual map (planned)

The persona names, voice, philosophy, and dialogue examples belong to [Narrative Engine](../narrative/engine.md) and [Mentor Dialogue Trees](../narrative/mentor-dialogues.md). This map defines only the proposed visual translation; it does not declare that these narrative characters are selectable in the current app.

| Mentor | Visual expression | Boundary |
|---|---|---|
| **Kael** | Compact, decisive composition; firm alignment and minimal ornament. | Directness must not become aggression, red-alert styling, or pressure to ignore constraints. |
| **Dr. Aris Vane** | Ordered, measured composition; clear labels, evidence cues, and quiet analytical detail. | Do not present the character as a clinician or imply diagnosis or treatment. |
| **Lila** | Softer botanical cues, more breathing room, and calm recovery emphasis. | Rest and recovery are legitimate actions, not a consolation state. |
| **Silas** | Restrained shadowed detail and optional witty contrast; recognizable without turning the whole interface dark or theatrical. | Dark humor stays user-selected and must stop in sensitive or high-consequence moments unless the user explicitly opts in for those contexts. |

These are art-direction proposals, not token values or current presets. They should use the existing theme and surface underneath and express identity through bounded mentor components, avatar, copy, and small motifs. Do not map a mentor to HUD, Glass, Hardware, or an accent by default; that would conflate character choice with accessibility and appearance preferences.

## First end-to-end design prototype (planned)

Prototype the **Cooperative Companion** (working title, final name undecided) through four connected moments before designing a full theme system:

1. **First Today visit:** the mentor introduces a small shared goal or asks what the user wants to explore, with a clear way to skip. It earns interest through relevance, not a streak demand or cliffhanger.
2. **Coach:** the same identity appears beside an optional, contextual prompt. The mentor collaborates on a next step and may suggest an interest or technique only when user context supports the connection.
3. **Empty state:** with no reflection or activity to show, the mentor offers one useful starting choice and permission to leave it empty.
4. **Recovery state:** after a missed habit, the mentor is present without disappointment, offers a smaller next step or rest choice, and leaves the record intact. It does not invoke streak loss as the relationship's measure.

Show a seed-like initial identity and a few proposed later bond stages as a storyboard. Each stage should reveal more recognizable personality through a bounded avatar, companion card, or small motif; do not make the whole app's global background or semantic tokens change as a reward. Review the prototype in the current light/dark/HUD, surface, and contrast settings. The mentor marker must remain distinguishable without colour, keep the primary task visually dominant, and disappear cleanly when mentor expression is muted. This is a design acceptance case, not a claim that those screen treatments exist today.

## Today as the Coach hub (planned)

Today should tie the Life OS systems together without turning into a chat transcript or an endless habit list. A useful hierarchy is:

1. **Current moment:** local time/day and user-reported mood, energy, or situation when provided. Label user report and inferred interpretation differently; let the user correct or dismiss an interpretation.
2. **Coach read:** a short, grounded summary of what matters now and why, using no more than the context relevant to the next decision. Show uncertainty where the evidence is weak.
3. **Next useful action:** one primary feasible suggestion based on due time, commitments, goal relevance, capacity, and stated context. Offer alternatives such as defer, scale down, rest, or revise the plan when appropriate.
4. **Life dashboard:** compact progress and state for today's habits, schedule, tasks when implemented, goals, promises, timers, and learning/review items that are actually relevant today. Each item links to its owning screen.
5. **Companion:** selected mentor identity, a small amount of personality, and optional guidance. If the Coach recommends another mentor based on intensity/preferences, make it an explicit suggestion; never switch the user's selected mentor silently.

Example: when the user reports being in bed at 11 pm and says it is cold outside, the first action cannot be a missed morning run. A relevant choice might be rest, a short indoor option, or a plan for tomorrow. Do not claim a complete task list, weather feed, or emotion-analysis feature unless those sources exist and are enabled. Mood/energy check-ins and some day-context controls exist in the current app; the integrated Coach hub is a planned experience.

The Coach's usefulness should appear as clarity and suitable actions, not as pressure to open more cards. A user should be able to accept, dismiss, or correct suggestions without losing access to their underlying records.
