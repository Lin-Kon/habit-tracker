---
id: roadmap-entry
title: Product Roadmap — Start Here
purpose: Explain how deliverable status is recorded and interpreted.
type: reference
status: active
owner: product
audience: [developer, agent, maintainer]
authoritative_for: [roadmap-navigation]
source_of_truth: true
---

# Product roadmap

The domain YAML files under [`catalog/`](catalog/) (`core-platform.yml`, `execution-planning.yml`, `intelligence-continuity.yml`, and `engagement-mentor.yml`) are the single source of truth for the reusable capability catalog and its bounded deliverables.

## Roadmap Registry

This directory tracks bounded Life OS deliverables across domain catalogs.

<!-- GENERATED:ROADMAP-SUMMARY:START -->
<!-- generator: tools/check-docs.mjs — Do not edit manually (DOC-007) -->

Progress: **69/90** scoped deliverables implemented (**77%**) across **29** capabilities (69 implemented, 1 partial, 20 planned, 2 exploratory).

| Domain File | Capabilities | Implemented | Partial | Planned | Exploratory |
|---|---:|---:|---:|---:|---:|
| [core-platform.yml](catalog/core-platform.yml) | 9 | 17 | 0 | 1 | 0 |
| [engagement-mentor.yml](catalog/engagement-mentor.yml) | 2 | 2 | 0 | 9 | 0 |
| [execution-planning.yml](catalog/execution-planning.yml) | 9 | 17 | 0 | 4 | 1 |
| [intelligence-continuity.yml](catalog/intelligence-continuity.yml) | 6 | 9 | 1 | 6 | 1 |
| [scheduling.yml](catalog/scheduling.yml) | 1 | 10 | 0 | 0 | 0 |
| [sleep.yml](catalog/sleep.yml) | 1 | 3 | 0 | 0 | 0 |
| [timers.yml](catalog/timers.yml) | 1 | 11 | 0 | 0 | 0 |

<!-- GENERATED:ROADMAP-SUMMARY:END -->

## Status meanings

- `implemented`: Acceptance criteria are met and evidence points to current implementation or tests.
- `foundation`: Related code exists, but the deliverable's complete acceptance criteria are not met or not verified.
- `in_progress`: Implementation has started and has a linked issue or owner plan.
- `planned`: Accepted for the roadmap, not started.
- `exploratory`: A product or technical question remains; excluded from the implementation denominator.
- `blocked`: Accepted work cannot proceed; record the blocker in its linked issue.
- `deferred`: Explicitly postponed; excluded from the implementation denominator.

The implementation progress count is `implemented / (implemented + foundation + in_progress + planned + blocked)`. Exploratory and deferred items are reported separately. A check validates registry structure and reports the declared status; it does not prove that acceptance criteria are true. Review evidence before marking a deliverable implemented.

## Update workflow

1. Add a deliverable only when it has a clear user outcome and acceptance criteria.
2. Keep each item small enough for one agent task or a small, reviewable change.
3. Update the owning domain file under `docs/roadmap/catalog/*.yml` when a deliverable changes status or evidence paths.
4. Link the implementation spec and GitHub issue instead of copying long requirements into the cataglog. Add `depends_on` when another deliverable must land first; dependencies must be valid and acyclic.
5. Update status and evidence in the same change that completes the work.
6. Run `node tools/check-docs.mjs --write-markdown` after adding, removing, or changing the status of any capability or deliverable so the generated summary table stays in sync (per [Documentation Standards](../standards/documentation.md) `DOC-007`).
7. Run `node tools/check-docs.mjs` locally to verify links, metadata, and summary freshness before committing. In the repository, wire that command into `npm run check` and CI. Use `--docs-only` only when the application source tree is unavailable; it skips code evidence path checks.

The first registry is a bootstrap inventory, not a claim that the roadmap is complete. Its total reflects only the deliverables currently entered. Confirm scope with the product owner before using its count as a release commitment.

## Repository wiring

The existing repository `check` script should add the docs checker before the Node test command:

```json
"check": "node tools/check-vendor.mjs && node tools/check-sw.mjs && node tools/check-cycles.mjs && node tools/check-layers.mjs && node tools/check-css.mjs && node tools/check-js.mjs && node tools/check-docs.mjs && node --test tests/*.test.js"
```

The existing Pages workflow already runs `npm run check`; once this command is updated in the repository, that CI job will include documentation validation. Keep `npm run e2e` as its separate browser test step.
