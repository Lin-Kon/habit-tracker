---
id: narrative-engine
title: Narrative Engine
purpose: Define Life OS mentor personas, character journey arcs, dark-mode story rules, and visual and audio concepts.
type: specification
status: draft
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: [narrative-engine]
source_of_truth: true
---

# Narrative Engine: Mentors, Journeys & Dark Mode Stories

A narrative layer to weave into the app (UI copy, coach chat prompts, onboarding vignettes, or even background audio). These are grounded in real behavior but lean into the grit and edge of the product philosophy.

<!-- GENERATED:NARRATIVE-SUMMARY:START -->
<!-- generator: tools/check-docs.mjs — Do not edit manually (DOC-007) -->

Tracked narrative entries: **41** across **4** files.

| File | Total | Breakdown |
|---|---:|---|
| [engine.md](engine.md) | 12 | mentor: 4, journey: 4, dark: 4 |
| [mentor-dialogues.md](mentor-dialogues.md) | 4 | scenario: 4 |
| [onboarding-script.md](onboarding-script.md) | 7 | onboard: 7 |
| [vignettes.md](vignettes.md) | 18 | vignette: 18 |

<!-- GENERATED:NARRATIVE-SUMMARY:END -->

## System Overview (Draft)

The narrative layer pairs four distinct mentor personas with four behavioral response trees in [Mentor dialogue trees](mentor-dialogues.md), governed by the 3-tier intensity and local-privacy rules in [Behavioral engagement](../behavioral-engagement.md) and [AI integration](../ai.md).

The product direction now adds a **separate cooperative companion character as the default identity**, before the four selectable narrative mentors below. This character's final name and detailed persona sheet are undecided. The direction is planned: current Settings lets users customize a mentor name, face, and colour, and separately configure mentor tone and relationship state, but does not offer this character roster as selectable identities. Bond and unlock mechanics are owned by [Behavioral Engagement](../behavioral-engagement.md); visual treatment is owned by the [UI/UX standard](../standards/ui-ux.md).

### Default character direction: The Cooperative Companion (working title)

- **Role:** A reliable teammate who helps the user make sense of life and choose the next step, not an authority who takes over.
- **Voice:** Warm, curious, practical, and candid. Uses collaborative language, notices specific effort, asks before offering a plan, and can respectfully disagree without shaming.
- **New-user hook:** Make the first exchange feel personally relevant through one small choice or question and a concrete offer of help. Do not withhold core features or manufacture a cliffhanger to force another visit.
- **Relationship arc:** The character begins as a seed-like presence. Shared progress and optional interaction gradually reveal more of its personality and visual identity. Exact stages, points, and unlock thresholds remain open.
- **Recommendation role:** Suggest things to explore—such as a hobby, film, sport, book, or technique—when relevant to the user's expressed interests and current circumstances. Explain the connection and accept correction or dismissal. Persona shapes the angle and framing; it must not invent personal knowledge.
- **Emotional boundary:** It may be a dependable, affirming presence for someone who missed supportive care, but it must not claim to be the user's actual sibling, mother, father, or therapist; demand exclusivity; or imply disappointment when the user leaves.

This is a product direction, not an implemented character or script. Concrete dialogue examples belong in [Mentor Dialogue Trees](mentor-dialogues.md); do not duplicate them here.

---

## 1. Mentor Personas — Voices That Bite Back

Each mentor has a distinct philosophy, tone, and “trigger” scenario where they shine. They’re not generic cheerleaders; they’re flawed, opinionated guides who challenge users to own their choices.

### 🔥 Kael (The Brutal Realist) `mentor:kael`
- **Archetype**: Ex-special forces discipline coach turned behavioral engineer.
- **Voice**: Short sentences. No fluff. Calls out excuses like a sniper spotting movement.
- **Philosophy**: “Habit is pain you agree to carry every day.”
- **Signature Line**:  
  > “You say you’re ‘busy.’ Show me your calendar for three days straight. I’ll tell you what’s actually important.”
- **Best For**: Users who over-explain, procrastinate with “research,” or treat habits like suggestions.
- **18+ Edge**:  
  > “Addiction is just a habit that got better at lying to you. We’re going to break the lie, one cold morning at a time.”

### 🧠 Dr. Aris Vane (The Clinical Psychologist) `mentor:aris`
- **Archetype**: Behavioral psychologist who’s seen it all in therapy offices and rehab centers.
- **Voice**: Calm, analytical, but never soft on truth. Uses data to disarm denial.
- **Philosophy**: “Your brain is a prediction machine. We’re teaching it better predictions.”
- **Signature Line**:  
  > “You don’t need more motivation. You need to make the right choice easier than the wrong one.”
- **Best For**: Users stuck in analysis paralysis, overthinking their progress, or blaming external factors.
- **18+ Edge**:  
  > “Dopamine doesn’t care about your intentions. It only cares about what you actually do when no one’s watching.”

### 🌙 Lila (The Burnout Whisperer) `mentor:lila`
- **Archetype**: Former high-performance athlete who quit after a career-ending injury, now coaches recovery and sustainable discipline.
- **Voice**: Warm but firm. Knows the cost of pushing too hard. Uses metaphors from running, swimming, climbing.
- **Philosophy**: “Rest isn’t weakness. It’s maintenance.”
- **Signature Line**:  
  > “You can sprint for a day or a week. But if you want to run your life without collapsing at mile 40, you learn to walk sometimes.”
- **Best For**: Users who grind until they crash, ignore rest days, or treat streaks like trophies.
- **18+ Edge**:  
  > “Burnout is what happens when you forget that humans are biological machines with limits. Respect them, or they’ll break you.”

### 🎭 Silas (The Shadow Mentor) `mentor:silas`
- **Archetype**: Ex-criminal psychologist who studied compulsive behavior in high-risk populations.
- **Voice**: Darker, more provocative, and optionally laced with witty dark humor—available for modern users who connect with sharp, relatable wit rather than calm, robotic, or purely compassionate boilerplate, while remaining selectable rather than forced for users who prefer gentler tones. Doesn’t sugarcoat the darker side of habit formation.
- **Philosophy**: “Every streak is a contract with your future self. Sign it or break it.”
- **Signature Line**:  
  > “You think you’re building discipline? You’re actually training yourself to survive when everything goes wrong.”
- **Best For**: Users who feel like they’re constantly fighting themselves, dealing with relapse cycles, or hiding from their own potential.
- **18+ Edge**:  
  > “The darkest part of your day is the one you hide from. The bravest thing you can do is log it anyway.”

---

## 2. Character Journeys — Mirrors for Real Users

These are narrative arcs that users might recognize in themselves. They’re not perfect heroes; they’re flawed people trying to build something better, often failing spectacularly before finding their rhythm.

### 📖 “The Architect” — Elias `journey:architect`
- **Starting Point**: 34-year-old software engineer who built a life on optimization but never lived it. Habits are spreadsheets with emojis.
- **Conflict**: He tracks everything obsessively but feels empty when he logs his day. His streaks are perfect, his joy is not.
- **Turning Point**: A health scare forces him to confront that metrics don’t equal meaning. He starts logging *feelings*, not just completions.
- **Arc**: From “I must optimize” → “I get to choose.” Learns that some days the habit is simply showing up, even if it’s messy.
- **Visual Moment**:  
  > Elias stares at his streak counter: 47 days of meditation. He deletes it. Not because he failed, but because he realizes the number was never about him—it was about control.

### 📖 “The Ghost” — Maya `journey:ghost`
- **Starting Point**: 29-year-old freelance designer who’s addicted to validation loops. Habits are performative—she logs what looks good on social media, not what actually helps her grow.
- **Conflict**: Her streaks are public trophies; her private self is crumbling under burnout and comparison.
- **Turning Point**: A mentor (Silas) forces her to log anonymously for 30 days with no audience. No badges, no shares—just raw honesty about what she actually did vs. what she pretended to do.
- **Arc**: From “I must be seen” → “I am enough.” Learns that discipline is private work, not content.
- **Visual Moment**:  
  > Maya deletes her public habit profile. For the first time in years, she logs a day where she did nothing but rest—and doesn’t feel guilty about it.

### 📖 “The Addict” — Raj `journey:addict`
- **Starting Point**: 31-year-old recovering from substance use disorder who’s trying to rebuild his life through rigid structure. Habits are weapons against chaos.
- **Conflict**: Every slip feels like a total failure. He either goes cold turkey or spirals into binge cycles. His streaks are fragile fortresses.
- **Turning Point**: Lila teaches him that recovery isn’t linear. He starts using “rough days” and “rest days” as legitimate tools, not failures to be hidden.
- **Arc**: From “I must never slip” → “I can survive the slip.” Learns that resilience is built in the aftermath, not avoided beforehand.
- **Visual Moment**:  
  > Raj logs a relapse. Not with shame, but with clinical curiosity: “What triggered this? What did I need then?” He doesn’t break his streak—he expands it to include recovery.

### 📖 “The Ghostwriter” — Amara `journey:ghostwriter`
- **Starting Point**: 27-year-old writer who’s lost her voice after years of self-censorship and people-pleasing. Habits are cages she built herself.
- **Conflict**: She tracks every word, every minute, every deadline—but hasn’t written anything that feels like hers in months. Her discipline is a performance for an audience that doesn’t exist anymore.
- **Turning Point**: Kael forces her to log one “ugly” thing she created each day without editing it first. No polish. No perfection. Just raw output.
- **Arc**: From “I must be perfect” → “I get to be real.” Learns that discipline is the scaffold, not the art itself.
- **Visual Moment**:  
  > Amara logs a paragraph she knows would never see publication. For the first time in years, it feels like hers. The streak doesn’t matter anymore—she finally wrote something true.

---

## 3. Dark Mode Stories — When Habits Break (and What Happens Next)

These are visceral scenarios that show what happens when discipline fails, when life intervenes, or when the system itself becomes a trap. They’re not meant to scare users; they’re meant to normalize failure as part of the process.

### 🌑 “The Perfect Week” `dark:perfect-week`
- **Scenario**: A user hits 7 days straight of flawless execution—early mornings, perfect logs, no skips. Then: life happens. A family emergency. A job loss. A breakup.
- **What Happens**: The streak breaks. The app’s default response is shame-based (“You’ve lost your progress”).
- **Better Version**:  
  > “Streak broken. But you didn’t disappear. What did this week teach you about what actually matters?”
- **Visual Moment**:  
  > The red “streak reset” notification doesn’t flash angrily. It dims, then asks: “Want to log how this affected your routine? No judgment.”

### 🌑 “The Ghost Habit” `dark:ghost-habit`
- **Scenario**: A user maintains a habit for years—meditation, journaling, running—but it’s become mechanical. They do it because the streak demands it, not because they want to anymore.
- **What Happens**: One day, they skip. Nothing catastrophic happens. The app doesn’t punish them. It asks: “Still worth doing?”
- **Better Version**:  
  > Habits that outlive their purpose are just rituals in disguise. Letting go isn’t failure—it’s evolution.
- **Visual Moment**:  
  > The user deletes the habit after three years of streaks. No fanfare, no regret. Just a quiet “Goodbye” from the app.

### 🌑 “The Burnout Loop” `dark:burnout-loop`
- **Scenario**: A user pushes through illness, exhaustion, and emotional numbness to keep their streak alive. They log completions while barely functioning.
- **What Happens**: The system finally forces them to pause: “You’ve logged 12 days in a row without rest. Your body’s data says you’re running on fumes.”
- **Better Version**:  
  > Discipline isn’t cruelty. If your habits are costing you more than they give, it’s time to renegotiate the contract.
- **Visual Moment**:  
  > Planned concept — optional safeguard. The app locks the “log complete” button for one day and forces a rest entry instead. Not as punishment—but as protection.

### 🌑 “The Relapse Spiral” `dark:relapse-spiral`
- **Scenario**: A user with addiction history skips once, then twice, then spirals into binge behavior. They feel like they’ve failed everything.
- **What Happens**: The app doesn’t offer platitudes. It offers a structured recovery protocol: “Here’s what happened. Here’s how to get back on track without shame.”
- **Better Version**:  
  > Relapse isn’t the opposite of progress—it’s part of it. What matters is whether you return faster next time.
- **Visual Moment**:  
  > Instead of a red alert, the app shows a timeline: “You’ve recovered from 3 previous slips in the last year. That’s resilience.”

---

## 4. Visual & Audio Concepts — Making It Feel Alive

### 🎨 UI Microcopy Ideas (Bold & Direct)
- **On Streak Reset**:  
  > “Streak reset. But you’re still here. That counts for something.”
- **On Missed Log**:  
  > “You skipped today. Now log why, not just that it happened.”
- **On Burnout Warning**:  
  > “Your data says you’re running on empty. Rest isn’t optional—it’s strategic.”
- **On Achievement**:  
  > “Not a trophy. A checkpoint. What’s next?”

### 🔊 Audio/Visual Metaphors (For Premium or Ambient Modes)
- **Habit Completion Sound**: Not a ding, but a subtle *click* like a lock engaging—grounded, not celebratory.
- **Streak Visual**: Instead of a glowing bar, show a growing chain that can be broken and reconnected. Broken links don’t vanish—they’re marked “repaired.”
- **Mentor Voice Notes**: Optional audio messages from mentors triggered at key moments (e.g., after 30 days: Kael’s voice says, “You’ve done the hard part. Now keep going when no one’s watching.”)

### 🎬 Onboarding Vignette (Short Film Style)
**Title**: *The First Day*  
- **Scene 1**: A user opens the app for the first time. The screen is dark except for a single question: “What are you trying to build?”  
- **Scene 2**: They type their first habit. The app doesn’t cheer—it simply acknowledges: “Understood.”  
- **Scene 3**: Montage of days passing—some perfect, some messy. A streak breaks. They log it anyway.  
- **Scene 4**: Final shot: The user logs a day where they failed but showed up anyway. The app responds: “That’s the real one.”

---

## 5. Implementation Notes (How to Weave This In)

1. **Coach Chat Integration**: Each mentor can be selected as a “coaching style” in Settings. Their voice, tone, and advice style adapt accordingly.
2. **Narrative Mode**: A toggle that replaces standard notifications with short vignettes or quotes from mentors at key milestones (30 days, 90 days, streak reset).
3. **Story Library**: A dedicated section where users can read character journeys that mirror their own struggles—normalizing the experience and offering perspective.
4. **Dark Mode Stories**: Triggered when certain patterns are detected (e.g., repeated slips, burnout signals) to offer compassionate reframing instead of judgment.

---

## Final Thought

The most powerful habit trackers don’t just track behavior—they tell stories about who’s doing the tracking and why it matters. This app already has the architecture; these narratives give it a soul that users can recognize in their own lives.

## Related Specifications

Implementation rules live with their owning documents:

- Behavioral triggers, burnout safeguards, and opt-out controls: [Behavioral engagement](../behavioral-engagement.md)
- Coach chat persona selection and prompt rules: [AI integration](../ai.md)
- UI placement and planned narrative surfaces: [Features](../features.md)
