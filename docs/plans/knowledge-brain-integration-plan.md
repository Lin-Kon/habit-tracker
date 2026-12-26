---
id: knowledge-brain-integration-plan
title: Knowledge Bank & Memory Palace Integration Plan
purpose: Unify Knowledge Bank and Memory Palace into a lightweight, evidence-based visual brain with web link capture, manual/auto lists, connected graph visuals, and a revisable Coach Focus Profile.
type: working
status: working
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: [plan-knowledge-brain]
source_of_truth: false
created: 2026-12-25
completion_condition: Supersede this plan when Phase 1–4 deliverables are implemented, tested, and verified or replaced by a later accepted plan.
---

# Knowledge Bank & Memory Palace integration plan

This working plan extends [ADR 0007](../adr/0007-living-companion-home-and-meaningful-progression.md) and [Behavioral Engagement](../behavioral-engagement.md). It unifies the **Knowledge Bank** (capture, web links, lists, organization, application evidence) and **Memory Palace** (spatial active recall via SM-2) into one connected, overview-first learning loop without turning Life OS into a long-form note editor.

## Product goals

1. **One lifecycle, not two silos:** `Capture -> Organize (Manual/Auto Lists) -> Anchor (optional Palace locus) -> Recall (SM-2) -> Apply (to a Goal/Task) -> Adapt`.
2. **Overview-first virtual brain:** Favor compact summaries, visual clustering, and interactive SVG graphs over long Markdown documents.
3. **Automatic link metadata on paste:** When a user pastes a URL (e.g., YouTube, Wikipedia, arXiv, GitHub, articles), automatically parse and store `platform`, `url`, `domain`, and—when available via optional online fetch or user paste/edit—`pageTitle` and `publishedAt` (`YYYY-MM-DD`). Offline-first: never block saving when metadata fetch is unavailable or fails.
4. **Manual + opt-in auto lists:** Users can create custom lists and manually assign items. When `autoListEnabled` is on (opt-in or toggleable per rule), the system automatically adds items to smart lists based on `platform`, `tags`, `goalId`, or lifecycle stage (`Inbox`, `Memorizing`, `Mastered`, `Applied`), keeping every assignment transparent and removable.
5. **Revisable Coach Focus Profile:** Derive local, inspectable theme weights and build-vs-collect signals from active touches (edits, recalls, applications) rather than fixed personality labels.
6. **Future shareable topic maps:** Keep `summary` (public-safe overview) separate from private `notes` and `applications[]`, with `visibility: "private" | "shareable"`, canonical `url`, and `domain` so curated Topic Packs can later be exported via QR/JSON or published to a community research index.

## Data contract (Phase 1)

### Knowledge Bank item (`js/domain/knowledge-bank.js`)

```js
{
  id,
  kind: "idea" | "link" | "thought" | "topic",
  title,
  summary,              // 1-2 line overview (UI-first & share-safe)
  notes,                // Private detail (never included in shareable exports)
  source,               // Legacy free-text source kept for compatibility
  url: null,            // Canonicalized http(s) URL when present
  platform: null,       // "youtube" | "wikipedia" | "github" | "arxiv" | "reddit" | "medium" | "article" | "note"
  domain: null,         // Lowercase hostname without leading "www."
  publishedAt: null,    // ISO date YYYY-MM-DD if available
  tags: [],
  relatedIds: [],       // Explicit edges for the connected graph
  listIds: [],          // Manual list IDs
  autoListIds: [],      // System-assigned smart list IDs (when auto-list is enabled)
  goalId: null,
  taskId: null,
  palaceLink: null,     // { palaceId, roomId, locusId }
  visibility: "private",// "private" | "shareable"
  origin: "user" | "coach",
  applications: [],     // [{ at, note, goalId, taskId }]
  appliedAt: null,      // Latest application timestamp (back-compat mirror)
  applicationNote: "",  // Latest application note (back-compat mirror)
  recallCount: 0,
  lastRecalledAt: null,
  lastRecallQuality: null,
  createdAt,
  updatedAt,
}
```

### Memory Palace locus (`js/domain/memory-palace.js`)

- Add `knowledgeId: null` to `addLocus()` for a bidirectional link back to the Knowledge Bank item.
- Keep `cueCustomized` optional flag or only sync `fact`/`cue` from `knowledge/update` when present, so user-crafted spatial imagery is preserved.

### Knowledge Lists (`state.knowledgeLists` or derived + saved)

- Manual lists: `{ id, name, description, color, autoRule: null, createdAt }`
- Smart/Auto lists (deterministic rules, toggled via user preference `autoListEnabled`):
  - By platform (e.g., `YouTube`, `Wikipedia`, `Articles`)
  - By lifecycle stage (`Inbox`, `Memorizing`, `Mastered`, `Proven`)
  - By linked Goal (`Goal: <name>`)
- Never lock a user into an auto-list; allow removing/muting or turning off auto-assignment globally.

## Phased implementation

### Phase 1 — Unified Data Contract, Link Parser & Integrity Fixes (Implemented)
- Extended `js/domain/knowledge-bank.js` with `parseLinkMetadata(rawUrl)`, `detectPlatform(url)`, `applications[]` history, `kind`/`url`/`platform`/`domain`/`publishedAt`/`relatedIds`/`listIds`/`visibility`, and smart list helpers.
- Persisted `autoListEnabled` on knowledge items and respected it across `knowledge/update`, `knowledge/placeInPalace`, `knowledge/unplaceFromPalace`, `recordApplication()`, and `recordKnowledgeRecall()`.
- Added `knowledgeId` to `js/domain/memory-palace.js` and synced `knowledge/update`, `knowledge/delete`, and `palace/recall` in `js/application/knowledge-commands.js`.
- Added `knowledge/unplaceFromPalace`, `palace/updateProp` (SVG drag, arrow-key nudge, and X/Y coordinate inputs), `palace/updateLocus`, `palace/deleteLocus`, `palace/deleteRoom`, and `palace/deletePalace` with `knowledgeId`/`palaceLink` detachment.
- Refined `js/domain/mind-action-alignment.js` so `brainActive` requires active engagement (`brain.activeCount > 0`) rather than passive unread saves.
- Removed duplicate legacy `los-*` palace handlers from `js/ui/views/view-memory-palace.js`.
- Added unit tests covering bidirectional sync, `applications[]`, URL platform detection, `autoListEnabled` persistence, `brainActive` semantics, prop repositioning, and palace CRUD.

### Phase 2 — Closing the Capture → Link → Apply Loop (Implemented)
- Pure layout/graph builder module (`js/domain/knowledge-graph.js`) emitting nodes (`topic`, `idea`, `link`, `goal`, `room`) and edges (`related`, `tag`, `goal`, `palace`, `list`).
- Live URL paste preview (`#kb-create-url` → `#kb-url-preview`) in `js/ui/views/knowledge-cards.js` before saving.
- `relatedIds` checkbox linker, `autoListEnabled` toggle in `knowledgeEditCard()`, and smart-list filter pills (`collectSmartLists`, `data-kb-smart-list`) in `js/ui/views/knowledge-cards.js`.
- `#knowledge-apply-form` application note prompt and compact `applicationsHistory()` list (latest 5) in `js/ui/views/knowledge-cards.js`.
- Clickable nudge buttons (`data-kg-focus-idea`) for `unanchoredGoalIdeas` and `masteredUnusedIdeas` in `js/ui/views/knowledge-graph-card.js`.

### Phase 3 — Spatial & Visual Depth (Implemented)
- Upgraded `js/domain/knowledge-retrieval.js` to weight active Goal/Task links, SM-2 recall state, and `applications.length` recency.
- Made **Connected Brain** SVG nodes clickable and keyboard-activatable (`data-kg-node-type`, `data-kg-node-id`, `data-kg-node-label`), added `graphEdgeLegend()`, and capped graphs at `MAX_GRAPH_NODES = 18`.
- Enabled loci in `js/domain/memory-palace.js` and `js/ui/views/palace-scene.js` to pin to a placed furniture prop (`propId`) or carry clamped `x`/`y` coordinates (`#mps-locus-pin-form`), cleaning up dangling `l.propId` on `removeRoomProp()`.
- Refactored `propInnerGraphic` into `PROP_RENDERERS` lookup map and extracted `scenePinForm`, `sceneRecallBox`, `sceneRoomTabs`, `sceneHotspotPin`, and `palaceLocusRow` to clear renderer-complexity warnings in `palace-scene.js` and `view-memory-palace.js`.
- Room accent colors are persisted on room objects as `room.color` via `palace/setRoomColor`.

### Phase 4 — Knowledge Portability (Topic Packs JSON)
- Export one topic + its `visibility: "shareable"` links and edges (stripping private `notes`, `applications[]`, `goalId`, and `palaceLink`) as JSON via `buildTopicPack` (`js/domain/knowledge-export.js`).
- Added `TOPIC_PACK_FORMAT`, `parseTopicPack`, and `importTopicPack` with fresh ID generation, `relatedIds` remapping, duplicate-URL detection, and `visibility: "private"` default.
- Wired `knowledge/importPack` command (`js/application/knowledge-commands.js`) emitting `knowledge/packImported`, and added JSON import UI (`#kg-import-form`, `data-kg-import-toggle`) in `js/ui/views/knowledge-graph-card.js`.
- Note: QR transport (`@lin-kon/qr-data-share`) is an app-level toolkit outside the brain domain and is intentionally not tracked as a brain phase.

## Invariants

- Core capture, lists, graph rendering, and Memory Palace recall work 100% offline with zero required backend.
- Link metadata fetching is strictly best-effort and never blocks saving or leaks private notes.
- Passive link saves earn zero XP/garden nutrients and do not trigger `thinking_heavy` in Brain ↔ Limbs balance; only active recall and verified applications count as evidence.
- Coach focus signals are tentative, inspectable, and never converted into fixed personality labels.
- **Brain ↔ Limbs holistic tracking:** Knowledge Bank and Memory Palace represent the user's *brain* (thinking, learning, collecting), while completed habits, tasks, and promises represent the user's *limbs* (execution). The Coach tracks both via `js/domain/mind-action-alignment.js` to surface the gap between what a user thinks about and what they actually act on—without shaming or fixed labels.
