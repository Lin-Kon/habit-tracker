---
id: adr-0009-evidence-first-living-companion
title: ADR 0009 — Evidence-First, Locale-Aware, Living Interactive Companion
purpose: Record the accepted product and UX direction requiring peer-reviewed research backing, honest locale-aware statistics, temporary-pause research notes, living companion warmth, and modern touch-first interaction patterns across Life OS.
type: adr
status: active
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: [decision-evidence-first-ux]
source_of_truth: true
decision_status: accepted
---

# ADR 0009: Evidence-first, locale-aware, living interactive companion

- **Status:** Accepted product direction; Phase 1 (Memory Palace research notes, `docs/research-basis.md`, temporary pause setting, and universal `swipe.js`) is implemented; Phases 2–4 (cross-feature research, locale benchmarks, opt-in cohort stats, and broader gesture rollout) are **planned**
- **Date:** 2026-12-26
- **Decision owner:** Product owner
- **Governs:** [Evidence-First & Living UX Plan](../plans/evidence-living-ux-plan.md) · [Scientific Research Basis](../research-basis.md)

## Context

Life OS helps people build durable habits, achieve goals, manage tasks, and learn effectively (e.g., Memory Palace, Knowledge Bank). Early versions surfaced controls and jargon assuming users already understood techniques like the Method of Loci or spaced repetition, and leaned on static form layouts rather than modern touch-first interactions.

The product owner set four durable principles:

1. Users should always understand **why** a feature or recommendation asks for effort, backed by real peer-reviewed research and verifiable statistics—not vague self-help claims.
2. Statistics and guidance should respect **locale and personal context** (for example, Bangladesh / `bn-BD`) while falling back transparently to general global evidence when local research or cohort data is unavailable.
3. The app is a **living, emotionally expressive, beginner-friendly companion** (mentors, garden, friends, pets)—not a static textbook or 2015 CRUD app.
4. Interactions should adopt **modern UX patterns** (such as universal swipe gestures, direct manipulation, and progressive disclosure) while keeping full button and keyboard parity.

## Decision

1. **Research-backed by default across features:** Habits, tasks, goals, recommendations, focus, reflections, and memory features must anchor their guidance in verified peer-reviewed studies or published meta-analyses, linking to authoritative sources (PubMed, PMC, or DOI). Implemented baseline: `js/domain/science-notes.js` and `js/ui/kit/science-note.js`, documented in [Scientific Research Basis](../research-basis.md).
2. **Temporary pause only (never permanent off):** In-app research notes may be snoozed for a bounded duration (`1`, `7`, or `30` days via `state.settings.scienceNotesPausedUntil`) and resume automatically afterward, so the rationale behind each practice stays accessible without nagging users during focused sessions.
3. **Locale-first, honest-fallback statistics:** Extending the Central + Locale Intelligence model from [ADR 0008](0008-modular-package-incubation.md):
   - When verified locale-specific research or real anonymized cohort data exists for the user's locale (e.g., `bn-BD`), mentors and stats cards surface it directly and cite the scope.
   - **Development-phase default locale:** While under active development, `state.settings.place.country` defaults to `"BD"` and `state.settings.palacePrefs.localeStyle` defaults to `"bn-roman"` (Romanized Bangla names such as *Uthan*, *Baranda*, *Bagan*, *Rannaghor*), switchable per screen to Bangla script (`"bn"`) or English (`"en"`).
   - **Scoped Coach AI prompt:** Features share only the context needed for that screen (e.g., `buildCoachPalacePrompt()` passes only locale, naming style, theme, and existing zones) rather than dumping unrelated personal data.
   - When local data is scarce or unavailable, transparently fall back to general/global research or benchmarks—**explicitly labeled as global/general**.
   - **No fabricated stats:** Never invent fake percentiles (e.g., synthetic *"top 5%"* or *"X% of users do this"* claims). Comparative user statistics are **planned** only behind real opt-in aggregated cohorts ([ADR 0005](0005-optional-cloud-accounts-and-social-feed.md)) with minimum sample-size guards (`minCohortSize`), offline-first root preserved.
4. **Living companion over static reading:** Mentors, pets, friends, and the garden translate research findings into warm, bite-sized, interactive moments—acknowledging effort, celebrating milestones, and explaining concepts step-by-step for beginners rather than dumping walls of text.
5. **Modern touch-first interaction patterns with parity:** Prefer contemporary interaction primitives (shared delegated gestures like `js/ui/kit/swipe.js`, direct SVG manipulation, clear field labeling, progressive disclosure, smooth reduced-motion-safe transitions) across all modules, always paired with accessible buttons and keyboard controls.

## Consequences

- **Positive:** Higher beginner trust and comprehension; culturally relevant guidance without misrepresenting global data as local; reusable, domain-pure infrastructure (`science-notes.js`, `swipe.js`) shared across modules.
- **Constraints:** Every citation requires verification before shipping; comparative percentiles stay hidden until backed by real data; UI components must avoid cluttering primary workflows with oversized prose.

## Related Documents

- [Evidence-First & Living UX Plan](../plans/evidence-living-ux-plan.md) (`type: working`)
- [Scientific Research Basis](../research-basis.md) (`type: explanation`)
- [Behavioral Engagement](../behavioral-engagement.md)
- [ADR 0005 — Optional Cloud Accounts & Social Feed](0005-optional-cloud-accounts-and-social-feed.md)
- [ADR 0006 — Cooperative Companion & Mentor Bonding](0006-cooperative-companion-and-mentor-bonding.md)
- [ADR 0007 — Living Companion Home & Meaningful Progression](0007-living-companion-home-and-meaningful-progression.md)
- [ADR 0008 — Modular Package Incubation & Vendoring](0008-modular-package-incubation.md)
