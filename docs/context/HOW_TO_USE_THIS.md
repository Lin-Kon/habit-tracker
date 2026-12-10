# How to Use This Context Folder Effectively

**Purpose:** Practical guide showing exactly how to leverage these files in your daily workflow. No theory, just actionable steps.

---

## 🎯 The Core Idea

You now have **four files that capture everything important about Life OS**:
- What the project is and how it's structured (`PROJECT_CONTEXT.md`)
- Why decisions were made (`ARCHITECTURE_SUMMARY.md`)
- How to write code correctly (`CODE_CONVENTIONS.md`)
- What needs improvement (`KNOWN_IMPROVEMENTS.md`)

**Your goal:** Use these files so you never have to re-explain the project in a new chat session.

---

## 🚀 Scenario 1: Starting a New Chat Session

### Problem
You close this conversation and start fresh next week. Without context, you'd waste time explaining:
- "It's an offline-first habit tracker with four architectural layers..."
- "State lives in state.js and changes through commit()..."
- "We use tokens for colors and enforce layer boundaries via tools..."

### Solution
**Paste PROJECT_CONTEXT.md into your new chat prompt.** That's it.

```markdown
# Context: Life OS Habit Tracker

I'm working on Life OS, an offline-first habit tracker built with plain ES modules (no framework). Here's everything you need to know...

[Paste entire PROJECT_CONTEXT.md]

## Current Task

[Your specific goal for this session]
```

### Result
The AI now has:
- ✅ Complete project overview and philosophy
- ✅ All data structures and their relationships
- ✅ Architecture with layer boundaries explained
- ✅ Tooling and testing strategy
- ✅ AI features and sync protocol summary

**You save:** 10+ minutes of explanation time per session.

---

## 🚀 Scenario 2: Implementing a New Feature

### Problem
You want to add "weekly habit summaries" but aren't sure where the code belongs or how it should integrate with existing patterns.

### Solution
**Use all four files as your reference:**

1. **Open PROJECT_CONTEXT.md → Data Structures section**
   - See that `state.settings` already has a `plan` field for Guide steps
   - Notice reports use computed values, not stored data

2. **Open ARCHITECTURE_SUMMARY.md → View-Models section**
   - Learn that `reports-logic.js` returns plain arrays/objects
   - See the pattern: domain logic → view-models → presentation

3. **Open CODE_CONVENTIONS.md → Layer Discipline**
   - Confirm "weekly summaries" belongs in `domain` layer (pure data)
   - Find example of how to write a command function

4. **Open KNOWN_IMPROVEMENTS.md → Medium Priority section**
   - Notice "Add weekly completion metrics" is already tracked!
   - You're not inventing something new; you're implementing known work

### Result
You implement the feature correctly on first try, following established patterns instead of guessing.

---

## 🚀 Scenario 3: Debugging a Layer Violation

### Problem
`npm run check` fails with "view-day.js imports from core.js (outer layer)". You need to fix it but don't remember why this matters.

### Solution
**Use ARCHITECTURE_SUMMARY.md and CODE_CONVENTIONS.md together:**

1. **Open ARCHITECTURE_SUMMARY.md → Layer Boundaries section**
   - Read: "Domain logic must be testable in Node without browser APIs"
   - Understand: importing DOM or rules from outer layers breaks this guarantee

2. **Open CODE_CONVENTIONS.md → Section 2 (State Mutation Discipline)**
   - See the golden rule: "One way to finish a change: call commit()"
   - Notice how violations cause race conditions during save + render

3. **Apply the fix pattern from ARCHITECTURE_SUMMARY.md:**
```javascript
// Before (violation):
import { isDue } from "../core.js";  // Domain rule in presentation layer

function dayView() {
    return habits.map(h => ({
        name: h.name,
        due: isDue(h, TODAY())  // Rule logic mixed with rendering
    }));
}

// After (correct):
import { resolveIsDue } from "../today-logic.js";  // Domain layer helper

function dayView() {
    return habits.map(h => ({
        name: h.name,
        due: resolveIsDue(h)  // Pure data transformation
    }));
}
```

### Result
You fix the violation while understanding *why* it was wrong, preventing future mistakes.

---

## 🚀 Scenario 4: Prioritizing Technical Debt

### Problem
You have limited time and want to know which improvements matter most. Do you start with TypeScript? Dockerfile? Or migrate state mutations?

### Solution
**Open KNOWN_IMPROVEMENTS.md → High Priority section:**

```markdown
## High Priority (Should Address Soon)

### 1. Migrate Remaining State Mutations from View Files
Status: Incomplete
Impact: Violates "one way to change state" principle; makes framework port harder
...
```

**Key insight:** The document already tells you what's most important and why. You don't need to evaluate trade-offs yourself—the previous reviewer did that work for you.

### Result
You tackle the right things first, avoiding "shiny object syndrome" where you implement low-impact features while core architecture degrades.

---

## 🚀 Scenario 5: Onboarding a New Developer

### Problem
A junior developer joins and asks endless questions like "Where does state live?" or "Why no framework?". You want to give them self-service documentation instead of answering repeatedly.

### Solution
**Create an onboarding packet:**

```markdown
# Life OS Onboarding (5-minute read)

## 1. Project Overview (PROJECT_CONTEXT.md)
This is the single file that explains what we build and how it's structured. Read sections: "Core Philosophy" and "Four Layers".

## 2. Architecture Decisions (ARCHITECTURE_SUMMARY.md)
Why we chose no framework, single state object, and commit pattern. Read: "Data Flow Patterns" and "Service Worker Strategy".

## 3. Writing Code Correctly (CODE_CONVENTIONS.md)
All the rules for passing `npm run check`. Start with: Layer Discipline, State Mutation Discipline, Styling Conventions.

## 4. What's Next? (KNOWN_IMPROVEMENTS.md)
Our prioritized backlog. High Priority items are good first contributions if you want to help beyond your assigned tasks.

## Quick Start Commands
- npm run check    # Validates all conventions
- npm test         # Runs rule tests in Node
- npm run e2e      # Browser tests (requires Playwright)
```

### Result
New developers become productive faster because they have a clear path to understanding without relying on you for every question.

---

## 🔄 Keeping Context Fresh: A Simple Routine

### Every Sprint (1-2 weeks)
- [ ] Skim KNOWN_IMPROVEMENTS.md → Mark any completed items as "Resolved"
- [ ] Update `Last reviewed` date in PROJECT_CONTEXT.md header

### Before Major Releases
- [ ] Review ARCHITECTURE_SUMMARY.md → Add new architectural decisions made during release
- [ ] Check CODE_CONVENTIONS.md → Document any new patterns or exceptions

### Quarterly (3 months)
- [ ] Full review of all four files against current codebase
- [ ] Merge resolved items from KNOWN_IMPROVEMENTS.md into PROJECT_CONTEXT.md "Resolved" section if relevant

**Time investment:** 15 minutes per sprint, 1 hour quarterly. **Value:** Never lose institutional knowledge when you or your team change roles.

---

## 💡 Pro Tips

### Tip 1: Search Within Files
These files are large. Use your editor's search to find specific topics:
- `Ctrl+F "commit()"` → All state mutation patterns
- `Ctrl+F "layer"` → Architecture boundaries explained
- `Ctrl+F "AI"` → Local AI coach integration details

### Tip 2: Link Files in Your Codebase
Add a small reference at the top of key files:
```javascript
/* 
 * timer-logic.js - State machine for habit timers (running, break, ready modes).
 * See docs/context/ARCHITECTURE_SUMMARY.md for data flow patterns.
 */
```

### Tip 3: Use Git to Track Context Changes
Add the context folder to your repo:
```bash
git add docs/context/
# Now every update is versioned alongside the codebase
```

### Tip 4: Create a "Context Prompt" Template
Save this in your notes for quick copy-paste into new chats:
```markdown
# Life OS Project Context

[Paste PROJECT_CONTEXT.md here]

## Current Session Goal
[Your specific task]

## Relevant Sections to Focus On
- [ ] Data structures (PROJECT_CONTEXT.md)
- [ ] Layer boundaries (ARCHITECTURE_SUMMARY.md)
- [ ] State mutation patterns (CODE_CONVENTIONS.md)
```

---

## 📊 Expected Time Savings

| Activity | Without Context Files | With Context Files | Saved Time |
|----------|----------------------|--------------------|------------|
| New chat session setup | 10 min explanation | 2 min paste + goal | -8 min/session |
| Implementing feature (first try) | 45 min (guess patterns) | 30 min (follow documented patterns) | -15 min/feature |
| Debugging layer violation | 60 min (reverse-engineer) | 20 min (read ARCHITECTURE_SUMMARY.md) | -40 min/incident |
| Onboarding new dev | 2 hours of Q&A | 30 min packet handoff + self-service docs | -1.5 hours/onboard |

**Annual estimate for a team of 3:** ~60-80 hours saved per year, plus reduced frustration and knowledge loss when people leave.

---

## End of How-To Guide

**Bottom line:** These four files are your single source of truth. Use them like reference manuals—open the relevant one whenever you need clarity on a specific aspect of the project. Over time, you'll find yourself consulting them less because they've become second nature.