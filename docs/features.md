---
id: product-features
title: Product Systems and Features
purpose: Map Life OS feature areas to the five product systems and distinguish current foundations from future capabilities.
type: reference
status: active
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: [product-features]
source_of_truth: true
---

# Product systems and features

Implementation progress and bounded deliverables are tracked in the [roadmap registry](roadmap/README.md), not in this vision map.

This document maps the product vision to feature areas. It distinguishes the current foundation from future companion capabilities so planned behavior is not mistaken for shipped behavior.

## Current foundation

The audited repository currently contains implementation for:

- Habit creation, editing, scheduling, categories, groups, sub-habits, cycles, skips, and archived habits.
- Daily logging, notes, rough/rest day support, reports, calendars, goals, badges, and timers.
- Browser persistence with IndexedDB and a fallback storage path.
- Offline asset caching and static hosting.
- QR and LAN device sync, with encrypted sync options.
- Reflections and private notes protected by the vault module.
- Mentor and coach-related UI, plus optional AI-assisted coaching and habit creation through provider adapters.

These are implementation areas, not a guarantee that every workflow is complete or equally mature. Source code and tests define exact behavior.

## Five connected systems

Organize current and future capabilities by the job they serve in the Life OS feedback loop. A capability may support more than one system, but each detailed specification should have one owning document.

### Direction — Who am I becoming?

Identity, values, principles, aspirations, life phases, and long-term goals. The current code includes profile and goal related foundations; the full direction system is not established as implemented.

### Execution — What am I doing?

Habits, routines, tasks, schedules, projects, and daily responsibilities. The current repository is strongest here, with habit tracking, scheduling, logging, goals, and timers.

Planned retention mechanics include visual vitality/cooling states, earned streak shields, rigid anchor habits vs. fluid micro-reps, cue-action triggers (*"After I ___, I will ___"*), and 1-tap PWA shortcuts; see [Behavioral engagement](behavioral-engagement.md).

### Understanding — What is happening to me?

Journal entries, mood, reflections, behavioural patterns, mistakes, and achievements. The repository includes reflections, notes, and progress reporting foundations; comprehensive mood and life-pattern understanding remains future work.

### Intelligence — What can I learn?

Statistics, progress analysis, recommendations, personal insights, and optional AI assistance. Existing reports and AI-assisted features provide foundations. AI must remain an optional plugin and the core must work without it.

### Adaptation — What should change?

Adjust goals, redesign routines, respond to setbacks, and evolve the system as life changes. This is a product direction; the full closed-loop adaptation system is not established as implemented.

The cycle connecting the systems is **Direction → Planning → Action → Evidence → Reflection → Adaptation → Direction**. The design goal is for evidence and reflection to inform changes to direction and execution over time.

Planned adaptive capabilities include local motivational lever scoring, 3-tier intensity calibration (`Supportive`, `Balanced`, `Challenging`), burnout vs. avoidance detection, self-echoes, and data-backed `weekLetter` insights; see [Behavioral engagement](behavioral-engagement.md).

## Continuity as the differentiator

The product should maintain continuity across changing goals, routines, interruptions, and life stages. It should preserve a person's accumulated effort so that returning after a break does not treat them like a new user or reduce their history to a broken streak.

For a learning goal, for example, Life OS should connect the original goal, study routine, completed sessions, pause, return, and revised plan. It should help the user understand what changed and adapt the plan when the goal changes. This depends on durable, useful personal context and the ability to turn that context into actions the user approves.

**Accumulated personal context plus actionable intelligence is the differentiator. AI is an implementation tool, not the differentiator.** The system should deliver continuity through its data model, history, and workflows even when AI is unavailable.

## Two audience pathways

The product serves two starting orientations through the same core system:

### Direction-set pathway

For someone who already knows what they are working toward. Help them translate direction into goals, routines, habits, tasks, and milestones; track execution; and adapt the plan when life changes.

### Self-discovery pathway

For someone who is unsure about their direction, skills, or potential. Help them choose low-pressure experiments, record what they try, and reflect on patterns across their history. Insights should be phrased as possibilities supported by evidence, not definitive judgments about who the person is.

For example, a sleep tracker might record that a user often wakes late but reliably wakes early when traveling. With the user's permission and enough context, the system could ask whether anticipation, a clear reason to get up, or a different routine helps. It should not jump to a conclusion about motivation or prescribe a universal fix.

The same person may use both pathways or move between them. Life phases can provide context, but tracking every life phase is not itself a product goal.

## Core engine and intelligence architecture

The intended product architecture has three parts:

```text
Life OS
  ├── Core Engine
  │   ├── Habits
  │   ├── Goals
  │   ├── Tasks
  │   ├── Journal
  │   └── Analytics
  ├── Intelligence Layer
  │   ├── Context Builder
  │   ├── Memory Retrieval
  │   ├── Tool Execution
  │   └── AI Response
  └── AI Provider Layer
      ├── Google Cloud Model
      ├── Custom API
      └── Local Model
```

The **Core Engine** owns the user's records, rules, and essential workflows. It must work without AI. The repository has foundations for habits, goals, journal/reflections, and analytics; a general task system is part of the target model and is not established as implemented.

The **Intelligence Layer** reads relevant Life OS data, assembles context, retrieves relevant memories when available, and can propose or carry out supported actions. These capabilities must remain behind explicit interfaces so that the core does not depend on a model. The full context builder, durable memory retrieval, and general tool execution are future capabilities; current coach context assembly is narrower.

The **AI Provider Layer** allows the intelligence layer to use the planned cloud default, an advanced user's custom API, or a local model. Provider choice must not change core data ownership or make core workflows depend on AI. The current provider code has proxy, Google BYOK, and local modes; its defaults and user experience still need alignment with the product direction described in [AI integration](ai.md).

## Data-informed, permissioned help

The companion should reason from relevant user data rather than give generic advice. For “I've been neglecting my studies,” the intended flow is to:

1. Review study history and compare planned with completed sessions, where those records exist.
2. Identify when a routine changed or began to break down.
3. Consider competing commitments the user has recorded.
4. Suggest a realistic adjustment and explain the evidence behind it.
5. Ask permission before changing a schedule or making another consequential edit.

Reading data should be limited to what is relevant to the request. A suggestion is not an action authorization. The user must approve changes before the system writes them, and the system should report what it changed. This example describes the target experience, not a verified current feature.

## Vision-led feature areas

### Smart life tracking

Build on habits, routines, schedules, calendars, life phases, and configurable day boundaries. The system should adapt to real circumstances rather than forcing every user into a fixed productivity model.

### Persistent mentor identity

Allow users to choose or shape a mentor identity—such as a big brother, parent, friend, philosopher, psychologist, scientist, or gamer—with a clear personality, communication style, and philosophical foundation.

### Adaptive relationship

Over time, the companion may learn user preferences, circumstances, humor, goals, and prior conversations. Any retained understanding must be visible, correctable, exportable, and removable by the user.

### Psychological intelligence

Use self-reporting and carefully qualified observations to help users name emotions, notice patterns, and reflect. Avoid diagnosis, false certainty, shame, or claims of clinical authority.

### Self-discovery

Help users explore interests, hobbies, passions, strengths, values, and possibilities through questions, experiments, evidence from their own activity, and reflection.

### Intelligent life guidance

Use the user's circumstances and history to identify obstacles, question assumptions respectfully, suggest improvements, and help turn vague hopes into meaningful goals.

### Proactive companionship

Offer occasional, context-aware guidance when it is likely to help. Proactive behavior must be optional, explainable, rate-limited, and easy to pause.

## Companion progression

| Level | Experience | Product requirement |
|---|---|---|
| 1 | Reactive | Responds when asked and supports recorded actions. |
| 2 | Proactive | Suggests timely, optional next steps from current context. |
| 3 | Adaptive | Maintains a user-controlled model of preferences, circumstances, and relationship history. |

## Guardrails

- Core tracking must work without AI.
- AI remains an optional plugin and must fail gracefully.
- Guidance should support independence rather than dependence.
- Behavioral conditioning must serve user-chosen skill mastery with user-tunable intensity (`Supportive`, `Balanced`, `Challenging`), never deceptive UI traps, fabricated peer stats, or history erasure; see [Behavioral engagement](behavioral-engagement.md).
- Observations should be qualified, evidence-based where possible, and open to correction.
- Users control what is remembered, what is sent to a provider, and whether proactive guidance is enabled.
- The product is not an AI therapist, motivational guru, or generic chatbot. Keep guidance grounded in the user's recorded context and avoid claims of clinical authority.

## Exploratory concept: promises

A user-authored promise—such as “I want to get in shape”—may be a useful feature, but the concept is not yet defined. Before treating it as a separate object, distinguish it from:

- **Goal:** an outcome the user wants to reach, often with a measure or target.
- **Objective:** a milestone or result that contributes to a larger goal.
- **Habit or routine:** a repeated action that supports progress.
- **Promise (hypothesis):** a meaningful commitment the user makes to themselves, which may need a reason, timeframe, chosen actions, and a way to revisit or renew it.

The promise concept should add a distinct user benefit, such as capturing personal meaning or making a deliberate commitment, without creating shame when circumstances change. Its relationship to goals and objectives remains an open product decision; avoid implementing it as a duplicate goal type until user needs and lifecycle are defined.

## Status vocabulary

- **Implemented:** Evidenced in current source and relevant tests.
- **Foundation:** Related code exists, but the complete vision capability is not established.
- **Planned:** Accepted direction without a complete implementation.
- **Exploratory:** A possibility requiring product and technical decisions.

The vision-led areas above are primarily planned or exploratory beyond the current tracking foundation.

## Mentor Persona Integration (Planned)

- Coach chat can apply a selected mentor persona (`Kael`, `Dr. Aris Vane`, `Lila`, or `Silas`) defined in [Narrative engine](narrative/engine.md) and scenario branches from [Mentor dialogue trees](narrative/mentor-dialogues.md).
- Persona prompts must still obey existing provider privacy notices and fall back cleanly when no AI endpoint is configured or reachable.
