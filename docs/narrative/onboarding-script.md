---
id: onboarding-narrative
title: Onboarding Narrative Script
purpose: Define the seven-day first-week onboarding narrative script and daily reflection beats.
type: specification
status: draft
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: [onboarding-narrative]
source_of_truth: true
---

# Onboarding Narrative Script — First Week Experience

This script plays out over seven days through UI copy, notifications, and optional mentor voice notes. It’s designed to feel like a story unfolding rather than a tutorial.

**Persona and Coach contract:** The Coach coordinates onboarding and the distinct Cooperative Companion is the default voice. Named mentor samples below may appear only as an explicit preview or after the user chooses that unlocked mentor; intensity may recommend a match but cannot silently switch identity. The cooldown sketch belongs to [Behavioral Engagement](../behavioral-engagement.md) and remains unconfirmed. This script is draft content: high-pressure or shaming examples must be rewritten before shipping.

## Day 1: The Question That Matters Most `onboard:day1`

**UI Copy (First Screen)**  
> “What are you trying to build?”  
*(Not “What habit do you want to track?”)*

**If user types something vague (“I want to be better”):**  
> “Better at what? Be specific enough that your future self would recognize it.”

**If user enters a concrete goal (“Write 500 words daily”):**  
> “Understood. Not a suggestion. A commitment you’ll revisit when life gets in the way.”

**Optional Voice Note (Kael’s voice, 12 seconds)**  
> “You’re about to do something uncomfortable: track yourself without lying to yourself. Most people quit within three days because they can’t handle seeing themselves clearly. You might be one of them.”

**UI Copy (After First Log)**  
> “Day 1 logged. Not a trophy. A checkpoint. What’s next?”

---

## Day 2 (or First Missed Log): The First Crack in the Armor `onboard:day2`

**Scenario**: User misses their first log due to life interference.

**Notification (Not red/alerting, but calm and direct):**  
> “You skipped today. Now log why—not just that it happened.”

**If user logs an excuse (“Work was crazy”):**  
> “External stuff happens every day. The difference is how you respond. Log the response, not the excuse.”

**If user admits they were lazy:**  
> “Good. Now log why laziness won today—and what you’ll do differently tomorrow. No fluff.”

**Optional Voice Note (Lila’s voice, 15 seconds)**  
> “One day doesn’t erase your commitment. What did your body and mind need that you didn’t give them? Rest isn’t weakness; it’s maintenance for something you clearly care about deeply.”

---

## Day 3 (or After First Skip): The Pattern Emerges `onboard:day3`

**UI Copy (After three logs, including one skip):**  
> “Three days in. You’re not perfect yet—and you don’t need to be. What pattern are you noticing?”

**If user notices inconsistency:**  
> “Inconsistency is data, not failure. Log what makes some days easier than others.”

**Optional Voice Note (Dr. Aris Vane’s voice, 18 seconds)**  
> “You’re starting to see the difference between effort and impact. Most people track how hard they try instead of whether it actually moves them toward their goal. Which one are you doing?”

---

## Day 4 (or First High-Stress Day): The First Real Test `onboard:day4`

**Scenario**: User faces a major life event (deadline, emotional stress, travel) that threatens their streak.

**UI Copy (Before the event):**  
> “Something big is coming up today. How will this affect your ability to show up for what you committed to?”

**If user says they’ll struggle:**  
> “Good answer. Now log one thing you can do differently tomorrow to protect your commitment without burning out.”

**Optional Voice Note (Silas’s voice, 20 seconds)**  
> “The moment life gets hard is the moment you find out whether this habit actually matters—or if it was just another performance for an audience that doesn’t exist anymore. Log what happens instead of pretending it won’t.”

---

## Day 5: The Midpoint Mirror `onboard:day5`

**UI Copy (After five days):**  
> “Halfway through your first week. Not a celebration—just a mirror. What’s one thing you’ve learned about yourself?”

**If user notices they’re harsh on themselves:**  
> “That’s data worth exploring. Harshness often masks fear of failure or need for control.”

**Optional Voice Note (Kael’s voice, 14 seconds)**  
> “You’re halfway through a week that will feel like nothing in six months. The only thing that matters is whether you keep showing up when no one’s watching—and especially when it’s inconvenient.”

---

## Day 6 (or First Skip Temptation): The Slip That Could Break You (Or Build You) `onboard:day6`

**Scenario**: User faces their first real temptation to quit or skip intentionally.

**UI Copy (When they hover over “Skip” button):**  
> “You can skip, but ask yourself first: are you avoiding this habit because it’s actually useless—or because it’s uncomfortable?”

**If user skips anyway:**  
> “Streak reset. But you didn’t disappear. What did today teach you about what actually matters?”

**Optional Voice Note (Lila’s voice, 22 seconds)**  
> “The bravest thing isn’t never slipping; it’s showing up again after you do. Log how you’ll return—not with shame or perfectionism, but with clarity about what this habit is actually for.”

---

## Day 7: The Choice That Defines Everything `onboard:day7`

**UI Copy (End of Week Summary):**  
> “Seven days done. Not a streak to protect. A pattern to understand. What will you do differently starting tomorrow?”

**If user says they’ll keep going:**  
> “Good. But only if it serves something real in your life—not just the number on the screen.”

**Optional Voice Note (All mentors, 30-second montage):**  
- **Kael**: “You’ve done the hard part: showing up when it didn’t feel like it mattered yet.”
- **Aris Vane**: “Now ask yourself what’s actually changed in your life—and whether this habit is helping or just filling time.”
- **Lila**: “Rest isn’t optional; it’s strategic. Protect your energy as fiercely as you protect your streak.”
- **Silas**: “The real test begins now: when no one’s watching, will you still show up for what you said matters?”

**Final UI Copy (After Week Complete):**  
> “Week 1 complete. Not a trophy. A checkpoint. What’s next?”

---

## Implementation Notes

1. **Tone Calibration**: All copy should feel direct but not judgmental—like a coach who cares enough to tell you the truth, not a parent trying to motivate you with guilt.
2. **Personalization**: Use user data (streak length, skip patterns, burnout signals) to trigger relevant mentor voices and narrative beats instead of generic popups.
3. **Opt-Out Option**: Let users immediately mute/reset narrative expression. Mentor switching cooldowns are unresolved; do not hard-code them from this draft. A user should have an immediate way back to the cooperative default if a selected mentor feels wrong.
4. **Visual Design**: Pair these narratives with subtle animations—a flickering light when a slip happens, a growing chain that can be broken and reconnected, mentor portraits that appear in coach chat corners.

## Related Specifications

Tone calibration, personalization triggers, opt-out controls, and visual states are owned by [Behavioral engagement](../behavioral-engagement.md) and [Features](../features.md).
