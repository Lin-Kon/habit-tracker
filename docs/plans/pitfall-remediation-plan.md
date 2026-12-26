---
id: pitfall-remediation-plan
title: Snapshot Pitfall Remediation Plan
purpose: Track phased remediation of the security, durability, build-tooling, documentation-drift, and UX pitfalls identified in the 2026-12-26 project snapshot.
type: working
status: working
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: []
source_of_truth: false
created: 2026-12-26
completion_condition: Archive after Phases 1–4 are verified or superseded.
---

# Snapshot Pitfall Remediation Plan

Tracks follow-through on the findings in [2026-12-26-project-snapshot.md](../archive/snapshots/2026-12-26-project-snapshot.md). Builds on [Architecture](../architecture.md), [ADR 0004](../adr/0004-state-v7-and-dispatcher.md), [ADR 0005](../adr/0005-optional-cloud-accounts-and-social-feed.md), [CSS System Standard](../standards/css.md), and [AI Integration](../ai.md).

## Phase 1 — Major pitfalls (completed 2026-12-26)

Low-risk, high-impact fixes isolated from unrelated working-tree edits:

- [x] **Backup crypto KDF compatibility (`js/infrastructure/cloud-backup-crypto.js`):** Honored validated `envelope.iter` (`100_000`–`2_000_000`) during `decryptSnapshot()` instead of hardcoding `ITER`, keeping existing backups readable if the default iteration count increases later. Added regression test in `tests/account-phase2.test.js`.
- [x] **Vault reliability & encoding (`js/infrastructure/vault.js`):** Switched `toB64()` to chunked `0x8000` encoding and tracked per-item decryption failures via `getVaultDecryptErrors()` inside `openWith()` (reset on unlock/lock). Added regression tests in `tests/vault.test.js`.
- [x] **Cloud AI proxy hardening (`worker/proxy.js`):** Checked UTF-8 byte length via `TextEncoder`, capped message count (`64`) and content length (`32_000`), clamped `temperature` (`[0, 2]`), checked `Number.isFinite` on `maxTokens`, guarded `upstream.json()`, and added optional constant-time `env.PROXY_AUTH_TOKEN` Bearer authentication (non-breaking when unset).
- [x] **Store durability & cross-tab signal (`js/infrastructure/store.js`):** Exported `flushStore()`, `onExternalStoreWrite()`, `closeStoreChannel()`, and `BroadcastChannel` (`lifeos-store`) write notices with `.unref()` for Node test exit safety. Added regression test in `tests/persistence.test.js`. (Note: UI banner wiring for cross-tab conflicts and `pagehide` warning remain follow-up work.)
- [x] **Safe CSS bundler (`tools/build-css.mjs`):** Replaced the naive regex minifier with a zero-dependency string/comment-aware `minifyCss()` preserving quoted strings and descendant pseudo-selectors (e.g., `a :hover`). Rebuilt `styles/app.css` and `sw.js`; added regression test in `tests/css-audit.test.js`.
- [x] **Active documentation drift:** Synced `docs/standards/css.md` (180 KB → 240 KB budget), `docs/architecture.md` (current module counts and layered paths), and `docs/ai.md` (layered paths + `worker/proxy.js`).

## Phase 1.5 — Sync & Backup Security Audit (completed 2026-12-26)

Findings from deep audit of `js/infrastructure/sync-*.js`, `js/infrastructure/vault.js`, `js/application/ports.js`, and `js/application/account-auth-commands.js`:

- [x] **Decompression zip-bomb DoS (`js/infrastructure/sync-codec.js`):** Replaced unbounded `new Response(...).arrayBuffer()` gzip inflation in `pipeBytes()` with a streaming byte-capped reader (`MAX_UNPACK_BYTES = 2_000_000`).
- [x] **QR frame mixing (`js/infrastructure/sync-codec.js`):** Added `chk !== cur.chk` guard inside `frameAssembler.add()` so colliding 4-char session IDs reject mismatched checksums immediately.
- [x] **Dead & vault-sensitive sync payload leak (`js/infrastructure/sync-core.js`):** Removed `SYNC_FEATURES` (`moodLogs`, `likings`, `promises`, `cooldowns`, `memoryPalaces`, `reviews`, `mentorState`, `baseProgression`) from `SYNC_SET` — previously `syncFlat()` transmitted all 8 (including plaintext `moodLogs` even with Vault ON) while `sync-validate.js` silently dropped 100% of them on receive. Listed as `SYNC_FEATURES_PENDING_VALIDATION` until field-by-field sanitizers are implemented.
- [x] **In-memory key hygiene (`js/infrastructure/sync-core.js`):** `forgetDevice()` now evicts `keyCache[secret]` before removing the device record.
- [x] **Backup restore undo & Vault safety (`js/application/account-auth-commands.js`):** Included `moodLogs` and `reflections` in `ui.snap`, and routed restored plaintext reflections through `vault.reflSet()` when `vaultOn()` is true and unlocked (never writing plaintext directly into `state.reflections` while vault is enabled). Note: check `js/ui/actions.js` `undo()` to apply `moodLogs`/`reflections` when present.
- [x] **Regression tests:** Added `tests/sync-security.test.js`.

### Open low-risk follow-ups discovered during audit
- `js/application/ports.js:30` defaults `vaultKey: () => null` while `vault.js` exports `let vaultKey` (property, not function) — align behind `isVaultUnlocked()` / `hasVaultKey()` getter.
- Naming clash: `state.settings.account` (local peer-sync ID) vs top-level `state.account` (cloud account per ADR 0005) — rename local sync ID in a future schema v8 migration.
- Add validated field-by-field sanitizers in `sync-validate.js` before re-enabling any slice from `SYNC_FEATURES_PENDING_VALIDATION` in peer sync.

## Phase 2 — Vault coverage expansion (completed 2026-12-26)

Executed on Format v3 using a single generic `fieldPlain` cache + `fieldVersions` epoch guard in `js/infrastructure/vault.js` wired through `js/application/ports.js`:

- [x] **Sealed slices (Format v3):** `moodLogs[].note`, `periodReflections[].{text,whatMattered,learned}`, `friendMessages[].text`, and `knowledgeBank[].notes` (alongside existing v2 `reflections` and `habits[].notes`). Searchable metadata (`title`, `summary`, `url`, `tags`, `date`, `mood`, `energy`) stays readable.
- [x] **Idempotent v1/v2 → v3 upgrade:** `openWith()` decrypts existing v2 fields, detects any unsealed plaintext fields, seals them under `vaultKey`, bumps `state.settings.vault.v = 3`, and saves.
- [x] **Fail-closed writes & zero plaintext leak:** `fieldSet()` writes ciphertext only after async AES-GCM resolves and guards against `vaultWriteEpoch` invalidation; `promises-commands.js`, `review-commands.js`, `garden-commands.js`, and `knowledge-commands.js` block or bypass sealed mutations when locked (and `friends/chat` avoids leaking encrypted replies into `state.friends[].line`).
- [x] **Locked-safe reads (no `[object Object]`):** Fixed `mood.js` (preserves encrypted `existing.note`), `history-retrieval.js`, `knowledge-retrieval.js`, `home-cards.js`, `mentor-cards.js`, `friend-provider.js`, and `knowledge-cards.js` (including `fd.has("notes")` guard so editing title/tags while locked never fails).
- [x] **Tests added:** End-to-end Vault v3 round-trip, fail-closed locked write, v2→v3 auto-upgrade, in-flight race cancellation, and `vaultOff()` restore in `tests/vault.test.js`.

## Phase 2.5 — Cross-Tab Conflict Guard & Portable Vault-v3 Cloud Backups (completed 2026-12-26)
- [x] **Cross-tab revision guard (`js/infrastructure/store.js`, `js/application/ports.js`, `js/ui/app.js`):**
  - Added monotonic `rev`, `lastChanged`, and `writer` inside `state:__manifest`.
  - Serialized writes via `Web Locks API` (`navigator.locks.request("lifeos-idb-write", ...)`, graceful fallback when unavailable).
  - Read manifest inside the same `readwrite` transaction to preserve disjoint slices written by another tab and fire `onStoreConflict()` when the same slice overlaps.
  - Added `hasPendingWrites()`, `getStoreRev()`, and `idbReadChangedSlices(keys)`; wired `pagehide`/`beforeunload` flush guards and Vault-aware live slice reconciliation in `app.js` via `vault.rehydratePlain()` (falls back to warning toast if local writes are pending or the user is actively typing in a form field; locks fail-closed if another tab altered `settings.vault`).
- [x] **Portable Vault-v3 cloud backup & restore (`js/domain/account-rules.js`, `js/application/account-auth-commands.js`):**
  - Added `isVaultBlob()` and resolver callbacks (`resolveNote`, `resolveRefl`, `resolveMoodNote`) in `buildBackupPayload()` so unlocked backups contain portable decrypted plaintext inside the backup's own AES-GCM envelope, and unresolved `{ iv, ct }` Vault blobs are never exported to break another device.
  - Updated `restoreEncryptedBackup()` to re-seal restored `habits[].notes`, `moodLogs[].note`, and `reflections` through `vault` when `vaultOn()` & unlocked, and fail-closed (preserve existing ciphertext, never write plaintext) when `vaultLocked()` is true.
- [x] **Regression tests:** Added conflict/disjoint-merge tests in `tests/persistence.test.js` and portable Vault-blob backup tests in `tests/account-phase2.test.js`.

## Phase 2.6 — Peer Sync v2 Sanitizers (completed 2026-12-26)
- [x] **Strict feature-slice sanitizers (`js/infrastructure/sync-feature-validate.js`):** Added field-by-field, length-bounded, prototype-safe sanitizers for all 8 previously gated Life OS slices (`moodLogs`, `likings`, `promises`, `cooldowns`, `memoryPalaces`, `reviews`, `mentorState`, `baseProgression`).
- [x] **Wired into `sync-validate.js` & `sync-core.js`:** Re-enabled `SYNC_FEATURES` in `KEYRE`, `cleanValue()`, and `SYNC_SET` with Vault-v3 safety — `syncFlat()` strips `moodLogs[].note` when `vaultOn()` is true, and `cleanMoodLogs()` rejects `{ iv, ct }` blobs and plaintext notes when Vault is active.
- [x] **Regression tests:** Updated `tests/sync-security.test.js` to verify Vault note stripping, clamping, unknown-field removal, and prop coordinate clamping.
- [x] **Resolved in schema v8:** Renamed `state.settings.account` → `state.settings.syncAccount` while keeping wire key `a|me` and `pkt.v = 1` unchanged for existing paired devices.
- [x] **Note:** `node tools/build-sw.mjs` and `node tools/check.mjs` run and verified.

## Low / Medium Backlog (for Flash / Low tiers later)

Deliberately skipped during High-effort sessions to conserve quota. Safe, mechanical tasks with clear specs:

- [ ] **Git checkpoint:** Split current dirty tree into 2 clean commits (1: Memory Palace / research-notes / locale; 2: snapshot + hardening phases 1–3.6 + Vault v3).
- [x] **Doc hygiene:**
  - Moved the 4 `status: superseded` plans out of `docs/plans/` into `docs/archive/` (`css-architecture-optimization-plan.md`, `life-os-architecture-plan.md`, `optional-cloud-accounts-plan.md`, `phase3-modularization-plan.md`) and updated references in `docs/README.md`, `docs/archive/README.md`, `docs/adr/0003-life-os-expansion.md`, `docs/adr/0004-state-v7-and-dispatcher.md`, `docs/ai/agent-guide.md`, and `AGENTS.md`.
  - Normalized active plans in `docs/plans/` to `status: working` (`evidence-living-ux-plan.md`, `knowledge-brain-integration-plan.md`, `living-companion-home-plan.md`).
  - Fixed remaining pre-reorg flat `js/*.js` path references in `docs/behavioral-engagement.md`.
- [x] **Shared crypto utility:** Extracted chunked `toB64`/`fromB64` + `derivePbkdf2AesKey()` into `js/infrastructure/crypto-util.js` (zero `state`/`ui` imports) shared by `vault.js` and `cloud-backup-crypto.js`.
- [x] **Small code cleanups:**
  - Removed mismatched `vaultKey: () => null` default from `js/application/ports.js` (callers use `getVaultKey()` / `isVaultUnlocked()`).
  - Capped the ephemeral resolved queue in `js/application/ai-proposal-commands.js` (`MAX_RESOLVED_PROPOSALS = 50`).
  - Moved inline layout styles from `js/ui/views/view-home.js` (`los-focus-plan`) and `js/ui/views/home-cards.js` (`welcome-return-actions`) into `styles/screens.css` / `styles/components.css`.
  - [x] **PBKDF2 desktop baseline:** Measured Node Web Crypto `310_000` → `155.8 ms` vs `600_000` → `288.1 ms`; keep `VAULT_ITER = 310_000` until verified on mid-range mobile (~3–5× slower).
- [x] **Today declutter mechanical execution:** Implemented the 3-zone progressive-disclosure blueprint (`home-garden`, `home-reflect`, `home-brain` native `<details class="today-disclosure">` with badges and auto-expand rules; idle `readyCard` folded unless `openSec.qtimer === true`) and updated `tests/e2e/companion-home.spec.js`.
- [x] **Shell polish (partial):** Removed dead commented `#back`/`#fwd` markup and added `<meta http-equiv="Content-Security-Policy">` in `index.html`. Dynamic `isLocal` stylesheet injection intentionally retained for build-free local dev (`tools/check-css.mjs` checks it against `LAYERS`); self-hosted fonts deferred to a dedicated asset PR.
- [x] **Sync schema v8:** Renamed local peer-sync ID `state.settings.account` → `state.settings.syncAccount` (`STATE_VERSION = 8`) with idempotent `migrateState()` / `hoistLegacySlices()` / `ensureAccount()` upgrades while keeping wire key `a|me` and `pkt.v = 1` compatible with existing paired devices.
- [x] **Product confirmation:** Fixed `buildBackupPayload()` (`js/domain/account-rules.js`) to include archived habits directly from `srcState.habits` (it was only excluding them as a side effect of reusing `filterSharedContext()`, which still excludes archived habits for sharing).

## Phase 3 — Shell, modern UX & Today simplification (blueprint ready)

### A. Today (`js/ui/views/view-home.js`) Progressive-Disclosure Architecture
**Problem:** `homeView()` currently mounts 11+ stacked sections in `.today-primary` (`todayListBody`, `gardenCard`, `gardenMetricsCard`, `periodReflectionCard`, `reflectionSuggestionActions`, `periodPlanCard`, `knowledgeBankCard`, `knowledgeEditCard` plus hero, utilities, welcome card, mood drawer, timers, and routine card). `gardenCard()` is duplicated on Today *and* inside `explore-home.js`.

**Target 3-zone calm hierarchy (for Low/Flash implementation):**
1. **Zone 1 — Now & Next (always visible, above the fold):**
   - `dateStrip(t)` + compact `homeUtilities(T, los)` + `welcomeReturnCard()` (only when absent)
   - `todayHeader(plan.all)` + `homeOverviewStrip(snap)` (compact single-line pill row) + `focusBanner` (only if approved plan exists)
   - `sideCards` (only when a timer/orphan prompt is active; fold idle `readyCard` collapsed by default unless `openSec.qtimer === true`)
   - `moodDrawer` (only when toggled via `ui.moodOpen`)
2. **Zone 2 — Action (primary workspace):**
   - `routineHomeCard(los)` (compact collapsible strip when configured)
   - `todayListBody(plan, t)` — the main focus of Today
3. **Zone 3 — Secondary Life Systems (folded by default via native `<details class="los-disclosure">` or a 3-chip segmented switcher stored in `getViewState("home", { tab: "none" })`):**
   - **`Garden`** → renders `gardenCard()` + `gardenMetricsCard()` (also stays directly open inside `explore-home.js`!)
   - **`Reflect & Plan`** → renders `periodReflectionCard()` + `reflectionSuggestionActions()` + `periodPlanCard()`
   - **`Brain`** → renders `knowledgeBankCard()` + `knowledgeEditCard()`
   - **Auto-expand rules (preserve E2E/deep-link flows!):**
     - If `knowledgeEditCard()` has an active editing item, auto-open `Brain`.
     - If `reflectionSuggestions.length > 0` or `homeCardsUi().showReflForm || showPlanForm`, auto-open `Reflect & Plan`.
     - Keep a single summary badge per folded section (e.g., `Garden · Stage 2`, `Reflect · 1 draft`, `Brain · 4 ideas`) so users see signal without clutter.
4. **Inline style cleanup:** Move `view-home.js:81-82` (`los-focus-plan` padding/margin/flex) and `home-cards.js:199` (`gap:8px;flex-wrap:wrap`) into `styles/screens.css` / `styles/components.css`.
5. **Do not regress E2E selectors:** Check `tests/e2e/companion-home.spec.js`, `hub.spec.js`, `smoke.spec.js`, and `tasks-and-tags.spec.js` before hiding any card — update tests *only* where a deliberate `<summary>` click replaces unconditional visibility.

### B. Shell Modernization & Zero-Friction Capture
- [x] **Shell polish & CSP:** Removed dead commented markup and added `<meta http-equiv="Content-Security-Policy">` in `index.html`; evaluated self-hosted fonts (`Bricolage Grotesque` + `Atkinson Hyperlegible`, deferred to a dedicated asset PR). Dynamic `isLocal` stylesheet injection is intentionally retained for build-free local dev (`tools/check-css.mjs` checks it against `LAYERS`).
- [x] **Zero-friction capture (core):** Added Web Share Target in `manifest.webmanifest` wired to Knowledge Bank prefill in `js/ui/app.js`, a zero-dependency `Ctrl/Cmd+K` quick actions palette (`js/ui/kit/command-palette.js`), and optional progressive-enhancement Web Speech API voice-to-log (`js/ui/kit/voice-input.js`) wired to Knowledge Bank and Today reflection/plan forms with graceful offline/unsupported fallbacks.

## Phase 3.5 — Dispatcher, Commit & Core Data Integrity (completed 2026-12-26)
- [x] **Async command premature commit (`js/application/dispatcher.js`):** Skipped synchronous `commit()` / `emitEvent()` when a command handler returns a Promise (`typeof result.then === "function"`), eliminating stale mid-flight saves and double-renders while preserving `{ ok, result, events }` return shape for callers awaiting `res.result`. (Async handlers needing domain events should emit them via `emitEvent()` after `await` succeeds.)
- [x] **Commit listener fault isolation (`js/application/commit.js`):** Wrapped each `onCommit` listener in `try/catch` so one failing subscriber never strands downstream UI/state listeners.
- [x] **Silent JSON export data loss (`js/application/data-commands.js`):** Rewrote `exportObj()` to spread `snapshotState()` instead of a stale hardcoded key list — restores 8 previously dropped slices (`knowledgeBank`, `friends`, `friendMessages`, `periodReflections`, `periodPlans`, `experiments`, `garden`, `cosmetics`) and prevents future slice drift.
- [x] **Prototype pollution guard (`js/application/data-commands.js`, `js/application/start.js`):** Replaced `Object.assign(state.settings, ...)` on loaded/imported settings with `assignSafe()`, dropping `__proto__`, `constructor`, and `prototype` keys (and guarding against non-object/array `data.settings` in `start()`).
- [x] **Archived habit sharing leak (`js/domain/account-rules.js`):** Updated `buildVoluntaryCheckIn()` to check `habit.archived || habit.arch`, matching `buildPublicHabitSnapshot()` and `filterSharedContext()`.
- [x] **Finite numeric guards (`js/domain/core.js`):** Added `Number.isFinite` checks to `rollover` and `keepDays` inside `norm()`.
- [x] **Resolved:** `buildBackupPayload()` now preserves archived habits in personal encrypted backups while `filterSharedContext()` continues to exclude them from sharing.
- [x] **Note:** `node tools/build-sw.mjs` and `node tools/check.mjs` run and verified.

## Phase 3.6 — Chat, Time Math & AI Parser Hardening (completed 2026-12-26)
- [x] **Protocol-relative URL & sentinel guard (`js/ui/chat/core/chat-markdown.js`):** Rejected `//evil.com` in `SAFE_URL_RE` (`/^(?:https?:\/\/|mailto:|\/(?!\/)|#)/i`) and preserved unmatched `@@CCHAT_TOK_N@@` text instead of rendering `"undefined"`.
- [x] **Negative-minute clock & minute validation (`js/domain/time-math.js`):** Wrapped negative inputs properly in `tstr()` and rejected minutes `> 59` in `formatTime()`.
- [x] **Local-model JSON parsing (`js/infrastructure/local-ai.js`):** Extracted outer `{...}` JSON block when local 7B models wrap JSON in prose, validated object shape, clamped `target`/`tiny >= 0`, and enforced `HH:MM` format for `type === "time"`.
- [x] **AI proposal gate verified (`js/domain/ai-proposals.js`):** Confirmed allowlist is restricted to `["tasks/create", "habits/add", "knowledge/create"]`. (Minor open note: `js/application/ai-proposal-commands.js` keeps an unbounded in-memory queue.)

## Phase 4 — Validation, typing & modularization (in progress)

- [x] **Canonical domain type contracts (`types/domain.d.ts`, `jsconfig.json`, `tsconfig.domain.json`):** Authored zero-runtime ambient TypeScript contracts covering `AppState` (v7), `VaultEnvelope`/`VaultProtected` (v3), `BackupEnvelope`, `StoreManifest`/`StoreConflictInfo`, `Habit`, `MoodEntry`, `KnowledgeItem`, `MemoryPalace`, `PeriodReflection`, `PeriodPlan`, `FriendMessage`, `PromiseRecord`, `ReviewRecord`, `AccountState`, `CirclesState`, `MediaRef`, and dispatcher types; mapped `#domain/*`, `#application/*`, `#infrastructure/*`, `#ui/*`, `#vendor/*` in `jsconfig.json`, and added `tsconfig.domain.json` (`allowJs` + `checkJs` + `noEmit`) for `npx tsc -p tsconfig.domain.json` when TypeScript is available.
- [x] **Memory Palace monolith decomposition (`js/ui/views/`):**
  - Split `palace-scene.js` (1,024 lines) into `palace-scene-art.js` (SVG artwork + prop catalog), `palace-scene-interactions.js` (coords, drag, keyboard, swipe, photo upload), and `palace-scene.js` (clean Room Map card; extracted `renderSceneFrame` to clear the 30-interpolation complexity warning).
  - Split `view-memory-palace.js` (1,141 lines) into `palace-state.js` (shared UI state + helpers), `palace-recall.js` (tour + flip-card deck), `palace-zones.js` (zones/pins/knowledge/settings/danger), and `view-memory-palace.js` (lean screen shell).
  - **Fixed 3 broken delete commands** in `palace-zones.js` (formerly `view-memory-palace.js`): `palace/removeLocus` → `palace/deleteLocus`, `palace/removeRoom` → `palace/deleteRoom`, `palace/removePalace` → `palace/deletePalace`.
  - Migrated `backdropDataUrl` in `palace-scene-interactions.js` / `palace-scene.js` to `media-store` (`bgMediaId` via `#application/ports.js`, Vault-aware encrypted blobs, legacy `backdropDataUrl` read fallback, `collectMediaRefs` updated).
- [x] **Real-user validation kit (`docs/plans/user-validation-study.md`):** Created a 25-minute moderated session script (Tasks 1–5), debrief questions, Day-7 return check, and decision thresholds covering direction-set, discovery, and mobile `bn-BD` users.
- [ ] Execute the 5–15 person usability/retention study using `docs/plans/user-validation-study.md` before adding major new subsystems.
- [x] Run `npx tsc -p tsconfig.domain.json` once TypeScript is installed and resolve any surfaced JSDoc annotations (104 errors across 24 domain files → 0 errors).
- [x] Move the 4 `status: superseded` plans out of `docs/plans/` into `docs/archive/` and normalize active plans to `status: working`.
- [x] Split `styles/chat.css` (1,764 lines) into `styles/chat.css` (shell, header, inbox home, banner), `styles/chat-thread.css` (stage, stream, bubbles, markdown, audio, streaming), and `styles/chat-composer.css` (composer, filters, settings, pet stage, overlays, cards, responsive) with identical `@layer components` order and zero specificity changes.
