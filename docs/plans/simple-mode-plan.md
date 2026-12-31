---
id: simple-mode-plan
title: Simple Mode Plan — Beginner-Friendly Layer for All 5 Screens
purpose: Specify a temporary, non-destructive starter presentation layer across Today, Plan, Discover, Memory Palace, and Coach without replacing the existing full screens.
type: working
status: working
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: []
source_of_truth: false
created: 2026-12-31
completion_condition: Implement the opt-out simple layer across all 5 primary tabs, verify with unit/e2e tests and a 2nd real-user walkthrough, then distill into docs/history/timeline.md.
---

# Simple mode plan (5 primary screens)

Grounded in the **1st informal user review** ([user-validation-study.md](user-validation-study.md), `2026-12-31`), where a first-time habit-tracker user loved **Promise**, **Memory Palace**, and the **Living Memory Tree** concept, yet felt *"too much going on across the whole app — too much writing, too many directions."*

## Core constraints (non-negotiable)

1. **Additive, never destructive:** Simple screens are a **temporary presentation layer** — they never replace, delete, or rewrite the existing full `home`, `plan`, `discover`, `palace`, or `guide` screens.
2. **Same data underneath:** Both `simple` and `full` modes read and write the exact same state slices (`habits`, `tasks`, `goals`, `promises`, `discoverCatalog`, `memoryPalaces`, etc.). Zero schema migration; nothing is lost when switching.
3. **Never trap the user:** Every simple screen offers a quiet, 1-tap **"Full view"** toggle (and a global switch in Settings). Users can also graduate per screen automatically once comfortable, with zero celebratory modal walls.
4. **Copy diet first:** Primary simple screens allow at most **one short line** of helper text per card. Explanations move behind an optional `?` / info tap.
5. **Respect `sw.js` budget:** Before adding 5 new UI modules, free precache headroom (currently `3495.7 / 3515.6 KiB`, ~20 KiB left) by moving low-frequency assets/admin modules to runtime cache-on-first-visit in `tools/shell-list.mjs`.

## The 5 primary screens (`simple` vs. `full`)

| Nav tab | View ID | Simple screen (beginner-friendly) | Existing full screen (unchanged) | Gentle unlock / exit trigger |
|---|---|---|---|---|
| **Today** | `home` | 1 calm focus/next-action card, compact checklist of today's items, 1-tap mood check-in, simplified Living Memory Tree preview | Full Today dashboard (date strip, utility bar, welcome, hero, routine, disclosures, banners) | User logs 3+ days, taps **Full view**, or expands a secondary card |
| **Plan** | `plan` | Single **"Add a plan"** input and unified list (no forced taxonomy upfront). Quiet link for **Promise** since it resonated immediately | 4-way split: `Habits · Tasks · Goals · Promises`, calendar, filters, caps, detail views | User creates 3–5 plans, taps **Split into 4**, or chooses **Full view** |
| **Discover** | `discover` | One simple search / idea feed with a single `+ Save` action and clean cards | Full Discover hub (filters, sort, view modes, `Bulk add`, `Select`, `Shelves`, taste analysis) | User saves 5+ items, taps **More tools**, or chooses **Full view** |
| **Memory Palace** | `palace` | Opens straight into 1 **default palace** map with a single **"Add a pin"** prompt and 1-tap recall | Full Palace Studio (multi-palace creation, template catalog, custom SVG templates, zones, shelves) | User places & recalls 2+ pins, taps **New palace**, or chooses **Full view** |
| **Coach** | `guide` | Clean single-prompt chat/reflection box + 2–3 short starter chips (no long instruction blocks) | Full Coach & companion hub (dialogue modes, context inspector, advanced panels) | User sends 2–3 messages, taps **Full view**, or opens Settings |

## Minimal implementation architecture

- **State flag (UI preference in `state.settings`):**
  - Default `uiMode: "simple"` for brand-new empty profiles (existing profiles keep `"full"` so returning users are never surprised).
  - Optional per-screen override map (`unlockedScreens: { home, plan, discover, palace, guide }`) so a user can graduate **Plan** or **Palace** independently without expanding everything at once.
- **Routing seam:**
  - Keep existing full view functions untouched (`view-home`, `view-plan`, `view-discover`, `view-memory-palace`, `view-guide`).
  - Route through small companion renderers only when `isSimpleScreen(viewId)` is true:
    - `simple-home.js`
    - `simple-plan.js`
    - `simple-discover.js`
    - `simple-palace.js`
    - `simple-guide.js`
- **Quiet reveals:** When a screen unlocks (or the user clicks **More / Full view**), show the new controls cleanly with at most a 1-line toast — no blocking tour modals or walls of text.

## Suggested build order

1. **Free `sw.js` headroom** — move secondary/admin files out of the install-time precache list in `tools/shell-list.mjs` (already runtime-cached on first visit by `tools/sw.template.js`).
2. **Add mode preference helper** — `isSimpleScreen(screen)` + `setScreenMode(screen, mode)` with unit tests.
3. **Ship `simple-plan` + `simple-discover`** — lowest risk, directly validates the user's Plan-first and Discover-first ideas.
4. **Ship `simple-home` (Today) + `simple-palace` + `simple-guide`** — declutter Today & open straight into the default Palace.
5. **Re-test with a fresh first-time user** (empty state, no live coaching) and log results in [user-validation-study.md](user-validation-study.md).
