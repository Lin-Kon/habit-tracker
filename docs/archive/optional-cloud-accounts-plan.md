---
id: optional-cloud-accounts-plan
title: Optional Cloud Accounts, Encrypted Backup, Public Feed & Guidance Circles Plan
purpose: Track phased implementation of opt-in cloud accounts, encrypted snapshot backup, public habit feed, and non-coercive guidance circles for ADR 0005.
type: working
status: superseded
owner: architecture
audience: [developer, agent, maintainer]
authoritative_for: []
source_of_truth: false
created: 2026-12-20
completion_condition: Archive or supersede into [Architecture](../architecture.md) once Phases 1-4 (ACCT-001, PLAT-005, SOC-001, SOC-002, SOC-003) are implemented
replacement: [docs/architecture.md, docs/adr/0005-optional-cloud-accounts-and-social-feed.md]
---

# Optional cloud accounts, encrypted backup, public feed & guidance circles plan

* **Status:** Superseded — Phases 1–4 implemented on `main`. See [Architecture](../architecture.md) and [ADR 0005](../adr/0005-optional-cloud-accounts-and-social-feed.md).
* **Governing decision:** [ADR 0005](../adr/0005-optional-cloud-accounts-and-social-feed.md)
* **Architecture reference:** [Architecture](../architecture.md)

## 1. State Slice Boundaries (State v8 target)

Keep **local persona data** separate from **cloud transport state** and **circle suggestions**:

* **`state.profile` (existing — travels in `SYNC_SET`):** Local persona context (`name`, `age`, `role`, `tone`, `mentor`, optional customizable fields). Works 100% offline with zero account.
* **`state.account` (new — non-secret cloud transport preferences):**
  * `enabled`: boolean (`false` by default; toggled in Settings).
  * `userId` / `handle`: string | null (display handle for opted-in feed/circles; never stores auth tokens).
  * `backupEnabled`: boolean (client-side encrypted snapshot sync toggle).
  * `shareSlices`: `{ habits: boolean, goals: boolean, mood: boolean, reflections: boolean }` (granular privacy controls; vault-locked entries remain excluded).
  * `lastSyncAt`: number | null.
* **`state.circles` (new — non-coercive family/friend guidance circles):**
  * `members`: array of `{ id, name, relationship, handle, notes, status: "invited" | "connected" }` (starter details created by inviter, fully editable by recipient once they set up their persona profile).
  * `incomingSuggestions`: array of untrusted draft habit/goal suggestions awaiting explicit user approval, edit, or dismissal.
* **Per-habit visibility field (`habit.visibility`):** `"private"` (default) | `"circle"` | `"public"`. Private reflections (`state.reflections`) and vault-encrypted notes are never serialized into feed or circle payloads.

## 2. Infrastructure Adapter Ports (`js/infrastructure/cloud-adapter.js`)

All network calls must live behind a pluggable adapter registered with `js/application/` via callbacks, defaulting to an offline `noop` adapter:

* **`auth` port:** `signUp(credentials)`, `signIn(credentials)`, `signOut()`, `getSession()` (session tokens stay in `infrastructure/` storage, never in `state`).
* **`encryptedBackup` port:** `uploadSnapshot(encryptedBlob, meta)`, `downloadLatestSnapshot()` (reuses client-side Web Crypto encryption from `js/infrastructure/vault.js` / `js/infrastructure/sync-core.js`).
* **`publicFeed` port:** `publishHabit(sanitizedHabitDto)`, `unpublishHabit(habitId)`, `fetchFeed({ category, cursor })`, `reportItem(itemId, reason)`.
* **`circles` port:** `createInvite(starterProfileDto)`, `acceptInvite(inviteCode, localProfileDto)`, `sendSuggestion(memberId, draftHabitDto)`, `fetchCircleUpdates()`.

## 3. Invariants & Guardrails

* **Zero-server root invariant:** With `state.account.enabled === false` or `navigator.onLine === false`, zero network requests are attempted and all core features work identically to today.
* **Free-will invariant (`SOC-003`):** Circle members cannot lock settings, force habit creation, modify another user's habits, or trigger punitive rules. Incoming suggestions and cloned feed templates (`SOC-002`) always enter a local review step and can never create evidence-gated **promises**.
* **Layer & performance compliance (`TECH-003`):** `js/domain/` imports zero `infrastructure/` or `ui/` modules (`tools/check-layers.mjs`), multi-year logs use indexed queries, and the Community Feed / Circles UI lazy-loads on demand.

## 4. Phased Delivery

1. **Phase 1 — State & Adapter Foundation (`ACCT-001` [partial], `AI-006` [implemented]) — Completed:** Added `state.account` / `state.circles` slices, Settings opt-in UI, slice-level sharing toggles (`js/domain/account-rules.js`, `js/application/account-commands.js`), and `js/infrastructure/cloud-adapter.js` (`noop` default) with Node (`tests/account-phase1.test.js`) and Playwright (`tests/e2e/account.spec.js`) coverage.
2. **Phase 2 — Encrypted Cloud Backup (`PLAT-005`):** Wire client-side encrypted snapshot upload/restore and conflict review in Settings alongside existing QR/LAN sync (`PLAT-002`).
•  [x] (Implemented and verified in tests/account-phase2.test.js):
	• [x] Client-side PBKDF2 + AES-GCM snapshot encryption (js/infrastructure/cloud-backup-crypto.js) attached via getCloud().crypto (js/infrastructure/cloud-adapter.js).
	• [x] Slice-filtered backup payload builder and locked vault exclusion (buildBackupPayload / validateBackupPayload in js/domain/account-rules.js).
	• [x] Sign-up, sign-in, sign-out (preserving local data), startup session restore (restoreCloudSession() in js/application/start.js), and encrypted upload/restore commands (js/application/account-commands.js).
	• [x] Settings UI controls for account auth and encrypted backup/restore (js/ui/views/view-settings.js).
3. **Phase 3 — Public Habit Feed & Performance (`SOC-001`, `SOC-002`, `TECH-003`):** Add per-habit visibility toggles, lazy-loaded Community Feed view with mute/report controls, one-click draft cloning, and multi-year log indexing.
[x] Phase 3 (SOC-001, SOC-002): Per-habit visibility controls (private/partners/public), sanitized public habit publishing, and category-filtered community habit feed with one-action cloning (tests/account-phase3.test.js).
4. **Phase 4 — Non-Coercive Family & Friend Circles (`SOC-003`):** Add starter invite creation (name, relationship, customizable notes), recipient profile claim flow, voluntary progress check-ins, and review-gated habit suggestions.
[x] Phase 4 (SOC-003): Non-coercive family and friend guidance circles with editable starter entries, voluntary progress check-ins, and user-approved habit suggestions (tests/account-phase4.test.js, tests/e2e/account.spec.js).
