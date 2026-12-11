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

[`features.yml`](features.yml) is the single source of truth for the reusable capability catalog and its bounded deliverables. The catalog groups reusable product capabilities and maps them to audiences, the five systems, life areas/phases, and implementation evidence. Every deliverable has exactly one owning feature. The vision and feature docs explain intent; the registry tracks status and evidence.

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
3. Link the implementation spec and GitHub issue instead of copying long requirements here. Add `depends_on` when another deliverable must land first; dependencies must be valid and acyclic.
4. Update status and evidence in the same change that completes the work.
5. Run `node tools/check-docs.mjs` locally. In the repository, wire that command into `npm run check` and CI. Use `--docs-only` only when the application source tree is unavailable; it skips code evidence path checks.

The first registry is a bootstrap inventory, not a claim that the roadmap is complete. Its total reflects only the deliverables currently entered. Confirm scope with the product owner before using its count as a release commitment.

## Repository wiring

The existing repository `check` script should add the docs checker before the Node test command:

```json
"check": "node tools/check-vendor.mjs && node tools/check-sw.mjs && node tools/check-cycles.mjs && node tools/check-layers.mjs && node tools/check-css.mjs && node tools/check-js.mjs && node tools/check-docs.mjs && node --test tests/*.test.js"
```

The existing Pages workflow already runs `npm run check`; once this command is updated in the repository, that CI job will include documentation validation. Keep `npm run e2e` as its separate browser test step.
