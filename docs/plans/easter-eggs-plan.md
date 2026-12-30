---
id: easter-eggs-plan
title: Hidden Easter Eggs & Playful Discovery Plan
purpose: Define a lightweight, reusable registry and guardrails for hidden easter eggs in Life OS so playful moments stay centralized, dry, non-intrusive, and separate from core productivity scoring.
type: working
status: draft
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: []
source_of_truth: false
created: 2026-12-30
completion_condition: Promote into docs/features.md and docs/history/decisions.md once a shared registry replaces per-feature localStorage keys.
---

# Hidden easter eggs & playful discovery plan

> **Trigger:** Revisit when adding a second hidden easter egg beyond the toast combo counter (`js/ui/kit/toast.js`).

Small, surprising moments make a personal companion feel alive and human. Easter eggs should reward curiosity and give a quiet grin—without turning into a checklist, a grind, or a distraction from real life.

## Core guardrails

- **Hidden until found:** Do not show locked placeholders, progress bars, or completion percentages (`3/12 eggs found`). Mystery is what makes an easter egg fun.
- **Zero productivity pressure:** Never gate habits, core stats, or companion access behind easter eggs. Never penalize missing one.
- **One DRY registry:** Replace ad-hoc `localStorage` keys with one small pure domain catalog (`js/domain/easter-eggs.js`) and one storage key (`lifeos_easter_eggs`) recording `{ unlocked: { [id]: { at, best? } }, stats: {} }`.
- **Safe & calm:** Always respect `prefers-reduced-motion`, never recurse notifications (`skipCombo: true`), and never hijack urgent task/habit logging.

## Shipped baseline

- **Toast combo (`toast-combo-5`, `toast-combo-10`):** Built into `js/ui/kit/toast.js` using `lifeos_toast_combo_egg`. Repeating the same notification merges into `×2`, `×3`, shows a quiet **Best N×** scoreboard pill from `×3`, unlocks one-time congratulations at **5×** and **10×**, and highlights **New best** in amber once the prior record is `>= 5×`.

## Recommended architecture upgrade (next step)

1. **`js/domain/easter-eggs.js`** (pure, browser-free): define `EASTER_EGGS` metadata (`id`, `title`, `line`, `tone`) and pure helpers (`evaluateComboEgg(state, nextCount)`).
2. **`js/infrastructure/easter-egg-store.js`** (tiny adapter): single `try/catch`-guarded `localStorage` store (`loadEasterEggs()`, `saveEasterEggs()`), with optional migration of `lifeos_toast_combo_egg`.
3. **Optional quiet discovery shelf:** Only *after* at least one easter egg is found, show a tiny hidden footer link or line inside **Profile** or **Explore Home** listing **only the eggs you've actually discovered** (never spoiling undiscovered ones).

## Candidate future eggs (keep small & tasteful)

- **Quiet patience:** Returning from **Step Away / Quiet Mode** after resting without switching prompts repeatedly.
- **Zero-task visit:** Opening **Explore Home** on a day with no completions just to sit in the garden or greet your pet.
- **First applied insight:** Logging your first real-world outcome on a saved book/theory via **Mark applied** (celebrating *practice over hoarding*).
- **Late-night owl / early bird:** A subtle, one-line contextual remark from the companion when logging calmly at an unusual hour.
