---
id: user-validation-study
title: First Real-User Validation Study (5–15 Users)
purpose: Provide a concise, repeatable protocol to test Life OS usability, emotional tone, and Day-7 return quality with real users before adding new subsystems.
type: working
status: draft
owner: product
audience: [user, developer, maintainer]
authoritative_for: []
source_of_truth: false
created: 2026-12-26
completion_condition: Archive after 5+ sessions are completed and findings are logged in a new project snapshot.
---

# First Real-User Validation Study (5–15 Users)

> **Lifecycle: Long-term / deferred.** **Trigger:** Start once 5+ external testers are available (before adding major new subsystems).

Follows the #1 priority from [2026-12-26-project-snapshot.md](../history/timeline.md): automated checks prove the code works; this 25-minute protocol tests whether **real humans** understand, trust, and return to Life OS.

## Participant Mix (target: 5–10 minimum, 15 ideal)
- **At least 2** *direction-set* users (clear goal/routine they already track).
- **At least 2** *self-discovery* users (unsure what habits to build).
- **At least 3** mobile-first **Bangladesh (`bn-BD`)** users (test Romanized Bangla vs Bangla script vs English naming clarity).
- **At least 1** skeptical/privacy-conscious user (test Vault + offline-first trust messaging).

## 25-Minute Moderated Session Script (no coaching unless stuck >90 s)

| # | Task | Watch for | Pass Signal |
|---|---|---|---|
| 1 | **First 60 s:** Open Life OS on phone with empty state. Say aloud what you think this app is. | Confusion from jargon/density; first tap hesitation. | Names core purpose within 60 s; taps 1 clear action without help. |
| 2 | **Quick logging:** Add 1 habit, log it done, and log a low-energy mood check-in. | Time-to-complete; Today vertical scroll fatigue. | Completes both in < 90 s without asking where to tap. |
| 3 | **Miss & return:** Ask them what they expect happens if they miss 3 days. Show Rough/Rest day. | Shame vs relief; understanding of continuity. | Describes recovery as supportive, not punishing. |
| 4 | **Memory Palace:** Create a palace (pick template + naming style), add 1 zone + 1 pin, tap the pin on the Room Map, reveal & rate it. | `bn-roman`/`bn`/`en` preference; SVG pin affordance; swipe discovery. | Completes recall loop unaided; understands *why* cue/spacing helps. |
| 5 | **Trust & Vault:** Ask where their data lives and lock/unlock a private note (if time allows). | Belief in zero-server claim; Vault confusion. | Correctly states data stays on their device. |

## Debrief Questions (5 min)
1. What is **one thing** you would **remove** from the Today screen?
2. Which moment felt warmest or most useful? Which felt robotic, preachy, or overwhelming?
3. Would you open this tomorrow without a notification? Why or why not?
4. *(If shown research notes)* Did the short peer-reviewed science note help you trust the feature, or feel like clutter?

## Day-7 Follow-Up (async, 2 questions)
- Did you open Life OS at least twice this week?
- Did you remember **one** pin or adjust **one** routine because of it?

## Decision Thresholds (Log results in the next snapshot)
- **Ship / double down:** ≥ 70% pass Tasks 1–2 unaided and ≥ 50% return voluntarily by Day 7.
- **Simplify immediately (before any new feature):** ≥ 40% hesitate on Today or ask to hide secondary cards → execute Phase 3A Today declutter.
- **Adjust tone/science notes:** ≥ 40% describe research notes or mentor tone as cluttered/paternalistic → revisit `ADR 0009` pause UX.

## Observation Log Template

| User ID | Profile / Locale | Device | T1 | T2 | T3 | T4 | T5 | Day-7 Return? | Top friction / quote |
|---|---|---|---|---|---|---|---|---|---|
| U0 (informal) | first-time habit-tracker user / `bn-BD` (shown with sample data, not fresh empty state) | — | — | — | — | — | — | — | Loved **Promise**, **Memory Palace** (unique in Bengali culture), and the **Living Memory Tree** concept. Main friction: *"too much going on across the whole app — too much writing, too many directions"*, overwhelming to comprehend unaided. |
| U1 | direction / `bn-BD` | Android | | | | | | | |
| U2 | discovery / `en` | iOS | | | | | | | |

## Informal Review Log

### 1st Review — Friend (2026-12-31, informal walkthrough)
- **Context:** Shown the app **pre-loaded with sample data** (not a fresh empty state). First-time habit-tracker user. Informal walkthrough, not the full moderated 25-minute protocol above.
- **What resonated strongly:**
  - **Promise:** Called it definitely a worthy feature.
  - **Memory Palace:** Admired it and noted it feels unique in Bengali culture.
  - **Living Memory Tree:** Liked the visual representation concept.
- **Top friction:**
  - **Whole-app cognitive overload:** Too much going on across the app overall — too much writing and too many directions on screen, making it hard to comprehend without live explanation.
- **Builder hypothesis to explore (progressive disclosure):**
  - **Plan:** Start beginners with a single simple **Plan** (no need to understand habit vs. task vs. goal vs. promise upfront); split into the 4 concepts once accustomed.
  - **Discover:** Start with one simple idea/view first, then reveal additional options progressively like a game.
  - **Palace:** Start with one default palace; let users create additional palaces once ready.
