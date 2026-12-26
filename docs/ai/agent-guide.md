---
id: ai-agent-guide
title: AI Agent Reading Guide
purpose: Tell coding agents which Life OS sources to read for a task and which sources are authoritative.
type: how-to
status: active
owner: engineering
audience: [agent, developer, maintainer]
authoritative_for: [ai-agent-navigation]
source_of_truth: true
---

# AI agent reading guide

Start at [the documentation hub](../README.md). Read only the owner documents relevant to the requested task, then inspect the corresponding source and tests.

## Authority order

1. User's latest explicit product decision for product intent.
2. Source code, tests, package scripts, and CI for implemented behavior.
3. Active owner documents for maintained product and engineering decisions.
4. ADRs for the history and rationale of accepted decisions.
5. Archived reviews and working records as historical context only.

If an active document conflicts with source or tests, report the mismatch and update the document only when the requested task changes that behavior. Do not invent implementation claims from a roadmap.

## Read by task

| Task | Read first | Then inspect |
|---|---|---|
| Product feature or positioning | [Product](../product.md), [Product vision](../product-vision.md), [Features](../features.md), [Behavioral engagement](../behavioral-engagement.md), [Roadmap hub](../roadmap/README.md) | Relevant `docs/roadmap/catalog/*.yml`, `docs/adr/`, implementation, and tests |
| Product direction or vision change | [Documentation standards](../standards/documentation.md), [Product](../product.md), [Product vision](../product-vision.md), [Features](../features.md), [Roadmap hub](../roadmap/README.md) | Update `docs/roadmap/catalog/*.yml`, record an ADR in `docs/adr/` (and register it in [documentation hub](../README.md)), then run `node tools/check-docs.mjs --write-markdown` and `node tools/check-docs.mjs` |
| Architectural or multi-phase coding plan | [Documentation standards](../standards/documentation.md), [Architecture](../architecture.md), [documentation hub](../README.md) | Persist the plan in `docs/plans/<plan-name>.md` with valid frontmatter, register it in [documentation hub](../README.md), and link it from the relevant ADR rather than leaving durable plans only in chat |
| Architecture or refactor | [Architecture](../architecture.md), [API map](../api.md) | `tools/check-layers.mjs`, modules, tests |
| AI/provider work | [AI integration](../ai.md), [Features](../features.md), [ADR 0001](../adr/0001-optional-ai-plugin.md) | `js/local-ai.js`, `js/coach.js`, provider package, tests |
| Bug fix or data change | [API map](../api.md), [Architecture](../architecture.md) | Code, normalization/import/sync paths, relevant tests |
| Setup, checks, or CI | [Development](../development.md), [Documentation standards](../standards/documentation.md) | `package.json`, `tools/`, `.github/workflows/` |
| CSS, UI styling, or visual refactor | [CSS system standard](../standards/css.md), [CSS optimization plan (archived)](../archive/css-architecture-optimization-plan.md) | `styles/`, `tools/check-css.mjs`, `tools/check-css-audit.mjs`, relevant browser tests |
| Documentation change | [Documentation standards](../standards/documentation.md), [documentation hub](../README.md) | Current document owner, affected code/tests, links |
| Roadmap status or deliverables | [Roadmap hub](../roadmap/README.md), domain files in `docs/roadmap/catalog/*.yml` | `tools/check-docs.mjs`, linked spec and evidence files. Agents can run node tools/check-docs.mjs --json to get the full status and dependency graph in minimal tokens without reading every YAML file manually. |
| UI design, visual polish, layout spacing, or screen UX | [2027 Visual & UX Design Standard](../standards/ui-ux.md), [CSS System Standard](../standards/css.md) | `styles/`, `js/ui/`, `tests/e2e/` |


## Documentation behavior

- Do not create a new document until the reason and owner are clear and the documentation policy is satisfied.
- Do not duplicate authoritative rules; link to their owner.
- Mark planned, implemented, and unverified claims accurately.
- Ask before changing product direction when no explicit decision exists.
- Before reporting documentation checks as passing, confirm that the docs checker is wired into `npm run check` and CI in the repository being changed.
- When a user changes product direction, vision, or architecture, **always** check whether `docs/roadmap/catalog/*.yml` deliverables and a new ADR under `docs/adr/` are needed, register any new ADR in [documentation hub](../README.md), and run `node tools/check-docs.mjs --write-markdown` followed by `node tools/check-docs.mjs` (unless the user explicitly asks not to run checks).
- **Plan persistence pipeline:** Never leave durable architectural or multi-phase coding plans only in chat messages. Save them under `docs/plans/<plan-name>.md` as `type: working` (`status: working`, `source_of_truth: false`, `created`, and `completion_condition` or `expires`) so they never compete with permanent owners like `architecture.md` and can be cleanly superseded or archived when the project reshapes; register them in [documentation hub](../README.md) and link them from the governing ADR.
- Narrative copy, vignettes, onboarding script, or mentor prompts: Read `docs/narrative/engine.md`, the relevant file in `docs/narrative/` (`vignettes.md`, `mentor-dialogues.md`, or `onboarding-script.md`), `docs/behavioral-engagement.md`, and `docs/ai.md`.
