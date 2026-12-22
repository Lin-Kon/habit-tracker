---
id: chat-handoff-life-os-companion
title: Chat Handoff — Life OS Companion Home
purpose: Carry current product decisions, implementation state, and verification work into a new chat.
type: working
status: active
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: []
source_of_truth: false
created: 2026-12-22
completion_condition: Remove or archive after the next chat has loaded and confirmed the companion-home context.
---

# Chat handoff: Life OS companion home

## Product direction

- Coach is the central coordinator; mentors, friends, pets, garden, and Memory Palace provide distinct voices and experiences.
- Cooperative Companion is the default mentor. Intensity may recommend another mentor; the user chooses.
- Life OS is a personal home, not only a responsibility dashboard. Returning without completing tasks is valid.
- Features carry meaningful psychological/philosophical roles grounded in user records: tasks/agency, habits/continuity, Memory Palace/understanding, roots/foundations, companions/belonging, home/return, seasons/change and recovery.
- Garden roots represent durable foundations and grow through repeated sustainable evidence, not a single perfect day.
- Pets/friends and any commerce remain optional and non-punitive. Purchases may be cosmetic only; no paid productivity, emotional access, faster trust, essential records, or punishment relief.
- Daily, weekly, monthly, and yearly reflection and planning are supported as user-controlled horizons. Coach suggestions are drafts; no automatic record changes.

## Implemented in this worktree

- Task domain and create/update/complete commands; open tasks appear on Today.
- Knowledge Bank state, create/update/delete/apply, deterministic retrieval, Today controls, Memory Palace placement, and link back to Palace.
- Garden state and evidence history; habits add water, tasks sunlight, recall/application nutrients, recovery/reflection roots; tree species and pet selection/care.
- Explore Home with garden, pet, friend roster, local deterministic chat, and ambient CSS motion with reduced-motion handling.
- Daily/weekly/monthly/yearly reflections and draft period plans; edit/status commands and reflection-to-plan suggestions/actions.
- Friend transcript card, plan links metadata, and visual garden metrics.
- ADR 0007, companion-home plan, roadmap catalog entries, and product/behavior documents.
- A focused domain test and a Playwright test were added.

## Verification and known issue

- User reported `npm run check` passed earlier, before the most recent test additions.
- Syntax and diff checks were run repeatedly.
- CSS audit passed after fixing component rules to stay inside `@layer components`.
- A prior focused Playwright attempt timed out because friend form markup lacked the expected ID. Markup and handler were fixed afterward. The latest Playwright `.last-run.json` says `passed` with no failures, but confirm it corresponds to the newest run before relying on it.
- Run `npm run check:all` to verify unit and E2E suites together. Run `npm run css:audit -- --summary` and `npm run docs:check` after any further edits.
- Garden resting-season visual was attempted but not completed; `lastCareAt` is present in garden updates, while the garden card does not yet show a season state.

## Next work

1. Run `npm run check:all`; fix failures before adding features.
2. Add focused E2E coverage for Knowledge Bank create/apply/search/Palace placement and plan approval.
3. Finish the garden history/season display and make pet state visible/consistent.
4. Improve period-plan UI for linking existing records; links currently exist in model but no picker UI.
5. Finish Knowledge Bank editing for notes/source/tags and add confirmation for delete.
6. Add friend-specific recommendation styles and preserve user control.
7. Update this handoff and the living companion plan as work progresses.

## Primary references

- [ADR 0007](../adr/0007-living-companion-home-and-meaningful-progression.md)
- [Living Companion Home plan](living-companion-home-plan.md)
- [Product features](../features.md)
- [Behavioral engagement](../behavioral-engagement.md)
- [Roadmap catalog](../roadmap/README.md)
