# AI Strategy — Design Source of Truth

Status: planning (2026-12-09). This file is the source of truth for AI/model
strategy. Design lives in files, not chat context.

## 1. Working model for solo building

- **Design docs are the source of truth.** Data model, API surface, decisions
  log — all in markdown. Small models stay useful because the design lives in
  files, not context.
- **Escalate to a frontier model for:** schema design, the coach's system
  prompt, and any bug you've failed to fix in 2 rounds.

### Where each model tier helps

| Work | Tier |
|---|---|
| Boilerplate (HTML/CSS/CRUD UI) | Local small model |
| Commit messages, README, docs | Local small model |
| Multi-file refactors ("rename schema everywhere") | Local small model (frontier for tricky ones) |
| Architecture decisions ("design data model for mood + habits") | Frontier/cloud |
| Prompt engineering the AI coach | Frontier/cloud |
| Debugging subtle logic/state bugs | Frontier/cloud |

Pattern that works well for solo builders: frontier/cloud model for thinking
(architecture, schema design, hard debugging), local small model for volume
work (boilerplate, docs, tests, commit messages). Quality where it matters,
$0 for grunt work.

## 2. Features → AI capability each needs

| Feature | AI capability needed | Model size needed |
|---|---|---|
| Habit coaching / daily check-ins | Conversational, motivational | 7–8B is plenty |
| Mood analysis / journal insights | Text classification + summarization | 3–7B |
| "Read past data" (habits, mood logs) | RAG + structured queries — not a bigger model | Any good model + good retrieval |
| Life guidance (job crisis, parenting) | Reasoning + empathy + long context | Best model — likely cloud |

## 3. Key architectural insight: two data categories

The app's data falls into two categories with different pipelines:

1. **Structured data** — habits, streaks, mood scores, sleep
2. **Unstructured data** — journal entries, notes, reflections

RAG pipeline for unstructured data:

- Embedding model (trivial to run locally, ~0.1 GB): bge-m3 or nomic-embed-text
- Vector store: start with sqlite-vec or Chroma — don't over-engineer early
- Embed each journal entry/chunk → retrieve top-k relevant when the user asks
  something reflective

## 4. Model strategy

### Local dev (24 GB box)

- Primary coach model: Qwen2.5 7B Instruct or Llama 3.1 8B (Q4_K_M) via
  Ollama — great tool-calling support
- Embeddings: local, always

Gives a $0 dev loop that mirrors an OpenAI-compatible API, so switching to
cloud later is just a base-URL change.

### Production

- Coach/guidance conversations: mid-tier cloud model (Haiku-class or
  GPT-4o-mini-class) for routine check-ins
- **Model router:** simple tasks → small/cheap model; emotional/crisis
  conversations → strongest model. Keeps costs sane at scale.

## 5. The actual product moat: the user context builder

Guidance quality depends more on what context you feed the model than on model
size. A user in a job crisis needs:

- Their recent mood trend
- Their sleep/habit data
- What they've tried before
- Their stated values/goals

Build a **"user context builder"** that assembles a compact briefing (last
7 days summary + relevant memories + current goals) and injects it into the
system prompt. That is the product moat — not which model you pick.

## 6. Suggested stack (external advice, needs adaptation — see §7)

- Backend: anything with an async job queue (coaching replies don't need to
  be instant)
- DB: Postgres (structured logs) + pgvector (RAG) — one database
- AI layer: Ollama locally for dev → cloud API for prod, behind one interface
- Models: 7–8B local for dev; cloud tiered routing for prod

## 7. Adaptation notes (Lincoln's codebase)

The current app is deliberately server-less: plain ES modules, IndexedDB,
local llama-server, encrypted LAN sync. Two paths:

**Path A — stay server-less (recommended for now):**
- Structured data stays in IndexedDB; queries are local JS, no DB needed.
- RAG: embeddings in IndexedDB (or OPFS) with cosine similarity in JS.
  At personal-data scale (thousands of journal entries) brute-force is fine;
  no vector DB required yet.
- Keep the llama-server interface OpenAI-compatible so a base-URL swap to
  cloud works unchanged.

**Path B — when/only if you add accounts or remote sync:**
- Postgres + pgvector, async job queue, model router.
- Trigger: real users beyond one device, or app-store distribution.

Decision rule: don't adopt Postgres/pgvector until there is a server. Every
path to a server should require an explicit decision logged here.

## Decisions log

| Date | Decision | Rationale |
|---|---|---|
| 2026-12-09 | Adopt doc-as-source-of-truth workflow | Prevents loss of plans on context compaction |
| 2026-12-09 | Model router concept accepted for production | Cost control with crisis-moment quality |
| TBD | Postgres + pgvector adoption | Deferred until a server exists (Path A first) |