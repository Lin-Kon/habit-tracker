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
3. **Bonding over neutrality:** The system (`js/ui/mentor.js`, `js/domain/coach.js`, `js/infrastructure/vault.js`) remembers the user's stated purpose, mirrors their progress, and steps back into deliberate silence when they are in flow so every intervention carries weight.
4. **Transformative leverage, not commercial extraction:** Psychological levers are used exclusively to help the user master their own core skills—never to manufacture ad views, paywalls, or deceptive UI traps.
5. **Core offline invariant:** Per [Product](product.md) and [ADR 0001](adr/0001-optional-ai-plugin.md), all behavioral adaptation runs locally on-device without a backend, without external telemetry, and without requiring AI.

## Adaptive engine mechanics

### Coach context and mentor matching (Planned)

The Coach coordinates support across Life OS. The mentor is the selected character/persona that gives this support its voice, philosophy, and growing relationship. Domain records stay owned by their existing systems; the Coach requests only context needed for the current moment and routes approved changes back through those systems.

The context model should distinguish **observed records**, **current user statements**, and **tentative inferences**:

| Context | Examples | Handling |
|---|---|---|
| Current situation | Local time/day, current schedule, user statement such as “I'm in bed and it's cold outside” | Prefer explicit current statements; do not assume weather, place, or physical state from the clock. Recheck stale context. |
| Self-report | Mood, energy, day shock, current need | Treat as user-described experience, not diagnosis. Ask whether an inference is right when it could materially change support. |
| Commitments | Habits, schedules, goals, promises, tasks when implemented | Check due time, status, remaining capacity, and user-defined priority before proposing action. Never suggest an expired task as immediately actionable. |
| Learning and interests | Memory Palace items, techniques, likings, chosen hobbies/books/sports | Suggest only when relevant; explain the fit and allow correction or dismissal. |
| Relationship and preference signals | Selected tone, directness feedback, mentor history, accepted/ignored suggestions | Use as revisable preference clues. Do not convert them into fixed personality labels. |

The Coach should return a small, useful choice: acknowledge, ask one clarifying question, suggest an action feasible now, suggest rescheduling, or offer recovery/rest. Example: at 11 pm, with the user in bed and reporting cold outdoor conditions, do not push a missed morning run; suggest a suitable current option or tomorrow's plan. This cross-domain behavior is **planned**. Mood/energy check-ins, local day context, and rule-based suggested techniques exist in parts; full cross-domain moment reasoning and emotion analysis do not.

### Intensity-to-mentor recommendations

Keep coaching intensity and mentor identity as separate controls. A new user starts with the distinct Cooperative Companion. Intensity can help the Coach **recommend** an unlocked mentor whose communication style may fit; it never silently changes the selected mentor. The user can accept, dismiss, or change that recommendation.

| User's selected intensity | Mentor match the Coach may recommend | Guidance emphasis |
|---|---|---|
| **Supportive** | Lila or Dr. Aris Vane | Recovery, steadiness, context, and a manageable next step. |
| **Balanced (default intensity)** | Cooperative Companion or Dr. Aris Vane | Collaborative planning, evidence-grounded reflection, and practical momentum. New users still begin with Cooperative Companion. |
| **Challenging** | Kael or Silas, only when unlocked and appropriate | Direct accountability or pattern confrontation, with user-selected strictness. Witty dark humor and 18+ material remain separately opt-in. |

This table is a recommendation rule, not an automatic mapping or proof that these identities are available in the current UI. Recovery or high-distress signals take precedence over a challenging match. Recommendation can be based on user preference and current need, not stereotypes or demographic guesses.

### Personal preference model and mentor effectiveness (Planned)

There is no personality test. The Coach may maintain a small local model of **what has helped this user in which situations**, based on stated preferences, direct corrections, optional “helpful/not helpful” reactions, and outcomes of user-chosen suggestions. Ask optional questions when evidence is thin or conflicting. Label conclusions as tentative and let the user inspect, correct, or reset them.

Assess mentor usefulness per user and context, rather than ranking characters by raw engagement:

- record an exposure only when the mentor was actually presented for a relevant request;
- use optional usefulness feedback, whether the user chose a suggested next step, whether it was started/completed where the app has that evidence, and whether the user later returned to a chosen goal or routine after an interruption;
- treat self-reported mood change as optional context, never as a required outcome or proof of treatment;
- compare like situations where possible and show sample size/uncertainty; do not claim a mentor caused an outcome from correlation alone;
- keep this analysis local by default and do not optimize for time in app, repeated opens, streak length, or dependency as success.

“Return” means resuming a user-valued action or direction after a pause, not merely reopening the app. A mentor can be judged useful when the user feels understood, has a clearer choice, or makes progress on a self-chosen aim—even if the user then leaves the app.

### Coach-guided learning and Knowledge Bank

When a user shares a situation or question, the Coach may offer a small number of relevant techniques, conceptual frameworks, or philosophical ideas. It should state what the idea is, give a practical example, explain why it might fit the stated situation, and distinguish an established technique from a tentative interpretation. Ask before saving personal context or creating a learning item. Do not present a framework as a diagnosis or claim that one school of thought is universally effective.

The Knowledge Bank is the user's collection of useful ideas, lightweight web links, and learning material—not a second journal, a long-form note editor, or an unreviewable AI memory. A saved item should retain its title, concise user-editable overview (`summary`), optional private notes, source or canonical URL with parsed platform/domain/publication date when available, tags, manual or opt-in automatic list assignments, date saved, optional explicit graph links, and optional links to a goal, task, interest, or situation. User-authored notes and Coach suggestions must be distinguishable. The Memory Palace places selected items into rooms/loci with bidirectional links (`knowledgeId` ↔ `palaceLink`) and schedules active recall; it is the spatial recall and review experience, while the Knowledge Bank is the capture, organization, and visual overview layer. See the [Knowledge Brain integration plan](plans/knowledge-brain-integration-plan.md) for the phased data contract, connected SVG graph, and revisable Coach Focus Profile.

Award learning XP only for deliberate learning actions with observable user input: completing an active-recall attempt, recording an application/reflection, or revisiting an item at a later review. Viewing, auto-saving, or repeatedly opening an item alone should not award XP. Do not remove XP for forgetting or skipping a review, and prevent repeated attempts on the same item in one session from farming rewards. Exact amounts, caps, and relationship between learning XP and mentor bond progression remain open decisions; do not imply a configured reward schedule until one is approved and implemented.

### Holistic Brain ↔ Limbs Philosophy

Life OS treats the user as one connected organism rather than separate productivity silos. A person is not just what they know (**Brain**) and not just what they tick off (**Limbs**)—they are the feedback loop between the two.

| System | Organic Metaphor | Psychological Job |
|---|---|---|
| **Goals, Values, Life Phase** | **Compass / Spine** | *Direction* — who you are becoming |
| **Knowledge Bank + Memory Palace** | **Brain** | *Cognition & Curiosity* — what you notice, connect, and retain |
| **Habits, Tasks, Promises** | **Limbs** | *Agency & Execution* — what you actually do in the physical world |
| **Mood, Energy, Reflections, Rough Days** | **Nervous System** | *Understanding* — honest self-observation of capacity and state |
| **Garden & Roots** | **Living History** | *Continuity* — visible, non-punishing proof of accumulated care |
| **Coach & Mentors** | **Conscience / Companion** | *Adaptation* — coordinating the whole system without taking away control |

#### Surrogate Accomplishment vs. Grinding
- **Thinking ahead (`thinking_heavy`):** Triggered only by *active* Brain engagement (`brain.activeCount > 0`, i.e. recalled or applied ideas) without corresponding execution signals—never by passive unread saves. The Coach responds by inviting one small experiment, not guilt.
- **Acting ahead (`acting_heavy`):** Executing habits, tasks, and promises without reflection produces momentum but risks burning out or losing lessons that work. The Coach suggests capturing one short takeaway.
- **Aligned (`aligned`):** Learning feeds action, and verified action (`applications[]`) feeds learning.
- **Resting (`resting`):** Light activity on both sides is treated as recovery or low-capacity presence, never failure.

#### Closed Feedback Cycle
**Direction (Goals) → Brain (Capture & Recall) → Limbs (Habits, Tasks, Promises) → Evidence (Completions & `applications[]`) → Nervous System (Mood, Energy, Reflections) → Adaptation (Coach Balance & Plan Revisions) → Continuity (Garden & Roots)**

Tracked locally by `js/domain/mind-action-alignment.js` and surfaced through `js/domain/moment-coach.js` and the Connected Brain view. All balance signals are tentative, inspectable, and never fixed personality labels.

### Living garden progression (Planned)

Keep the numeric progression ledger and the visual garden state separate. XP can measure unlockable progress; the garden represents accumulated care across several kinds of action. A garden update should name the evidence behind it, for example “new leaves from three completed tasks and one recall review,” so the visual never pretends to measure an unrecorded inner state.

Treat roots as a slow foundation measure. Repeatedly continuing a core habit, recalling foundational knowledge, returning to a valued direction after a break, and choosing a sustainable adjustment can deepen roots. A single perfect day, streak, purchase, or large XP award must not create deep roots. The UI should explain root changes with concrete evidence and let the user inspect the underlying records.

Growth must be additive and recoverable. A break can introduce a seasonal or resting appearance and a gentle re-entry prompt, but cannot destroy the tree, erase roots, or make a user feed a virtual creature under threat. Care actions should be available in small forms, including a brief check-in or a rescheduled plan. Cosmetic growth can unlock species, rooms, pots, weather, lighting, and decorations; it must not gate essential records or punish disability, illness, variable schedules, or low-energy days.

Pets and friend characters may use the same evidence-led progression. Pet care is a playful optional ritual with forgiving schedules and no neglect penalty. Friend personalities should be authored and visibly different in voice, interests, and interaction style; recommendations must remain grounded in the user's current context and user-controlled preferences. Do not optimize for compulsive return, dependency, or emotional distress.

### Presence loop: returning without performing (Planned)

Life OS should feel like a personal home, not a duty dashboard. A return can be valuable even when the user completes no habit, task, promise, or review. The home should offer low-pressure reasons to be present:

- **Ambient life:** a tree changes slowly with the season, leaves move, light shifts, and the room reflects accumulated history without requiring a claim or action.
- **Companion presence:** a pet or friend can greet the user, rest, share a short thought, or invite a conversation. The interaction must not become a demand to complete work.
- **Curiosity:** the user can explore a room, revisit a Memory Palace scene, browse saved ideas, decorate a space, or discover a small mentor vignette.
- **Gentle care:** watering, feeding, tidying, or arranging the home can be optional rituals with no streak, deadline, or loss consequence.
- **Re-entry:** after an absence, show a welcoming state and a choice of “look around,” “talk,” “rest,” or “continue where I left off.” Do not foreground missed work by default.

Visual change should communicate continuity rather than guilt. Falling leaves, a resting pet, or dimmer light may represent elapsed time, but must be reversible and paired with a neutral explanation. Never show suffering, decay, abandonment, or relationship withdrawal as punishment for absence. The system should preserve attachment through memory and welcome, not manufacture fear of loss.

Measure this feature by voluntary return quality: whether the user finds a meaningful interaction, feels oriented, or chooses a self-directed action. Do not optimize for raw opens, session length, notification response, or dependency. All ambient effects need pause, reduced-motion, quiet-hours, and notification controls.

### 1. Local lever scoring & anti-habituation (Planned)

* **Motivational lever calibration:** Track local conversion (whether a prompt leads to a check-in vs. dismissal) across four distinct psychological angles—**Ego/Status**, **Loss/Vitality Tension**, **Self-Echo/Meaning**, and **Direct Accountability**—and automatically weight the levers that work best for that user.
* **Escalating pattern interrupts:** Avoid repeating identical reminders across consecutive missed days; rotate from *visual cooling* (Day 1) to *low-friction 60-second fallback* (Day 2) to *self-echo/identity check* (Day 3).
* **Burnout vs. avoidance differentiation:** Distinguish global drop-offs across all habits (fatigue/disruption → shift toward `Supportive` recovery) from selective avoidance of a single high-priority habit (resistance → shift toward `Challenging` accountability).

### 2. Relational bonding & memory mirroring

* **Reflections and mentor customization (Implemented):** Private reflections (`js/infrastructure/vault.js`) and customizable mentor personas (`js/ui/mentor.js`) deepen personal investment over time.
* **Cooperative default mentor (Accepted direction; not implemented as a selectable identity):** New users begin with a distinct cooperative mentor character who works alongside the user on their chosen goals. Mentor identity is independent of coaching intensity/tone. Current source exposes a customizable mentor name/avatar/colour and a separate tone/relationship state; it does not expose the narrative mentor cast as selectable identities.
* **Bond progression across mentors (Planned):** Users can grow a relationship with each mentor through meaningful shared progress, optional conversation, and useful feedback. Progression points may unlock additional mentors or the ability to switch. Do not make private disclosure, streak perfection, or constant app use a requirement for earning bond progress. Switching must not erase the user's records or previously earned access.
* **Gradual mentor presence (Planned):** A mentor's visual identity can grow from a seed-like initial presence into a more distinctive companion expression as the bond deepens. The [UI/UX standard](standards/ui-ux.md) owns the visual expression; identity selection, bond progression, and state belong here. Growth should acknowledge meaningful history without presenting relationship as a score of the user's worth.
* **Mentor-shaped recommendations (Planned):** Mentors may suggest hobbies, films, sports, techniques, and books by combining the mentor's perspective with user-stated interests, goals, constraints, and relevant local history. Explain why a suggestion fits, make it easy to dismiss or correct, and do not invent knowledge of the user or imply unverified availability.
* **Progression model candidate (Open decision):** Reuse the existing global XP as a candidate unlock threshold for additional mentors; keep a separate non-spendable bond level for each mentor to represent relationship growth and visual evolution. Keep Coach usefulness scoring separate from both. This avoids treating affection as spendable currency or equating a mentor's performance with the user's worth. The existing XP system is implemented; this mapping to mentor unlocks and per-mentor bond progression is not.
* **Self-echoes on hard days (Planned):** Capture the user's personal reason during habit creation and echo their own words back when consistency drops.
* **Year in review (Planned):** Synthesize a local narrative of struggles, breakthroughs, and turning points from historical logs.

### 3. Loss aversion & visual vitality

* **Grace days (Implemented):** Protects streaks from isolated misses while preserving lifetime totals.
* **Visual vitality & cooling (Planned):** Represent habit momentum as a living thermal/energy state (`Radiant` → `Warm` → `Cooling` → `Dormant`) via `data-vitality` states rather than a binary streak cliff. Consecutive completions intensify glow and contrast, while an unprotected miss visibly cools the card to create urgency without erasing history.
* **Earned streak shields & micro-reps (Planned):** Award protective streak shields through consistency and offer a 60-second minimum-viable check-in on chaotic days.

### 4. Variable ratio rewards & unpredictable insight

* **Unexpected `weekLetter` discoveries (Planned):** Extend `weekLetter` to occasionally reveal genuine, data-backed patterns from local logs (*"Your best weeks all started with Wake up on time"* or *"Your consistency peaks on Tuesdays"*).
* **Unannounced milestones & timing-varied bonuses (Planned):** Pair deterministic badges (`js/domain/badges.js`) with hidden breakthroughs and sporadic streak-bonus insights delivered at varied intervals so rewards never feel mechanical.

### 5. Ego, identity framing, and commitment pacts

* **Identity-based titles & badges (Planned):** Award role-based badges (*"Reader"*, *"Early riser"*) and evolving profile titles (`js/ui/views/view-profile.js`) after *N* check-ins.
* **Anchor pacts & candid accountability (Planned):** Allow users to designate rigid anchor habits or timed commitment pacts (*"21 days without compromise"*), paired with direct accountability prompts in `js/domain/coach.js`.

### 6. Endowed progress, Zeigarnik tension, and friction reduction

* **Endowed onboarding progress (Planned):** Start new users at 10–20% (`js/ui/views/view-guide-ob.js`) with a credited *"Day 1 done"* check-in.
* **Open-loop daily closure (Planned):** Pair the day ring (`js/ui/views/view-today.js`) with a *"2 left today"* cue to nudge completion.
* **Cue-action habit triggers (Planned):** Add an optional *"After I ___, I will ___"* field to anchor new habits to existing daily routines.
* **1-tap deep-link & PWA shortcut entry (Planned):** Provide PWA manifest shortcuts (`manifest.json`) and direct URL routes opening straight to Today's focus or quick check-in so logging takes minimal taps.

### 7. Intensity calibration model (Planned)

Life OS calibrates tone and visual pressure across three tiers—selectable manually by the user or adjusted automatically by the adaptive engine:

| Tier | Tone, Visuals & Example Copy | When to Use |
|---|---|---|
| **Supportive** | Warm, low-friction recovery; cooling visuals suppressed.<br>*"Missed yesterday? Do a 60-second check-in to keep the thread alive."* | Onboarding week 1, global fatigue/burnout detection, or user-selected gentle mode. |
| **Balanced (Default)** | Energizing, momentum-focused; standard vitality states visible.<br>*"3 days in a row—your momentum is warm. 2 habits left today."* | Default baseline after initial onboarding consistency is established. |
| **Challenging** | Blunt, ego- and accountability-driven; full cooling visuals active.<br>*"You've lowered this target twice this month. Hold the line or reset your pact."* | Rigid Anchor habits, 21-day commitment pacts, or opt-in strict coaching (`js/domain/coach.js`). |

### 8. Implementation matrix for developers (Planned)

| Behavioral Scenario | Primary Lever | Target Module / Surface |
|---|---|---|
| **New user setup** | Endowed progress + cue-action triggers | `js/ui/views/view-guide-ob.js`, habit creation form |
| **Single missed day on active habit** | Visual cooling + 1-tap micro-rep | Habit cards (`data-vitality="cooling"`), `js/ui/views/view-today.js` |
| **Repeated avoidance on an Anchor habit** | Candid accountability + self-echo | `js/domain/coach.js`, `js/infrastructure/vault.js` |
| **Sudden drop across all habits** | Burnout shift → `Supportive` tier + grace days | Adaptive scorer, grace-day logic |
| **7+ days of steady consistency** | Variable `weekLetter` insight + earned shield | `weekLetter`, `js/domain/badges.js`, `js/ui/mentor.js` |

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
* What actions earn mentor bond points, how are points represented, and what unlock thresholds feel meaningful without making affection transactional?
* Should the existing global XP unlock mentor identities while a separate per-mentor bond stat grows, or should one shared progression stat do both? The current document recommends the two-measure model, but that architecture is not yet accepted.
* Should mentor switching have a cooldown? A candidate trial is no cooldown for the first 48 hours; one hour between switches during days 3–7; the period from day 8 through day 29 is unresolved; one day after day 30 is another user-suggested example. These are **not accepted values or implemented behavior**. Define what “new user” means and preserve an immediate way to pause mentor expression or return to the cooperative default if the selected match feels wrong.
* What local outcome window and sample size can fairly compare mentor usefulness without rewarding app-open frequency or implying causality?
* Which parts of a mentor's visual presence evolve with bond, and how can users preview, pause, or reset that expression without losing relationship data?
* How should recommendations balance the mentor's distinctive perspective with user preferences, current circumstances, and correction feedback?

## Narrative Layer Guardrails (Planned)

- **Tone calibration:** Narrative copy from [Narrative engine](narrative/engine.md) and [Onboarding narrative script](narrative/onboarding-script.md) stays direct without shaming missed logs or slips.
- **Pattern triggers:** Dark-mode stories and scenarios in [Mentor dialogue trees](narrative/mentor-dialogues.md) trigger from observed behavior (missed logs, plateaus, 10+ consecutive days without rest, or relapse logs) rather than fixed calendar assumptions.
- **Opt-out control:** Users must be able to mute Narrative Mode or switch mentors at any time without friction.

- **Mentor-to-intensity alignment:**
  - **Cooperative default identity:** New users start with the distinct cooperative companion. Intensity controls how direct or gentle guidance is; it does not silently replace the selected mentor.
  - **Other identities:** Kael, Dr. Aris Vane, Lila, and Silas remain separate narrative identities. Unlock and selection rules belong to the planned progression work; any user-selected identity must be respected across intensity tiers.
  - **Safety and tone:** Recovery-oriented guidance takes precedence in burnout or high-distress contexts. Witty dark humor and any 18+ material remain explicitly opt-in and are not used in sensitive contexts by default.
- **Clinical boundary:** Mentor personas and dialogue trees provide reflective habit coaching only, never clinical diagnosis, medical advice, or addiction treatment.
- **Bonding boundary:** The companion may offer a dependable supportive relationship, including a chosen older-sibling or caregiver-like tone, but must not claim to be family, demand exclusivity, discourage human support, or condition progress on revealing secrets. Users may pause, mute, reset, or switch without guilt.
