---
id: ui-ux-design-system
title: Life OS Visual and UX Standard
purpose: Define user-facing visual and interaction contracts for Life OS screens and reusable components.
type: standard
status: active
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: [ui-ux-design]
source_of_truth: true
---

# Life OS Visual and UX Standard

This standard owns visual meaning, user-facing appearance, and screen behavior. The [CSS standard](css.md) owns CSS structure, token mechanics, stylesheet ownership, and validation. Source and tests remain authoritative for implementation; this document marks behavior as implemented only where it was inspected.

## 1. Philosophy and principles

Life OS is a private, local-first personal companion for noticing, acting, learning, and continuing through change. Its interface should feel present and responsive, with a recognizable point of view, humane feedback, and legible evidence. Apply these principles:

1. **Continuity over streak cliffs:** a missed day remains recoverable; do not frame it as a personal failure.
2. **Agency over coercion:** state consequential outcomes before commitment, make choices understandable, and avoid deceptive urgency.
3. **Evidence over claims:** distinguish recorded facts, estimates, and suggestions. Never imply that a statistic proves more than its data supports.
4. **Calm hierarchy:** make the current task and next useful action easier to find than decoration, filters, or secondary metrics.
5. **Local-first trust:** communicate offline, storage, sync, and optional AI states accurately. Core actions must not appear to depend on a connection.
6. **Accessible by construction:** preserve keyboard, screen-reader, text scaling, contrast, and reduced-motion behavior in every visual direction.
7. **Personality with purpose:** companion voice, visual identity, and feedback should make the product feel cared for and recognizable while keeping user agency and task clarity primary.

## 2. Brand and visual language

The brand archetype is **The Quiet Instrument**: personal, grounded, evidence-led, and adaptive. “Quiet” describes how the interface protects attention; it does not mean impersonal or emotionally blank. The implemented baseline uses a botanical palette, Bricolage Grotesque with system fallbacks, rounded cards, semantic accents, and restrained shadows. Companion personality should be felt through consistent voice, presence, small moments of recognition, and coach identity. Avoid sterile extremes and ornamental effects that compete with content. Do not require a particular emotional response from users.

### Visual directions

These are composable directions, not six independent themes. Theme selects light/dark/HUD palette; surface selects component material; accent selects the primary accent. Settings and root application currently expose the values noted below.

| Direction | Identity and appropriate use | Boundaries and interaction |
|---|---|---|
| **Botanical Paper** (`theme=light`) | Warm, pale botanical canvas for daylight and high legibility. | Use the normal semantic palette and restrained card separation. Do not imply physical paper texture unless an implemented style supplies it. Respect selected surface and accent. |
| **Botanical Forest** (`theme=dark`) | Deep green, low-glare palette for dark environments. | Preserve readable text and semantic differentiation; avoid turning all content into glowing neon. Surface and accent remain independently selectable. |
| **Bioluminescent HUD** (`theme=hud`) | Dark instrument palette with green grid atmosphere and restrained luminous emphasis. | Implemented root theme overrides base palette and sets grid background variables. Use glow only for emphasis, never as the sole state cue. Contrast, patterns, and reduced motion still apply. |
| **Tactile Bento** (`surface=bento`, default) | Quiet, bounded cards and compact modular grouping. | Default surface variables use opaque card fill, hairline border, standard radius, and ordinary shadows. Interaction states must remain visible without motion. |
| **Liquid Glass** (`surface=glass`) | Translucent, layered treatment for a more atmospheric interface. | Implemented surface variables affect broad card/button groups and background tint, with a blur fallback. Avoid asserting that glass is limited to dialogs: current selectors apply it to cards, habits, navigation, overlays and other components. Reduce translucency or provide solid fills where text contrast is uncertain. |
| **Hardware Instrument** (`surface=hardware`) | Compact, tactile control-panel treatment with stronger borders, inset highlights, and pressed depth. | Surface variables alter shared card/button geometry and pressed state. Do not use depth as the only indication of activation; avoid decoration that masks focus or disabled state. |

The settings UI currently offers `auto`, `light`, `dark`, `hud`; `bento`, `glass`, `hardware`; and `moss`, `ocean`, `plum`, `terracotta`, `slate`. Botanical Paper/Forest are labels for light/dark, not separate surface settings. No additional theme names are implied.

### Companion and coach personality

Life OS should feel like a continuing relationship with a personal companion, not a collection of neutral utilities. Coach and mentor characters are the main carriers of this personality. Their recognizable identity should be consistent across conversation, guidance cards, empty and recovery states, and any future themed appearance. Personality is product direction; the inspected Settings contract does not currently expose mentor-linked themes, so those are **planned**, not implemented.

When mentor-linked themes are introduced:

- Let the user choose a coach or mentor identity and whether its visual expression is active. Keep a neutral/default appearance available.
- Express personality through a bounded identity layer such as portrait or avatar, voice and copy tone, a small signature accent, and restrained contextual motifs. Keep core semantic colors, status meanings, and control behavior unchanged.
- Keep the selected mentor recognizable across screens without making every surface a character illustration or turning the app into a feed.
- Let personality affect greetings, encouragement, reflection prompts, and contextual coaching. Do not let it obscure task labels, evidence, warnings, privacy state, or user-authored content.
- Make switching or muting a coach straightforward. Do not imply that a character is a real person, has feelings, or is disappointed when the user disengages.
- Preserve accessibility settings and system preferences. A personality theme cannot lower contrast, hide focus, add essential motion, or make semantic states depend on its signature colour.

Mentor identity and visual-theme choice are related but distinct: a mentor can have a characteristic expression across light/dark and surface modes. If a future preset bundles them, describe the bundle as a user-selectable presentation preset and allow accessibility preferences to take precedence. Do not silently change the current `theme`, `surface`, or `accent` settings contract.

The proposed personality-to-visual translation (Kael, Dr. Aris Vane, Lila, Silas) is tracked as a deferred draft in [Companion visual direction & Today Coach hub](../plans/companion-visual-direction.md#personality-to-visual-map-planned).

### Relationship and presence contract

The companion may refer to remembered context only when that context is present in the app’s local state and relevant to the current task. A return after absence should offer a neutral re-entry and a useful next step, never ask the user to account for the absence. Acknowledgement should be specific to recorded actions, not fabricated emotion or claims of personal awareness. Closeness can change how familiar the wording feels, but cannot remove factual clarity, consent, or the user’s ability to pause or reset the experience.

The inspected implementation already stores mentor tone, closeness, honesty, and shared-secret count in `mentorState`; settings expose four tones and reactions for more-direct/gentler calibration. A separately customizable mentor name, avatar, and colour also exists. The product direction adds a separate cooperative default character and a selectable mentor roster, but neither that character nor the four narrative identities are selectable as such in the current Settings UI. Bond-linked visual evolution is also not implemented. Treat those as planned work. Do not describe closeness as AI memory or as a claim of real mutual attachment.

The planned **Cooperative Companion** storyboard and acceptance case live in [Companion visual direction & Today Coach hub](../plans/companion-visual-direction.md#first-end-to-end-design-prototype-planned).

## 3. Theme, surface, accent, and semantic colour

Theme, surface, and accent are separate user preferences. `auto` follows the device colour preference; explicit light and dark select their respective palettes; HUD is an explicit dark palette. Surface changes material variables and may style multiple component classes. Accent changes the primary `--moss` token; it does not recolour every semantic token. The defaults are `auto`, `bento`, and `moss`.

| Meaning | Token | UX contract |
|---|---|---|
| Canvas, card, text, secondary text, divider, missed/resting surface | `--bg`, `--card`, `--ink`, `--mute`, `--line`, `--miss` | Maintain readable contrast and distinguish the page canvas from grouped content. `--miss` is neutral, not an alarm. |
| Primary action and focus | `--moss` | Brand/action accent; user accent presets replace this token. |
| Completion | `--emerald` | Positive recorded completion, paired with text/icon/shape cues. |
| Direction and memory | `--indigo` | Goals, milestones, memory-related emphasis where implemented. |
| Guidance and caution | `--amber`, `--warn-*` | Guidance or caution, not proof of urgency. |
| Schedule sensitivity | `--pink` | Scheduling/recovery distinctions where implemented; never failure by implication. |
| Destructive or genuine error | `--danger` | Reserve for actual destructive actions and errors; not default emphasis. |

The concrete light/dark values and fallback declarations are owned by `styles/tokens.css`; do not copy them into feature CSS or this standard. Colour never carries state alone: pair it with a label, icon, shape, pattern, or other discernible cue.

## 4. Typography

The inspected base uses Bricolage Grotesque, then system UI fallbacks, at `1.45` body line-height. Headings use bold weights and modest negative tracking; timer numerals, durations, percentages, and time-axis labels use tabular alignment (`font-variant-numeric: tabular-nums`) so comparative columns stay aligned. The dyslexia preference switches to Atkinson Hyperlegible with increased spacing and line-height. Preserve user text scaling (settings currently offer 90%, 100%, 115%, and 130%).

Use hierarchy consistently: screen title, section title, primary content, supporting explanation, then metadata. Keep metadata secondary but readable; do not encode important instructions only in small muted text. Avoid prescribing a new type scale: exact component sizes remain in CSS and should be changed only with visual review.

## 5. Spacing and layout geometry

Use whitespace and grouping before extra borders. Keep related controls close, separate unrelated sections, and align repeated rows and columns. Existing CSS tokens include radii from `--r-sm` through `--r-3xl`; use their semantic names rather than inventing component-specific geometry. Dense calendars and data controls may use tighter geometry than focus cards. Layout values belong to canonical CSS owners; no global spacing scale is currently evidenced, so do not treat example measurements in older prose as enforced tokens.

## 6. Surfaces and depth

Use canvas, card, line, and shadow tokens to establish grouping. Depth should communicate layering or interaction, not status by itself. Keep content-bearing surfaces stable under all themes. Glass blur and hardware inset effects are surface treatments; provide usable fallback rendering when effects are unsupported. Do not add full-page blur behind dense reading or habit lists without a product and performance review.

### Future-facing material vocabulary

Life OS may use expressive depth to feel tactile and thoughtfully crafted. “From the future” means physical affordances interpreted with current restraint: clear, responsive, and personal, rather than a literal imitation of old devices. Use the following vocabulary when it improves orientation or feedback. The pattern is a design option; component availability and precise CSS remain source-owned.

| Pattern | Intended use | Design contract and boundary |
|---|---|---|
| **Raised / tactile surfaces** | A primary action, a selectable tile, or a floating tool that should feel available to touch. | Use a quiet edge, highlight, or soft elevation to separate it from its parent. Pressed or selected state must visibly change the material treatment. Avoid stacking multiple shadow layers on every card. |
| **Segmented controls** | A small set of mutually exclusive views or modes, such as a date range or report scope. | Keep every option inside one shared track; show exactly one selected option with a clear filled/recessed treatment and a programmatic selected state. Labels stay visible and targets remain operable at narrow widths. Do not use for long lists or independent toggles. |
| **Recessed panels** | A value entered into or read from a contained instrument area, such as a timer display, numeric readout, or progress well. | Distinguish the inset from the surrounding surface through border, tone, or inner edge. Keep text contrast high. Do not style ordinary content cards as sunken input wells. |
| **Circular progress indicators** | A single bounded quantity with a clear numerator/goal or elapsed/total relationship. | Pair the arc with a readable value and label; keep track and progress distinguishable in high contrast and without colour. Use for one focal metric, not as decoration or a substitute for a detailed chart. |
| **Neumorphic cues** | Subtle soft-light/dark edge treatment on a small number of controls where the control/background relationship remains obvious. | Keep a visible boundary and focus ring. Soft shadows alone often disappear at low contrast or in high-contrast/forced-colour modes, so they can never be the only edge or state cue. Avoid applying the effect to text-heavy cards or every control. |
| **Skeuomorphic cues** | A restrained physical metaphor that makes a control’s action or state immediately understandable, such as a dial, track, key, or instrument marking. | Use only when the metaphor maps directly to a real action. Prefer abstracted material cues over photorealism. Never imply unsupported precision, physical permanence, or a real device capability. |
| **Tinted left-stripe category/event cards** | Categorized time blocks, schedule events, or typed items where quick scanning matters. | Pair a `4px` semantic accent left border with a subtle (~13–14%) `color-mix()` tint on `--card` (providing a solid fallback per [CSS standard](css.md)). Always keep a visible label/badge so colour never carries category alone. |
| **Proportional mini-timeline bars** | Thumbnail previews on preset, template, and multi-day overview cards. | Render contiguous category/open segments proportionally across the day window with tooltip/ARIA summaries so options can be compared at a glance without reading paragraphs. |
| **Multi-category balance ring + chip grid** | Showing how a bounded day/week splits across several categories alongside usable open time. | Extend circular progress indicators with a focal center readout and a compact 2-column legend grid pairing each colour dot with a text label, duration, and percentage. |
| **Interactive empty-space slots & live time marker** | Vertical hour-by-hour time canvases where open gaps can be filled directly. | Expose open gaps as keyboard-focusable dashed slots that pre-fill creation forms with that exact start/end range; pair today's view with a labelled/titled current-time marker line without relying on hover for essential access. |

Raised and recessed states should form one interaction story: resting controls appear available, activation produces a brief tactile response, and persistent selection remains visible after the press ends. No state may depend on shadow or animation alone. HUD, Glass, Hardware, and mentor identity may give these patterns different surface expression, but they must preserve this same interaction meaning.

Use this vocabulary to make mentor personality tangible without assigning characters a mandatory whole-app skin. For example, a mentor may frame a prompt with a distinctive motif or a bespoke coach-card material detail; the user’s selected theme, surface, accent, and accessibility preferences continue to govern the rest of the interface.

## 7. Component contracts

Reuse existing primitives and preserve their meaning. Canonical CSS ownership and exact selectors are defined only in [CSS standard](css.md).

| Component | User-facing contract |
|---|---|
| Primary action (`.add`, `.btn.primary`) | One visually clear primary action per task area where practical; label states the outcome. |
| Secondary and compact controls (`.btn`, `.nb`) | Visibly distinct from primary action; retain clear hover, focus, pressed, and disabled states. |
| Destructive control (`.btn-danger`) | Label the consequence and explain irreversible effects before confirmation. Do not make it the default prominent action. |
| Cards and badges (`.card`, `.los-card`, `.los-badge*`) | Group related facts; badges summarize a state and do not replace explanatory text when consequences matter. |
| Habit controls (`.chk`, `.gbadge`, `.numin`, `.tbtn`) | Make action and current state explicit; completion and missed/rest states remain distinguishable without colour. |
| Forms | Associate labels with inputs, show validation beside the relevant field, preserve entered values on recoverable errors, and identify required formats. |
| Dialogs and transient notices | Keep dismissal and recovery paths clear; do not place essential information solely in a short-lived toast. |

Do not nest bordered cards by default. Use nested grouping only when the information has a real parent/child relationship, such as sub-habits.

## 8. Interaction and motion

Every interactive control needs a visible focus state and distinguishable hover/pressed/selected/disabled states appropriate to its input method. Focus must not be hidden beneath sticky navigation or overlays. Do not rely on hover for essential actions. Motion should clarify state changes or spatial relationships and must not delay task completion. Honor system reduced motion and the user’s `auto`, `reduce`, or `full` preference; reduced mode removes nonessential transitions and decorative movement.

Use semantic HTML and expose selected/toggled states through appropriate ARIA or native attributes. Avoid changing focus unexpectedly. On validation or recovery, move focus only when needed to make the error actionable.

## 9. Iconography and illustration

Use existing inline icon helpers and native text labels consistently. Icons, thumbnails, and clear visual cues help users scan dense screens faster, recognize entity types at a glance, and stay oriented across detail pages. Reuse canonical icon variables instead of writing duplicate inline SVGs or Unicode fallbacks:

- **Plan icons (`js/ui/views/plan-icons.js`):** Import `PLAN_ICONS` / `planIcon(key)` for habits (`hab`/`habit`), tasks (`tasks`/`task`), goals (`goals`/`goal`), promises (`promises`/`promise`), calendar (`cal`), `plus`, and `check`.
- **Media, Discover, Library & Tag icons (`js/ui/kit/media-icons.js`, re-exported via `js/ui/views/discover-icons.js`):** Import `MEDIA_ICONS` / `mediaIcon(key)` (or `DISCOVER_ICONS` / `discoverIcon(key)`) for books/reading (`book`/`read`), films/videos (`movie`/`film`/`video`), TV shows (`show`/`tv`), songs/music (`song`/`music`), hobbies (`hobby`/`interests`), techniques (`technique`), wiki/web (`wiki`/`web`), `library`, `picks`, `saved`, `experiments`, `patterns`, `tag`, `history`, `notes`, `link`, and `details`.

Icons supplement labels for unfamiliar or consequential actions; icon-only buttons require an accessible name and a visible tooltip or equivalent where meaning is not obvious. Do not introduce an external icon library or claim an illustration system without implementation evidence. Emoji may add personality but must not carry unique task or status meaning.

## 10. Information hierarchy and density

Present the screen purpose and current context before secondary controls. Put the next useful action within the main content flow. Keep dense statistics scannable through labels, units, and comparison context. Avoid presenting estimates as exact values. Break long forms and reading content into meaningful sections; do not solve density by shrinking text below comfortable reading size. For the 6-tier navigation taxonomy, max 1 level of in-page tabs (anti-tunnel rule), breadcrumbs vs. tabs, and 1–2 tap primary action rules, see [Structure, API readiness & navigation architecture standard](structure-and-navigation.md) §6.

### Screen simplification checklist (calm hierarchy)

> **Why this exists (do not regress):** Earlier AI-generated screens repeatedly wrapped every button, menu item, filter, and link in a bordered pill box (`.nb`) with resting drop shadows and verbose text labels next to obvious icons—making the app look dated, crowded, and impossible to scan ("lost at open sea"). Modern apps (e.g. Gemini, Linear, Notion) do the opposite: **color is scarce, most controls are borderless, and universal icons stand alone.** For concrete examples, the canonical anti-patterns table, and the pre-handoff checklist, see [UI Implementation Guide](ui-implementation.md).

When building or simplifying any screen, follow these rules (implemented first on Memory Palace in `js/ui/views/view-memory-palace.js` and `styles/brain.css`):

1. **4-tier button & link hierarchy (defined in `styles/components.css`):**
   - **Primary (`.btn.primary`, `.add`):** Max **1** colored/filled, borderless button per screen/header for the single highest-priority action (e.g., **Send**, **Review (N)**, **+ New Palace**). Color must stay scarce so the eye lands immediately.
   - **Secondary (`.btn`, `.nb`):** At most **1–2** quiet hairline-bordered buttons for real task/toggle actions beside a primary control (e.g., **Preview layout**, **Cancel**). Never wrap whole toolbars or menus in `.nb` borders.
   - **Ghost (`.btn-ghost`):** Zero border and zero fill at rest with a soft hover tint—the **default** for menus, navigation items (`icon + text` with no box), back links (`‹ All Palaces`, `← Back`), `⋮` overflow triggers, drawer dismiss buttons (`Close`, `Hide`, `Clear`), and secondary utilities.
   - **Inline link (`.link-btn`):** Zero box, accent color with underline on hover—for inline navigation jumps and reference links.
2. **Icon-only controls for universal actions:** For actions modern users already recognize immediately (**search, filter, collapse/expand, close `×`, send, menu `⋮`, settings, back**), use a compact **icon-only `.btn-ghost`** with `aria-label` and `title` tooltip—do not add redundant text labels or heavy borders around them.
3. **Contextual actions & overflow menu standard:** Always attach an overflow button to the **top-right corner** of the object or screen it controls—never place it in an empty bottom-right corner. Use the 4-level placement hierarchy below, and omit the menu when an object has no supported secondary actions.
   - **Level 1 — Page/entity actions:** top-right of the page header, immediately after the primary CTA (e.g., *Palace options*, *Goal options*, *Plan options*).
   - **Level 2 — Card actions:** top-right inside the card, aligned with its title (e.g., edit or archive an individual goal card).
   - **Level 3 — Row/item actions:** right end of the item's own row (e.g., edit or delete a specific stop or habit).
   - **Level 4 — Global actions:** app navigation, global settings, profile, and help—never mixed into an entity-specific overflow menu.
   - **Button & menu contract:**
     - Prefer vertical dots (`⋮`) and one shared icon-button primitive (`44×44px` min interactive area) with consistent hover, pressed, `focus-visible`, and disabled states.
     - Use descriptive accessible names (e.g., `aria-label="More options for My Palace"`).
     - Keep frequent, primary, and list actions visible outside the menu (*Review*, *Add*, *Search*, *Sort/Filter*, open item). Put only infrequent, object-specific management actions inside (*Rename*, *Edit details*, *Change cover*, *Duplicate*, *Archive*, and *Delete* **last** with visual separation and `confirmDialog()`).
     - Open adjacent to the trigger without covering the title or primary action; stay within the viewport on mobile; support `Escape` to close, outside-click dismissal, and keyboard navigation.
     - Only show actions actually supported by the current feature and permissions.
     - Do not add a new overflow menu or placement variant without a documented reason.
   - See [UI Implementation Guide](ui-implementation.md) for agent execution rules, concrete examples, distinct area compositions, and the review checklist.
4. **Passive status as badges, not buttons:** Render pinned/status indicators (such as `★ Home`) beside the title as a quiet `.los-badge` rather than repeating them as loud toolbar buttons.
5. **Collapse heavy libraries & secondary tools by default:** Wrap large reference browsers, template libraries, and power-user drawers in a closed `<details class="los-card mp-tool-card">` with a clear title and 1-line summary (e.g., *Reusable Templates & Scenarios* on the Palace gallery). Keep the main landing view focused on the user's own items.
6. **Plain, action-first guidance:** Write mode hints, empty states, and subtitles in everyday language explaining *what to click next* rather than describing internal mechanics or database terms (e.g., *"Pick a zone to view, add, or edit stops. Tap Review when cards are due."* instead of *"High-density route ledger..."*).
7. **In-place modals & scroll-to-form (DRY rule):** Never redirect a user away from their current screen only to open a collapsed form below the fold, and never duplicate form markup for quick capture. Present the same form inline on its owning view or inside a modal dialog when launched from a distant trigger; when revealing a form inline on the current page, scroll it smoothly into view and focus the first field. See [UI Implementation Guide](ui-implementation.md) §2 for the exact module APIs.
8. **Shared list toolbar pattern:** For list screens needing search, filter, sort, or view switching, place one calm toolbar directly above the list it controls (outside the hero card) instead of permanent bordered pill rows. Offer only the needed slots: quiet search input with clear `×`, filter trigger with active-count badge and one-click reset, borderless sort control, and compact view toggle (`list` / `cards` / `compact`). Popovers open adjacent to their trigger and close on outside click or `Escape`. See [UI Implementation Guide](ui-implementation.md) §2–§3 for the shared primitive and positioning contract.
9. **Reuse standard modern conventions across views:** When building or decluttering `Today`, `Plan`, `Insights`, or `Coach`, follow steps 1–8 instead of inventing custom layouts or wrapping every link in a box.
10. **Words matter (whole-app copy & tone pass):** Readability and simple words are essential, **and** so is how a word feels and sounds to people. Never pick a flat or clinical word solely because it is plain—weigh emotional resonance, warmth, and meaning too (for example, *Harmony* sounds warmer and more meaningful than *Balance*). Plan a whole-app wording check so every label, heading, metric, and empty state reads naturally and carries the right tone.

## 11. Responsive behavior

The experience must remain usable at narrow mobile widths, touch input, and desktop widths. Let shell navigation, cards, grids, and forms adapt without horizontal page overflow. Respect device safe areas around persistent navigation and notices. Touch controls should be comfortably targetable; the current base CSS enlarges text controls for coarse pointers, while the older 44px blanket target claim is not verified across all controls. Verify actual targets in browser tests before asserting global compliance.

## 12. Accessibility and inclusive UX

Support keyboard-only navigation, visible focus, meaningful headings and labels, screen-reader names, text resizing, high contrast, pattern cues, dyslexia-friendly font preference, forced colours, and reduced motion. Do not communicate completion, error, urgency, or category with colour alone. Preserve logical reading and focus order when the layout changes. Avoid shame, diagnosis, and unsupported certainty in copy. Settings expose high contrast, patterns, motion, text size, and dyslexia-friendly font; their exact behavior is defined by implementation and accessibility tests.

## 13. Screen-specific UX

| Screen area | UX contract |
|---|---|
| Today | Serve as the Coach-led daily home: show the user's current context, most useful next action, and a compact view of today's commitments. Keep direct routes into the detailed habit, schedule, goal, promise, task, and learning areas. |
| Plan and goals | Explain the next step and progress basis. Distinguish a goal outcome from the effort/actions recorded toward it. |
| Calendar and scheduling | Make dates, sequence, rest, and overload legible; avoid alarm styling for ordinary off-days. |
| Habits and management | Keep create/edit controls understandable and preserve stable controls for repeated actions. |
| Reports | Label range, units, and denominators; explain missing data rather than implying zero effort. |
| Memory Palace | Preserve spatial orientation and readable recall content; animation is secondary. |
| Coach | Identify optional AI/connection state accurately. Do not imply clinical authority or make core workflows depend on the coach. |
| Settings | Group preferences under clear summaries and show current values. Appearance choices must map to the exact supported values listed above. |
| Sync, backup, and privacy | State local/connected/error status and consequence plainly; retain a usable local path when offline. |

These are UX acceptance contracts, not claims that every listed feature is complete. Screen implementation and tests decide implementation status.

The planned integrated **Today as the Coach hub** hierarchy is tracked as a deferred draft in [Companion visual direction & Today Coach hub](../plans/companion-visual-direction.md#today-as-the-coach-hub-planned).

## 14. Empty, loading, error, and recovery states

An empty screen explains what belongs there and offers a relevant next action when creation is available. Loading indicators identify the operation when a wait is meaningful; do not use indefinite spinners to hide offline or failed work. Errors identify what failed, what data was preserved, and the next recovery action. Retry must not duplicate a completed action. Offline states distinguish local availability from remote synchronization. Consequential actions show exact effects before confirmation and give undo/cancel where supported.

## 15. Consistency and prohibited patterns

Do not introduce unowned visual primitives, duplicate component recipes, raw colour literals in feature styles, colour-only state, nested card stacks without a parent/child relationship, fake urgency, shame-based missed-day states, inaccessible icon-only actions, hidden keyboard focus, decorative motion under reduced motion, or claims of implementation unsupported by source/tests. Do not silently change shared appearance defaults or global visual primitives as part of documentation work.

## 16. Visual QA and acceptance

For a visual change, review relevant screens in light, dark, and HUD themes; all three surfaces; and representative accent presets. Include narrow and wide viewports, keyboard focus, touch states, high contrast, forced colours, text scaling, and reduced motion where the affected component supports them. Check empty/loading/error/recovery states where relevant.

Accept a change when:

- the screen’s primary purpose and next action are identifiable without relying on colour;
- text and controls remain readable and operable at supported sizes and input modes;
- focus, pressed, selected, disabled, and error states are distinguishable;
- no content is clipped, overlapped, or forced into horizontal page scrolling at tested widths;
- theme, surface, and accent combinations preserve semantic meaning and usable contrast;
- motion respects reduced-motion settings;
- screenshots show no unintended changes to unrelated shared components.

Automated CSS checks do not establish visual correctness. Browser-based CSS baseline and end-to-end checks are still required for visual claims; report them as unverified when not run.
