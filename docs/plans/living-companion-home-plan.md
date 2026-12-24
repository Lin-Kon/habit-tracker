---
id: living-companion-home-plan
title: Living Companion Home Implementation Plan
purpose: Sequence implementation of the garden, companions, learning, reflections, and non-productive home experience.
type: working
status: active
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: [plan-living-companion-home]
source_of_truth: true
created: 2026-12-22
completion_condition: Supersede this plan when the companion-home roadmap slices and transcript, reflection, planning, and commerce boundaries are implemented or replaced by a later accepted plan.
---

# Living Companion Home plan

This plan turns [ADR 0007](../adr/0007-living-companion-home-and-meaningful-progression.md) into bounded implementation slices. The roadmap catalog remains authoritative for deliverable status and acceptance criteria.

## Completed foundation

- Persistent garden state with seed-to-tree stages, care categories, and evidence history.
- Garden updates from habits, tasks, Memory Palace recall, applied Knowledge Bank ideas, rough days, and rest days.
- Explore Home mode with garden, pet, friend, Coach, and Memory Palace entry points.
- Selectable pet species with playful species-specific lines and forgiving care actions.
- Selectable authored friends with local deterministic chat replies and stored messages.
- Knowledge Bank placement into Memory Palace loci.
- Daily, weekly, monthly, and yearly reflection/planning direction documented in the roadmap.
- Visible Today reflection editor for all four periods.
- Visible draft period-plan editor with explicit approve/archive controls.
- Knowledge Bank Today panel with save, delete, apply, and Coach search actions.
- Deterministic Knowledge Bank retrieval command with explainable ranked matches.
- Explore Home with selectable pet species, forgiving care actions, friend roster, local chat, and ambient motion.
- Today friend transcript with sender labels and timestamps.
- Direct Memory Palace navigation for linked Knowledge Bank items.
- Visible Knowledge Bank editing (title, summary, notes, source, tags), delete confirmation, application tracking, and Coach search results.
- Garden season state (`growing` / `resting`), consistent pet display (emoji/name/type/mood), and dated recent growth history.
- Optional period-plan record linking UI (`goalIds`, `taskIds`, `habitIds`, `knowledgeIds`) with draft approval/archive controls.
- Non-mutating friend-specific recommendation styles (`friends/recommend`: `curious`, `playful`, `quiet`) with a `Suggest idea` action in Explore Home.
- Full garden evidence history view (kind badge, amount, reason, timestamp) inside `gardenCard()`.
- Goal and task link selectors (`goalId`, `taskId`) directly inside `knowledgeEditCard()`.
- Non-mutating mentor-shaped Coach recommendations (`mentor/recommend`) respecting the active mentor tone alongside the bounded friend roster in Explore Home.
- Purely cosmetic home inventory foundation (`js/domain/cosmetics.js`, `cosmetics/list|grant|equip` commands, and explained `Home style (cosmetic only)` selector in Explore Home) enforcing `cosmeticOnly: true` and ownership checks with free starter defaults.
- Fixed `knowledge/update` command to persist `tags`, `goalId`, and `taskId`.
- Per-pet memory (`garden.petMemories[type]`) and non-decaying central `garden.petBondPoints` counter, plus `pet` action (`mood: "petting"`) and `sleeping` rest state (`js/domain/garden.js`).
- Authored friend personalities & intent-aware deterministic replies (`js/domain/friends.js`: `curious`, `playful`, `quiet`).
- Unified Coach, Friends, and Pet chat dialog (`js/ui/coach-chat.js`, `styles/coach.css`) with scrollable companion tabs, mobile `100dvh` sheet layout, safe-area insets, `44px` touch targets, `16px` input font, and pet SVG/GIF media slots (`.cchat-pet-stage`). Inline friend messages removed from Explore Home and Today.
- Deterministic offline Coach backup (`js/domain/coach-offline.js`) grounded in live local habits, tasks, Knowledge Bank, garden state, techniques, and mentor tone.
- Content & media generation guideline for separate authoring chats: [companion-content-guidelines.md](../guides/companion-content-guidelines.md).
- Unit tests (`tests/companion-home.test.js`, 5/5 passing) and Playwright E2E coverage (`tests/e2e/companion-home.spec.js`).

## Next implementation slices

- **Cosmetic storefront groundwork (done):** `listCosmeticStore()` and provider-agnostic `createCosmeticCheckoutIntent()` added in `js/domain/cosmetics.js`, enforcing `cosmeticOnly: true` and blocking unknown/owned items with zero network calls.
- Optional future commerce/checkout provider adapter can plug into `createCosmeticCheckoutIntent()` when desired, preserving the `cosmeticOnly: true` invariant.

## Invariants

- No companion, garden, or commerce feature changes core records without user confirmation.
- Absence never destroys the garden, pet, friend bond, learning, or history.
- Numeric XP, garden growth, mentor bond, and Coach usefulness remain separate measures.
- Ambient presence is valuable without task completion.
- Visual effects respect reduced motion, quiet hours, accessibility, and local-first operation.
