---
id: step-away-plan
title: Step Away — Offline Solitude, Noticing & Quiet Mode Plan
purpose: Hold the draft design and psychological/philosophical basis for adding an anti-noise, offline-first solitude flow and optional blank/quiet visual state to Life OS without gamification, new bottom-bar tabs, or forced lockouts.
type: working
status: draft
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: []
source_of_truth: false
created: 2026-12-30
completion_condition: Promote approved patterns into docs/features.md, docs/behavioral-engagement.md, and docs/history/timeline.md, then remove this file once implemented or superseded.
---

# Step Away — Offline solitude, noticing & quiet mode plan

> **Trigger:** Revisit when ready to prototype the offline noticing catalog, Step Away presence flow, or reversible Blank / Quiet UI mode.

Life OS is built to help people become more connected to their own lives—not to hold their attention inside a screen. This draft explores a calm, zero-streak feature family rooted in psychology and philosophy: stepping away from digital noise, noticing the world and inner self, and letting the app voluntarily go quiet.

## Psychological & philosophical basis

This is not just a calming UI feature—it is a deliberate counter-weight to attention-capture software and self-optimization burnout.

- **Directed attention fatigue & soft fascination (psychology):** Constant notifications, feeds, and task lists exhaust executive attention. Stepping into quiet sensory noticing lets effortful focus rest while gentle environmental cues restore clarity.
- **Unstructured reflection & inner integration (psychology):** Always consuming input crowds out emotional and cognitive processing. Solitude creates space for scattered thoughts, feelings, and half-formed realizations to surface on their own.
- **Interoception & grounding (psychology):** Simple physical/sensory prompts (temperature, breath, ambient sound, movement) pull awareness out of rumination loops and back into immediate lived reality.
- **Anti-quantification / anti-Goodhart rule (philosophy):** The moment stillness is given a streak, target duration, or XP reward, it stops being presence and becomes performance. (Echoes the Kenji vignette in `docs/narrative/vignettes.md`.)
- **Companion independence & non-capture (philosophy):** A healthy personal companion does not compete for your eyes. Its highest act of care is knowing when to step aside and return you to your own life.

> **Citation policy:** Per [Scientific research basis](../research-basis.md), any peer-reviewed studies surfaced as in-app research notes (`js/domain/science-notes.js`) must be verified against PubMed, PMC, or official DOI pages before shipping.

## Core invariants

- **Anti-gamification:** Zero streaks, zero target durations, zero countdown rings, zero confetti, zero guilt on skipping, and zero XP farming.
- **No new bottom-bar tab:** Keep `Today · Plan · Discover · Palace · Coach` intact (Decision #12).
- **Zero forced lockouts:** Voluntary, instant exit at any time (tap, `Esc`, or subtle return link). Never hijack urgent task/habit logging.
- **Offline-first & AI-optional:** Works completely locally with zero network or AI dependency.
- **Graceful Garden tie-in:** Optional gentle contribution to **pruning/seasons** or **roots** (strictly non-farmable; absence never cools or penalizes).

## Entry points (reusing existing seams)

1. **Discover (`js/ui/views/view-discover.js`):** Add an **Alone / Offline** shelf or catalog type alongside `book`, `movie`, `show`, `song`, `hobby`, `technique`, and `wiki` in `js/domain/discover-catalog.js` (or a small companion catalog).
2. **Explore Home (`js/ui/views/explore-home.js`):** Offer a calm **Step Away** door when the user has zero capacity for productivity or just wants quiet.
3. **Coach context:** Suggest Step Away gently only when context fits (e.g., `burnout_risk`, late-evening overwhelm, or user-reported noise/scatteredness)—never as a nag.

## The 3-beat Step Away flow

1. **Before (one tap, no setup wall):**
   Show one short screen-free invitation with a subtle **Another** link and an optional toggle to silence notifications via existing `focusMode`.
2. **Away (the app steps out of the way):**
   Replace busy chrome with a calm, minimal screen (*"Leave your phone here. Come back whenever you're ready."*). No ticking clock, progress bar, or attention-seeking mascot.
3. **Return (silence is valid):**
   - **Done** — closes cleanly with no celebration popup or metric bump.
   - **One line: "What did you notice?"** — optional, skippable, supports existing voice dictation (`js/ui/kit/voice-input.js`). Saved entries flow into reflections with a `source: "step-away"` marker so **Understanding** can recognize restorative patterns over time.

## Starter prompt categories

Every prompt passes three tests: **zero screen, zero cost, doable alone**.

| Category | Purpose | Starter examples |
|---|---|---|
| **Notice the world** | Pull attention outward from thoughts to surroundings | Name 3 sounds outside you normally tune out · Walk a familiar street looking only above eye level · Watch light move across a room for a few minutes |
| **Stillness** | Practice doing nothing on purpose | Drink tea or water standing still with no audio · Lie flat for 5 minutes and unclench your jaw · Sit quietly without reaching for anything when boredom shows up |
| **Body & hands** | Reconnect physically without a workout | Wash your face slowly with cool water and pause before drying · Stretch whatever feels stiff—follow the pull, no routine · Tidy one small surface slowly and deliberately |
| **Inner check-in** | Hear your own thoughts clearly | Write one honest question on paper without answering it · Ask *"What am I actually avoiding right now?"* and wait · Name one thing you're carrying today that isn't yours to fix |

Metadata per prompt (pure JSON, offline-friendly): `{ id, category, title, prompt, settingHint }` where `settingHint` covers `indoor`, `outdoor`, `anywhere`, and `low_energy`.

## Blank / Quiet & Defamiliarized ("Weird") App Mode (exploration)

An extension to consider alongside Step Away: instead of just showing a quiet card, let **the whole app** temporarily step back from noise.

### Option A — Blank / Quiet Mode (practical, instant-exit)
- One opt-in toggle (from **Step Away**, **Explore Home**, or a calm top/menu action) hides all chrome: bottom navigation, headers, badges, counts, streaks, overdue lists, and Coach prompts.
- Leaves a serene, near-blank canvas themed with existing `styles/tokens.css` variables—either a single quiet line or pure empty space with a faint `"Return"` anchor.
- Instant exit via tap or `Esc`. Data is untouched.

### Option B — Rare "Weird" / Defamiliarized Moments (poetic, opt-in)
- Opt-in toggle (e.g., *"Occasional quiet shifts"* in Settings or **Explore Home**—never forced in urgent workflows).
- Occasionally breaks the productivity frame to create perspective:
  - Replacing numbers/counts with soft words (*"a little"*, *"enough"*, *"resting"*).
  - Full-bleed Living Memory Tree in calm evening/rain atmosphere with no UI text.
  - A single unhurried question instead of a todo list (*"What does the air feel like right now?"*).
- Always respects `prefers-reduced-motion` and provides a 1-tap way back to the normal workspace.

## Minimal architecture sketch

- **Domain (`js/domain/`):** Pure `step-away-catalog.js` (or additive `offline` type in `discover-catalog.js`) + pure prompt picker filtered by `settingHint` and avoiding immediate repeats.
- **State:** Keep `STATE_VERSION = 8` additive. Either reuse `reflections` with `source: "step-away"` or add an optional lightweight `stepAwayLog` (`{ id, promptId, ts, note? }[]`). No `streak`, no `targetMinutes`, no daily cap.
- **UI (`js/ui/`):** Single focused overlay/view reusing `styles/tokens.css` (no color literals, no forbidden inline styles). Keyboard accessible (`Esc` returns) with clear focus management.
- **Verification (when built):** Unit tests for catalog/selection purity, `npm run check`, `node tools/build-css.mjs` / `node tools/build-sw.mjs` if CSS/assets change, and manual E2E check.

## Open questions before implementation

1. Should Offline / Alone prompts live inside `discover-catalog.js` (new `type: "offline"`) or as a standalone `step-away-catalog.js`?
2. Should **Blank / Quiet Mode** be purely user-triggered, or also offered as a gentle opt-in suggestion when `Focus Mode` turns on or late at night?
3. Do we want opt-in **defamiliarized / weird** copy shifts (numbers → words, atmospheric full-screen tree), or keep the experience strictly minimal and blank?
