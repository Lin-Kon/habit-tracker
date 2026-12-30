---
id: documentation-standards
title: Documentation Standards
purpose: Define enforceable rules for the ownership, structure, lifecycle, metadata, and validation of managed documentation.
type: standard
status: active
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: [documentation-governance]
source_of_truth: true
---

# Documentation Standards

This is the authoritative policy for maintaining Life OS documentation under `docs/`. The single navigation entry point is [`docs/README.md`](../README.md). Source code, tests, package configuration, and CI files remain authoritative for implementation behavior.

## Documentation laws

| ID | Rule | Enforcement |
|---|---|---|
| DOC-001 | Every fact has one authoritative location. | Review and duplication audit. |
| DOC-002 | Every managed document has exactly one declared purpose. | Required non-empty `purpose` frontmatter field and review. |
| DOC-003 | No document may duplicate another document's authoritative content. | Review and duplication audit. Link to the owner. |
| DOC-004 | Code changes must update affected documentation. | Pull request checklist and review. |
| DOC-005 | Temporary documents must have an expiry date or completion condition. | Automated metadata check. |
| DOC-006 | Historical records cannot override current specifications. | Review; historical documents are clearly marked. |
| DOC-007 | Generated documentation must never be manually maintained. | CI and review; generated files identify their generator. |
| DOC-008 | All internal document links must resolve. | CI link check. |
| DOC-009 | Superseded documentation must explicitly identify its replacement. | Metadata and CI check. |
| DOC-010 | No new documentation file may be added without a defined reason. | Review of purpose, owner, lifecycle, and why an existing file is insufficient. |

## One entry point and audience paths

`docs/README.md` is the single starting point for users, developers, AI agents, and maintainers. It provides short audience paths that lead to shared owner documents. Do not create separate, competing documentation trees for each audience. Add an audience-specific tutorial or guide only when the reader has a distinct task; it must link back to the topic owner and avoid copying its authoritative rules.

## Managed document metadata

Permanent managed documents begin with YAML frontmatter:

```yaml
---
id: system-architecture
title: System Architecture
purpose: Explain the implemented system structure and its enforced boundaries.
type: explanation
status: active
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: [system-architecture]
source_of_truth: true
---
```

Required fields are `id`, `title`, `purpose`, `type`, `status`, `owner`, `audience`, `authoritative_for`, and `source_of_truth`. IDs are unique lowercase identifiers using letters, numbers, and hyphens. `purpose` is one concise sentence describing one outcome. `audience` is a non-empty list from `user`, `developer`, `agent`, and `maintainer`. `authoritative_for` is a list of stable topic IDs; each topic may have only one active owner. Types are `standard`, `specification`, `tutorial`, `how-to`, `reference`, `explanation`, `adr`, `working`, or `review`. Statuses are `active`, `draft`, `working`, `superseded`, `archived`, or `generated`.

Use the content types to keep each page focused: tutorials teach by doing, how-to guides help complete a task, references provide lookup facts, and explanations give context and rationale. This follows the user-need distinctions in [Diátaxis](https://diataxis.fr/); it is a writing guide, not a requirement to create empty folders or force every topic into four copies.

Working documents must also include `created` and either `expires` or `completion_condition`:

```yaml
---
id: task-2026-042
title: Refactor habit creation
purpose: Track the in-progress habit creation refactor until its completion condition is met.
type: working
status: working
owner: engineering
audience: [developer, agent]
authoritative_for: []
source_of_truth: false
created: 2026-12-11
expires: 2026-12-18
completion_condition: Remove after the refactor is merged
---
```

Superseded or archived documents must include `replacement` when a current replacement exists. Generated documents must include `generated_from` or `generator` and must not be edited manually. Every permanent managed document has a non-empty `authoritative_for` list; working documents may leave it empty and must link to the owner docs they rely on.

## Ownership and lifecycle

Every subject has one owner document. `docs/README.md` records active owners. Link to an owner instead of copying its complete rules. Implementation claims must point to source, tests, configuration, or workflows. Product intent belongs in `docs/product.md` and `docs/history/decisions.md`. Historical records (`docs/history/timeline.md`) and working notes never override current specifications.

To create a document, state its reason, owner, type, status, and authority scope; add valid metadata and a single purpose statement; then add it to the documentation index if maintained.

### Plan lifecycles (3 categories)

Do not leave every plan as `status: working` in `docs/plans/`. Match metadata and location to how the plan actually ends:

| Lifecycle | Meaning | Location | Metadata | Exit rule |
|---|---|---|---|---|
| **One-time** | Finite build or migration with a clear finish line | `docs/plans/` | `type: working`, `status: working`, `completion_condition` | Distill outcome into `docs/history/timeline.md`, then delete the file (git keeps the full original). |
| **Long-term / deferred** | Valid work waiting on a future trigger (users, server, budget) | `docs/plans/` | `type: working`, `status: draft`, `completion_condition` + **Trigger** note | Revisit when the trigger fires or during a Consolidation Reset; not active sprint debt. |
| **Continuous / evergreen** | Ongoing rules, UX principles, or standards that never "finish" | `docs/standards/` or `docs/` | `type: standard` / `specification`, `status: active`, `source_of_truth: true`, non-empty `authoritative_for` | Evolves in place; spawn small one-time plans only for discrete migrations. |

Permanent owners like `architecture.md` remain authoritative over all working or deferred plans.

## Routine Docs Consolidation Reset

- **Why this exists:** Because Life OS grows rapidly with frequent feature additions and evolving product vision, incremental edits naturally accumulate phase-numbered filenames, overlapping specs, and outdated decision text. A periodic consolidation reset keeps `docs/` small, readable, and named by *what* a doc owns rather than *when* it was written.
- **When to run:** After major multi-feature sprints, when `docs/plans/` exceeds ~5 files, when multiple specs overlap, or when product vision/architecture shifts.
- **Reset-only exceptions:** During an explicit consolidation reset (approved by the product owner), normal immutability rules may be relaxed to: (1) merge overlapping owner docs into one, (2) update living entries in `docs/history/decisions.md` with brief *History* notes instead of leaving obsolete decision files around, and (3) distill completed/superseded plans into `docs/history/timeline.md` and delete the original files (git history keeps the full originals).
- **Process:**
  1. **Inventory:** List every file under `docs/` with its folder, status, size, and open checkboxes.
  2. **Propose & confirm:** Agree on merges, renames (topic-based names, never phase numbers), and deletions before editing.
  3. **Preserve history:** Summarize each completed plan or milestone into `docs/history/timeline.md`, and record any evolved rules with a brief *History* note in `docs/history/decisions.md`. **Keep project snapshots (`docs/history/snapshots/`) verbatim**—never distill away or delete them during a reset, as they serve as immutable progress benchmarks over time.
  4. **Consolidate & remove:** Merge overlapping specs, delete replaced files, and rewrite all inbound links and `docs/roadmap/catalog/*.yml` evidence paths.
  5. **Update index:** Keep `docs/README.md` grouped into short scannable tables.
  6. **Verify & checkpoint:** Run `node tools/check-docs.mjs --write-markdown`, `node tools/check-docs.mjs`, and `node tools/check.mjs`, then commit the reset as a single clean checkpoint.

### Project snapshot rule

- **Create only when explicitly requested:** After a major milestone (new core subsystem, major refactor, or release) or a meaningful stretch of progress (~monthly or ~20–30 commits) so diffs show real movement.
- **Required mentorship lens (never metrics-only):** Every snapshot is written as a **20+ year principal-engineer review for a solo developer** — not just a JSON table. Pair the objective scorecard from `docs/history/benchmarks.md` with:
  1. **Effort & Replacement Estimate (Human vs. AI)** — calendar/cost reality check and where AI multiplied vs. distorted leverage.
  2. **Blank-Canvas Reading: Product Vision, Philosophy & Psychology** — honest reading of what the app communicates and where tensions live.
  3. **Engineering Findings & Real Defects Found** — code-verified architectural, security, durability, and scaling defects.
  4. **Core CS / DSA & Big-Tech Scaling Playbook** — mapping the algorithms actually inside the repo to real-world scaling limits and what to learn next.
  5. **UI/UX & Future-Readiness Assessment** — current craft strengths vs. real-device, platform, and accessibility gaps.
  6. **What a 20-Year Principal Engineer Would Do Next (Ordered)** — blunt, sequential priorities including non-code risks (user validation, scope pruning, solo-maintainer longevity).
- **Skip creating:** Small bug fixes, copy/CSS tweaks, doc-only cleanups, or back-to-back sessions with little structural change.
- **Never auto-delete:** Agents must never silently prune or delete snapshots. If `docs/history/snapshots/` becomes noisy (e.g., multiple same-week files or >10–12 entries), agents may *propose* pruning redundant entries and act only after explicit owner approval.

## Pull request checklist

- [ ] Affected documentation owner identified.
- [ ] New documents have a reason, owner, type, lifecycle, and valid metadata.
- [ ] No duplicate authority was introduced.
- [ ] Code and documentation agree, or differences are labeled planned or unverified.
- [ ] Internal links resolve.
- [ ] Temporary documents have an expiry or completion condition.
- [ ] Superseded material names its replacement.
- [ ] Generated documentation changed through its generator.

## Validation status

`tools/check-docs.mjs` is wired into `npm run check` (via `node tools/check.mjs`) and exposed directly as `npm run docs:check` (`npm run docs:sync` to regenerate summaries, `npm run docs:json` for compact JSON output). The checker validates frontmatter, duplicate IDs, multiple active authorities, missing required fields, expired working documents, internal links, replacements for superseded documents, Markdown table column counts, `docs/README.md` index coverage for active/draft/working docs, stale flat `js/*.js` paths, roadmap fields, and evidence paths. DOC-001, DOC-003, DOC-004, DOC-006, and DOC-010 remain review-enforced.
