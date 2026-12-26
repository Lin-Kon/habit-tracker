---
id: project-snapshot-2026-12-26
title: Life OS Project Snapshot — 2026-12-26
purpose: Record a point-in-time senior engineering review of Life OS covering code, architecture, docs, psychology, UX, future readiness, and human-vs-AI effort estimates.
type: review
status: archived
replacement: none
owner: engineering
audience: [user, developer, agent, maintainer]
authoritative_for: []
source_of_truth: false
---

# Life OS — Project Snapshot (2026-12-26)

> **Benchmark record (non-authoritative).** Written from a blank-canvas inspection of the repository at HEAD `7748ab6` (plus 11 unstaged modified files in the working tree: `docs/research-basis.md`, `js/domain/science-notes.js`, `js/application/knowledge-commands.js`, `tests/science-notes.test.js`, and 7 UI view files). Future snapshots can diff directly against the scorecard in Section 1.

## 1. Executive Scorecard

| Dimension | Score | Snapshot Verdict |
|---|---|---|
| Architecture & Boundaries | **9.0 / 10** | Strict 4-layer architecture enforced automatically; pure Node-importable domain; zero framework lock-in. |
| Engineering Hygiene & CI | **8.8 / 10** | 14/14 checks pass in 16.8s; zero `console.log`/`eval`/inline handlers; 470 unit tests + 17 E2E specs. |
| Documentation Discipline | **7.5 / 10** | Exceptional governance (ADRs, metadata, automated checker), but active docs carry stale paths, budgets, and superseded plans. |
| Security & Data Durability | **6.5 / 10** | Solid crypto primitives, but Vault missed newer sensitive slices; proxy lacks rate-limiting/auth; backup decrypt ignores `envelope.iter`. |
| UI/UX & Modern Craft | **6.8 / 10** | Thoughtful token/theme/a11y system, but Today suffers vertical sprawl and lacks modern zero-friction flows (View Transitions, command palette, share target, voice capture). |
| Product Philosophy & Psychology | **8.5 / 10** | Rare intellectual coherence (Brain ↔ Limbs, anti-shame continuity, cited science), tempered by tension between calm minimalism and feature density. |
| Production & User Validation | **4.5 / 10** | 98% roadmap "implemented" in code, **0% evidenced** in real-user retention/usability testing. Biggest blind spot. |
| **Overall Technical Health** | **7.4 / 10** | **Exceptionally disciplined prototype/v1; now needs subtraction, hardening, and real users — not more features.** |

---

## 2. Quantitative Footprint

| Area | Files | Lines | Notes |
|---|---:|---:|---|
| `js/domain` | 82 | 11,617 | Pure, zero browser APIs, Node-importable |
| `js/application` | 24 | 3,684 | Commands, dispatcher, ports, startup |
| `js/infrastructure` | 10 | 1,558 | IndexedDB, Vault, Sync, Cloud noop port, AI adapter |
| `js/ui` | 85 | 15,739 | Views, cards, kits, standalone `chat/core/` |
| `tests/` | 107 | 9,688 | 87 unit files (~470 tests) + 17 E2E specs + `seed.js` |
| `styles/` | 13 | 6,483 | 12 source layers (185.5 KB) → `app.css` (121.3 KB) |
| `tools/` | 52 | 5,096 | Build, checks, Python visual-diff fixtures, context bundler |
| `docs/` | 49 | 4,378 | 9 ADRs, 9 plans, 8 roadmap YAMLs, 4 narrative docs, 3 standards |
| `vendor/` | 8 | 1,423 | `@lin-kon/ai-provider`, `@lin-kon/qr-data-share` (~48 KB) |
| `worker/` & `assets/` | 22 | 480 | Cloudflare Worker AI proxy + pet assets |

- **Total shipped static payload** (`js + styles + vendor + assets`): **~1.96 MB uncompressed**; `sw.js` precaches shell modules.
- **Runtime dependencies:** **0 UI frameworks**, 2 internal packages, 4 devDependencies (`eslint`, `@eslint/js`, `globals`, `@playwright/test`).
- **Git velocity:** **122 commits on HEAD** over **48 calendar days** (`2026-11-09` → `2026-12-26`), 1 solo author (`Linkon`).
- **Code cleanliness:** `0` `console.log`, `0` `eval`/`new Function`, `0` inline event handlers (`onclick=`), `4` `TODO`s, `1` native `confirm()` fallback (`js/ui/kit/confirm.js:45`), `78` `esc()` usages vs `23` `.innerHTML =` assignments.
- **Roadmap status (`check-docs.mjs --json`):** `129 / 132` scoped deliverables marked `implemented` (98%), 35 features, 41 narrative entries. Non-implemented: `ENGAGE-015` (planned), `PKG-STD-001` (planned), `PKG-CHAT-002` (planned), `DISC-003` (exploratory).
- **Automated check suite (`node tools/check.mjs`):** **14 / 14 passed in 16.8s** (line endings, vendor sync, SW list, import cycles, named imports, layers, stylesheet rules, CSS audit, JS conventions, inline HTML, sample coverage, docs & links, ESLint, unit tests).

---

## 3. Effort & Replacement Estimate (Human vs. AI)

Estimates reflect greenfield build + test + architecture + governance docs for ~58k total lines (excluding generated/vendored files):

| Build Mode | Calendar Time | Effort | Rough Market Cost |
|---|---|---|---|
| **1 Senior Full-Stack Engineer (no AI)** | **10–15 months** | 1,600–2,400 hrs | \$180k–\$350k (US/EU senior rate) |
| **Small Human Team** (1 Sr Eng + 1 Designer + 1 PM/Researcher) | **5–7 months** | 2,000–2,800 person-hrs | \$250k–\$420k (agency / loaded) |
| **Offshore Mid-Level Team** | **6–9 months** | 2,200–3,200 hrs | \$45k–\$100k |
| **Human Architect + AI Agents (actual repo)** | **48 days (~7 weeks)** | ~120–220 human steering/review hrs | Tooling + founder time |

**Where AI multiplied velocity vs. where it didn't:**
- **8×–12× faster:** Scaffolding pure domain modules, unit tests, static checkers, YAML roadmaps, documentation matrices, and CSS token discipline.
- **1.5×–2.5× faster:** Visual taste, interaction feel, screen hierarchy, and editing down scope.
- **Risk of negative leverage (<1×):** AI makes adding a new subsystem almost free, which quietly grows complexity debt (`view-memory-palace.js` at 1,062 lines, `palace-scene.js` at 899 lines, Today vertical sprawl, 9 plans) faster than a solo maintainer can curate or user-test.

---

## 4. Blank-Canvas Reading: Product Vision, Philosophy & Psychology

Discovered strictly from the codebase and docs — with zero external prompting:

**What this app actually is:** Not a habit tracker. It is a **local-first Personal Life Management System** built around a **Holistic Brain ↔ Limbs organism model**:
- **Compass / Spine** (Goals, Values, Life Phases) → Direction
- **Brain** (Knowledge Bank + spatial Memory Palace) → Cognition & retention
- **Limbs** (Habits, Tasks, Promises, Timers) → Agency & execution
- **Nervous System** (Mood, Energy, Rough/Rest Days, Reflections) → Capacity & honest state
- **Living History** (Garden, Roots, Pet, Friends) → Non-punishing continuity
- **Conscience / Companion** (Coach + Mentor personas) → Adaptive coordination

**Core ideological commitments (and why they stand out):**
1. **Continuity over fragile streaks:** Grace days, rough/rest days, and non-shaming re-entry treat pauses as normal biology, not moral failure.
2. **Effort over outcome:** Even 1–2 push-ups count; perfectionism is treated as a failure mode.
3. **Anti-extraction & epistemic honesty:** Zero fake percentiles, zero ads/dark patterns, explicit separation of *observed records*, *user reports*, and *tentative inferences*, plus peer-reviewed citations (PubMed/PMC) with transparent `local` (`BD`/`bn-BD`) → `global` fallback.
4. **Offline sovereignty & optional AI:** Core life records never require a server, account, or LLM. AI is a replaceable plugin, not the differentiator; **accumulated personal context is the moat**.
5. **Relational boundaries:** Explicitly forbids impersonating real family/therapists, diagnosing users, or manufacturing emotional dependency.

**Two unresolved psychological tensions:**
1. **Calm philosophy vs. maximalist surface:** The vision promises *"Quiet Instrument"* and *"presence without performing,"* yet the app now ships ~15+ intertwined concepts (habits, goals, tasks, promises, timers, sleep, mood, Memory Palace, Knowledge Bank, Connected Brain, Garden, Pet, Friends, Mentors, Reviews, Circles, Accounts, AI Chat, Research Notes). New users risk cognitive overload on Day 1.
2. **Gentle recovery vs. sharp accountability:** Compassion-first recovery (`ADR 0006/0007/0009`) sits alongside harder behavioral levers (Kael/Silas personas, cooling vitality, hard-binding promises with cooldown penalties). Both are intellectually sound — *for different people and moments* — but need real user validation so the tone doesn't feel schizophrenic.
3. **Paternalistic edge on research notes:** Temporary-pause-only (max 30 days, no permanent off) reinforces learning principles, though experienced users who already know SM-2 or Method of Loci may resent losing full opt-out control.

---

## 5. Engineering Findings & Real Defects Found

### High Priority (Security, Correctness & Durability)
1. **Vault coverage gap (`js/infrastructure/vault.js`):** Passphrase encryption covers only `reflections` and `habits[].notes`. Newer sensitive slices (`moodLogs`, `periodReflections`, `friendMessages`, `knowledgeBank` notes, `likings`, `memoryPalaces`) are stored unencrypted in IndexedDB even when the vault is locked.
2. **Silent crypto/decryption pitfalls:**
   - `js/infrastructure/cloud-backup-crypto.js` writes `iter: 210000` into the encrypted envelope, **but `decryptSnapshot()` ignores `envelope.iter` and hardcodes `ITER`** — changing `ITER` later will break decryption of older backups.
   - `vault.js` uses `PBKDF2 310,000` (vs `210,000` in backup crypto; OWASP 2023 recommends 600,000 for SHA-256) and silently swallows per-item decrypt errors inside `openWith()`.
   - `vault.js` `toB64` uses per-byte string concatenation rather than the chunked `0x8000` helper already used in `cloud-backup-crypto.js`.
3. **Cloud AI proxy exposure (`worker/proxy.js`):** Access control relies solely on CORS `Origin` header matching, which stops browsers but not `curl`/scripts. Without rate limiting, Turnstile, or signed tokens, a leaked proxy URL exposes `GEMINI_API_KEY` quota. Also `rawBody.length` checks UTF-16 chars rather than UTF-8 bytes, and `ALLOWED_MODELS` (`gemma-4-31b-it`, `gemma-4-27b-it`) drifts from `docs/ai.md` presets (`gemini-2.5-flash`).
4. **IndexedDB write durability & scaling (`js/infrastructure/store.js`):**
   - `snapshotSlices()` calls `JSON.stringify()` on **every state slice on every commit** just to detect dirtiness — fine today, sluggish with multi-year logs/notes.
   - No `pagehide`/`visibilitychange` flush guarantee for the async `storeChain`, and no cross-tab locking (`BroadcastChannel` / Web Locks API): two open tabs silently overwrite each other's slices.

### Medium Priority (Architecture, Performance & Hygiene)
5. **Cold-load & browser-shell inefficiencies (`index.html`, `tools/build-css.mjs`):**
   - Inline `<script>` dynamically appends `<link rel="stylesheet">` tags, hiding CSS from the HTML preload scanner (FOUC/LCP penalty).
   - External Google Fonts `<link>` sends requests off-device on an offline-first privacy app (self-hosting removes both privacy leak and offline fallback jitter).
   - No `<meta http-equiv="Content-Security-Policy">`.
   - `tools/build-css.mjs` uses regex minification (`\s*([{}:;,])\s*`) that can subtly alter descendant pseudo-selectors (e.g., `a :hover` → `a:hover`) or quoted strings containing `:`.
   - Unbundled ~202 ES modules create request waterfalls on first uncached mobile load before SW activation.
6. **File-size hotspots & modularization drift:**
   - CSS: `styles/chat.css` (1,527 lines, 40.8 KB — near the 50 KB cap), `styles/screens.css` (1,445 lines), `styles/components.css` (1,263 lines).
   - JS: `view-memory-palace.js` (1,062 lines), `palace-scene.js` (899 lines), `chat-shell.js` (821 lines), `mentor-recommendations.js` (614 lines), `settings-commands.js` (600 lines).
   - Minor inline layout styles still appear in `view-home.js:81-82` (bypassing `check-css.mjs`, which blocks color/gradient/shadow inline styles).
   - Two specificity risks in `chat.css:994, 1450` (`.cchat-msg.ai.streaming .cchat-bubble::after`), and `check-css-audit.mjs` reports `23 likely orphan candidates` in `--summary` (keyed as `likelyOrphanedClasses` in `--json`).
7. **Documentation drift vs. code reality:**
   - `docs/standards/css.md` cites a **180 KB** total CSS budget; `tools/check-css.mjs` actually enforces **240 KB** (current source: **185.5 KB**).
   - `docs/architecture.md` still states "17 domain, 5 application, 4 infrastructure" modules (actual: **82 / 24 / 10 / 85**).
   - Active docs (`ai.md`, `architecture.md`, `behavioral-engagement.md`) still cite pre-reorg flat paths (`js/coach.js`, `js/local-ai.js`, `js/vault.js`, `js/view-today.js`).
   - 4 `status: superseded` plans remain in `docs/plans/` instead of `docs/archive/`, and 3 plans use `status: active` instead of `status: working` per `DOC-005`/`AGENTS.md`.
8. **No static type-checking gate:** Plain JS without `tsc --noEmit` / `checkJs` leaves cross-slice shape mismatches detectable only by tests (which currently mitigate well, though won't scale forever at 200+ modules).
9. **Stubbed integrations to keep honest:** `cloud-adapter.js` is a noop offline adapter and `peer-discovery.js` has no live transport — both are clean ports, properly framed, but must not be conflated with live networked features.

---

## 6. UI/UX & Future-Readiness Assessment (2026 → 2030)

### What Already Feels Ahead of Its Time
- Composable appearance architecture: `theme` (`auto`/`light`/`dark`/`hud`) × `surface` (`bento`/`glass`/`hardware`) × `accent` (5 presets) + high contrast, patterns, dyslexia font, and text scaling — clean native CSS `@layer` cascade with zero runtime CSS-in-JS.
- Reusable, zero-host-dependency `js/ui/chat/core/` incubating package and `@lin-kon/*` modularization trajectory.
- Shared delegated `swipe.js` touch primitive with passive listeners and horizontal-dominance guard.
- Cultural localization instinct (Romanized Bangla / `bn-BD` research + locale-scoped Palace templates) rather than Silicon-Valley-only defaults.

### Where It Lags Modern & Emerging UI/UX Expectations
1. **Today-screen sprawl (`js/ui/views/view-home.js`):** Renders date strip, utility bar, welcome card, mood drawer, hero bento, timers, routine card, habits list, garden, garden metrics, reflection card, reflection actions, period plan, Knowledge Bank, and editor in one long vertical stack. Modern best-in-class apps win by showing **1 calm next decision + collapsible depth**.
2. **Capture friction:** No **Web Share Target API** (share links straight into Knowledge Bank from mobile OS), no **`Ctrl/Cmd+K` command palette**, no **one-tap voice-to-structured-log** (turning *"did 10 mins reading, feeling tired"* into mood + habit + note), and no **Badge API / Widget** surfaces.
3. **2026 Web Platform capabilities not yet tapped:**
   - **View Transitions API** for seamless card-to-detail and tab navigation.
   - **Scroll-driven animations & Container Queries** for adaptive bento cards without JS resize observers.
   - **Popover API / `<dialog>`** standardization for overlays and sheets (cleaner focus traps + top-layer z-index).
   - **Origin Private File System (OPFS) + SQLite WASM** (future persistence path once multi-year logs outgrow slice-JSON in IndexedDB).
4. **On-device AI wave (perfect fit for Life OS's privacy promise):** WebGPU / Transformers.js / browser built-in AI APIs (Summarizer, Prompt, Translator) can deliver *truly zero-server, zero-API-key* offline coaching, voice transcription, and semantic Knowledge Bank search without waiting on Qwen 7B local servers or cloud proxies.
5. **Real-world accessibility & performance proofing:** Verify 44×44 px touch targets across all controls, Lighthouse mobile cold-load metrics, and color-contrast matrix across all `3 × 3 × 5` theme/surface/accent combinations.

---

## 7. What a 20-Year Principal Engineer Would Do Next (Ordered)

1. **Freeze new features for 3–4 weeks.** Ship a real **5–15 person user study** (mix of direction-set and self-discovery users, including mobile `bn-BD` users) — watch where they hesitate, abandon, or smile.
2. **Simplify Today ruthlessly.** Make Today show 3 crisp elements by default (*Now / Next 1–3 actions / Quick mood or capture*) and fold Garden, Knowledge Bank, and Planning behind intentional tabs/drawers.
3. **Close the security & durability gaps.** Extend Vault encryption to `moodLogs`, `periodReflections`, `friendMessages`, and `knowledgeBank` notes; honor `envelope.iter` in `cloud-backup-crypto.js`; add auth/rate-limiting to `worker/proxy.js`; add `BroadcastChannel` + `pagehide` flush in `store.js`.
4. **Add zero-friction capture.** Implement Web Share Target in `manifest.webmanifest`, `Ctrl/Cmd+K` quick actions, and optional voice-to-log input.
5. **Modernize shell & tooling.** Static `<link>` CSS (or lightweight bundler like Vite/esbuild only for production), self-hosted fonts, CSP meta tag, fix `build-css.mjs` minifier, fix `check-css-audit.mjs` orphan parity, and add incremental `tsc --noEmit` (`checkJs`) on `#domain/*`.
6. **Prune doc drift.** Move the 4 superseded plans into `docs/archive/`, fix legacy `js/*.js` paths and the 180 KB vs 240 KB budget note, and verify `docs/plans/*` use `status: working`.
7. **Split the remaining monoliths:** `view-memory-palace.js` (1,062 lines), `palace-scene.js` (899 lines), and `styles/chat.css` (1,527 lines).

---

*Next snapshot checklist: re-run metrics, diff the Section 1 scorecard, compare Today vertical height/card count, and track real-user retention evidence alongside automated checks.*

---

## 8. Return Check — Post-Fix Verification (2026-12-26)

> **Purpose:** Appended after closing the baseline audit's engineering, docs, and multimedia gaps so this snapshot shows both the *before* (`7748ab6`) and *after* state in one place. Original Sections 1–7 above remain untouched.

### Verification Scorecard (Baseline vs. Post-Fix)

| Parameter | Baseline (`7748ab6`) | Post-Fix State | Status |
|---|---|---|---|
| **Automated checks** | 14/14 | **15/15, 0 warnings** (`node tools/check.mjs`) | Closed (`tsc` domain check + stricter docs checks added) |
| **E2E tests** | 17 specs | **17 specs passing** (`npm run e2e` run manually) | Verified |
| **Unit test files** | — | **90 files** (`tests/*.test.js`) | Expanded (media, packs, sync, Vault v3, sample) |
| **Roadmap progress** | — | **141 / 144 (98%)** | 3 planned (`ENGAGE-015`, `PKG-STD-001`, `PKG-CHAT-002`) |
| **Managed docs / plans** | Drift flagged | **28 managed docs · 2 plans** (`user-validation-study` deferred) | Closed (consolidation reset + 3-lifecycle rule) |
| **Cold boot & media** | Pre-multimedia | **253 SW files · 1 lazy pack** (`packs/manifest.json`) | Closed (lazy sample import, quota/GC UI, `.losm`, `media-sync.js`) |
| **Security & durability** | 6.5 / 10 | **Vault v3 · Web Locks · Sync v2** | Critical gaps closed |

### Fixes Verified Since Baseline
1. **Security & durability:** Vault Format v3 (all sensitive slices sealed), `envelope.iter` backup KDF compatibility, Web Locks cross-tab manifest rev guard + selective reconciliation, sync v2 sanitizers + zip-bomb cap + QR checksum guard, and unused `key` cleanup in `js/infrastructure/vault.js`.
2. **Modularization & ergonomics:** Split `view-memory-palace.js`, `palace-scene.js`, and `styles/chat.css`; added `tsconfig.domain.json` (0 errors), `crypto-util.js`, `Ctrl+K` command palette, Web Share Target, and optional Web Speech API voice-to-log.
3. **Multimedia & lazy packs (client complete):** Content-addressed `media-store` (DB v2 ref-counting), OPFS/WebP/Opus `media-pipeline.js`, `media-commands.js` (`Palace`/`Voice`/`Garden`/`Other` quota meters, `chatAudio` GC protection, idle GC), Settings → **Storage & media** (cached-pack delete/clear), `.losm` `LOSM1` archive export/import in Settings → **Backup & restore**, `media-sync.js` + `cloud-adapter.js` blob sync stubs, lazy `loadSampleData()`, and SHA-256-verified `packs/locales/en.json` + `packs/manifest.json`.
4. **Docs consolidation & governance:** Merged ADRs 0001–0009 into `docs/history/decisions.md`, distilled completed plans into `docs/history/timeline.md`, promoted `docs/standards/vendoring.md`, deferred `docs/plans/user-validation-study.md`, restored snapshots under `docs/history/snapshots/` with no-auto-delete protection, and added `docs/history/benchmarks.md`.

### Still Open (Next Snapshot Targets)
1. Run `docs/plans/user-validation-study.md` (`5–15` real testers, including mobile `bn-BD` users).
2. Wire a deployed backend URL into `js/infrastructure/cloud-adapter.js` when opt-in cloud blob sync goes live.
3. Author additional locale packs (`bn`, `bn-roman`) under `packs/locales/` and continue `docs/plans/evidence-living-ux-plan.md`.
