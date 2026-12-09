# Workflow & Resource Plan — Free-Tier Solo Build

Status: active (2026-12-09). Source of truth for who does what and how the
machine is used. Update the decisions log at the bottom when things change.

## 1. Hardware reality check

| Component | What it means for LLM work |
|---|---|
| Intel UHD 630 iGPU | Useless for LLM inference — no meaningful offload. All inference is **CPU-only**. |
| i7-10700K, 8C/16T | Decent for CPU inference, especially MoE models. |
| 23.8 GB RAM | The binding constraint. ~18 GB Q4 model weights + KV cache + browser + editor = tight. |
| Qwen 35B A3B (MoE) | **Correct choice for this box** — only ~3B active params per token, so CPU speed is workable. A dense 35B would crawl. |

Settings that keep the box sane:
- One model loaded at a time. Never load two.
- Q4_K_M quant, mmap on, GPU offload off (or minimal — iGPU will just steal RAM).
- 16k context is the right cap; every 1k of context costs RAM in the KV cache.
- Close the browser's other tabs and anything else before long Bionic sessions.
- If RAM pressure spikes: lower context before lowering the model.

## 2. Tool roles (all free tier)

| Tool | Role | Use for |
|---|---|---|
| **Bionic + Qwen 35B A3B** (this) | Daily driver | Coding, refactors, docs, commit messages, feature implementation, RAG wiring |
| **Antigravity (VS Code)** | Big-session thinking | Architecture reviews, multi-file refactors, schema design, anything that failed 2 rounds locally |
| **Claude free / ChatGPT free** | Occasional idea validation | Product direction, prompt critique, second opinions on decisions |
| **docs/*.md** | Source of truth | Everything above writes its conclusions back here |

Rule: **no decision stays only in a chat.** Chat → decision → doc. If it's
not in a file, it doesn't exist.

## 3. Anti-compaction discipline

1. Start a new session per feature. Don't marathon one chat.
2. Before any long session: write the plan to a doc first (done for AI
   strategy in `ai-strategy.md`, this file for workflow).
3. Keep context caps low (16k here is good). Small context = cheap compaction.
4. End every session with: what changed, what's next → append to the
   relevant doc's decisions log.

## 4. Feature → model mapping (practical, for this box)

| Feature | Where it runs | Notes |
|---|---|---|
| Habit coaching / check-ins | Local Qwen 35B A3B | Plenty capable for conversational check-ins |
| Mood analysis / journal insights | Local 3–7B class if needed | Classification + summarization is small work |
| "Read past data" (RAG) | Local embeddings + IndexedDB cosine search | Retrieval quality >> model size |
| Life guidance (job crisis, parenting) | Cloud when it matters | The context builder (§ai-strategy.md §5) does 80% of the work |
| Schema design, hard debugging | Antigravity / frontier | Per the escalation rule |

## 5. Build order (proposed)

1. **Context builder** (docs/context-builder.md spec) — briefing assembly:
   7-day mood trend, habit stats, past attempts, goals. Pure JS, no model.
2. **Journal RAG** — local embeddings (nomic-embed-text class), stored in
   IndexedDB/OPFS, cosine top-k at query time. Path A in ai-strategy.md.
3. **Life-phase playbooks** — pick ONE phase (e.g. job crisis), write the
   playbook prompt + context template, ship it. Repeat per phase later.
4. **Model router** — only when there's production traffic to route.

## Decisions log

| Date | Decision | Rationale |
|---|---|---|
| 2026-12-09 | CPU-only inference, one model at a time | No usable iGPU; RAM is the constraint |
| 2026-12-09 | Qwen 35B A3B as local daily model | MoE = 3B active, viable on this CPU |
| 2026-12-09 | 16k context cap in Bionic | RAM budget + cheap compaction |
| 2026-12-09 | Antigravity = escalation target | Free cloud reasoning when local struggles |
| TBD | Postgres/pgvector | Only if/when a server exists (see ai-strategy.md §7) |