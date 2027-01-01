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
- Mood/energy check-ins and day-context controls in the Life OS view, plus domain-level personal-liking records; full cross-domain emotion analysis and mentor-guided preference learning are not established as implemented.
- **Discover hub** (`js/ui/views/view-discover.js`) occupying the bottom bar slot between **Plan** and **Coach**, unifying library items, curated picks, saved Knowledge Bank ideas, self-discovery experiments, FDR-controlled multi-signal taste & pattern hypotheses (`js/domain/intelligence/taste-analysis.js`), and opt-in resilient external metadata adapters (`js/infrastructure/discover-api.js` with bounded LRU fresh/stale caching, rate limits, and circuit breakers). **Insights** (reports, overlap, reviews, badges) remains intact and accessible from the top hamburger menu.
- **Living Memory Tree & local intelligence core:** Anti-gaming botanical ecology (`js/domain/garden-ecology.js`, `js/ui/views/garden-tree-svg.js`) paired with dual-horizon regime estimation, Wilson 95% CIs, contextual lever bandit with burnout safety masking, Banglish-aware evidence-graph retrieval, offline counterfactual previews, and reversible AI proposals (`js/domain/intelligence/`, `js/ui/views/intelligence-inspector.js`).
- Mentor and coach-related UI, plus optional AI-assisted coaching and habit creation through provider adapters.

These are implementation areas, not a guarantee that every workflow is complete or equally mature. Source code and tests define exact behavior.

## Five connected systems

Organize current and future capabilities by the job they serve in the Life OS feedback loop. A capability may support more than one system, but each detailed specification should have one owning document.

### Direction — Who am I becoming?

Identity, values, principles, aspirations, life phases, and long-term goals. The current code includes profile and goal related foundations; the full direction system is not established as implemented.

### Execution — What am I doing?

Habits, routines, tasks, schedules, projects, and daily responsibilities. The current repository is strongest here, with habit tracking, scheduling, logging, goals, and timers.

Planned Life OS capabilities include:
- **Progressive defaults & optional routine baseline:** New users start with sensible defaults and unlockable (or purchasable) features so they can explore without friction. Sharing a daily routine (e.g., school/office hours, sleep windows) is optional and improves schedule adaptation based on mood, energy, and available time.
- **Life-centered Home dashboard:** Structure the home view around schedules, tasks, habits, promises, goals, life progress, and comparative statistics (e.g., *"top 9% in category"*, *"people like you choose to do that"*), rather than a single long habit list.
- **Notifications & Focus Mode:** A dedicated notification system with Focus Mode to silence distractions during focus windows.
- **Goals, habits, and evidence-gated promises:** Goals target outcomes (e.g., lose 5 kg in 2 months), habits are granular actions (e.g., read 30 mins), and **promises** are hard-binding commitments with firm, bounded consequences (e.g., new-habit cooldown or temporary timer freeze, balanced to stand firm without causing churn), gated by past demonstrated effort so users cannot over-promise beyond their history.
- **Effort-first & game-like celebration UX:** Recording small efforts (e.g., 1–2 push-ups) is explicitly encouraged—efforts matter more than results—paired with celebratory pop-ups, confetti/party-flush animations, dopamine micro-accomplishments, and progressive UI upgrades.
- **Retention mechanics:** Visual vitality/cooling states, earned streak shields, rigid anchor habits vs. fluid micro-reps, cue-action triggers (*"After I ___, I will ___"*), and 1-tap PWA shortcuts; see [Behavioral engagement](behavioral-engagement.md).

### Understanding — What is happening to me?

Journal entries, mood, reflections, behavioural patterns, mistakes, and achievements. Mood/energy check-ins and day context have implementation foundations; comprehensive emotion analysis, longitudinal interpretation, and Coach integration across the full life model remain future work.

Planned Life OS capabilities include using mood/energy and user-stated day context to help the Coach choose feasible support, sharing those check-ins with a selected mentor where the user opts in, and building a user-controlled personal home for likings and interests (sports, films, TV, hobbies, joys, and sorrows). Any inferred emotion remains a tentative question, never a diagnosis. Contextual effort comparisons must use relevant self-reported conditions and avoid unsupported clinical conclusions.

### Intelligence — What can I learn?

Statistics, progress analysis, recommendations, personal insights, and optional AI assistance. Existing reports and AI-assisted features provide foundations. AI must remain an optional plugin and the core must work without it.

Planned Life OS capabilities include **Spotify-Wrapped-style weekly, monthly, and yearly reviews** that synthesize wins and blind spots into **concrete plan revisions**, a fundamental **interactive Memory Palace** and spaced-repetition workspace for mastering key knowledge, and **situational techniques and tips/tricks** surfaced contextually or through witty mentor conversations when a user reports a struggle.

Reflection and planning should work at four user-chosen cadences: daily, weekly, monthly, and yearly. A reflection records what happened, what mattered, what was learned, and what should continue or change. A plan records intended direction, priorities, habits, tasks, learning, and recovery capacity for the same horizon. Each period may be skipped, shortened, or revisited; missing a period does not invalidate the user's history. Coach-generated summaries remain drafts until the user accepts a change.

### Adaptation — What should change?

Adjust goals, redesign routines, respond to setbacks, and evolve the system as life changes. This is a product direction; the full closed-loop adaptation system is not established as implemented.

The cycle connecting the systems is **Direction → Planning → Action → Evidence → Reflection → Adaptation → Direction**. The design goal is for evidence and reflection to inform changes to direction and execution over time.

Every major feature should have a human meaning as well as a technical purpose. Direction can express identity and values; execution can express agency; understanding can express self-compassion and honest observation; intelligence can express curiosity; adaptation can express resilience; continuity can express belonging to one's own history. Visual metaphors such as roots, rooms, companions, seasons, and growth should connect these meanings to recorded evidence. A metaphor succeeds when it helps the user understand and choose, not when it pressures them to perform.

Planned adaptive capabilities include local motivational lever scoring, 3-tier intensity calibration (`Supportive`, `Balanced`, `Challenging`), burnout vs. avoidance detection, self-echoes, data-backed `weekLetter` insights, **deepening mentor/friend relationships** (closeness, inner secrets, witty dark humor alongside strict/neutral/compassionate tones, adaptive honesty calibrated to user reactions, and unlockable companions earned via completed habits and kept promises), **personal space customization**, **pace-neutral life phase guidance** (pivotal vs. steady/mundane life), and **optional peer auto-discovery** to connect with similar people; see [Behavioral engagement](behavioral-engagement.md).

The Coach compares the user's **Brain** (Knowledge Bank and Memory Palace) with their **Limbs** (habits, tasks, and promises) so learning and execution reinforce each other; see [Holistic Brain ↔ Limbs Philosophy](behavioral-engagement.md#holistic-brain-limbs-philosophy).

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

### Coach as coordinator; mentor as persona

The **Coach** is the central intelligence and guidance role across Life OS. It selects relevant context, identifies a useful next step, routes supported work to the owning system, and explains what it used. A **mentor** is an individual character/persona through which the Coach communicates and builds a relationship. Mentor identity is not the action engine, a hidden personality classification, or a separate copy of the user's life data.

The intended closed loop is:

1. **Observe the moment:** use the local clock and relevant recorded schedules, habits, tasks (when supported), goals, promises, learning activity, preferences, and recent self-reports. Include situation details such as "it's 11 pm, I'm in bed, and it's cold" only when the user states them or an explicitly enabled data source provides them. Do not invent weather, location, energy, or intent.
2. **Build a bounded context:** select only information needed for this request. Treat user-reported mood/energy as self-report, inferred emotional state as uncertain, and old context as potentially stale. Ask a short clarification when an assumption could change the recommendation.
3. **Choose a useful response:** identify whether the user needs a next action, a schedule adjustment, a recovery option, a learning resource, reflection, or simply acknowledgement. Check time, capacity, stated environment, goals, commitments, and current mood before suggesting an action.
4. **Recommend a mentor match:** use the user's selected intensity and observed communication preferences to recommend a suitable unlocked mentor. Keep the user's current mentor unless the user chooses to switch. Intensity adjusts directness/visual pressure; persona supplies the voice, philosophy, and relationship.
5. **Offer and route an action:** make a concise, contextual suggestion. If the user accepts an action that changes a habit, task, schedule, promise, or goal, route it through that domain's normal command and explicit confirmation rules. A recommendation alone never mutates records.
6. **Learn from outcomes:** use corrections and optional helpfulness feedback to improve future guidance. Keep user-specific learning local by default, show what is remembered, and let the user correct or reset it.

The Coach should coordinate habits, schedules, goals, promises, tasks, Memory Palace learning, reviews, mood, and interests as their implementations become available. Do not imply that a general task system or full cross-domain context builder is already implemented; see the roadmap registry for current deliverables.

The user model is a **preference model, not a personality test**. Build tentative, correctable hypotheses from stated preferences, choices, useful/ignored suggestions, and occasional optional questions. Avoid assigning fixed types such as "nerd" or "extrovert" and using those labels to prescribe support. Explicit user correction overrides an inference.

### Tasks and coach-guided learning

Tasks are first-class execution records for finite actions. They differ from habits (repeated behavior), goals (desired outcomes), and promises (a separately defined commitment concept). The planned task flow must support creating, editing, completing, deferring/rescheduling, and cancelling a task; optional due date/time; and links to a goal or life area where relevant. Coach-proposed tasks require user confirmation before creation, and a task remains manageable from its owning task view as well as the Today summary. A general task system is not implemented in the current repository.

When users describe a problem or ask what to try, the Coach may recommend a technique, theory, or philosophical idea grounded in their stated context and preferences. If the user elects to keep it, the Knowledge Bank stores an editable, sourced learning note or lightweight web link (auto-detecting platform, domain, and optional title/publication date when available, organized into manual or opt-in auto lists). The Memory Palace turns selected items into bidirectionally linked spatial cues and active-recall reviews, while lightweight graph/topic visuals provide an overview-first "virtual brain" (see [Knowledge Brain integration plan](history/timeline.md)). Learning history records whether the user recalled or applied an idea; XP may acknowledge meaningful practice under a bounded, anti-farming rule. It must not reward passive exposure or link saving as demonstrated knowledge.

Today is the coordination surface for these systems: show the next feasible action, today's scheduled commitments and finite tasks, and only learning reviews relevant now. It summarizes domain records and links to their owners; it does not become the authoritative task database, Knowledge Bank, or a chat transcript.

**Voice-to-log dictation (optional progressive enhancement):** When the browser exposes the Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`), compact dictation buttons appear next to Knowledge Bank summary/notes inputs, Today reflection and period-plan notes (`js/ui/kit/voice-input.js`), and the Companion Chat composer (`data-cc-dictate`, standalone inside `js/ui/chat/core/chat-audio.js`). Dictation converts speech directly into editable text in the field and stays distinct from recorded audio voice messages (`MediaRecorder`). Unsupported browsers hide the button; offline or denied states show a calm fallback message so typing remains the primary path. *Planned:* an opt-in, on-device **TinyASR** WebAssembly layer (Bangla/English ~34 MiB on-demand packs cached outside the SW precache) with an explicit language toggle, keeping the built-in Web Speech API as the zero-download default/fallback (see [Offline voice dictation with TinyASR plan](plans/offline-voice-tinyasr-plan.md), `ACCESS-005`).

### Living garden and companion home (Planned)

The product may express accumulated care through a personal digital garden. A user begins with a seed and gradually grows a tree or living space as they complete meaningful actions across the system. The tree is a visual continuity metaphor, not a replacement for the numeric XP ledger and not a judgment of the user's worth.

Use plain, inspectable growth inputs:

- **Water:** completed habits and small daily actions.
- **Sunlight:** completed finite tasks and kept commitments.
- **Nutrients:** active recall, Memory Palace reviews, and applied Knowledge Bank ideas.
- **Pruning and seasons:** deliberate rescheduling, recovery, rest days, and plan revisions.
- **Roots:** durable history, goals, reflections, returned-to intentions, sustained habit continuity, and foundational knowledge.

The garden should grow from accumulated evidence over time, preserve growth during breaks, and show why a change occurred. Missed days may pause or cool a visual state, but must not kill the tree or remove history. Users can choose from a bounded set of visual species, vessels, rooms, and decorations; cosmetic choices must not alter core productivity or access. Exact growth formulas, cadence, and unlock thresholds require a separate product decision before implementation.

Roots are the garden's foundation signal. They should deepen through repeated continuation of important habits, completion of foundational learning reviews, revisiting basic Knowledge Bank items, returning after interruptions, and making realistic plan adjustments. A deep-rooted tree communicates that the user's base is becoming more durable; it must not be calculated from a single streak or a high score.

Pets and friends are optional inhabitants of this digital home. Pets can offer light care interactions such as feeding, watering, play, or rest, with user-selectable schedules and no irreversible loss when the user is absent. Friends are distinct companion characters with authored personalities, preferences, and suggestion styles. They can become available through user-controlled progression, but relationship progress must not require private disclosure, constant app openings, spending, or perfect streaks. The Coach remains the coordinator; mentors, friends, and pets are expressive companions and cannot silently change the user's records.

The home also needs a **presence loop** for visits where the user has no capacity for productivity. A visit may consist of looking around the garden, talking with a companion, exploring a Memory Palace room, reading a saved idea, decorating, or simply resting in the space. Ambient tree, room, pet, and friend changes should be gradual and explainable. They may mark time or care history, but they must not threaten loss, induce guilt, or make essential progress depend on daily attendance. The intended outcome is belonging and continuity: the user can come home first, then decide whether any action fits.

Optional monetization can support cosmetic expansion: pet species and outfits, friend appearance packs, tree species, room furniture, seasonal lighting, and decorative home objects. Purchases must not sell productivity, streak protection, emotional access, essential records, faster relationship trust, or relief from a punishment mechanic. Any paid item should have a usable free range, clear ownership, local fallback behavior where possible, and no pressure copy. This is a product constraint for future commerce work, not an implemented payment system.

The Today screen is the planned **Coach-led daily home**: a useful summary of the user's current situation and commitments, one or a few relevant actions, and direct access to the underlying habits, schedule, goals, promises, tasks, and learning spaces. Coach presence should tie those systems together without replacing their detailed screens or turning Today into a chat transcript.

The **AI Provider Layer** allows the intelligence layer to use the planned cloud default, an advanced user's custom API, or a local model. Provider choice must not change core data ownership or make core workflows depend on AI. The current provider code has proxy, Google BYOK, and local modes; its defaults and user experience still need alignment with the product direction described in [AI integration](ai.md).

The Coach is the coordinator within the Intelligence Layer. It can use deterministic rules without a model and may call an AI provider for selected tasks. The mentor is a user-selected persona presented by the Coach. This separation means a provider outage cannot erase a mentor relationship or disable habits, schedules, mood check-ins, goals, promises, or other core workflows.

## Data-informed, permissioned help

The companion should reason from relevant user data rather than give generic advice. For “I've been neglecting my studies,” the intended flow is to:

1. Review study history and compare planned with completed sessions, where those records exist.
2. Identify when a routine changed or began to break down.
3. Consider competing commitments the user has recorded.
4. Suggest a realistic adjustment and explain the evidence behind it.
5. Ask permission before changing a schedule or making another consequential edit.

Reading data should be limited to what is relevant to the request. A suggestion is not an action authorization. The user must approve changes before the system writes them, and the system should report what it changed. This example describes the target experience, not a verified current feature.

For a time-and-context check, if the user says it is 11 pm, they are in bed, and it is cold outside, the Coach should not recommend a missed morning run as though it were still actionable. It should acknowledge the present moment, offer a feasible option (such as rest, a brief indoor alternative, or revising tomorrow's plan), and ask which fits if context is insufficient. This is target behavior. The current app has local time/date and self-reported mood/context inputs, but this example is not proof of a complete context-aware coach.

## Vision-led feature areas

### Smart life tracking

Build on habits, routines, schedules, calendars, life phases, and configurable day boundaries. The system should adapt to real circumstances rather than forcing every user into a fixed productivity model.

### Persistent mentor identity

Start with a distinct cooperative mentor character who helps the user explore and follow through on their own direction. Let users build bonds with this mentor and other unlocked mentors through chosen progress. Mentor-specific suggestions can cover hobbies, films, sports, techniques, and books, grounded in the user's stated preferences and circumstances. Identity selection, bond mechanics, and maturity remain planned; see [Behavioral engagement](behavioral-engagement.md) and [Narrative engine](narrative/engine.md).

### Adaptive relationship

Over time, a mentor's familiarity and visual presence may grow with the relationship, while the mentor keeps a recognizable identity. Any retained understanding must be visible, correctable, exportable, and removable by the user. The companion may offer a dependable, affirming presence but must not claim to be family, replace human support, or make bonding depend on intimate disclosure. Provisional switching cooldown examples are owned and tracked as open decisions in [Behavioral engagement](behavioral-engagement.md).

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

- New users start with the distinct Cooperative Companion. The Coach may recommend an unlocked mentor using the user's chosen intensity and observed support preferences, but the user chooses whether to switch. The narrative roster and recommendation rules belong to [Behavioral engagement](behavioral-engagement.md) and [Narrative engine](narrative/engine.md).
- Persona prompts must still obey existing provider privacy notices and fall back cleanly when no AI endpoint is configured or reachable.
