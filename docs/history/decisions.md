---
id: architecture-and-product-decisions
title: Accepted Product & Architecture Decisions
purpose: Maintain the single, current record of accepted Life OS product and architecture decisions with brief history notes.
type: reference
status: active
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: [product-and-architecture-decisions]
source_of_truth: true
---

# Accepted product & architecture decisions

This document consolidates the former `docs/adr/0001`–`0009` files into one living decision record. Each entry states the current accepted rule and a short *History* note where earlier wording evolved. Git history preserves the full original ADR files.

## 1. Optional, model-agnostic AI plugin *(formerly ADR 0001, 2026-12-11)*

- **Decision:** Core habit tracking, goals, timers, reflections, and offline coaching must work with AI disconnected or unconfigured. AI is an optional plugin with three provider modes (Cloud Proxy, BYOK, and OpenAI-compatible local server). Model direction, presets, and transport rules live in [AI integration](../ai.md) and [AI context contract](../ai/context-contract.md).
- **Consequences:** Provider failure must never break core workflows or silently switch from local to cloud. Writes proposed by AI require explicit user approval and flow through standard app commands.
- **History:** Original ADR 0001 named Qwen 7B as the local plan (replacing earlier Qwen 35B notes). Updated to **model-agnostic**—Qwen 7B is rarely used and only kept as an optional testing preset.

## 2. Local-first adaptive behavioral conditioning *(formerly ADR 0002, 2026-12-14)*

- **Decision:** Engagement uses local-first behavioral conditioning (visual vitality/cooling, variable insights, identity framing, self-echoes, and candid accountability) driven by on-device completion and dismissal signals—without external telemetry, cloud profiling, or fabricated peer proof. Guidance intensity uses three user-controlled tiers (`Supportive`, `Balanced`, `Challenging`) alongside rigid anchors vs. fluid secondary habits. See [Behavioral engagement](../behavioral-engagement.md).
- **Consequences:** Behavioral mechanics never erase lifetime history, fabricate urgency, or trap users with deceptive UI controls. Users can inspect, lock, or reset their intensity tier in Settings.

## 3. Life OS expansion, evidence-gated promises & vertical slices *(formerly ADR 0003, 2026-12-17)*

- **Decision:**
  - **Progressive defaults & optional routine baseline:** Simple start with unlockable features; sharing daily routine windows is optional and refines scheduling.
  - **Life-centered Home & adaptive planning:** Plans adapt to mood, energy, available time, and life shocks (rushes, free days, breakups, grief). Pivotal and steady/mundane phases are equally valid.
  - **Goals, granular habits & evidence-gated promises:** Goals target outcomes; habits reward effort over results (even 1–2 push-ups count). Promises are binding commitments with firm, bounded consequences, strictly gated by past demonstrated effort so users cannot over-promise.
  - **Workspaces & reviews:** Interactive Memory Palace (`MEM-001`–`003`), Wrapped-style weekly/monthly/yearly reviews driving plan revisions (`REVIEW-001`), Focus Mode (`FOCUS-001`), mood/likings (`UNDER-002`), celebratory UX (`ENGAGE-012`), and opt-in peer discovery (`ENGAGE-011`).
  - **Vertical-slice architecture:** Unidirectional layers (`domain` → `application` → `infrastructure` → `ui`) enforced by `tools/check-layers.mjs`.
- **History:** Expanded from the original habit-tracker scope and flat `js/` directory; the migration plan is summarized in [Timeline](timeline.md).

## 4. Top-level state slices & unified command dispatcher *(formerly ADR 0004, 2026-12-19)*

- **Decision:** Domain slices (`badges`, `plan`, `reflections`, `rough`, `rest`, `adjLog`, `periods`, `profile`) and Life OS slices (`moodLogs`, `likings`, `promises`, `cooldowns`, `memoryPalaces`, `reviews`, `notifications`, `focusMode`, `mentorState`, `baseProgression`) live at top level of `state`, separate from `state.settings`. Mutations route through `dispatch()` (`js/application/dispatcher.js`) with validation, domain events, and `commit()`. Domain engines remain pure, browser-free, and Node-testable (`mentor-engine.js` stays distinct from `js/ui/mentor.js`).
- **History:** Originally shipped as `STATE_VERSION = 7`; subsequently upgraded to **`STATE_VERSION = 8`** on 2026-12-26 (renaming local peer-sync ID `settings.account` → `settings.syncAccount` to avoid collision with optional cloud accounts).

## 5. Offline zero-server root with opt-in cloud accounts & free-will circles *(formerly ADR 0005, 2026-12-20)*

- **Decision:** Life OS stays 100% usable offline with zero login walls or telemetry. `state.profile` (local persona) stays separate from the opt-in cloud account in Settings (`ACCT-001`), which supports PBKDF2/AES-GCM encrypted snapshot sync (`PLAT-005`), granular slice-level sharing (`AI-006`), opt-in public habit feeds (`SOC-001`, `SOC-002`), and non-coercive family/friend guidance circles (`SOC-003`).
- **Invariants:** Full local wipe (`data/clearAll`) clears persisted cloud session tokens. Archiving/deleting a public habit auto-unpublishes it. Cloud restores snapshot `ui.snap` for immediate undo. Circles allow encouragement and suggestions—never parental locks, forced assignments, or remote overrides.

## 6. Cooperative default companion & mentor bonding *(formerly ADR 0006, 2026-12-22)*

- **Decision:** Coach is the central coordinating role; mentors are distinct character voices/relationships carried by the Coach. A cooperative character is the default identity (final name/persona open). Bond grows through chosen effort, conversations, and feedback; mentors retain distinct philosophies independent of intensity tier. Mentor suggestions (hobbies, films, sports, techniques, books) explain their fit and accept dismissal/correction.
- **Boundaries:** Never claim to be an actual family member or therapist, discourage human support, manufacture emotional dependence, or require intimate disclosures for bond progression. Unconfirmed switching cooldown numbers are discussion examples only, not product rules.

## 7. Living companion home & meaningful progression *(formerly ADR 0007, 2026-12-22)*

- **Decision:** A personal garden begins as a seed and grows from evidence across habits, tasks, learning, recall, and recovery—XP is a numeric ledger, the garden expresses accumulated care. Roots represent slow-growing foundations and never collapse after one bad day. **Explore Home** is a valid non-productive mode (rest, talk, care for pet, visit Memory Palace, browse ideas, decorate). Pets and friends are optional and never punish absence. Reflection and planning work at daily, weekly, monthly, and yearly horizons. Optional commerce may sell cosmetics only—never productivity, emotional access, essential records, or relief from penalties.

## 8. Modular package incubation & vendoring *(formerly ADR 0008, 2026-12-25)*

- **Decision:** Life OS incubates reusable `@lin-kon/*` packages in-repo with zero host-app imports until mature (lifecycle: *Incubating* → *Stabilizing* → *Vendored*). Existing vendored packages (`@lin-kon/ai-provider`, `@lin-kon/qr-data-share`) are early baselines, not the final standard; formal promotion gates live in [Vendoring standard](../standards/vendoring.md) and tracking lives in `docs/roadmap/catalog/packages.yml`. The rich UI companion chat system uses a central core + extensible locale intelligence packs (`en`, `bn` built in; downloadable packs planned).

## 9. Evidence-first, locale-aware, living companion UX *(formerly ADR 0009, 2026-12-26)*

- **Decision:**
  - **Research-backed by default:** Guidance links to verified peer-reviewed studies (PubMed, PMC, DOI) via `js/domain/science-notes.js` and [Scientific research basis](../research-basis.md).
  - **Temporary pause only:** Research notes may be snoozed for `1`, `7`, or `30` days (`state.settings.scienceNotesPausedUntil`) and resume automatically—never permanently disabled.
  - **Locale-first, honest fallback:** Development defaults to `BD` / `bn-roman` (switchable to `bn` or `en`). Global research is explicitly labeled when local data is unavailable. **Never fabricate percentiles**—cohort stats require real opt-in cohorts with `MIN_COHORT_SIZE = 30`.
  - **Scoped AI context & modern touch UX:** Pass only screen-relevant context to AI. Use modern touch-first interactions (`js/ui/kit/swipe.js`, direct SVG manipulation, progressive disclosure) with full button and keyboard parity.

## 10. Structure, anti-tunnel navigation, API readiness & static-first SaaS path *(2026-12-27)*

- **Decision:**
  - **Independent structure & API-ready JSON:** Model domain ownership, peer composition, ID-based relationships, and UI navigation separately. Keep each domain slice bounded (`js/domain/` → `js/application/*-commands.js` → `dispatch()` → `js/infrastructure/` adapter) with stable opaque IDs and serializable command payloads so a future backend API maps 1:1 from today's slices. See [Structure, API readiness & navigation architecture standard](../standards/structure-and-navigation.md).
  - **Anti-tunnel visual hierarchy:** Cap in-page tabs at **1 level** (no tabs inside tabs), eliminate pass-through wrapper screens, and keep primary daily actions reachable in **1–2 taps**.
  - **Static-first hosting, future admin & deferred premium:** Stay zero-server on GitHub Pages until revenue supports backend hosting. Move editable catalogs/presets/copy toward versioned data manifests (so a future admin panel can publish updates via the app's update notification flow without UI rewrites), and defer billing/paywalls until viability—evaluating any future optional tiers at a single adapter/command seam while keeping commerce rules aligned with Decision #7.
- **Consequences:** The audit and cleanup were completed on 2026-12-27 and distilled into [Timeline](timeline.md). No paid server, admin backend, or billing UI is introduced during the current development phase.

## 11. Three-tier settings, swappable Admin gate & Memory Studio UX laws *(2026-12-27)*

- **Decision:**
  - **Three-tier settings ownership:**
    1. *Universal App Settings* (`view-settings.js`): theme, font size, language, quiet hours, backup/export, accessibility.
    2. *Per-Domain Settings*: each module owns its own preferences drawer/tab. Memory Studio exposes `palaceSettingsCard()` from both an open palace's **Settings** tab and the top-level **Memory Studio** gallery `⋮` menu (so settings are reachable even with 0 palaces).
    3. *Admin Console* (`view-admin.js`, lazy-loaded via `ui.view = "admin"`): app-wide panel for cross-module limits, feature caps, and diagnostics behind a single swappable seam (`js/infrastructure/admin-access.js` → `canAccessAdmin()`). Exposed from the global header (`#admin-btn` before `#notif-btn`) during the development phase.
  - **Admin before auth:** Phase 1 gates the Admin Console behind `?admin=1` or `localStorage.lifeos_admin_dev = "1"`. It will grow over time to manage the whole app; when real authentication and API sync ship later for production (Phase 2), only the body of `canAccessAdmin()` changes to verify a signed role claim, and limits move to server-side enforcement. Client-side caps are UX guardrails only, not security.
  - **Palace creation cap:** `state.settings.palacePrefs.maxPalaces` defaults to `3` with admin options `3`, `5`, and `10`. Enforced in both `palace/create` (covering manual, story, and sample generation) and `palace/importPack`.
  - **Memory Studio gallery & Unified Search UX laws:**
    - *Universal top bar* above tabs: single-row mobile search input + 3-mode view toggle (`cards`, `compact` 2-col mobile grid, `list`).
    - *Unified Search Results Mode*: typing a query bypasses tabs and streams **Your Palaces (all)** → **Library** divider → **Scenarios (top 4)** → **Zone Layouts (top 4)** → **Close-Up SVGs (top 6)** with scope filter pills, domain badges, and `"See all N →"` expansion; clearing search restores Browse Mode on the previous tab.
    - *Universal card/toolbar law*: borderless toolbars directly above `.mp-gal-grid` (or `.mp-gal-grid.is-compact` / `.mp-gal-list`) and `.los-card.mp-gal-card` across all tabs. Compact Zone Layout cards cap prop chips at `2` + `+N` overflow so descriptions stay readable.
    - *Smart filter popovers*: auto-show filter search input when `items.length >= 8`, clamp height and flip upward within the viewport, and use opaque clipping on `.los-tb-pop`/`.los-tb-list`.
    - *Visual hierarchy for owned vs library items*: owned Palace cards carry a 3px top accent stripe (`.mp-gal-owned`), subtle 4% accent tint, due pill, mastery bar, tinted `Palace` badge, and exclusive `btn primary` **Open** button; library items (Scenarios, Zone Layouts, Close-Up SVGs) remain flat neutral cards with `btn-ghost` actions.
- **Consequences:** All Memory Studio layout laws, search UX, and admin cap policies stay documented in-repo independent of chat history. Server-side auth and backend enforcement remain deferred until API hosting ships.

## 12. Discover bottom-bar tab, Insights menu placement & universal hub reuse *(2026-12-28)*

- **Decision:**
  - **Bottom bar prioritizes daily loops:** Replace **Insights** in the primary 5-slot bottom bar with **Discover** (`js/ui/views/view-discover.js`, `data-view="discover"`), and place **Palace** beside **Discover** with **Coach** on the right edge, yielding `Today · Plan · Discover · Palace · Coach` (so **Discover** sits directly between *Limbs* and *Brain*, while **Coach** coordinates all four tabs to its left).
  - **Insights stays reachable in the hamburger menu:** Move **Insights** (`data-view="insights"`) into `#app-menu` alongside Profile, Settings, and Admin Console. Keep `ui.view = "insights"` intact so existing links, notifications, and tests continue working.
  - **Why "Discover" over "Interests" or "Explore":** `Explore` collides with both Home's existing `explore-home.js` room and Coach's `Explore` sub-tab. `Interests` implies a static shelf. **Discover** covers both external curation (hobbies, films, sports, books, techniques) and internal self-discovery (experiments and tentative patterns) in one active verb.
  - **Universal hub reuse:** `view-discover.js` reuses Plan's shared UI kit (`listToolbar`, `unifiedSearchView`, `itemGrid`/`itemCard`, `overflowMenu`, and `.los-plan-*` layout classes) with an Overview hub (2×2 tiles, feature strip, split snapshots) and drill-in sub-pages (`picks`, `saved`, `experiments`, `patterns`). No new CSS file or duplicate recommendation/experiment logic was added.
- **Consequences:**
  - Cross-tab synergy and phased Discover scope (curiosity/non-work mode, mental/physical/hobby breadth, books/movies/ongoing shows, techniques & wiki data, taste pattern self-analysis, visual Memory Palace SVG bookshelves, sample-first Admin Console seeding before external APIs) are documented in [Structure, API readiness & navigation architecture standard](../standards/structure-and-navigation.md) §8.
  - Follow-ups (*planned*): tracked in [Discover hub working plan](../plans/discover-hub-plan.md) (Coach `Explore` cleanup, Coach Overview hub refactor, 1-tap `Add to Plan` / `Save to Palace` promotion, Admin sample catalogs, external API adapters, taste self-analysis, Palace SVG bookshelves, and evaluating permanent Insights distribution).

## 13. Header hierarchy, `navigateTo` resets, calm media cards & single-source CSS *(2026-12-29)*

- **Decision (adopted patterns):**
  - **Top header hierarchy (parent/entity type rule):** Top-level index pages (**Today**, **Plan** overview, **Discover** overview) keep **`Life OS`** in the top `<h1>` header and retain their overview hero card. Deeper pages replace `Life OS` in `<h1>` with the parent or singular entity type (`Library`, `Movies`, `Books`, `Calendar`, `Habits`, `Tasks`, `Goals`, `Promises`, `Settings`, `Tag`, and `Habit`/`Task`/`Goal`/`Promise`/`Movie`/`Book` on item pages), and `js/ui/ui.js` automatically restores `Life OS` when leaving `discover` or `plan`.
  - **No duplicate hero cards on deeper pages:** Deeper sub-pages omit `.los-card.los-section-header` and render only a borderless back/actions row plus a plain description line (`<p class="meta">`).
  - **Consistent navigation via `navigateTo()`:** View, tab, and detail transitions across `view-discover.js`, `view-plan.js`, `discover-detail.js`, `tag-detail.js`, `palace-shelves.js`, and `view-admin.js` must route through `navigateTo()` (`#ui/kit/nav.js`) so `window.scrollTo(0, 0)` runs and transient UI state (`ui.moreOpen`, `ui.armed`) clears consistently.
  - **Reuse global detail & toolbar primitives:** Library detail pages reuse `bottomPager` (`#ui/kit/bottom-pager.js`) and `onSwipe` (`#ui/kit/swipe.js`) instead of creating new components. Habits-only `Reorder` lives as a compact icon button (`data-reorder`) in `planSearchBar`'s toolbar slot rather than text in a menu. **Plan** keeps `Settings` only on its overview card and omits `⋮` overflow menus on sub-pages.
  - **Mobile-first Library views & space savings:**
    - **Grid (`compact`):** Always 2 columns on both mobile and desktop (`repeat(2, minmax(0, 1fr))`), cover overlays for status (top-right icon, clickable to cycle) and rating (bottom-left `★`), and `.disc-card-text` (title + year + creator) with `⋮` vertically centered beside **both** lines on the far right.
    - **List (`list`):** Single compact horizontal row — flush-left `50×64` thumbnail with compact status/rating overlays, wrapping title with year (`Arrival (2016)`) and plain creator text, and a single `⋮` pinned fixedly at right-center (`margin-left: auto; align-self: center;`).
    - **Details (`cards`):** Horizontal editorial card with clean body and compact footer (`status`, `+ Shelf`, `⋮`).
    - **Top filter chrome:** Category pills scroll horizontally on one line (`.disc-type-strip`), and secondary filters (`Status`, `Platform`, `Sort`) collapse behind one `Filters` button opening `openFormDialog()`.
  - **Shelf/catalog integrity:** `removeDiscoverCatalogItem()` and `loadSampleData()` prune deleted/stale IDs from `discoverShelves` and `discoverShelfItemIds`.
- **Mistakes & anti-patterns explicitly avoided:**
  - Do **not** put `"Details"`, `"Habit Details"`, or specific item/tag names (e.g., `#tag`) in the global `<h1>` header.
  - Do **not** mutate `ui.view = ...; render();` directly (causes stale scroll positions when moving between overview and deeper pages).
  - Do **not** duplicate inline `Edit` buttons when the `⋮` overflow menu already contains `Edit details`, and do **not** duplicate status/rating as both static badges and live `<select>` controls on the same card.
  - Do **not** mount 5–9 inline form controls or expanding `<details>Edit</details>` panels inside browse cards (edit via `openFormDialog()` instead).
  - Do **not** collapse Grid (2 columns) to 1 column on mobile or switch it to 3 columns on desktop while labeled `"Grid (2 columns)"`.
  - Do **not** leave category chips wrapping across 2–3 rows or stack multiple filter bars above the Library list on mobile.
  - Do **not** append stacked CSS override patches to `styles/screens.css` (keep one clean ruleset to avoid specificity bloat), and **always** run `node tools/build-css.mjs` and `node tools/build-sw.mjs` after UI/CSS edits so mobile PWAs don't serve stale cached assets.

## 14. Canonical selectors, coupled Garden ecology, Context Contract v2 & `garden` sync *(2026-12-30)*

- **Decision:**
  - **Single selector contract (`js/domain/selectors.js`):** Intelligence, Coach, Discovery, Alignment, and Home modules read canonical slices (`h.done`, `tasks.status`/`dueAt`, `state.moodLogs[]`, `settings.goals`, `settings.run`, `garden.stage` preserving `0`) exclusively through `selectors.js` to prevent silent schema drift.
  - **Anti-gaming botanical ecology (`js/domain/garden-ecology.js` + `js/application/evidence-seam.js`):** Keep `STATE_VERSION = 8` with additive fields inside `state.garden` (`receiptKeys`, `evidenceLog`, `dailyCaps`, `epochRings`, `rootDays`, `returnCount`, `legacyStageFloor`). Deduplicate same-day repeats (`sourceKind:sourceId:dateKey:actionKind`), apply Michaelis–Menten daily soft caps, fold overflow past 60 receipts into permanent monthly `epochRings`, enforce strictly monotonic `rootDepth` requiring distinct foundation days, clamp canopy cooling during deliberate rest/Supportive mode, and use dual-gate Stages `0–5` with a non-regression floor (`max(earned, min(4, legacyStageFloor))`).
  - **Pure-SVG Living Memory Tree:** Render the tree and 4-pillar Harmony ring procedurally in `js/ui/views/garden-tree-svg.js` using only `styles/tokens.css` variables, zero color literals, keyboard-accessible zone inspection (`roots`, `trunk`, `canopy`, `blossoms`), and `prefers-reduced-motion` support.
  - **Unified local intelligence core (`js/domain/intelligence/`):** Dual-horizon 7d/30d EMA regime estimator (`state-estimator.js`), Wilson Score 95% CIs + Benjamini–Hochberg FDR control (`stat-bounds.js`), discounted contextual Beta-Bernoulli lever bandit with hard burnout safety masking (`lever-bandit.js`), routine-window effort-tiered moment planner (`moment-planner.js`), BM25 + 2-hop graph + `bn-roman` Banglish retrieval (`evidence-graph.js`), and offline 14-day counterfactual simulator (`counterfactual.js`).
  - **Privacy-membraned Context Contract v2 & Reversible AI Proposals v2:** Live Coach chat uses `coachContextSnapshotV2()` (`micro` / `standard` / `deep` budgets, `scope: "external_ai"`, `verifyCitations()`) and `ai-proposals.js` v2 (allowlisted writes with `riskTier`, `diffPreview`, counterfactual notes, and `ai/undoProposal` rollback). See [AI context contract](../ai/context-contract.md).
  - **Peer sync includes `garden`:** Add `garden` to `SYNC_FEATURES` / `KEYRE` with field-by-field sanitization (`cleanGarden()` in `js/infrastructure/sync-feature-validate.js`, rejecting prototype keys and capping arrays).
  - **Cross-surface companion coherence:** Pets (`contextualPetLine()`), friends (`replyAsFriend()`), and mentor presence (`gardenResonance`) consume the same `EcologySnapshot` and `EstimatorSnapshot` so no surface contradicts `solstice_rest` or `burnout_risk`.

## 15. Voluntary stillness, Quiet Mode prototype, readable dates & calm Explore Home *(2026-12-30)*

- **Decision:**
  - **Voluntary Blank / Quiet Mode (`js/ui/kit/quiet-mode.js`, `styles/overlays.css`):** A healthy personal companion returns attention to lived reality instead of capturing it. Shipped a reversible, zero-state full-viewport overlay (`openQuietMode()` / `Esc` / tap-to-return) reusing `styles/tokens.css` variables, launched from `explore-home.js` with zero timers, streaks, or lockouts. Full psychology/philosophy draft lives in [step-away-plan.md](../plans/step-away-plan.md).
  - **Clear thinking & conversation prep direction (planned):** Logged [conversation-prep-plan.md](../plans/conversation-prep-plan.md) extending the Brain systems (`Knowledge Bank`, `Knowledge Graph`, `Memory Palace`) with steelmanned arguments, counter-arguments, keywords, mind maps, updatable beliefs, questions, allegories, advice, theories, and attributed quotes.
  - **Universal DRY readable dates (`formatDate()` in `js/domain/time-math.js`):** Upgraded `formatDate()` to accept full ISO timestamps as well as `"YYYY-MM-DD"`, returning readable dates (e.g., `"May 5"` in `short` mode) honoring `state.settings.dateFormat`. UI code must never slice raw ISO strings (`.slice(0, 10)`) for display.
  - **Calm collapsible companion history (`explore-home.js`):** Collapsed `recentHistoryBlock` (previously 5 always-expanded rows on both Pet and Friend cards = 10 rows of resting-room noise) behind `<details class="los-disclosure">` using `formatDate(entry.at)`.

## 16. Garden moves exclusively to Explore; Today becomes the cross-app hub *(2026-12-31)*

- **Decision:**
  - **Garden lives in Explore Home (`explore-home.js`):** Removed the folded `home-garden` `<details>` block (along with `gardenCard()` and `gardenMetricsCard()` imports) from `js/ui/views/view-home.js`. Kept `state.garden`, `js/application/evidence-seam.js`, `js/ui/views/garden-card.js`, and Explore Home's `gardenCard()` intact (Decision #14 ecology remains active).
  - **Today is a calm hub-and-spoke command view (`view-home.js`, `home-logic.js`):**
    - Extended `homeDomainSnapshot()` with Memory Palace due recalls (`palaceDue`), `reflections`, and `latestReview` while staying pure and backward-compatible.
    - Extended `pickNextAction()` with deterministic cross-app priority: active timer/break → overdue/due/high-priority open task → due Memory Palace recall → active promise check-in → scheduled habit → daily reflection/review → `done`/`idle`.
    - Upgraded `homeOverviewStrip()` to a clickable pulse covering Habits, Tasks, Promises, Goals, and Palace due recalls (emphasizing only actionable/non-zero items).
    - Kept `homeSecondarySystems()` focused on **Reflect & Plan**, **Brain** (with a quiet due Palace recall launcher), and a folded **Coach & Insights** pulse reusing `moodSummary`, `latestReview`, `mentorSample`, and `techniques`. Voice capture (`data-quick-voice`) and Command Palette (`#cmd-btn`) remain the universal write surface.

## 17. Independent universal timer and concurrent background timers *(2026-12-31)*

- **Decision:** Rebuild timers as a **zero-dependency incubating `@lin-kon/timer` package architecture** with an injected host bridge—mirroring `js/ui/chat/core/` (`@lin-kon/companion-chat`)—instead of patching Life OS globals in place.
  - **Three-layer boundary:**
    1. *Incubating core (`js/domain/timer-core/` + `js/ui/timer/`):* Split to stay layer-safe for `tools/check-layers.mjs` (so `domain`/`application`/`ui` can import the engine). Pure, clock-injected (`now()`) state machine with zero host-app imports (`#domain/*`, `#application/*`, `#infrastructure/*`, `#ui/*`), treating targets as opaque `{ kind, id, label, color?, icon?, meta? }`. Supports optional main timer (stopwatch, countdown, Pomodoro rounds with `bgPausedKeys[]`), concurrent `backgrounds[]`, duplicate-target guard, laps/notes, per-timer `±` adjustments with a shared rolling budget, auto-pause safety, and target-keyed overlap math (`p` vs `b`).
    2. *Injected host bridge + thin Life OS adapter:* Injects `searchTargets(query)`, `onSessionComplete(session)`, `persist(snapshot)`, `notify(event)`, `formatTime`/`formatDate`, and optional `onTick`. Keeps `STATE_VERSION = 8` additive (`timeLogs` registered in `state.js`, `sample.js`, and `sync-feature-validate.js`), migrates legacy `{ id, at }`, single `settings.bg` → `backgrounds[]`, and `pomo.bgPaused` → `bgPausedKeys[]`, dedupes `backgrounds[]` by `targetKey` on merge, and routes `target.kind === "habit"` sessions to `h.ent` via `addEntry(h, ...)` and non-habit/custom sessions to `state.timeLogs` (with `dayStart` attribution and `keepDays` compaction).
    3. *Standalone Timer UI + scoped CSS:* Dedicated standalone Timer view (`navigateTo()`, `<h1>` = `Timer`, opened from mini run bar, Home cards, Command Palette, and `#app-menu`) with `styles/timer.css` (`@layer components`, `styles/tokens.css` tokens only, registered in `load-styles.js`, `build-css.mjs`, and `check-css.mjs`). Home (`readyCard`, `backgroundCard`) and the persistent mini run bar stay thin launchers/summaries, collapsing or summarizing beyond 2–3 concurrent background timers.
  - **Rollout & extraction:** Tracked under `TIMERS` (`TIMER-012`–`TIMER-014`) in `docs/roadmap/catalog/timers.yml` and `INCUBATING-TIMER` (`PKG-TIMER-001`–`PKG-TIMER-002`) in `docs/roadmap/catalog/packages.yml`, governed by [Vendoring standard](../standards/vendoring.md). Detailed design lives in [independent-timer-plan.md](../plans/independent-timer-plan.md). Code implementation is deferred until approved.
