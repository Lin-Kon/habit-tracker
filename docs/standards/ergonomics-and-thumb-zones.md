---
id: ergonomics-and-thumb-zones
title: Ergonomics, Thumb Zones & Gesture Placement Standard
purpose: Define motor-control psychology, thumb-reach zones, swipe rules, and action placement across phone and laptop viewports.
type: standard
status: active
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: [ergonomics, thumb-zones, touch-targets, gesture-placement]
source_of_truth: true
---

# Ergonomics, thumb zones & gesture placement

This standard translates human motor psychology and one-handed reach mechanics into concrete placement rules for **Life OS** across mobile phones, tablets, and laptops. Pair it with [Life OS Visual and UX Standard](ui-ux.md) and [UI Implementation Guide](ui-implementation.md).

## 1. Why finger movement dictates layout

People do not interact with screens evenly. Nearly half of phone interactions happen one-handed with the thumb pivoting from the bottom corner of the palm, while two-handed and laptop users scan top-to-bottom and anchor on edges.

Six established ergonomics laws and research findings govern where every action belongs:

- **Fitts's Law (Paul Fitts, 1954 — size & distance)**: Time to acquire a target rises logarithmically with distance from the resting pointer/thumb and drops with target width ($MT = a + b \log_2(1 + D/W)$). Frequent actions must sit **close to the resting zone** and stay **generously sized** (minimum `44×44px` tap area on touch, `36×36px` visual minimum with padding). Wide bottom-edge buttons (`‹ Previous` / `Next ›`) are faster and less error-prone than small header steppers.
- **Natural thumb arc (Steven Hoober's mobile research)**: Observational studies found roughly **49% of phone users operate one-handed**, pivoting the thumb from the bottom corner of the palm:
  - **Green zone (Easy / Natural)**: Lower third and center-right (right-handed) or center-left (left-handed). Zero grip adjustment needed.
  - **Yellow zone (Stretch)**: Middle third and opposite lower edge. Comfortable for secondary browsing and occasional taps.
  - **Red zone (Ow / Hard)**: Top corners and far top edge. Requires regripping the phone, risking fatigue or drops.
- **WCAG 2.2 gesture parity & target rules**:
  - **SC 2.5.1 (Pointer Gestures)**: Every multipoint or directional swipe gesture must have a **single-tap button equivalent** (`‹` / `›`, `← Prev` / `Next ›`) for keyboard, mouse, and switch users.
  - **SC 2.5.2 (Pointer Cancellation)**: Trigger actions on `touchend` / `click` (not `touchstart`) so users can slide off to cancel an accidental tap.
  - **SC 2.5.8 (Target Size)**: Maintain comfortable spacing and hit areas so adjacent buttons are never mis-tapped.
- **Hick's Law (decision speed)**: Reaction time increases with the number and complexity of visible choices. Keep **one** primary action prominent per card or dialog and tuck rare/destructive actions (`Edit`, `Defer`, `Archive`, `Delete`) inside the `⋯` overflow menu.
- **Jakob's Law (muscle memory & spatial consistency)**: Users spend most of their time in other apps, so familiar anchors belong in expected corners across screens (Back top-left, overflow `⋯` top-right, persistent nav and sibling paging at the bottom edge).
- **Default-on ergonomics with user override**: Because visible thumb-zone controls aid discoverability and accessibility, controls like the bottom prev/next bar **default ON** (`state.settings.showBottomPager !== false`). Power users who prefer swipe-only browsing or extra vertical space can hide it in **Plan → Settings**.

## 2. Mobile thumb-zone map (portrait `< 768px`)

| Zone | Screen region | What belongs here | What does NOT belong here |
|---|---|---|---|
| **Easy (Green)** | Bottom bar + lower 35% of screen | Primary navigation tabs, sticky sibling pager (`‹ Prev` / `Next ›`), primary check-in CTA in dialogs/sheets, swipe gestures anywhere in the scroll surface | Destructive deletes without confirmation, rare settings |
| **Stretch (Yellow)** | Middle band (scroll content) | Clickable cards, inline checkboxes, subtask toggles, progress bars, quick-filter chips, full-surface horizontal swipe (`data-pd-swipe`, `data-mp-zone-swipe`) | Tiny icon-only hit targets under `32px`, densely packed action buttons |
| **Hard (Red)** | Top corners (`0–64px` from top) | Back navigation (`← Section`), page title, read-only status badges, `⋯` overflow menu for low-frequency or destructive actions (`Archive`, `Delete`, `Cancel`) | High-frequency check-ins, primary Prev/Next stepping after scroll |

**Right vs. left hand neutrality**: Center-balanced bottom bars (`Prev` left, `1 / N` center, `Next` right) and full-width horizontal swipe work symmetrically for both left- and right-handed users.

## 3. Desktop & laptop pointer rules (`>= 768px`)

On laptops, there is no palm pivot—users navigate with a trackpad or mouse and scan in an **F-pattern**:

- **Center the canvas**: Keep main content centered (`margin-left: auto; margin-right: auto`) rather than hugging the left sidebar so gaze and pointer stay aligned.
- **Put primary card actions on the right rail**: On wide **Details** cards (`>= 520px`, `.los-gal-grid:not(.is-compact)`), dock the action control (`Check in`, `Complete`, `+1 Log`) vertically centered in a right-hand rail instead of wasting a full bottom strip.
- **Use two-column sticky sidebars on detail pages (`>= 960px`)**: Primary content (`.pd-main`) sits left; secondary metadata/links/history (`.pd-side`) stays `position: sticky; top: 16px` on the right so context never scrolls away.
- **Hover affordances**: Highlight the clickable surface and subtle action tint on `:hover` and `:focus-visible`, without hiding essential controls behind hover-only states (touch laptops still exist).

## 4. Swipe gestures & scroll safety

Gestures accelerate repeat browsing, but **must never hijack vertical scrolling or native form controls**:

- **Always use the shared helper**: Register delegated gestures through `js/ui/kit/swipe.js` (`onSwipe`).
- **Required guards (built into `swipe.js`)**:
  - Passive `touchstart` / `touchend` / `touchcancel` listeners (never block scroll frame rate).
  - Horizontal dominance check (`|dx| > |dy| * 1.25`).
  - Minimum travel threshold (`48px`) and max duration (`800ms`).
  - Ignore touches starting inside `input, textarea, select, option, button, a, label`.
- **Whole-surface attachment**: Attach swipe attributes to the **entire scrollable detail/region container** (e.g., `.pd-shell[data-pd-swipe]`), never solely to a small top header card—users scroll down with their thumb and swipe where their finger already rests.
- **Always pair with visible buttons**: Every swipe gesture must have an accessible button equivalent (`‹` / `›`, `← Prev` / `Next ›`) for desktop pointers, keyboard users, and screen readers.

## 5. Action placement matrix by component

| Action type | Frequency | Preferred placement | Implementation pattern |
|---|---|---|---|
| **Open entity detail** | Very high | Whole card/row clickable (no redundant `Details ›` button) | `.los-gal-card-hit` / `.los-gal-row-hit` with `data-plan-detail` |
| **Quick check-in / complete** | Very high | **List**: trailing right edge; **Grid (2-col)**: compact `PLAN_ICONS.check` + text bottom bar; **Details (`>= 520px`)**: right-hand rail | `data-hab-checkin`, `data-task-checkin`, `data-promise-checkin` → global `openCheckInDialog` |
| **Browse previous / next item** | High | Full-surface horizontal swipe + universal bottom pager bar (default ON, hideable in **Plan → Settings**); compact `‹ 1/N ›` header stepper on desktop | `onSwipe` + `bottomPager` (`js/ui/kit/bottom-pager.js`) in `plan-detail.js` & `palace-zones.js` |
| **Back to section** | Medium | Top-left of detail header | `data-plan-detail-back` |
| **Edit / Defer / Pause / Archive** | Low–medium | Inside `⋯` overflow menu in detail header (top-right) | `overflowMenu` |
| **Delete / Cancel** | Rare / Destructive | Inside `⋯` overflow menu with two-tap arming or confirmation dialog | `overflowMenu` + `ui.armed` / `confirmDialog` |
| **Primary form confirm (`Save`, `Mark done`)** | High in dialogs | Bottom-right of modal action row (opposite `Cancel`) | `.cid-actions` inside `openFormDialog` |

## 6. Anti-patterns to avoid

- **Swipe attached only to the header card**: Stops working the moment a user scrolls down to read notes or subtasks.
- **Only putting `‹` / `›` buttons at the top**: Forces a scroll-back-to-top tax after finishing each item.
- **Redundant `Details ›` buttons on clickable cards**: Adds visual noise and steals space from real actions.
- **Oversized circular checkboxes in compact 2-column grids**: Crowds titles and looks unbalanced; use `PLAN_ICONS.check` + short label (`Check in` / `Done`) inside `.los-gal-grid.is-compact`.
- **Full-width bottom action strips on wide Details cards**: Wastes ~44px of vertical height per card; dock the action in the right rail at `>= 520px`.
- **Hidden swipe-only navigation**: Always pair touch gestures with labeled `‹` / `›` buttons.
- **Multiple competing swipes**: Never nest conflicting horizontal swipe handlers (e.g., avoid wrapping Calendar's week/month swipe inside a tab-switching swipe).

## 7. Quick checklist for new screens & cards

1. Can a one-handed phone user complete the main task inside the lower 35% of the screen?
2. Is every tap target at least `36–44px` tall with breathing room from destructive actions?
3. If the screen supports horizontal stepping, is `data-*-swipe` attached to the full scrollable shell **and** paired with visible `‹` / `›` buttons?
4. Are rare/destructive actions tucked into `⋯` overflow menus rather than stuffed onto list rows?
5. On laptop viewports (`>= 960px`), does the layout use horizontal width intentionally (centered frame, right-rail card actions, sticky detail sidebar) without leaving dead whitespace?
