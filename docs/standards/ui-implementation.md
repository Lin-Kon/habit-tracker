---
id: ui-implementation-guide
title: Life OS UI Implementation Guide (Agent Execution Rules)
purpose: Provide concrete examples, anti-patterns, decision rules, distinct area compositions, and acceptance criteria for AI agents building or modifying Life OS screens.
type: standard
status: active
owner: product
audience: [agent, developer, maintainer]
authoritative_for: [ui-implementation]
source_of_truth: true
---

# Life OS UI Implementation Guide

This guide owns **agent execution rules**: how to translate product intent into concrete Life OS UI without repeating the visual contracts or CSS mechanics owned elsewhere.

### Document boundaries (zero overlap)

| Document | Sole owner of | Does NOT own |
|---|---|---|
| [CSS System Standard](css.md) | Layers, stylesheet ownership, tokens, selectors, fallbacks, static CSS audits | Product/UX intent, area layouts, JS markup recipes |
| [Structure & Navigation Standard](structure-and-navigation.md) | Domain separation, ownership, JSON-to-API readiness, content-pack seams, 6-tier navigation & anti-tunnel rules | CSS mechanics, visual token tables, code snippets |
| [Visual & UX Standard](ui-ux.md) | Principles, visual directions, semantic token meaning, 4-tier hierarchy, 4-level overflow menu contract, accessibility intent | CSS cascade mechanics, code snippets, anti-pattern catalogs |
| **UI Implementation Guide** *(this file)* | Distinct area compositions, primitive decision rules, concrete code examples, recurring AI anti-patterns, pre-handoff checklist | Token tables, cascade rules, duplicating UX prose |

## 1. One identity, distinct area compositions

Life OS shares one recognizable identity across screens (tokens, typography, 4-tier button hierarchy, uniform overflow placement, quiet badges, `listToolbar()`). Do **not** render every screen as an identical stack of bordered cards—match the composition to the primary job:

| Area | Primary user job | Preferred composition | Avoid |
|---|---|---|---|
| **Today** | Orient quickly & act next | Editorial daily home: compact hero moment + one focal action + quiet horizontal life-strip links | Wall of equal-weight dashboard boxes or full habit catalog |
| **Insights** | Read evidence & denominators | Analytical canvas: wide chart/summary bands with clear units, tabular numerals, and inline comparison notes | Decorative KPI cards without baselines or nested card stacks |
| **Memory Palace** | Spatial recall & dense stop management | Gallery grid/list with calm top toolbar; inside a palace, split map/ledger workbench or distraction-free review mode | Permanent pill rows, hero-card clutter, or burying overflow below subtitles |
| **Coach** | Converse, reflect, calibrate next steps | Focused conversational stream with restrained companion framing and lightweight prompt chips | Treating Coach like a dense CRUD table or loud notification feed |
| **Planning** | Shape goals, routines, future horizons | Timeline / roadmap bands with clear parent-child indentation and milestone progress rails | Disconnected cards that hide sequence or dependencies |
| **Habits** | Fast daily check-ins & light editing | Scannable list rows with stable right-aligned check controls and inline expansion | Heavy card chrome around every single habit row |
| **Calendar** | Spot density, rest days, sequence | Time-grid / agenda rhythm where whitespace and off-days stay calm and neutral | Alarm styling for normal rest days or tall multi-line event cards |
| **Settings** | Find and adjust preferences safely | Grouped `<details>` disclosure sections with current-value badges and plain descriptions | Flat walls of ungrouped toggles or modal-only simple switches |

### Screen archetypes (App Home vs. Browse vs. Entity Detail)

Whenever a feature has both a collection screen and a single-item screen (e.g., Memory Palaces, Goals, Plans, Habits, Notes), follow these repeatable archetypes instead of inventing a new header or toolbar layout:

| Slot | **Browse / Index page** *(collection)* | **Entity / Detail page** *(single item)* |
|---|---|---|
| **Above card** | *(none)* | Back link (`‹ All <Entities>`) outside and above the header card |
| **Header left** | Screen title (`h2`, e.g. *Memory Studio*) | Entity `h2` + passive `.los-badge` status |
| **Header right** | `[+ New <Entity>]` + optional `[⋮]` | `[Primary task CTA, e.g. Review (N)]` + optional `[⋮]` |
| **Header body** | 1-line summary + aggregate counts | 1-line description (and optional summary/queue bar) |
| **Overflow `⋮`** | Collection-level utilities only (e.g. *Import*, *Generate sample*) | Entity-level management only (*Rename*, *Edit details*, *Set as Home*, *Duplicate*, *Archive*, *Delete* last) |
| **List controls** | `listToolbar()` **outside the hero**, directly above the grid/list | Scoped `listToolbar()` directly above child items (e.g. stops/steps) |
| **Heavy libraries** | Collapsed `<details>` section below user items | Not on the detail page; link or open via modal |

**Single cohesive page identity (no bolted-on pages):** A page's hero must accurately encompass *everything* on that page. Never present a page as holding only one item type if scrolling reveals unrelated libraries or tools underneath — either separate secondary collections into explicit tabs/views, or introduce the full scope in the hero subtitle and give each collection its own clear peer section heading.

**App Home (`Today`)** is neither a Browse page nor an Entity Detail page — keep it focused on the current moment, one next useful action, and lightweight links into each area's Browse page.

## 2. Primitive decision rules

Apply the contracts in [ui-ux.md](ui-ux.md) §10 using these exact repo primitives:

- **Search, filter, sort, or view toggle on any list** → `listToolbar(config)` (`js/ui/kit/list-toolbar.js`, `.los-toolbar` in `styles/components.css`) placed **directly above the list it controls** (outside the hero card). All four slots are optional and driven by standard `data-*` attributes: a borderless/tinted `type="search"` input with leading icon and conditional clear `×`, an icon-only `.btn-ghost` funnel trigger with active-count badge opening a reset `<details class="los-tb-popover">` menu (auto-positioned via `positionToolbarPopover()` with outside-click and `Escape` close), a quiet borderless `<select aria-label="Sort items">`, and a compact icon-only `.btn-ghost` view toggle (`list` / `cards` / `compact` with `aria-pressed`). Use `applyListQuery(items, opts)` for pure client-side search/filter/sort. Integrated first on Memory Palace (gallery, workbench header/ledger, Room Scenarios & Zone Layouts, and SVG template catalog).
- **Overflow menu trigger** → follow the 4-level placement and inclusion rules in [ui-ux.md](ui-ux.md) §10; omit when an object has no supported secondary actions.
- **Quick-create or edit form from `⌘K` or a distant trigger** → export each form builder once, mount it inline on its owning view or inside `openFormDialog()` (`js/ui/kit/dialog.js`, modeled on `confirm.js`), and close with `closeActiveFormDialog()` on save. For inline reveals that stay on the page, call `scrollIntoView({ behavior: "smooth", block: "center" })` and focus the first field instead of passing `preventScroll: true`.
- **Heavy template/reference browser** → closed `<details class="los-card ...">` by default with title + 1-line summary.
- **Destructive or consequential confirmation** → `confirmDialog()` (`js/ui/kit/confirm.js`), never native `confirm()`.
- **Async action guard & feedback** → `runBusy(el, fn)` (`js/ui/kit/ui-kit.js`) and `toast()` (`js/ui/kit/toast.js`).
- **Visual time/schedule canvases (balance ring, left-stripe blocks, mini-timeline thumbnails, interactive empty slots)** → follow the contracts in [ui-ux.md](ui-ux.md) §4 & §6 (first implemented in `js/ui/views/view-routine.js` and `styles/routine.css`); use only positioning/geometry inline styles in JS (`top`, `height`, `width`, `stroke-dasharray`, `stroke-dashoffset`) and keep solid `background`/`border` fallbacks beside any `color-mix()` tint per [css.md](css.md).

## 3. Concrete examples

### Uniform screen header (toolbar outside the hero)
Target glyph is vertical dots (`⋮`) with a `44×44px` interactive area per [ui-ux.md](ui-ux.md) §10:

```js
html`
  <div class="los-card mp-wb-header">
    <div class="mp-wb-top">
      <h2 class="mp-wb-title">Memory Palaces</h2>
      <div class="mp-wb-actions">
        <button type="button" class="btn primary" data-mp-toggle-create>+ New Palace</button>
        <details class="mp-more-menu">
          <summary class="btn-ghost mp-menu-btn" aria-label="More options for Memory Palaces" title="More options">⋮</summary>
          <div class="mp-menu-pop" role="menu">
            <button type="button" role="menuitem" class="mp-menu-item" data-mp-quick-sample="400">Generate 400-stop sample</button>
          </div>
        </details>
      </div>
    </div>
    <p class="muted mp-subtitle">Concise context line.</p>
  </div>
  ${listToolbar({ /* placed OUTSIDE the hero, directly above the list */ })}`
```

### Runtime popover positioning vs. inline style rules
`listToolbar()` calls `positionToolbarPopover()` on native `toggle` events to place `.los-tb-popover` near its `<summary>` trigger (`position: fixed; z-index: 60`), flipping horizontally/vertically and clamping inside a `12px` viewport margin, with outside-click and `Escape` dismissal.
- **Allowed:** JS-computed runtime geometry (`left`, `top`, `right`, `bottom`, `position`) for dynamic floating popovers.
- **Forbidden (per [css.md](css.md) §1):** decorative inline styles (colors, gradients, `box-shadow`, `backdrop-filter`).

## 4. Anti-patterns (single owner — do not ship)

| Anti-pattern | Why it fails | Fix |
|---|---|---|
| Toolbars inside hero cards | Competes with the title and primary CTA; wraps messily | Place `listToolbar()` outside the hero, directly above the list |
| Ignoring secondary list surfaces | Leaves gallery, scenario, or template lists unsearchable | Audit every list-type view on the screen, not just the detail table |
| Bordered button / pill soup | Creates crowded, dated visual noise ("lost at open sea") | Default to `.btn-ghost` and fold filter pills into a `<details>` popover |
| Wrapping overflow below the subtitle | Breaks scanning and creates inconsistent header geometry | Keep title/back link + `[CTA] [⋮]` in one `flex-wrap: nowrap` top bar |
| Hardcoded popover edge alignment | Clips off-screen or jumps to the opposite side on mobile | Let `positionToolbarPopover()` measure trigger & viewport bounds |
| Unreset `<details>` triggers | Inherits global card borders, shadows, Glass blur, and chevrons | Reset `.los-tb-popover` / `.mp-more-menu` including Glass surface mode |
| Search without clear / filter without reset | Traps users in a filtered state | Show `×` clear when non-empty and one-click reset inside active filter menus |
| Silent off-screen actions | Clicking a filter pill or control changes content below the fold with no visible feedback, making the app feel broken | Show immediate in-place feedback (active state + count/note), toggle off cleanly on second click, and scroll the target region smoothly into view |
| Unexplained domain jargon | Status labels like *New*, *Learning*, *Due*, *Overdue*, *Leeches*, or *Mastered* confuse first-time users | Add plain-English `title` tooltips and a concise inline note when selected |
| Identical card grids on every screen | Makes distinct Life OS areas feel repetitive and flat | Follow the area composition table in §1 |

## 5. Pre-handoff acceptance checklist

- [ ] Single primary CTA per screen/header; secondary controls use `.btn-ghost`.
- [ ] Structure & navigation obey [structure-and-navigation.md](structure-and-navigation.md): no nested tabs (max 1 in-page tab level), no pass-through wrapper screens, primary actions reachable in 1–2 taps, and writes go through `dispatch()` / `*-commands.js`.
- [ ] Overflow menu (if present) obeys [ui-ux.md](ui-ux.md) §10: attached to its owning object, top-right/row-right (never bottom-right), primary/frequent actions visible outside, only object-relevant items inside, destructive last with confirmation, working on mobile, desktop, and keyboard.
- [ ] Every touched list-type surface uses `listToolbar()` **above its list**, with working clear `×` and filter reset.
- [ ] Every interactive filter/jump action produces immediate feedback in the current view (plus smooth scroll when results sit below the fold), and domain terms carry beginner-friendly hints.
- [ ] Popovers open adjacent to their trigger, clamp inside the viewport below `560px`, and close on outside click and `Escape`.
- [ ] Area layout matches §1 instead of generic nested cards.
- [ ] Static CSS rules in [css.md](css.md) §10 pass; CSS (`node tools/build-css.mjs`) and SW (`node tools/build-sw.mjs`) rebuilt when styles/assets changed.
- [ ] `npm run check` passes cleanly (ask the user to run `npm run e2e` for visual verification across themes and surfaces).
