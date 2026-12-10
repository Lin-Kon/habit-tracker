# Life OS: Context Folder Index

**Purpose:** Quick navigation guide for the `docs/context` folder. Use these files to instantly understand any aspect of the project without digging through code.

---

## 📁 File Overview

| File | What It Is | When To Use It |
|------|------------|----------------|
| [`PROJECT_CONTEXT.md`](./PROJECT_CONTEXT.md) | **Single source of truth** for everything: overview, architecture, data structures, tooling, AI features, sync protocol summary | Start here. Paste this into a new chat session to give full background knowledge instantly. |
| [`ARCHITECTURE_SUMMARY.md`](./ARCHITECTURE_SUMMARY.md) | Technical decision log explaining **why** things are built this way | When you need to understand the rationale behind design choices, or when evaluating framework ports. |
| [`CODE_CONVENTIONS.md`](./CODE_CONVENTIONS.md) | Complete reference for writing code that passes `npm run check` | Before implementing a new feature. Ensures your changes follow project standards from day one. |
| [`KNOWN_IMPROVEMENTS.md`](./KNOWN_IMPROVEMENTS.md) | Living backlog of all known issues, technical debt, and architectural gaps | When prioritizing work or debugging something that feels "off". Avoids re-discovering existing decisions. |

---

## 🚀 Quick Start Guide

### For New Chat Sessions
**Goal:** Give the AI complete project context without you having to explain anything.

```
Context: I'm working on Life OS, an offline-first habit tracker. Here's everything you need to know...

[Paste entire PROJECT_CONTEXT.md]

Current task: [Your specific goal for this session]
```

### For Onboarding Developers
**Goal:** Get a new team member productive in under 30 minutes.

1. Give them `PROJECT_CONTEXT.md` + `ARCHITECTURE_SUMMARY.md`
2. Have them run `npm run check` to understand conventions immediately
3. Point them to specific layers in architecture docs when they ask questions

### For Making Changes
**Goal:** Implement a feature without breaking existing patterns.

1. Read the relevant section of `CODE_CONVENTIONS.md` (layer discipline, state mutation rules)
2. Check `KNOWN_IMPROVEMENTS.md` to see if your change addresses an existing item
3. Run `npm run check` before committing

---

## 🔍 How Each File Helps You

### PROJECT_CONTEXT.md → Answers: "What is this project?"
- Project overview, core philosophy, data structures
- Four-layer architecture with file mappings
- Testing strategy and AI features summary
- **Use when:** Starting a new session, explaining the project to others, understanding the big picture

### ARCHITECTURE_SUMMARY.md → Answers: "Why is it built this way?"
- Design decisions (no framework, single state object)
- Data flow patterns (commit pattern, view-models)
- Service worker strategy and error handling philosophy
- **Use when:** Evaluating refactors, explaining trade-offs to stakeholders, porting to new frameworks

### CODE_CONVENTIONS.md → Answers: "How should I write code?"
- Layer discipline rules with violation examples
- State mutation patterns (the golden rule of `commit()`)
- Styling conventions and naming standards
- **Use when:** Writing new modules, reviewing PRs, debugging layer violations

### KNOWN_IMPROVEMENTS.md → Answers: "What's left to do?"
- Prioritized backlog with impact analysis
- Architectural gaps and decisions needed
- Metrics and monitoring suggestions
- **Use when:** Planning sprints, prioritizing technical debt, avoiding duplicate work

---

## 📊 File Sizes & Read Time

| File | Size | Read Time (Skim) | Read Time (Deep Dive) |
|------|------|------------------|------------------------|
| PROJECT_CONTEXT.md | 359 lines | ~2 min | ~10 min |
| ARCHITECTURE_SUMMARY.md | 275 lines | ~2 min | ~8 min |
| CODE_CONVENTIONS.md | 295 lines | ~2.5 min | ~10 min |
| KNOWN_IMPROVEMENTS.md | 343 lines | ~2.5 min | ~12 min |

**Tip:** For quick context, skim PROJECT_CONTEXT.md first, then dive deeper into specific files as needed.

---

## 🔄 Keeping This Context Fresh

### When to Update
- **After major refactors:** Add notes about architectural changes made
- **When adding new features:** Document novel patterns or decisions in ARCHITECTURE_SUMMARY.md
- **Before version releases:** Update PROJECT_CONTEXT.md with new data structures or APIs
- **Regularly:** Review KNOWN_IMPROVEMENTS.md quarterly to mark completed items

### Versioning This Context
Consider adding a header to each file:
```markdown
# Life OS: Project Context & Single Source of Truth

**Last reviewed:** 2026-12-10  
**Version:** 1.1.0 (AI Coach features added)
```

This helps you track when context might be outdated relative to the codebase.

---

## 🎯 Example Workflows

### Workflow 1: Starting a New Feature
```
1. Open PROJECT_CONTEXT.md → Understand data structures and layers
2. Open CODE_CONVENTIONS.md → Know which layer your feature belongs in
3. Open KNOWN_IMPROVEMENTS.md → Check if this addresses an existing item
4. Implement using patterns from ARCHITECTURE_SUMMARY.md (commit pattern, view-models)
5. Run `npm run check` to validate conventions
```

### Workflow 2: Debugging a Layer Violation
```
1. Search for the violating import in code
2. Open CODE_CONVENTIONS.md → Section on layer discipline
3. Read ARCHITECTURE_SUMMARY.md → Understand why boundaries matter
4. Refactor by extracting view-model function or moving logic to domain layer
5. Update PROJECT_CONTEXT.md if architecture changed significantly
```

### Workflow 3: Explaining the Project to a New Team Member
```
1. Give them PROJECT_CONTEXT.md as "the one file that matters"
2. Point to ARCHITECTURE_SUMMARY.md for technical depth questions
3. Share CODE_CONVENTIONS.md so they pass `npm run check` on first commit
4. Use KNOWN_IMPROVEMENTS.md to show what's next and why priorities are set this way
```

---

## 📚 Related Documentation (Outside This Folder)

These files complement the context folder:

- [`docs/architecture.md`](../architecture.md) - Original architecture doc (this context folder is a distilled, living version)
- [`README.md`](../README.md) - User-facing documentation and quick start guide
- [`tools/compare/README.md`](../tools/compare/README.md) - Comparison tooling for verifying refactors

---

## End of Index

**Remember:** This context folder is your "single source of truth" for project knowledge. When in doubt, check here before asking questions or making assumptions about how the codebase works.