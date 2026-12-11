---
id: life-phase-becoming
title: Becoming
purpose: Define how the Becoming life phase is represented and supported in Life OS.
type: specification
status: active
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: [life-phase-becoming]
source_of_truth: true
---

# Life Phase: The Becoming (Identity / Self-Discovery)

Status: draft spec (2026-12-09). The phase where all ends and everything
begins — teenage, ~35, or any rupture point. The user asks: who am I, what
am I good at, how does my brain work, how do I operate at 110%.

This is NOT the mundane-life maintenance use case. Habit tracking optimizes
execution. The Becoming answers **what should be executed at all**.

## 1. What makes this phase different

| Stable life (maintenance) | The Becoming (transformation) |
|---|---|
| User knows who they are, optimizes form | User doesn't know who they are yet |
| Habit tracker = accountability | App = mirror + pattern-finder |
| Failure = missed streak | Failure = data about what's real |
| AI role: coach/encourager | AI role: Socratic mirror, not guru |
| Value: staying on track | Value: self-knowledge → life redesign |

## 2. The core loop

Questions → data collection → reflection → **self-model refinement** →
better questions.

The self-model is a first-class data entity. Everything else (habits, goals,
coach prompts, mood analysis) references it:

```
selfModel = {
  values: [{name, evidence[], confidence}],        // what they say matters
  revealedValues: [{name, evidence[]}],            // what their data shows matters
  strengths: [{name, evidence[], counterEvidence[]}],
  energyMap: {activity: {energizes, drains, neutral, byContext}},
  cognitiveStyle: {focusPattern, bestTimeOfDay, overloadSignals[]},
  identityNarrative: {currentStory, evolvingStory, contradictions[]}
}
```

## 3. Feature set

### 3.1 Energy audit
Track activity → mood/energy pairs (one-tap after activities). Over weeks,
the app surfaces the user's actual energy map vs. their assumed one.
"The thing you thought you should love drains you; the thing you 'waste'
time on energizes you." This is the single highest-value insight the app
can produce for this phase.

### 3.2 Strengths evidence ledger
AI pass over journal + habit + mood history: "Here are 14 logged instances
where you demonstrated X (teaching, pattern-spotting, crisis calm)."
Strengths must be **evidence-backed by the user's own data**, never generic
horoscope-style flattery. Counter-evidence is shown too — honesty is the
product.

### 3.3 Cognitive style mapping
From structured data: when do they focus, when do they overload, what
habits precede good/bad days. Output: a plain-language "how your brain
works" brief the user can edit and correct. User corrections are training
data for the self-model.

### 3.4 Values clarification
Guided exercises (forced choices, "what made you angry this week → what
value was violated"). Separates stated values from revealed values — the
gap between them is where the real work is.

### 3.5 Mirror conversations
The coach's system prompt for this phase is a **Socratic mirror**:
- Asks before advising
- Quotes the user's own past entries back at them
- Names patterns, including uncomfortable ones
- Never diagnoses, never plays therapist (see §5 guardrails)
- Assembles its context from the self-model (the context builder, not model
  size, does the work)

### 3.6 The rupture reframe
When the user enters via a rupture (breakup, job loss, quarter-life crisis),
the app treats crisis data as **richer data, not a problem to solve**.
"Everything ends so something can begin" is the phase's narrative frame.

## 4. What the AI needs (ties to ai-strategy.md)

- Context builder assembles: energy map summary, strengths ledger, values
  gaps, last-14-days mood trend, relevant journal excerpts (RAG).
- Model tier: local 7–8B/A3B class handles routine mirroring; this phase's
  deep conversations are the strongest candidate for the cloud escalation
  tier (see ai-strategy.md §2 — "life guidance needs the best model").
- All prompts for this phase live in versioned files (prompts/), not code.

## 5. Guardrails (non-negotiable)

- The app mirrors and informs; it does not treat. Crisis language →
  suggest human help, always. Log this in the safety policy file.
- No fake certainty in self-knowledge. Confidence scores shown to user.
- Contradictions are surfaced gently, as data, never as judgment.

## 6. Build order within this phase

1. Self-model data schema (IndexedDB) + energy audit capture
2. Mirror prompt v1 (Socratic system prompt, file-versioned)
3. Strengths evidence pass (local model, batch job over journal history)
4. Values clarification exercises
5. RAG over journal for "show me when I..." retrieval

## Decisions log

| Date | Decision | Rationale |
|---|---|---|
| 2026-12-09 | Becoming is the flagship phase, not a feature | Data advantage + underserved need |
| 2026-12-09 | Self-model as first-class entity | Everything references it; it's the moat |
| 2026-12-09 | Mirror-not-guru stance for coach in this phase | Trust + avoids therapy substitution |
| 2026-12-09 | Evidence-backed strengths only | No horoscope flattery; honesty is product |