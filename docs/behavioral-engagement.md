---
id: behavioral-engagement
title: Behavioral Engagement & Adaptive Conditioning
purpose: Define the adaptive behavioral psychology engine, relational bonding mechanics, and intensity guardrails used to drive user transformation in Life OS.
type: explanation
status: active
owner: product
audience: [developer, agent, maintainer]
authoritative_for: [behavioral-engagement]
source_of_truth: true
---

# Behavioral Engagement & Adaptive Conditioning

This document defines the behavioral psychology rationale, adaptive response model, and relational bonding mechanics used to drive sustained self-transformation in Life OS. For overall product constraints, see [Product](product.md) and [Product vision](product-vision.md); for the implemented five-system map, see [Features](features.md); for the optional AI boundary, see [ADR 0001](adr/0001-optional-ai-plugin.md). Items marked **Planned** record product intent and are not yet implemented in source code or tests.

## Core philosophy: an adaptive companion

Dry facts and static reminders fail because human motivation is emotional and people quickly habituate to repeated tricks. Life OS acts as an intelligent, observant companion standing beside the user—learning which psychological levers actually move them, flexing when life gets chaotic, and holding firm on the commitments that define their growth.

1. **Adaptive over rigid:** No single psychological trick works on everyone forever. Life OS observes local completion and dismissal patterns to calibrate which motivational levers (ego, loss tension, self-reflection, or direct challenge) it uses for each individual.
2. **Rigid spine, fluid orbit:** Users can lock strict rules onto 1–2 core anchor commitments while secondary habits flex into low-friction micro-reps during busy periods.
3. **Bonding over neutrality:** The system (`js/mentor.js`, `js/coach.js`, `js/vault.js`) remembers the user's stated purpose, mirrors their progress, and steps back into deliberate silence when they are in flow so every intervention carries weight.
4. **Transformative leverage, not commercial extraction:** Psychological levers are used exclusively to help the user master their own core skills—never to manufacture ad views, paywalls, or deceptive UI traps.
5. **Core offline invariant:** Per [Product](product.md) and [ADR 0001](adr/0001-optional-ai-plugin.md), all behavioral adaptation runs locally on-device without a backend, without external telemetry, and without requiring AI.

## Adaptive engine mechanics

### 1. Local lever scoring & anti-habituation (Planned)

* **Motivational lever calibration:** Track local conversion (whether a prompt leads to a check-in vs. dismissal) across four distinct psychological angles—**Ego/Status**, **Loss/Vitality Tension**, **Self-Echo/Meaning**, and **Direct Accountability**—and automatically weight the levers that work best for that user.
* **Escalating pattern interrupts:** Avoid repeating identical reminders across consecutive missed days; rotate from *visual cooling* (Day 1) to *low-friction 60-second fallback* (Day 2) to *self-echo/identity check* (Day 3).
* **Burnout vs. avoidance differentiation:** Distinguish global drop-offs across all habits (fatigue/disruption → shift toward `Supportive` recovery) from selective avoidance of a single high-priority habit (resistance → shift toward `Challenging` accountability).

### 2. Relational bonding & memory mirroring

* **Reflections and mentor customization (Implemented):** Private reflections (`js/vault.js`) and customizable mentor personas (`js/mentor.js`) deepen personal investment over time.
* **Self-echoes on hard days (Planned):** Capture the user's personal reason during habit creation and echo their own words back when consistency drops.
* **Year in review (Planned):** Synthesize a local narrative of struggles, breakthroughs, and turning points from historical logs.

### 3. Loss aversion & visual vitality

* **Grace days (Implemented):** Protects streaks from isolated misses while preserving lifetime totals.
* **Visual vitality & cooling (Planned):** Represent habit momentum as a living thermal/energy state (`Radiant` → `Warm` → `Cooling` → `Dormant`) via `data-vitality` states rather than a binary streak cliff. Consecutive completions intensify glow and contrast, while an unprotected miss visibly cools the card to create urgency without erasing history.
* **Earned streak shields & micro-reps (Planned):** Award protective streak shields through consistency and offer a 60-second minimum-viable check-in on chaotic days.

### 4. Variable ratio rewards & unpredictable insight

* **Unexpected `weekLetter` discoveries (Planned):** Extend `weekLetter` to occasionally reveal genuine, data-backed patterns from local logs (*"Your best weeks all started with Wake up on time"* or *"Your consistency peaks on Tuesdays"*).
* **Unannounced milestones & timing-varied bonuses (Planned):** Pair deterministic badges (`js/badges.js`) with hidden breakthroughs and sporadic streak-bonus insights delivered at varied intervals so rewards never feel mechanical.

### 5. Ego, identity framing, and commitment pacts

* **Identity-based titles & badges (Planned):** Award role-based badges (*"Reader"*, *"Early riser"*) and evolving profile titles (`js/view-profile.js`) after *N* check-ins.
* **Anchor pacts & candid accountability (Planned):** Allow users to designate rigid anchor habits or timed commitment pacts (*"21 days without compromise"*), paired with direct accountability prompts in `js/coach.js`.

### 6. Endowed progress, Zeigarnik tension, and friction reduction

* **Endowed onboarding progress (Planned):** Start new users at 10–20% (`js/view-guide-ob.js`) with a credited *"Day 1 done"* check-in.
* **Open-loop daily closure (Planned):** Pair the day ring (`js/view-today.js`) with a *"2 left today"* cue to nudge completion.
* **Cue-action habit triggers (Planned):** Add an optional *"After I ___, I will ___"* field to anchor new habits to existing daily routines.
* **1-tap deep-link & PWA shortcut entry (Planned):** Provide PWA manifest shortcuts (`manifest.json`) and direct URL routes opening straight to Today's focus or quick check-in so logging takes minimal taps.

### 7. Intensity calibration model (Planned)

Life OS calibrates tone and visual pressure across three tiers—selectable manually by the user or adjusted automatically by the adaptive engine:

| Tier | Tone, Visuals & Example Copy | When to Use |
|---|---|---|
| **Supportive** | Warm, low-friction recovery; cooling visuals suppressed.<br>*"Missed yesterday? Do a 60-second check-in to keep the thread alive."* | Onboarding week 1, global fatigue/burnout detection, or user-selected gentle mode. |
| **Balanced (Default)** | Energizing, momentum-focused; standard vitality states visible.<br>*"3 days in a row—your momentum is warm. 2 habits left today."* | Default baseline after initial onboarding consistency is established. |
| **Challenging** | Blunt, ego- and accountability-driven; full cooling visuals active.<br>*"You've lowered this target twice this month. Hold the line or reset your pact."* | Rigid Anchor habits, 21-day commitment pacts, or opt-in strict coaching (`js/coach.js`). |

### 8. Implementation matrix for developers (Planned)

| Behavioral Scenario | Primary Lever | Target Module / Surface |
|---|---|---|
| **New user setup** | Endowed progress + cue-action triggers | `js/view-guide-ob.js`, habit creation form |
| **Single missed day on active habit** | Visual cooling + 1-tap micro-rep | Habit cards (`data-vitality="cooling"`), `js/view-today.js` |
| **Repeated avoidance on an Anchor habit** | Candid accountability + self-echo | `js/coach.js`, `js/vault.js` |
| **Sudden drop across all habits** | Burnout shift → `Supportive` tier + grace days | Adaptive scorer, grace-day logic |
| **7+ days of steady consistency** | Variable `weekLetter` insight + earned shield | `weekLetter`, `js/badges.js`, `js/mentor.js` |

## Boundaries (what Life OS excludes)

| Excluded Pattern | Reason |
|---|---|
| **Permanent history erasure** | Wiping lifetime logs triggers total abandonment rather than stronger effort. |
| **Fabricated social stats** | No backend exists; Life OS never invents fake peer percentages (*"85% of users..."*) and benchmarks users only against their own history. |
| **Deceptive UI / fake controls** | Hidden settings, fake alerts, or broken opt-outs destroy trust in a local-first tool. |
| **Uncontrollable intensity** | Users can inspect, lock, or reset coaching intensity and adaptive weights at any time. |

## Open product decisions

* What minimum sample size (e.g., 14 days of local logs) should Life OS collect before shifting lever weights automatically?
* How many "Rigid Anchor" habits should a user be allowed to lock at once without risking burnout?

## Narrative Layer Guardrails (Planned)

- **Tone calibration:** Narrative copy from [Narrative engine](narrative/engine.md) and [Onboarding narrative script](narrative/onboarding-script.md) stays direct without shaming missed logs or slips.
- **Pattern triggers:** Dark-mode stories and scenarios in [Mentor dialogue trees](narrative/mentor-dialogues.md) trigger from observed behavior (missed logs, plateaus, 10+ consecutive days without rest, or relapse logs) rather than fixed calendar assumptions.
- **Opt-out control:** Users must be able to mute Narrative Mode or switch mentors at any time without friction.

- **Mentor-to-intensity alignment:**
  - **Supportive tier:** Defaults to `mentor:lila` (recovery and burnout protection) or `mentor:aris` (calm reframing), including during relapse or high-distress signals unless the user explicitly chooses otherwise.
  - **Balanced tier (Default):** Uses `mentor:aris` (data-grounded pattern analysis) or standard coach tone.
  - **Challenging tier:** Unlocks `mentor:kael` (direct accountability) and `mentor:silas` (pattern confrontation) for anchor habits or opt-in strict mode; `18+ Edge` lines remain disabled by default.
- **Clinical boundary:** Mentor personas and dialogue trees provide reflective habit coaching only, never clinical diagnosis, medical advice, or addiction treatment.
