---
id: knowledge-brain-integration-plan
title: Knowledge Bank & Memory Palace Integration Plan
purpose: Unify Knowledge Bank and Memory Palace into a lightweight, evidence-based visual brain with web link capture, manual/auto lists, connected graph visuals, and a revisable Coach Focus Profile.
type: working
status: active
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

### Phase 1 — Unified Data Contract, Link Parser & Wiring Fixes
- Extend `js/domain/knowledge-bank.js` with `parseLinkMetadata(rawUrl)`, `detectPlatform(url)`, `applications[]` history, `kind`/`url`/`platform`/`domain`/`publishedAt`/`relatedIds`/`listIds`/`visibility`, and smart list helpers.
- Add `knowledgeId` to `js/domain/memory-palace.js` and sync `knowledge/update`, `knowledge/delete`, and `palace/recall` in `js/application/knowledge-commands.js`.
- Add `knowledge/unplaceFromPalace` command.
- Fix `palaceKnowledgeCard` room selector bug in `js/ui/views/view-memory-palace.js` so rooms are filtered strictly by selected `palaceId` (or grouped `<optgroup>` with `palaceId::roomId`).
- Add paste/input URL detection in `knowledge-cards.js` so pasting a link auto-fills `platform`, `domain`, and attempts best-effort metadata extraction (`title`, `publishedAt`) without blocking offline save.
- Add unit tests covering bidirectional sync, `applications[]`, URL platform detection, and auto-list assignment.

### Phase 2 — Connected Graph & Visual Overview
- Pure layout/graph builder module (`js/domain/knowledge-graph.js`) emitting nodes (`topic`, `idea`, `link`, `goal`, `room`) and edges (`related`, `tag`, `goal`, `palace`, `list`).
- Zero-dependency inline SVG connected graph & topic bubble cluster view inside the Knowledge/Palace workspace.
- Deep-link navigation between a Knowledge Bank item and its exact Palace room/locus.
- Persist `roomColors` on room objects in `state.memoryPalaces`.

### Phase 3 — Adaptive Focus Profile & Coach Integration
- Upgrade `js/domain/knowledge-retrieval.js` to weight active Goal/Task links, SM-2 recall state, and `applications.length` recency.
- Add a pure Focus & Curiosity Profile selector (`topThemes`, `buildVsCollectRatio`, `preferredPlatforms`, `goalAlignmentGaps`) that stays inspectable, editable, and resettable.
- Surface gentle Coach nudges for unanchored Goal-linked ideas and mastered-but-unused loci.

### Phase 4 — Shareable Topic Packs & Community Readiness
- Export one topic + its `visibility: "shareable"` links and edges (stripping private `notes` and `applications[]`) as JSON or QR via `@lin-kon/qr-data-share`.
- Defer public forum/backend until the local research-graph workflow is proven.

## Invariants

- Core capture, lists, graph rendering, and Memory Palace recall work 100% offline with zero required backend.
- Link metadata fetching is strictly best-effort and never blocks saving or leaks private notes.
- Passive link saves earn zero XP/garden nutrients; only active recall and verified applications count as evidence.
- Coach focus signals are tentative, inspectable, and never converted into fixed personality labels.
- **Brain ↔ Limbs holistic tracking:** Knowledge Bank and Memory Palace represent the user's *brain* (thinking, learning, collecting), while completed habits, tasks, and promises represent the user's *limbs* (execution). The Coach tracks both via `js/domain/mind-action-alignment.js` to surface the gap between what a user thinks about and what they actually act on—without shaming or fixed labels.
