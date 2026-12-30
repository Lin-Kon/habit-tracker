---
id: running-benchmark
title: Running Benchmark & Goal Posts
purpose: Track Life OS progress across milestone snapshots using fixed parameters, clear goal posts, and a reusable scorecard template.
type: reference
status: active
owner: engineering
audience: [user, developer, agent, maintainer]
authoritative_for: [running-benchmark]
source_of_truth: true
---

# Running Benchmark & Goal Posts

Append **one row per milestone snapshot** (never on small commits). Full qualitative reviews live verbatim under `docs/history/snapshots/`.

## 1. Goal Posts (Fixed Parameters)

Use these targets to measure how far the app is from each milestone bar across snapshots:

| Parameter | How to measure (source) | Current baseline (`2026-12-26`) | Goal post |
|---|---|---|---|
| **Architecture & boundaries** | `node tools/check-layers.mjs`, `check-cycles.mjs`, `check-boundaries.mjs` | 9.0 / 10 (0 layer violations · 0 `chat/core` leaks · 7 cross-feature edges) | 9.5 / 10 · 0 violations, 0 cycles, ≤ 3 cross-feature edges |
| **Engineering hygiene & checks** | `node tools/check.mjs` warnings & pass rate | 18/18 checks wired (ESLint `max-depth: 5`, size & runtime-TS ratchets) | 9.5 / 10 · 100% pass, 0 warnings |
| **Size & complexity ratchets** | `node tools/check-size.mjs` (`LEGACY_JS_MAX_LINES`, `LEGACY_CSS_MAX_LINES`) | 31 JS > 500 lines (8 ≥ 800, 3 ≥ 1,000) · 2 CSS > 1,000 lines | 0 JS > 500 lines · 0 CSS > 1,000 lines |
| **Runtime type safety** | `npm run typecheck` + `npm run typecheck:runtime` | `domain`: 0 errors · `application`+`infrastructure`: 99 legacy errors (19 files) | 0 errors across `domain` / `application` / `infrastructure` |
| **Security & durability** | Vault slice coverage, sync sanitizers, media crypto | 6.5 / 10 *(baseline)* → Vault v3, Sync v2 | 9.0 / 10 · all sensitive slices sealed, verified backups |
| **Documentation health** | `node tools/check-docs.mjs`, active `docs/plans/` count | 7.5 / 10 | 9.0 / 10 · 0 errors, ≤ 5 active plans |
| **Cold boot & media scale** | `node tools/snapshot-metrics.mjs` (`sw.js` count + KiB, lazy packs) | 319 SW files · 3,329.3 KiB (budget 3,515.6 KiB) · 18 lazy packs | Lean `sw.js` · heavy assets/packs strictly lazy |
| **Budget-change ledger** | `CSS_TOTAL_BUDGET`, `CSS_FILE_BUDGET`, `SW_PRECACHE_BYTE_BUDGET` | CSS 273.8 / 293.0 KiB (file cap 58.6 KiB — raised from 240/50 KB) | Never raise caps without an explicit decision note |
| **Roadmap progress** | `node tools/check-docs.mjs --json` | 142 / 144 (99%) | Maintain ≥ 95% on scoped tier |
| **Package maturity (`@lin-kon/*`)** | [Vendoring standard](../standards/vendoring.md) gates | Baseline vendors | 0 host-app imports · tests + CSS + docs per package |
| **Real-user validation** | [User validation study](../plans/user-validation-study.md) | 0 sessions | 5–15 moderated sessions + Day-7 return notes |

> **Reproducible metrics:** Run `node tools/snapshot-metrics.mjs` (or `--json` for diffing) before every milestone snapshot so counts never drift or get estimated by hand. CI runs `npm run check` automatically on push/PR via `.github/workflows/pages.yml`.

## 2. Running Benchmark Log

| Date | Commit | Checks | Unit / E2E | Roadmap | SW files | Overall score | Distance to 9.0 | Snapshot |
|---|---|---|---|---|---|---|---|---|
| 2026-12-26 | `7748ab6` | 14/14 | 470 / 17 | — | — | **7.4 / 10** | -1.6 | [2026-12-26](snapshots/2026-12-26-project-snapshot.md) |
| 2026-12-26 (return check) | post-`c41ac57` | 15/15 (0 warn) | 90 files / 17 E2E | 141/144 (98%) | 253 | Post-fix verified | — | [Return check](snapshots/2026-12-26-project-snapshot.md) |
| 2026-12-30 | `5860419` (+wt) | 18/18 (0 warn) | 120 files (~660) / 18 E2E | 142/144 (99%) | 319 | **7.9 / 10** | -1.1 | [2026-12-30](snapshots/2026-12-30-project-snapshot.md) |
| 2026-12-30 (return check) | post-`5860419` (+wt) | 18/18 (0 warn) | 120 files / 18 E2E *(manual pending)* | 142/144 (99%) | 333 | Post-burn-down verified | — | [Return check](snapshots/2026-12-30-project-snapshot.md) |

> **How to update:** Only add a row when taking an explicitly requested milestone snapshot, and always pair the scorecard below with the **required mentorship sections** defined in [Documentation standards](../standards/documentation.md) (*Project snapshot rule*) — never write a metrics-only snapshot. Pull objective counts from `node tools/check.mjs`, `node tools/check-docs.mjs --json`, and `sw.js`—never guess missing values (use `—`).

## 3. Snapshot Scorecard Template

Copy this block to the top of each new `docs/history/snapshots/YYYY-MM-DD-project-snapshot.md` so every review is apples-to-apples:

```markdown
## Executive Scorecard

> **Biggest shift since last snapshot:** <1–2 sentences>
> **Commit / state:** `<hash>` | **Previous snapshot:** `<date>` (`<score>`)

| Dimension | Score | Delta vs prev | Goal post | Gap | Verdict |
|---|---|---|---|---|---|
| Architecture & Boundaries | X.X / 10 | +/-X.X | 9.5 | -X.X | <1 line> |
| Engineering Hygiene & CI | X.X / 10 | +/-X.X | 9.5 | -X.X | <1 line> |
| Documentation Discipline | X.X / 10 | +/-X.X | 9.0 | -X.X | <1 line> |
| Security & Data Durability | X.X / 10 | +/-X.X | 9.0 | -X.X | <1 line> |
| UX & Emotional Safety | X.X / 10 | +/-X.X | 9.0 | -X.X | <1 line> |
| Scalability & Media/Packs | X.X / 10 | +/-X.X | 9.0 | -X.X | <1 line> |
| Real-User Validation | X.X / 10 | +/-X.X | 8.5 | -X.X | <1 line> |
| **Overall** | **X.X / 10** | **+/-X.X** | **9.0** | **-X.X** | <1 line> |

## Objective Counts (from `node tools/snapshot-metrics.mjs --json`)
- Checks: `X/X` (`node tools/check.mjs`) — warnings: `X`
- Unit tests / E2E specs: `X / X`
- Risk-tiered coverage (`npm run check:coverage`): overall `X%` line / `X%` branch / `X%` func; critical infra modules pass/fail
- Runtime type ratchet (`npm run typecheck:runtime`): `X` legacy errors across `X` files (`domain`: `0`)
- JS size ratchet (`npm run check:size`): `X` files ≥ 500 lines (`X` ≥ 800, `X` ≥ 1,000) | CSS legacy > 1,000 lines: `X`
- Feature boundaries (`npm run check:boundaries`): `X` `chat/core` leaks | `X` cross-feature edges
- Budgets (`CSS_TOTAL_BUDGET` / `CSS_FILE_BUDGET` / `SW_PRECACHE_BYTE_BUDGET`): `X / X / X KiB` *(note any cap increase since previous snapshot)*
- Coupling hotspots (top fan-in module): `<file>` (`X` importers)
- Roadmap: `X/X` implemented (`X%`) (`node tools/check-docs.mjs --json`)
- Managed docs / active plans: `X / X`
- Service worker precache: `X` files / `X KiB` uncompressed (`sw.js`)
- Lazy packs in `packs/manifest.json`: `X`
- Product reality ratio: `X` active views vs `X` real-user validation sessions

## Top 3 Next Milestones (to close the biggest gap)
1. <Milestone 1 — target dimension & exit check>
2. <Milestone 2 — target dimension & exit check>
3. <Milestone 3 — target dimension & exit check>
```

## 4. Industry Standards Verification

Raw test counts cannot prove security or test strength. Track these objective standards alongside milestone snapshots:

| Standard | Tool / Source | Current baseline (`2026-12-30`) | Target goal post |
|---|---|---|---|
| **Line coverage** | `npm run check:coverage` | **82.24%** *(overall)* | ≥ **85%** overall |
| **Branch coverage** | `npm run check:coverage` | **75.77%** *(overall; `sync-slice-validate.js` 91.97%, `cloud-backup-crypto.js` 69.23%)* | ≥ **80%** overall (≥ **90%** on crypto/sync) |
| **Function coverage** | `npm run check:coverage` | **77.09%** *(overall)* | ≥ **80%** overall |
| **Supply-chain audit** | `npm audit --omit=dev` | **0 vulnerabilities** (`3` prod deps) | `0` high / critical |
| **Mutation testing** | StrykerJS (optional dev tool) | Not yet run | ≥ **70%** on `vault`, `sync`, `media-store`, `domain/` |
| **Security checklist** | OWASP ASVS (L1–L2 client controls) | **4/4** sections configured (`V5`, `V6`, `V8`, `V14`*) | Confirm live host `X-Content-Type-Options` if fronted by a CDN |
| **Accessibility** | WCAG 2.2 AA (`@axe-core/playwright` + keyboard) | **`0` serious / critical** (`npm run e2e:a11y`, 6 core screens) | `0` serious / critical violations |
| **Performance / PWA** | Lighthouse mobile (Core Web Vitals) | Not yet captured | ≥ **90** Perf / A11y / Best Practices |

### Applicable OWASP ASVS Starter Checklist (Life OS)
- [x] **V5 Validation / Sanitization:** Escaped `html` tagged template (`js/ui/kit/template.js`); prototype-pollution keys (`__proto__`, `constructor`, `prototype`) blocked in import/sync/storage paths; CSV formula-injection (`csvq`) neutralized; strict `innerHTML` review completed.
- [x] **V6 Cryptography:** Web Crypto AES-GCM-256 + PBKDF2-SHA-256 with bounded iteration counts in both `cloud-backup-crypto.js` and `vault.js` (`100,000`–`2,000,000`); fresh 12-byte random IV per write.
- [x] **V8 Data Protection:** Sensitive slices sealed in Vault Format v3; decrypted ObjectURLs revoked on cache clear/lock in `media-store.js`; no secrets committed in repo or cached in `sw.js`.
- [x] **V14 Configuration:** Inline scripts extracted with tightened CSP + `<meta name="referrer" content="strict-origin-when-cross-origin">` in `index.html`; CodeQL SAST workflow added (`.github/workflows/codeql.yml`). *GitHub Pages does not expose custom `X-Content-Type-Options` headers directly; add via CDN/proxy if moved off Pages.
