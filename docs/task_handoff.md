# Task Handoff Document

## Current Task
The user wants help planning and documenting a "Smart Life OS" habit/mood tracking project. Specific outstanding deliverables:
1. Add **time fields** alongside date fields in all relevant docs (crucial for development-stage tracking of multiple changes per day).
2. Create a **context-builder spec** documenting how the coach module assembles its prompt.
3. Create a centralized **doc-architecture.md** explaining the purpose/boundaries of every doc file to prevent duplication.

## User Preferences and Constraints
- **Free tier only:** Strict free-tier plan. No paid cloud models.
- **Hardware:** Intel i7-10700K, ~24 GB RAM (only ~0.2 GB free at time of writing), Intel UHD 630 integrated graphics (no discrete GPU). CPU-only LLM inference.
- **Model:** Qwen 35B A3B (local) via Bionic, context set to ~16k.
- **Workflow tools:** Bionic (me), Antigravity in VSCode, occasional Claude/ChatGPT free-tier help.
- **Docs as source of truth:** Design lives in files, not context.
- **Time granularity:** "while adding date add time also. as its crucial in development stage, in day multiple changes can be made." Must be applied across all docs.
- **Testing:** "no need to test. all test passes" — do not spend time on tests.
- **The Becoming phase** is the flagship Life Phase module (identity/self-discovery for people in a "where all ends and everything begins" moment — not a stable/mundane life phase). Two distinct value props: Maintenance (habit tracking) and Discovery (Becoming phase).
- **Self-model** should be a first-class data entity.
- **Mirror-not-guru** stance for the Discovery Coach. Evidence-backed strengths only.

## Important Decisions

### User Explicitly Approved
- Becoming phase is flagship, not just a feature.
- Self-model is first-class.
- Mirror-not-guru stance.
- Docs as source of truth; no duplication.
- Time fields must appear alongside date everywhere in schemas/docs.

### Proposed but Not Yet User-Confirmed
- A `docs/doc-architecture.md` central index (the previous agent proposed this; user has not explicitly confirmed).
- A `docs/context-builder-spec.md` derived from actual code (not invented).

## Current Work and Immediate Next Steps

### What Was Done
- Previous agent read `js/coach.js`, `js/coach-chat.js`, `js/local-ai.js` to understand prompt assembly.
- Previous agent ran compaction successfully.
- No new files have been created yet in this session.

### Immediate Next Steps
1. **Finish reading `js/coach.js`** — specifically the `coachContextSnapshot()` function (starts at line 197) to understand exactly what user data is injected into the coach prompt and in what order.
2. **Read `js/coach-chat.js`** to see how the messages array is constructed before calling `streamCoachChat`.
3. **Create `docs/doc-architecture.md`** — central index explaining every doc's purpose, boundaries, and non-duplication rules.
4. **Create `docs/context-builder-spec.md`** — documenting actual prompt assembly: what data, order, system prompt structure, compactness strategy, model tier strategy.
5. **Update all existing docs** (`docs/architecture.md`, `docs/life-phases/becoming.md`, `docs/ai-strategy.md`, `docs/workflow.md`) to add time fields alongside date in every schema section.

## Observations
- `js/coach.js` contains: personalization constants (AGES, ROLES, FOCUS, KIDS, RELS, MONEYS, TONES), a `PHASE` object mapping role→guidance text, `AGETXT` age-specific copy, `WISDOM` array, and the `coachContextSnapshot()` function.
- `coachContextSnapshot()` (line 197+) builds a compact summary: today's date, user profile, 7-day and 30-day stats, active habits (capped at 15), due habits, done habits, skipped habits, and a "rough" mood entry for today.
- `js/local-ai.js` exposes `streamCoachChat(messages, opts)` which calls `${AI_BASE_URL}/v1/chat/completions` with streaming SSE, temperature default 0.4, max_tokens default 260.
- The docs folder contains: `ai-strategy.md`, `architecture.md`, `workflow.md`, and a `life-phases/` subfolder.
- Time fields are not yet added anywhere — this is the main outstanding edit across docs.

## Key Files for Reference
| Path | Significance |
|------|-------------|
| `js/coach.js` | Core coach logic, prompt context builder, personalization constants |
| `js/coach-chat.js` | Chat UI, message array construction, streaming |
| `js/local-ai.js` | OpenAI-compatible API call to llama-server |
| `js/state.js` | Central state object (schema source of truth) |
| `docs/architecture.md` | System architecture doc (needs time-field updates) |
| `docs/ai-strategy.md` | AI/model strategy (needs time-field + context-builder cross-ref) |
| `docs/workflow.md` | Development workflow (needs time-field updates) |
| `docs/life-phases/becoming.md` | Becoming phase spec (needs time-field updates) |

## Plan (Not Yet Approved by User)
1. Create `docs/doc-architecture.md` first to set structural boundaries.
2. Read `coachContextSnapshot()` fully and `coach-chat.js` message construction.
3. Create `docs/context-builder-spec.md` based on actual code.
4. Update all schema sections in docs to include time alongside date.
5. Cross-link all docs to maintain single source of truth.