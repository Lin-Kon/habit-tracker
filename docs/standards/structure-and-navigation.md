---
id: structure-and-navigation
title: Structure, API Readiness & Navigation Architecture Standard
purpose: Define enforceable rules for domain separation, ownership, JSON-to-API readiness, content-pack decoupling, and anti-tunnel navigation across Life OS.
type: standard
status: active
owner: engineering
audience: [developer, agent, maintainer]
authoritative_for: [structure-and-navigation]
source_of_truth: true
---

# Structure, API readiness & navigation architecture standard

This standard owns **structural separation**, **JSON-to-API readiness**, **dynamic content boundaries**, and **navigation architecture** across Life OS. User-facing visual meaning, button tiers, overflow menus, and progressive disclosure belong to [Life OS Visual and UX Standard](ui-ux.md). Area compositions, primitive APIs, and acceptance checklists belong to [UI Implementation Guide](ui-implementation.md). Live module and state-slice locations live in [API and data](../api.md) and [Architecture](../architecture.md).

> **Final invariant:** Preserve legitimate domain complexity while minimizing accidental complexity in data ownership, API contracts, and user navigation.

## 1. Fundamental principle

Domain complexity is allowed; accidental structural and navigational complexity is not. Distinguish these layers deliberately and never conflate them:

1. **Domain ownership** — which entity owns a record's identity and lifecycle.
2. **Peer composition** — equal-standing workspaces or modules cooperating on shared data.
3. **Entity relationships** — links between independent entities (by ID, never by nested copy).
4. **Internal data structure** — attributes, value objects, and owned sub-collections inside an entity.
5. **Workspaces and views** — representations of existing data; views never invent new ownership.
6. **Navigation hierarchy** — how users move through screens with minimal clicks and zero tunnels.

## 2. Structural classification

Classify every significant concept before adding a state slice, module, API resource, or screen:

| Type | Definition | Typical behavior / API shape |
|---|---|---|
| **Entity** | Independent identity and lifecycle | CRUD resource with stable `id`, timestamps, archive/delete rules |
| **Owned component** | Belongs strictly to one owning entity | Nested inside owner's payload; deleted/restored with owner |
| **Value object** | Describes a value with no independent identity | Replaced as part of owner (no separate endpoint) |
| **Collection** | Groups items for browsing, filtering, sorting | List query / projection over entities |
| **Relationship** | Connects independent entities | Reference by ID (`habitId`, `goalId`, `palaceId`); unlink never deletes targets |
| **Composition** | Combines peer parts into one functional unit | Shared workspace operating on separate underlying slices |
| **Projection** | Read-only representation of existing data | Derived view-model (`*-logic.js`); zero duplicated storage |
| **Workflow** | Coordinates operations across concepts | Command sequence (`dispatch()`); pause/resume/complete |
| **View** | Presents or edits domain data | Screen module (`js/ui/views/`); owns no canonical domain state |

Do not classify concepts by how they look visually.

## 3. Clear domain module separation

Keep each distinct domain bounded so it maps cleanly to both **UI workspaces** and **future API resources**:

- **One domain slice, one home:** Each domain concept has one pure domain module in `js/domain/` (rules, validation, view-models) and one command module in `js/application/*-commands.js` (writes and side effects), registered with `js/application/dispatcher.js`.
- **No cross-slice duplication:** Views compose multiple slices (e.g., `Today` reads habits, plan, promises, mood) through read-only projections rather than copying records into a `today` slice.
- **Unidirectional flow:** `domain` → `application` → `infrastructure` → `ui` (enforced by `tools/check-layers.mjs`).
- **Deletion, archival, and restore respect ownership:** Removing a relationship unlinks IDs without deleting independent entities. Archiving or deleting an owning entity defines explicitly what happens to owned components (cascade) vs. linked entities (unlink).

## 4. JSON-to-API readiness (static-first)

Life OS runs **zero-server on GitHub Pages** until revenue supports hosted infrastructure. Design current local JSON slices and commands so a future backend API can drop in behind `js/infrastructure/` without rewriting domain rules or UI screens:

1. **Stable, opaque IDs:** Every `Entity` has a stable `id` (never an array index, display title, or UI position), plus consistent `createdAt` / `updatedAt` timestamps (and explicit archive/soft-delete fields where undo/restore matters).
2. **ID references between independent entities:** Owned components may nest inside their owner; independent entities reference each other by ID so future endpoints can mutate one resource without rewriting unrelated payloads.
3. **Command-first, serializable write boundaries:** UI mutations go through `dispatch(command)` or `*-commands.js` with plain JSON-serializable inputs and explicit errors—never direct `state.*` writes from views.
4. **Transport-agnostic adapters:** Keep storage, sync, and future HTTP/API calls strictly inside `js/infrastructure/` behind clean adapters (matching the existing `getCloud()` / `store.js` pattern).

## 5. Static-first dynamic content & future admin / premium seams

To avoid hardcoding everything into UI code while staying zero-server today:

- **Config & content packs as data (future admin panel):** Keep editable catalogs, presets, templates, and reference copy in structured, versioned data manifests (JSON/pure data modules with `version` / `updatedAt` metadata) separate from UI rendering logic. When a backend and admin panel exist later, the admin panel edits and publishes those same manifests, and the client's existing update-notification flow (service worker / version check) notifies users to refresh—without changing screen code.
- **Deferred premium/entitlement seams (no premature paywalls):** Do not build billing, paywalls, or scattered `if (isPremium)` checks in views during the static-first phase. Where optional future tiers are anticipated, evaluate capabilities at one clean adapter/command seam so core local-first data and workflows always stay intact (respecting [Accepted decisions](../history/decisions.md) §7 on commerce boundaries).

## 6. Navigation taxonomy & anti-tunnel rules

Distinguish the six navigation levels:

| Level | Purpose | Example |
|---|---|---|
| **Global** | Move between major app areas | Today, Plan, Habits, Coach, Insights, Settings |
| **Feature** | Major peer destinations inside a feature | Gallery vs. Templates inside Memory Studio |
| **Collection** | Browse/filter/sort items in a list | Filtered habit or palace list |
| **Entity** | Open one individual resource | A specific Memory Palace or Goal |
| **Contextual** | Switch peer views of the same entity/workspace | Map vs. Ledger vs. Review inside a Palace |
| **Workflow** | Progress through a bounded task | Multi-step setup or review session |

### Hard rules (stop the "click click click" tunnel)

1. **Maximum 1 level of in-page tabs:** **Never nest tabs inside tabs.** If a tab needs sub-views, use sections, collapsible `<details>` disclosures, a `listToolbar()` filter, a contextual side panel/drawer, or promote one level to its own peer destination.
2. **Primary daily actions in 1–2 taps:** Frequent actions (check off, log, quick-edit, defer) must work directly from the list, card, or `Today` view without forcing a full drill-down into an Entity Detail page.
3. **No empty pass-through screens:** If an intermediate screen or tab only holds one obvious destination or action, remove it and route users directly to the real workspace.
4. **Breadcrumbs are for ownership ancestry only:** Use breadcrumbs only for genuine navigable ownership paths—never as a browser back-history log.
5. **Tabs are for sibling views only:** Never use tabs to disguise a parent-child ownership relationship, and avoid competing navigation bars stacked in the same header.
6. **Preserve context on switch/back:** Returning from an Entity Detail view or switching peer views restores prior filter, sort, tab, and scroll context using scoped view state (`getViewState()`, `getModalState()`).
7. **Routes do not define ownership:** URL/view nesting is for convenience; an entity keeps the same identity and owner regardless of which workspace opened it.

## 7. Design review gate (before adding a new domain, tab, or screen)

Before introducing a significant domain concept, state slice, or navigation level, record:

1. Its structural classification (§2) and owning module (`js/domain/`, `js/application/`).
2. Its identity, timestamps, ID references, and delete/archive cascade behavior (§3–§4).
3. Whether any static catalog/copy belongs in a versioned data pack (§5).
4. Which navigation level it uses, confirming **zero nested tabs**, **no pass-through wrapper**, and **1–2 tap access** for primary actions (§6).
5. How it remains consistent across peer views without duplicating state.
