---
id: product-direction
title: Product Direction & Vision
purpose: Define Life OS's product category, principles, vision, five connected systems, boundaries, and open product choices.
type: specification
status: active
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: [product-direction, product-vision]
source_of_truth: true
---

# Life OS — Product direction & vision

**Status:** Current product direction and long-term vision. Source code and tests determine what is implemented today.

## Product category & identity

**Life OS is a Personal Life Management System.**

> **You don't have to figure out life alone.**
> Start as a tracker. Grow into a companion. Become a catalyst for independence.

It starts as an offline-first browser habit tracker and evolves into a personalized companion coordinating direction, planning, action, evidence, reflection, and adaptation. While a habit tracker asks *"Did you exercise today?"* and a productivity app asks *"What do you need to accomplish?"*, Life OS asks: **"What kind of life are you building, where are you now, and what should happen next?"**

| Category | Primary purpose |
|---|---|
| Habit tracker | Track repeated behaviours |
| Productivity app | Manage tasks and time |
| Self-help app | Improve the individual |
| Journal | Understand thoughts and experiences |
| AI companion | Discuss problems and receive guidance |
| Personal knowledge system | Store and connect knowledge |
| **Life OS** | **Coordinate different dimensions of life** |

The **Coach** is the central coordinating role; a **mentor** is an individual persona/voice through which the Coach speaks. Rule-based coaching stays useful without AI; optional AI is one tool the Coach may use. See [Features](features.md) for the implementation boundary.

## Five connected systems

Life OS connects five systems in a repeating cycle (**Direction → Planning → Action → Evidence → Reflection → Adaptation → Direction**):

1. **Direction — Who am I becoming?** Identity, values, principles, long-term goals, life phases, and aspirations.
2. **Execution — What am I doing?** Habits, routines, tasks, schedules, projects, and daily responsibilities.
3. **Understanding — What is happening to me?** Journaling, mood, reflections, behavioural patterns, mistakes, and achievements.
4. **Intelligence — What can I learn?** Statistics, progress analysis, recommendations, personal insights, and optional AI assistance.
5. **Adaptation — What should change?** Adjust goals, redesign routines, respond to setbacks, and evolve the system as life changes.

**The differentiator is accumulated personal context plus actionable intelligence—not AI by itself.** Continuity matters more than streaks: returning after a two-week pause should preserve history, explain what shifted, and help adapt the plan without judgment.

## Product principles

1. **Core works without AI.** Habit tracking and core flows never depend on an AI provider, API key, or network.
2. **AI is an optional, model-agnostic plugin.** Life OS is not tied to any specific model vendor or size; advanced BYOK or local OpenAI-compatible server configuration lives in **Settings**. See [AI integration](ai.md) as the single owner for AI direction and provider status.
3. **Two audience orientations:** Serve both **direction-set** users (organizing and following through on a chosen track) and **self-discovery** users (exploring through small experiments and reflection) inside one shared system.
4. **Focused scope on life phases:** Use life phases as context only when helpful; do not build separate trackers for every phase. Pivotal and steady/mundane paces are equally valid.
5. **Adaptive behavioral conditioning runs locally:** Adapt framing, accountability intensity (`Supportive`, `Balanced`, `Challenging`), and friction on-device without AI or cloud telemetry. See [Behavioral engagement](behavioral-engagement.md).
6. **Progressive defaults, optional routine & effort-first:** Start simple with unlockable features. Sharing daily routines is optional. **Efforts matter more than results**—even 1–2 push-ups count.
7. **Evidence-gated promises:** Unlike flexible goals or granular habits, a **promise** is a hard-binding commitment with bounded consequences, gated by past demonstrated effort so users cannot over-promise beyond their history.
8. **Offline zero-server root with opt-in cloud accounts & free-will circles:** Keep the local persona (`state.profile`) separate from opt-in cloud accounts in Settings (encrypted backup, multi-device sync, public habit feeds, and non-coercive family/friend circles—no parental locks or remote overrides). See [Accepted decisions](history/decisions.md).
9. **Meaningful systems & living companion:** Tasks represent agency, habits represent continuity, Memory Palace represents understanding, roots represent foundations, and Home represents belonging. A cooperative mentor character is the default identity; users may bond with and unlock distinct mentors. Explore Home is valid even with zero completed tasks.
10. **Evidence-first, locale-aware UX:** Link guidance to verified peer-reviewed studies (temporary pause only, never permanently off), prefer verified locale data with transparent global fallback, never fabricate cohort percentiles, and favor modern touch-first interactions with button/keyboard parity. See [Scientific research basis](research-basis.md).

## Core pillars

- **Smart life tracking:** Customizable habits, routines, schedules, calendars, and day boundaries adapting to mood, energy, time, and life shocks.
- **Persistent mentors & adaptive relationships:** Distinct identities, philosophies, optional witty dark humor, and bond-based growth—without forcing intimate disclosures.
- **Psychological intelligence & self-discovery:** Mood/energy logs, personal likings, grounded observations, and mentor-shaped suggestions (hobbies, films, sports, books, techniques).
- **Proactive companionship, focus & stillness:** Context-aware nudges alongside Focus Mode to silence distractions, plus **Step Away / Blank Quiet Mode** (draft plan: [step-away-plan.md](plans/step-away-plan.md)) so the app can voluntarily step back and return attention to the real world and inner self—zero streaks, zero capture, zero forced lockouts.
- **Clear thinking & conversation prep (planned):** Local-first topic briefs, steelmanned counter-arguments, keywords, mind maps, beliefs (*"what would change my mind"*), questions, allegories, advice, theories, and attributed quotes inside the Brain systems (draft plan: [conversation-prep-plan.md](plans/conversation-prep-plan.md)).
- **Satisfaction psychology & garden progression:** Celebratory micro-wins, living garden/tree grown from accumulated care and recall, and condition-weighted effort stats.
- **Wrapped-style reviews & Memory Palace:** Narrative weekly/monthly/yearly reviews driving real plan revisions, plus an interactive Memory Palace with spaced repetition and share packs.
- **Optional peer discovery & community:** Opt-in discovery, public habit templates, and free-will family/friend circles.

## Companion boundaries & North Star

**North Star:** Help people become more disciplined, self-aware, emotionally mature, knowledgeable, capable, and independent.

Life OS is **not** an AI therapist, motivational guru, or generic chatbot. It may offer a dependable, affirming presence, but must never claim to be a real family member, replace human relationships or professional care, manufacture emotional need, diagnose a user, or punish breaks.

## Open product decisions

- Which cloud provider/model and service endpoint (if any) will serve as an optional hosted default?
- What final disclosure and granular user controls should accompany expanded cloud AI context?
- How should Settings further distinguish casual AI use from advanced provider configuration?
- What are the final default cooperative mentor name/persona, bond point thresholds, switching cooldown rules, and garden growth formulas?
- Should any AI feature target a specific local model preset at launch? (See [AI integration](ai.md).)
