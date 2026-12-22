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

### Personality-to-visual map (planned)

The persona names, voice, philosophy, and dialogue examples belong to [Narrative Engine](../narrative/engine.md) and [Mentor Dialogue Trees](../narrative/mentor-dialogues.md). This map defines only the proposed visual translation; it does not declare that these narrative characters are selectable in the current app.

| Mentor | Visual expression | Boundary |
|---|---|---|
| **Kael** | Compact, decisive composition; firm alignment and minimal ornament. | Directness must not become aggression, red-alert styling, or pressure to ignore constraints. |
| **Dr. Aris Vane** | Ordered, measured composition; clear labels, evidence cues, and quiet analytical detail. | Do not present the character as a clinician or imply diagnosis or treatment. |
| **Lila** | Softer botanical cues, more breathing room, and calm recovery emphasis. | Rest and recovery are legitimate actions, not a consolation state. |
| **Silas** | Restrained shadowed detail and optional witty contrast; recognizable without turning the whole interface dark or theatrical. | Dark humor stays user-selected and must stop in sensitive or high-consequence moments unless the user explicitly opts in for those contexts. |

These are art-direction proposals, not token values or current presets. They should use the existing theme and surface underneath and express identity through bounded mentor components, avatar, copy, and small motifs. Do not map a mentor to HUD, Glass, Hardware, or an accent by default; that would conflate character choice with accessibility and appearance preferences.

### Relationship and presence contract

The companion may refer to remembered context only when that context is present in the app’s local state and relevant to the current task. A return after absence should offer a neutral re-entry and a useful next step, never ask the user to account for the absence. Acknowledgement should be specific to recorded actions, not fabricated emotion or claims of personal awareness. Closeness can change how familiar the wording feels, but cannot remove factual clarity, consent, or the user’s ability to pause or reset the experience.

The inspected implementation already stores mentor tone, closeness, honesty, and shared-secret count in `mentorState`; settings expose four tones and reactions for more-direct/gentler calibration. A separately customizable mentor name, avatar, and colour also exists. The product direction adds a separate cooperative default character and a selectable mentor roster, but neither that character nor the four narrative identities are selectable as such in the current Settings UI. Bond-linked visual evolution is also not implemented. Treat those as planned work. Do not describe closeness as AI memory or as a claim of real mutual attachment.

### First end-to-end design prototype (planned)

Prototype the **Cooperative Companion** (working title, final name undecided) through four connected moments before designing a full theme system:

1. **First Today visit:** the mentor introduces a small shared goal or asks what the user wants to explore, with a clear way to skip. It earns interest through relevance, not a streak demand or cliffhanger.
2. **Coach:** the same identity appears beside an optional, contextual prompt. The mentor collaborates on a next step and may suggest an interest or technique only when user context supports the connection.
3. **Empty state:** with no reflection or activity to show, the mentor offers one useful starting choice and permission to leave it empty.
4. **Recovery state:** after a missed habit, the mentor is present without disappointment, offers a smaller next step or rest choice, and leaves the record intact. It does not invoke streak loss as the relationship's measure.

Show a seed-like initial identity and a few proposed later bond stages as a storyboard. Each stage should reveal more recognizable personality through a bounded avatar, companion card, or small motif; do not make the whole app's global background or semantic tokens change as a reward. Review the prototype in the current light/dark/HUD, surface, and contrast settings. The mentor marker must remain distinguishable without colour, keep the primary task visually dominant, and disappear cleanly when mentor expression is muted. This is a design acceptance case, not a claim that those screen treatments exist today.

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

The inspected base uses Bricolage Grotesque, then system UI fallbacks, at `1.45` body line-height. Headings use bold weights and modest negative tracking; timer numerals use tabular alignment where their component rules apply. The dyslexia preference switches to Atkinson Hyperlegible with increased spacing and line-height. Preserve user text scaling (settings currently offer 90%, 100%, 115%, and 130%).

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

Use existing inline icon helpers and native text labels consistently. Icons supplement labels for unfamiliar or consequential actions; icon-only buttons require an accessible name and a visible tooltip or equivalent where meaning is not obvious. Do not introduce an icon library or claim an illustration system without implementation evidence. Emoji may add personality but must not carry unique task or status meaning.

## 10. Information hierarchy and density

Present the screen purpose and current context before secondary controls. Put the next useful action within the main content flow. Keep dense statistics scannable through labels, units, and comparison context. Avoid presenting estimates as exact values. Break long forms and reading content into meaningful sections; do not solve density by shrinking text below comfortable reading size.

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

### Today as the Coach hub (planned)

Today should tie the Life OS systems together without turning into a chat transcript or an endless habit list. A useful hierarchy is:

1. **Current moment:** local time/day and user-reported mood, energy, or situation when provided. Label user report and inferred interpretation differently; let the user correct or dismiss an interpretation.
2. **Coach read:** a short, grounded summary of what matters now and why, using no more than the context relevant to the next decision. Show uncertainty where the evidence is weak.
3. **Next useful action:** one primary feasible suggestion based on due time, commitments, goal relevance, capacity, and stated context. Offer alternatives such as defer, scale down, rest, or revise the plan when appropriate.
4. **Life dashboard:** compact progress and state for today's habits, schedule, tasks when implemented, goals, promises, timers, and learning/review items that are actually relevant today. Each item links to its owning screen.
5. **Companion:** selected mentor identity, a small amount of personality, and optional guidance. If the Coach recommends another mentor based on intensity/preferences, make it an explicit suggestion; never switch the user's selected mentor silently.

Example: when the user reports being in bed at 11 pm and says it is cold outside, the first action cannot be a missed morning run. A relevant choice might be rest, a short indoor option, or a plan for tomorrow. Do not claim a complete task list, weather feed, or emotion-analysis feature unless those sources exist and are enabled. Mood/energy check-ins and some day-context controls exist in the current app; the integrated Coach hub is a planned experience.

The Coach's usefulness should appear as clarity and suitable actions, not as pressure to open more cards. A user should be able to accept, dismiss, or correct suggestions without losing access to their underlying records.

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
