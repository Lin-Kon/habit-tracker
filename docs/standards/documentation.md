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

Every subject has one owner document. `docs/README.md` records active owners. Link to an owner instead of copying its complete rules. Implementation claims must point to source, tests, configuration, or workflows. Product intent belongs in product documents and accepted ADRs. Historical reviews and working notes never override current specifications.

To create a document, state its reason, owner, type, status, and authority scope; add valid metadata and a single purpose statement; then add it to the documentation index if maintained. When superseding a document, set its status and name the replacement. Expired working notes must be completed, extended with a reason, archived, or removed.

## Pull request checklist

- [ ] Affected documentation owner identified.
- [ ] New documents have a reason, owner, type, lifecycle, and valid metadata.
- [ ] No duplicate authority was introduced.
- [ ] Code and documentation agree, or differences are labeled planned or unverified.
- [ ] Internal links resolve.
- [ ] Temporary documents have an expiry or completion condition.
- [ ] Superseded material names its replacement.
- [ ] Generated documentation changed through its generator.

## Validation roadmap

`tools/check-docs.mjs` is authored in this documentation bundle. In the target repository, wire it into `npm run check` and CI. `npm run check` is the required single command for the full static and documentation integrity suite plus the Node test suite. `npm run e2e` remains the browser workflow and must also stay required in CI where currently configured. The docs check must parse frontmatter, detect duplicate IDs and multiple active authorities, reject missing purpose/audience/owner values, reject expired working documents, validate internal links, require replacements for superseded documents, validate roadmap fields and evidence paths, and print the failing file and field/link so the owner can fix it.

Until the authored checker is copied into the target repository and wired into its `package.json` and CI, `npm run check` does not validate documentation. DOC-001, DOC-003, DOC-004, DOC-006, and DOC-010 remain review-enforced.
