---
id: next-priorities-plan
title: Next Priorities Plan (By Effort & Leverage)
purpose: Organize the post-burn-down engineering, validation, and scaling roadmap into Extra High Effort, High, Medium, and Low tiers for a solo developer.
type: working
status: working
owner: engineering
audience: [user, developer, agent, maintainer]
authoritative_for: []
source_of_truth: false
created: 2026-12-30
completion_condition: Distill completed tiers into docs/history/timeline.md and remove once the next milestone snapshot supersedes this queue.
---

# Next priorities plan (by effort & leverage)

Follows the **2026-12-30 burn-down** (`0` cross-feature edges, `0` JS ≥ 1,000 lines, `0` runtime TS errors, `cleanValue` & `buildTypedGraph` decomposed, `sync-slice-validate.js` at `91.97%` branch coverage, `18` SHA-256 lazy packs, and `2026-12-30-project-snapshot.md` completed). Grounded in [2026-12-30-project-snapshot.md](../history/snapshots/2026-12-30-project-snapshot.md) and [benchmarks.md](../history/benchmarks.md).

> **Rule of thumb for the next wave:** Prioritize **real-user evidence** and **structural ceilings** over adding new feature tabs.

---

## Extra High Effort (Multi-session architecture / external triggers)

1. **Per-entity sync + Hybrid Logical Clocks (HLCs)**
   - **Why:** Whole-array records (`s|tasks`, `s|knowledgeBank`, `s|memoryPalaces`, `s|periodPlans`) using raw `Date.now()` LWW can clobber concurrent offline edits or suffer clock-skew loss.
   - **Scope:** Design doc → per-entity keys (`task|<id>`, `kb|<id>`, `locus|<id>`), HLC timestamp helper in `js/domain/`, tombstone retention, and Vault-safe merge tests in `tests/`.
   - **Trigger / gate:** Required **before** enabling multi-device daily cloud sync.
2. **Production cold-boot bundling & runtime SW caching**
   - **Why:** `sw.js` sits at `3,338.9 / 3,515.6 KiB` (~95% of budget), and uncached mobile first load pulls 300 ES modules before SW activation.
   - **Scope:** Evaluate runtime cache-on-first-visit for lazy secondary routes (`palace`, `admin`, heavy packs) and/or an optional zero-framework production-only bundle step (e.g., esbuild into `dist/`, keeping plain ES modules in dev).
3. **OPFS + SQLite WASM `StorageDriver` (long-term persistence path)**
   - **Why:** `store.js` already defines `StorageDriver`, and multi-year logs will eventually outgrow `JSON.stringify` slice snapshots in IndexedDB.
   - **Scope:** Prototype behind `setStorageDriver()` with FTS5 search so `evidence-graph.js` moves off full in-memory scans without touching `js/domain/`.
   - **Trigger:** When real users exceed ~5k records or commits exceed 8–16 ms on mid-range mobile.
4. **External `PKG-CHAT-002` extraction & live cloud backend**
   - **Why:** Incubating `js/ui/chat/core/` already has `0` host-app imports; cloud/cohort adapters remain cleanly stubbed.
   - **Scope:** Separate GitHub repo + publish workflow for `@lin-kon/companion-chat`; real backend URL in `cloud-adapter.js` and `cohort-benchmarks-adapter.js` only after viability & privacy review.

---

## High (Highest leverage right now)

1. **Run the first real-user validation study (`5–15` sessions — `1` informal logged)**
   - **Source:** [user-validation-study.md](user-validation-study.md) (`U0` informal `bn-BD` sample-data walkthrough logged `2026-12-31`: Promise, Memory Palace, and Living Memory Tree resonated, but flagged whole-app overload — *"too much writing, too many directions"*).
   - **Exit check:** Complete `5+` formal moderated **empty-state** sessions (`U1`–`U5+`, including at least 2–3 mobile `bn-BD` testers); record T1–T5 pass signals, Day-7 voluntary return notes, and top 3 confusion moments in the next snapshot. **Freeze new feature subsystems until done.**
2. **Full browser verification & mobile Lighthouse trace**
   - **Scope:** Run `npm run e2e` manually after the `palace-zones`, `view-discover`, `feature-slots`, and `components-{toolbar,plan,garden}.css` splits. Capture 1 mobile Lighthouse report (LCP/INP/CLS) and audit contrast across `3 themes × 3 surfaces × 5 accents`.
3. **Today first-run declutter (guided by user study)**
   - **Why:** Today still renders a date strip, 6-button utility bar, welcome card, hero, calm next action, overview strip, focus banner, routine card, and disclosures.
   - **Exit check:** Simplify based on where real testers hesitate or ask to hide secondary cards — never guess in isolation.
4. **Hardening `worker/proxy.js` for real traffic (code done; deployment config pending)**
   - **Status:** `worker/proxy.js` already implements distributed rate limiting (`RATE_LIMITER` binding → `RATE_LIMIT_KV` fallback → `REQUIRE_DISTRIBUTED_LIMIT="true"` fail-closed mode, with in-memory `ipHits` kept only for local dev), Turnstile verification (`TURNSTILE_SECRET`) on both `/og-preview` and the main AI route, Bearer auth (`PROXY_AUTH_TOKEN` + `REQUIRE_AUTH="true"`), and `ALLOWED_MODELS` synced with `docs/ai.md` (`gemma-4-31b-it`, `gemma-4-27b-it`, `gemini-2.5-flash`).
   - **Remaining (deploy-time):** Uncomment the native `RATE_LIMITER` binding (preferred over non-atomic `RATE_LIMIT_KV`) and `REQUIRE_DISTRIBUTED_LIMIT = "true"` in `worker/wrangler.toml`, and provision `TURNSTILE_SECRET` (plus `PROXY_AUTH_TOKEN` if used) via `wrangler secret put` before serving live traffic.

---

## Medium (Code health, test strength & scaling headroom)

1. **Burn down remaining `jsGe800` & CSS monoliths**
   - Targets: `view-memory-palace.js` (`892`), `chat-shell.js` (`881`), `palace-scene-interactions.js` (`848`), `view-plan.js` (`823`), `taste-analysis.js` (`802`), and `styles/components.css` (`1,094`).
   - Goal: Push `legacyJsMaxLines` below 20 and `legacyCssMaxLines` to `0`.
2. **Eliminate full-state `JSON.stringify` in `store.js` (done for IndexedDB)**
   - **Status:** Completed via `js/infrastructure/store-dirty.js` (`markSlicesDirty`, `resolveDirtySet`, `consumeDirtySet`, `snapshotSlices`) wired into `idbWriteSlices()` in `js/infrastructure/store.js`. Only the `localStorage` fallback (`store.js:409`) and one-time initial/migration reads still serialize the full state.
3. **Lift remaining critical infra branch coverage (`≥ 85–90%`)**
   - Targets: `js/infrastructure/cloud-backup-crypto.js` (`69.23%` branch) and `js/infrastructure/media-store.js` (`61.39%` branch).
   - Also tighten `tools/check-coverage.mjs` thresholds as each file crosses target.
4. **Delegated controller hygiene in extracted event modules**
   - Targets: `palace-zones-events.js` and `discover-handlers.js` currently attach global `document.addEventListener` behind `dataset.*Bound` flags.
   - **Scope:** Route remaining listeners through `ui-kit.js` helpers or expose clean `destroy()`/`bind()` controllers for easier isolated testing.
5. **Offline replay tuning & `FSRS` evaluation (post-user data)**
   - Expand `tests/lever-bandit-replay.test.js` before adjusting forgetting factor `γ` or exploration `κ`, and evaluate `FSRS` once real users log hundreds of recalls.

---

## Low (Quick polish & housekeeping)

1. **Flatten legacy `ui.*` flags opportunistically**
   - Move remaining ~33 flat flags into `getViewState()` / `getModalState()` (`js/domain/state.js`) as screens are touched.
2. **CSS repeated declaration cleanup**
   - Trim duplicate blocks (`105` repeated declaration blocks flagged by `npm run css:audit`) only during focused visual polish passes; re-verify `css-baseline` screenshots.
3. **Expand localized science notes & offline packs**
   - Add more peer-reviewed BD/South-Asia citations to `js/domain/science-notes.js` and enrich `packs/locales/` / `packs/intel/` manifests as user feedback points to confusing concepts.
4. **Roadmap & evidence housekeeping**
   - Keep `docs/roadmap/catalog/*.yml` evidence paths synced with newly extracted modules (`palace-srs.js`, `palace-bulk.js`, `palace-props.js`, `js/domain/contracts/*`, `media-icons.js`, `feature-slots.js`).
5. **Solo-developer DSA study rhythm**
   - Pick **one** concept/month from [2026-12-30-project-snapshot.md §6](../history/snapshots/2026-12-30-project-snapshot.md) (recommended order: **HLCs & CRDTs** → **incremental inverted index** → **Simpson's paradox & confounding** → **FSRS**).
