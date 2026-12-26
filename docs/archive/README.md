---
id: documentation-archive-policy
title: Historical Documentation Archive
purpose: Define how superseded and historical documents are retained without becoming current authority.
type: standard
status: active
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: [documentation-archive]
source_of_truth: true
---

# Historical documentation archive

Archived reviews, handoffs, and superseded proposals are historical records. They do not define current product direction or implementation behavior. Verify any claim against the current owner document, source code, tests, and accepted ADRs before relying on it.

The previous documentation corpus has not been copied into this archive yet. The migration inventory identified the dated Qwen review and selected older decision notes as possible records to retain. Copy them here only if their historical value is useful; label model-generated reviews as unverified and keep them out of the active documentation index except for this archive policy.

## Project snapshots

Point-in-time senior engineering reviews used to track progress across iterations (non-authoritative; never override active specs or code):

| Date | Snapshot | Score | Key focus |
|---|---|---:|---|
| 2026-12-26 | [2026-12-26-project-snapshot.md](snapshots/2026-12-26-project-snapshot.md) | 7.4 / 10 | Blank-canvas audit of code, architecture, security, UX, philosophy, and effort |

## Superseded plans

Completed or replaced plans moved out of `docs/plans/` for historical context only:

- [css-architecture-optimization-plan.md](css-architecture-optimization-plan.md)
- [life-os-architecture-plan.md](life-os-architecture-plan.md)
- [optional-cloud-accounts-plan.md](optional-cloud-accounts-plan.md)
- [phase3-modularization-plan.md](phase3-modularization-plan.md)
