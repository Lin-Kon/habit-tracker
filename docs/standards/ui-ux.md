---
id: ui-ux-design-system
title: Life OS 2027 Visual & UX Design Standard
purpose: Define the 2027 visual language, brand identity, card/button/shadow recipes, curve geometry, typography, spacing, and screen UX rules for Life OS.
type: standard
status: active
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: [ui-ux-design]
source_of_truth: true
---

# Life OS 2027 Visual & UX Design Standard

Life OS is a private, local-first continuity system. Its interface is designed as a **tactile, spatial 2027 instrument**—grounded in **Organic Botanical Minimalism** with selective **Liquid Glass** depth—never a flat 2015 wireframe or a noisy gamified feed. For CSS cascade layers, token mechanics, and selector rules, see [CSS System and Engineering Standard](./css.md).

## 1. Brand Identity & Personality

* **Brand Archetype:** *The Quiet Instrument* — calm, evidence-led, personal, and adaptive.
* **Visual Signature:**
  * **Botanical Ground:** Warm organic stone/sage canvas (`#e8ece3` light / `#141b17` dark) instead of sterile `#ffffff` or `#000000` extremes.
  * **Expressive Humanist Display:** *Bricolage Grotesque* with tight display tracking (`-0.02em` to `-0.03em`) paired with `tabular-nums` for timers and streaks.
  * **Earned Color:** Surfaces stay quiet; color appears only where the user acts, completes, or receives mentor guidance.
* **Emotional Design Principles:**
  * **Continuity over streak-cliffs:** Missed days use neutral `--miss` surfaces and calm recovery prompts, never red alarm banners.
  * **Agency over coercion:** Promises and destructive actions state exact consequences before confirmation.
  * **Local-first trust:** Offline and encrypted states are transparent, never hidden behind spinners.

## 2. Design Language & 2027 Material Techniques

Life OS blends three modern visual techniques into one cohesive system:

1. **Tactile Bento & Hairline Layering (Core Cards):**
   * Cards sit on subtle ambient shadows (`--shadow-soft`) bounded by a crisp `1px solid var(--line)` hairline.
   * Active or categorized items use a **semantic accent rail** (`border-left: 4px–6px solid var(--c)`) or a low-opacity `color-mix()` wash (`12%` semantic tint over `--card`) rather than heavy colored boxes.
2. **2027 Liquid Glass (Floating & Transient Surfaces):**
   * Applied selectively to **Coach dialogs (`.cchat-dlg`) and floating transient overlays** using `backdrop-filter: blur(18px) saturate(1.2)` over a `92%` translucent `--card` fill.
   * **Glass Guardrail:** Never apply blur behind dense habit lists, long reading text, or full-page shells. Always provide solid `var(--card)` as an opaque fallback.
3. **Atmospheric Tinting (`color-mix`):**
   * Generate soft hover, selected, and focus surfaces dynamically via `color-mix(in srgb, var(--token) 10%–16%, var(--card))` so surfaces adapt automatically across light, dark, and custom accent themes.

### Theme & Surface Presets (`data-theme` & `data-surface`)
* **Themes (`data-theme`):**
  * `auto` / `light` / `dark`: Adaptive light/dark semantic tokens via `light-dark()` with `--is-light` / `--is-dark` fallbacks.
  * `hud`: High-contrast dark obsidian ground (`#080c0a`) with bioluminescent emerald accents (`#10b981` / `#34d399`), faint telemetry gridlines (`--bg-fx`), and luminous progress glow (`--accent-glow`).
* **Surface Presets (`data-surface`):**
  * `bento` (default): Clean matte cards (`--r-2xl`), solid ground, and soft resting elevation (`--shadow-soft`).
  * `glass`: Atmospheric radial backdrop glow (`--bg-fx`), frosted translucent cards (`backdrop-filter: blur(18px) saturate(1.3)` over `var(--card)` fallback), subtle category wash (`--card-tint`), and pill controls (`999px`).
  * `hardware`: Neo-tactile machined chassis (`--r-lg` cards, `--r-sm` keycaps) with double-bevel rims (`--card-rim`), theme-matched corner rivets (`--card-fx`) on structural panels (`.date-pill`, `.home-hero`, `.home-ready`), a top status pip on `.date-pill.active`, and a recessed clock-tick dial on `.tring`.

## 3. Component Craft: Curves, Shadows & Buttons

### Concentric Curves (No Sharp Wireframe Rectangles)

Interactive surfaces use soft, continuous curvature with **concentric radius nesting** (outer radius > inner radius):

* **Hero & Focus Cards (`.hcard.main`):** `--r-3xl` (`24px`)
* **Standard Cards & Panels (`.card`, `.los-card`, `details`):** `--r-2xl` (`16px–20px`)
* **Sub-cards, Timelines & Rooms (`.tline`, `.mp-room`):** `--r-xl` (`12px–14px`)
* **Inputs, Secondary Buttons & Nav Items (`.btn`, `input`):** `--r-lg` (`10px–12px`)
* **Primary CTAs, Badges & Chips (`.add`, `.los-badge`, `.mentor-chat-btn`):** Stadium pill (`999px`)
* **Habit Action Controls (`.chk`, `.gbadge`, `.tbtn`, swatches):** Perfect circle (`50%`)
* **Exception:** Data-dense calendar cells (`.day`) and progress tracks (`.trk`) use compact radii (`6px–9px`) for clean alignment.

### Shadow & Elevation Scale

Shadows are soft, diffused, and low-opacity—never harsh drop shadows or `currentColor` glows:

* **Level 0 — Ground (`--bg` / `--miss`):** Flat (`box-shadow: none`), separated by whitespace or `1px` hairlines.
* **Level 1 — Resting Card (`--shadow-soft`):** `0 1px 2px rgba(0, 0, 0, 0.04)` (light) / `0 1px 2px rgba(0, 0, 0, 0.25)` (dark). Used on `.card`, `.los-card`, and `details`.
* **Level 2 — Raised / Floating (`--shadow-lift`):** `0 2px 10px rgba(0, 0, 0, 0.05)` (light) / `0 4px 14px rgba(0, 0, 0, 0.35)` (dark). Used on hero cards (`.hcard`), floating menus (`.more-menu`), and toasts (`.adj-toast`).
* **Level 3 — Modal / Dialog:** Deep diffused scrim (`0 24px 60px color-mix(in srgb, var(--ink) 24%, transparent)`) reserved strictly for modal dialogs (`.cchat-dlg`).

### Button & Control Recipes

* **Primary Creation (`.add`):** Full-width or prominent stadium pill (`999px`), solid `var(--moss)` fill, `var(--on)` high-contrast text, bold weight.
* **Primary Action (`.btn.primary`):** Squircle (`--r-lg`), solid `var(--moss)` fill, `var(--on)` text.
* **Secondary Action (`.btn`):** Squircle (`--r-lg`), `var(--card)` fill, `1px solid var(--line)` border.
* **Tinted AI / Contextual Pill (`.mentor-chat-btn`, `.los-badge-active`):** Stadium pill (`999px`), `10%–14%` `color-mix()` tint fill with a `35%–45%` tinted border.
* **Circular Habit Ring (`.chk`, `.gbadge`, `.tbtn`):** `44px–46px` circle (`50%`), `2px solid var(--c)` stroke when open, solid `var(--c)` fill with `var(--on-fill)` icon/text when completed.
* **Destructive Action (`.btn-danger`):** Tinted `--danger` surface and border; never used as a default primary button.
* **Tactile Feedback:** Every interactive control scales smoothly on press (`transform: scale(0.97)` on `:active`, `0.12s–0.18s ease`) and shows a `3px solid var(--moss)` `:focus-visible` ring.

### Tactile Button Elevation States
All interactive buttons (`.add`, `.btn`, `.nb`, `.qchip`, `.bnav button`, `.date-pill`, `.home-chat-link`, `.home-next-btn`) consume `--btn-*` tokens from `styles/tokens.css`:
* **Resting:** Surface gradient (`--btn-bg`), subtle border (`--btn-border`), top-left specular highlight, and outer shadow (`--btn-shadow`).
* **Hover:** Highlighted gradient (`--btn-bg-hover`) and elevated shadow (`--btn-shadow-hover`).
* **Pressed / Selected (`:active`, `[aria-pressed="true"]`, `.active`):** Recessed fill (`--btn-pressed-bg`), inner shadow (`--btn-pressed-shadow`), and mechanical travel (`transform: translateY(var(--btn-press-y))`, `1px` in `hardware` mode, `0px` in `bento`/`glass`).
* **Disabled (`:disabled`):** Flat surface (`box-shadow: none`, `transform: none`, `opacity: .48`).

## 4. Semantic Color System

Colors communicate **intent and emotional state**, never arbitrary decoration:

| Token | Light / Dark Pair | Role | UX & Emotional Meaning |
|---|---|---|---|
| `--moss` | `#2d5a3d` / `#7fc08c` | Primary Brand | Calm growth, active selection, primary CTAs (`.add`, `.btn.primary`) |
| `--emerald` | `#1f9d6b` / `#34d399` | Completion | Done state, positive progress, active connection indicator |
| `--indigo` | `#5b5bd6` / `#9ba4ff` | Direction & Memory | Goals, milestones, Memory Palace spatial loci, wrapped summaries |
| `--amber` | `#c27a00` / `#f5b453` | Mentor & Caution | AI Coach guidance, gentle late-task nudges, warning chips |
| `--pink` | `#e0568a` / `#f472b6` | Schedule Sensitivity | Holidays, off-days, recovery periods (never styled as failure) |
| `--danger` | `#c0392b` / `#ff8a7a` | Destructive / Error | Irreversible actions (`.btn-danger`) and genuine offline/sync errors |

* **Non-Color Accessibility:** Every stateful element must pair color with shape, icon, label, or `body.pat` pattern cues.

## 5. Typography & Spacing Rhythm

* **Type Scale:**
  * **Timer / Hero Display (`.bigt`):** `clamp(2.4rem, 6vw, 3.2rem)`, weight `800`, `-0.03em` tracking, `tabular-nums`.
  * **Screen / Hero Title (`.hname`):** `1.35rem`, weight `800`, `-0.01em` tracking.
  * **Section / Card Title (`.hname.sm`, `.cchat-id h2`):** `1.0rem–1.05rem`, weight `700`.
  * **Body & Habit Name (`.name`):** `0.95rem–1.0rem`, weight `600`, `line-height: 1.4`.
  * **Metadata & Subtitles (`.meta`, `.mline`, `.streak`):** `0.78rem–0.85rem`, `var(--mute)` color.
  * **Micro Kickers & Group Headers (`.hlab`, `.notif-group-title`):** `0.72rem–0.75rem`, weight `700`, `0.08em` uppercase tracking.
* **Spacing & Touch Ergonomics:**
  * **Micro gap (icon-to-label, chip groups):** `4px–6px`
  * **Component internal gap (card rows, form fields):** `8px–12px`
  * **Card padding:** `12px–14px` compact / `16px–18px` hero
  * **Section separation (`.tsec`):** `20px`
  * **Touch Targets:** Minimum `44px × 44px` (`46px` for primary `.chk` / `.gbadge` habit rings) with `env(safe-area-inset-*)` clearance around bottom navigation and toasts.

## 6. Feature Application Map

| Domain | Visual model | Primary primitives | Meaning and constraints |
|---|---|---|---|
| Habits | Repeatable action, completion evidence | `.habit`, `.chk`, `.gbadge`, `.numin`, `.streak` | Calm card, semantic left rail, non-color completion cues; never shame a missed habit |
| Goals | Direction, progress, milestones | `.los-card`, `.los-bar`, `.los-badge`, indigo semantic state | Explain progress and next milestone; avoid overstating achievement |
| Promises | Firm commitment with informed consent | Strong CTA, confirmation copy, `.los-badge-warn`, `.btn-danger` only for true consequences | Consequences and cancellation behavior must be visible before confirmation |
| Tasks | Short executable work | Compact cards, `.btn`, `.nb`, clear due-state text | Prefer one-line decisions and strong title hierarchy; no fake urgency |
| Scheduling | Time, sequence, capacity | Calendar grid, timeline rows, amber/indigo state, whitespace | Represent overload, rest, and off-days without alarm coloring |
| Feed | Shared habit evidence | Card, privacy badge, public/partner/private state | Do not imply social pressure or fabricated peer activity |
| Memory Palace | Spatial mental model | Indigo state, loci cards, guided rows, restrained animation | Keep recall content readable; motion is secondary to orientation |
| Coach/Mentor | Guidance and relationship | Mentor card, chat bubbles, liquid-glass dialog, amber state | Direct labels and no clinical authority; AI is optional |
| Mood | Self-report and context | Five-point mood grid, evidence text, neutral surfaces | Never diagnose or claim certainty; patterns remain qualified |
| Account and sync | Trust and privacy | Clear states, encrypted-backup copy, settings disclosures | Emphasize control, consequence, and offline fallback |

## 7. Screen Anatomy & State UX

1. **Purpose & Focus Header:** Show where the user is and what matters right now (e.g., active `.runbar` timer or Today summary) before showing filters.
2. **Primary Action First:** Keep the primary CTA (`.add` or `.btn.primary`) immediately reachable without hunting through menus.
3. **Cards Over Nested Boxes:** Group related info with whitespace and typography first; never nest bordered cards inside bordered cards unless representing child sub-habits (`.kids`).
4. **Empty, Loading & Consequential States:**
	* **Empty States**: Never render a blank screen. Provide a calm 1-sentence explanation of what belongs there plus a single `.add` or `.btn.primary` action to create the first item.
	* **Promises & Destructive Actions**: Display exact consequences directly above the `.btn-danger` confirmation button.
	* **Offline & AI States**: Clearly indicate local-only vs. connected status (`.cchat-pill`); AI features must always degrade gracefully when offline.

## 8. Audience Expectations


| Audience | What this standard guarantees |
|---|---|
| User	| Calm visual hierarchy, tactile feel, emotional safety, and reachable touch targets |
| Developer	| Exact card/button/shadow/curve recipes, semantic color pairs, and empty/error patterns |
| Agent |	Explicit rules on where liquid glass, tints, radii, and motion are allowed without guessing |
| Maintainer |	Consistent 2027 visual craft across features with zero third-party UI framework bloat |
