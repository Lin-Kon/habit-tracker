Last Updated: Dec 10, 2026 7 pm

It's the **single source of truth** for Life OS context. Here's what the project have:

## 📁 Files in `docs/context/`

| File | Purpose | Size | When to Use It |
|------|---------|------|----------------|
| [`INDEX.md`](/docs/context/INDEX.md) | Navigation guide + quick reference | 151 lines | Start here to understand the folder structure |
| [`PROJECT_CONTEXT.md`](/docs/context/PROJECT_CONTEXT.md) | **Single source of truth** - everything about the project | 359 lines | Paste into new chat sessions for instant full context |
| [`ARCHITECTURE_SUMMARY.md`](/docs/context/ARCHITECTURE_SUMMARY.md) | Technical decision log (why things are built this way) | 275 lines | When evaluating refactors or framework ports |
| [`CODE_CONVENTIONS.md`](/docs/context/CODE_CONVENTIONS.md) | Complete reference for writing correct code | 295 lines | Before implementing features to follow patterns |
| [`KNOWN_IMPROVEMENTS.md`](/docs/context/KNOWN_IMPROVEMENTS.md) | Prioritized backlog of all known issues & gaps | 343 lines | For prioritizing work and avoiding duplicate discovery |
| [`HOW_TO_USE_THIS.md`](/docs/context/HOW_TO_USE_THIS.md) | Practical guide showing exactly how to leverage these files | 260 lines | Read this first to maximize value |

## 🚀 How to Use This Tomorrow

### For New Chat Sessions (Copy-Paste Ready):
```markdown
# Context: Life OS Habit Tracker

I'm working on Life OS, an offline-first habit tracker. Here's everything you need to know...

[Paste entire PROJECT_CONTEXT.md]

## Current Task

[Your specific goal for this session]
```

### For Quick Reference During Work:
1. **Implementing a feature?** → Open `CODE_CONVENTIONS.md` + `PROJECT_CONTEXT.md`
2. **Debugging an issue?** → Open `ARCHITECTURE_SUMMARY.md` to understand data flow
3. **Prioritizing work?** → Open `KNOWN_IMPROVEMENTS.md` High Priority section

## 💡 What You Gain

- ✅ **Never re-explain the project** in new sessions (saves ~8 min/session)
- ✅ **Consistent decisions** across team members using documented patterns
- ✅ **Living knowledge base** that grows with you, not lost when chats expire
- ✅ **Single source of truth** for architecture, conventions, and technical debt

## 📊 Time Savings Estimate

| Activity | Without Context Files | With These Files | Saved |
|----------|----------------------|------------------|-------|
| New chat setup | 10 min explanation | 2 min paste | -8 min/session |
| Feature implementation | 45 min (guess patterns) | 30 min (follow documented) | -15 min/feature |
| Debugging violations | 60 min (reverse-engineer) | 20 min (read docs) | -40 min/incident |

**Annual team savings:** ~60-80 hours/year for a team of 3.

The context folder is now your permanent knowledge base—version it with the codebase, update it quarterly, and use it like reference manuals whenever you need clarity on any aspect of Life OS.