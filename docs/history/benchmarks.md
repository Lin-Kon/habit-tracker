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
| **Architecture & boundaries** | `node tools/check-layers.mjs`, `check-cycles.mjs` | 9.0 / 10 (0 violations) | 9.5 / 10 · 0 violations, 0 cycles |
| **Engineering hygiene & checks** | `node tools/check.mjs` warnings & pass rate | 8.8 / 10 (14/14 pass) | 9.5 / 10 · 100% pass, 0 warnings |
| **Security & durability** | Vault slice coverage, sync sanitizers, media crypto | 6.5 / 10 | 9.0 / 10 · all sensitive slices sealed, verified backups |
| **Documentation health** | `node tools/check-docs.mjs`, active `docs/plans/` count | 7.5 / 10 | 9.0 / 10 · 0 errors, ≤ 5 active plans |
| **Cold boot & media scale** | `sw.js` file count, packs outside precache, GC active | Pre-multimedia | Lean `sw.js` · heavy assets/packs strictly lazy |
| **Roadmap progress** | `node tools/check-docs.mjs --json` | 141 / 144 (98%) | Maintain ≥ 95% on scoped tier |
| **Package maturity (`@lin-kon/*`)** | [Vendoring standard](../standards/vendoring.md) gates | Baseline vendors | 0 host-app imports · tests + CSS + docs per package |
| **Real-user validation** | [User validation study](../plans/user-validation-study.md) | 0 sessions | 5–15 moderated sessions + Day-7 return notes |

## 2. Running Benchmark Log

| Date | Commit | Checks | Unit / E2E | Roadmap | SW files | Overall score | Distance to 9.0 | Snapshot |
|---|---|---|---|---|---|---|---|---|
| 2026-12-26 | `7748ab6` | 14/14 | 470 / 17 | — | — | **7.4 / 10** | -1.6 | [2026-12-26](snapshots/2026-12-26-project-snapshot.md) |
| 2026-12-26 (return check) | post-`c41ac57` | 15/15 (0 warn) | 90 files / 17 E2E | 141/144 (98%) | 253 | Post-fix verified | — | [Return check](snapshots/2026-12-26-project-snapshot.md) |

> **How to update:** Only add a row when taking an explicitly requested milestone snapshot (see the snapshot rule in [Documentation standards](../standards/documentation.md)). Pull objective counts from `node tools/check.mjs`, `node tools/check-docs.mjs --json`, and `sw.js`—never guess missing values (use `—`).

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

## Objective Counts
- Checks: `X/X` (`node tools/check.mjs`) — warnings: `X`
- Unit tests / E2E specs: `X / X`
- Roadmap: `X/X` implemented (`X%`) (`node tools/check-docs.mjs --json`)
- Managed docs / active plans: `X / X`
- Service worker precache: `X` files (`sw.js`)
- Lazy packs in `packs/manifest.json`: `X`

## Top 3 Next Milestones (to close the biggest gap)
1. <Milestone 1 — target dimension & exit check>
2. <Milestone 2 — target dimension & exit check>
3. <Milestone 3 — target dimension & exit check>
```
