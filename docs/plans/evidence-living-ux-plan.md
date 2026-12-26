---
id: evidence-living-ux-plan
title: Evidence-First, Locale-Aware & Modern Living UX Plan
purpose: Multi-phase working plan implementing ADR 0009 across all Life OS features—verified research notes, locale-first statistics with honest fallback, opt-in cohort benchmarks, living companion reactions, and modern touch-first interaction patterns.
type: working
status: working
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: [plan-evidence-living-ux]
source_of_truth: false
created: 2026-12-26
completion_condition: Supersede this plan when Phases 1–4 are implemented, verified with checks/tests, and reflected in docs/research-basis.md and feature docs.
---

# Evidence-first, locale-aware & modern living UX plan

This working plan executes [ADR 0009](../adr/0009-evidence-first-living-companion.md). It turns Life OS from static CRUD screens into a beginner-friendly, research-grounded, living companion experience across habits, tasks, goals, memory, focus, and reflections.

## Guiding invariants

- **Real evidence only:** Every cited paper must be verified on PubMed, PMC, or an official DOI page. Never invent percentages or synthetic user percentiles.
- **Pause, never kill:** Research notes can be paused for `1 / 7 / 30` days (`state.settings.scienceNotesPausedUntil`), never disabled permanently.
- **Offline-first root:** Local research notes and personal statistics work with zero backend. Opt-in community cohort stats depend on [ADR 0005](../adr/0005-optional-cloud-accounts-and-social-feed.md).
- **Modern UX with accessibility parity:** Touch gestures (e.g., `onSwipe`) always ship alongside clear buttons, labels, and keyboard navigation, honoring `prefers-reduced-motion`.

## Phases

### Phase 1 — Memory Palace baseline (Implemented)
- Pure research registry `js/domain/science-notes.js` with verified peer-reviewed memory citations and bounded pause helpers (`MAX_SCIENCE_PAUSE_DAYS = 30`).
- Reusable UI callout `js/ui/kit/science-note.js` styled inside `@layer components` (`styles/brain.css`).
- Settings control **Research notes (treasure-hunt progress & pause)** in `js/ui/views/view-settings.js` (`1 / 7 / 30` days temporary pause + `Resume all`).
- Memory Palace UX overhaul: beginner 3-step `? How it works` guide, plain-language tab summaries, labeled Create/Edit Pin forms (`<textarea>` Fact), explicit `Delete zone` footer button, SVG walking route line + `reorderLocus()`, Room Map swipe + `Palace Settings` (`showRoutePath`, `showLegend`, `recallScope`, `localeStyle`), and universal delegated `js/ui/kit/swipe.js` (also wired to Recall deck, Walk-Through, Wrapped Reviews, and Onboarding).
- BD development-phase default locale (`country: "BD"`, `localeStyle: "bn-roman"` with `"bn"` Bangla script & `"en"` options) and scoped `buildCoachPalacePrompt()`.
- Documentation baseline in [docs/research-basis.md](../research-basis.md).

### Phase 2 — Cross-feature research registry, per-note tracking & locale fallback (Implemented baseline)
- Expanded `js/domain/science-notes.js` to 11 verified citations across **Memory**, **Habits**, **Goals**, **Focus**, **Sleep**, and **Reflections**.
- Added `resolveResearchContext(key, { locale })` with `LOCALE_SCIENCE_NOTES` (empty until verified local studies are added) and automatic transparent `Global research` fallback.
- Wired `scienceNote()` into **Memory Palace**, **Goals**, **Habits**, **Tasks**, and **Focus/Pomodoro**.
- Added independent per-note **Got it** snooze (`14d` default, `30d` after clicking **Read paper ↗**) and `getScienceNoteSummary()` so pausing one concept never hides discoveries elsewhere.
- **Post-commit remaining:** Add verified `bn-bd` local studies to `LOCALE_SCIENCE_NOTES` as PubMed/PMC/DOI links are gathered.

### Phase 3 — Real, privacy-safe comparative statistics (Partially implemented)
- Implemented `js/domain/benchmarks.js` (`MIN_COHORT_SIZE = 30`, `formatCohortPercentile()`, `summarizePersonalPace()`) + unit tests (`tests/benchmarks.test.js`).
- Wired offline 7-day recall pace badge into the Memory Palace Recall tab.
- **Post-commit remaining:** Wire `summarizePersonalPace()` into **Reports**; build opt-in online cohort percentile adapter under [ADR 0005](../adr/0005-optional-cloud-accounts-and-social-feed.md) strictly guarded by `MIN_COHORT_SIZE`.

### Phase 4 — Living companion & modern interaction rollout (In progress)
- `onSwipe` implemented across 5 flows: Recall deck, Room Map pin inspector, Walk-Through, Wrapped Reviews, and Onboarding.
- Live `0 KB` user data size readout and disabled `Clear all data` empty state in Settings (`view-settings.js`).
- **Post-commit remaining:**
  - Roll out `onSwipe` to **Day Log** (`view-day.js` + `nav.js` 7-day strip) and **Calendar** (`view-calendar.js`).
  - Run beginner-first labeling & safe-destructive-action audit on **Knowledge Bank** and **Goals**.
  - Add optional local **photo backdrop** support (offline IndexedDB/data URL) for Memory Palace Room Map.
  - Connect Mentor/Pet/Garden reactions to effort-first milestones ([ADR 0006](../adr/0006-cooperative-companion-and-mentor-bonding.md), [ADR 0007](../adr/0007-living-companion-home-and-meaningful-progression.md)).

## Exit criteria
- All new citations verified and registered in [docs/research-basis.md](../research-basis.md).
- Locale fallback and cohort `minCohortSize` guard covered by pure Node unit tests.
- All screens using `onSwipe` preserve full button/keyboard parity and pass `npm run check` (`node tools/check.mjs`) and `npm run e2e`.
