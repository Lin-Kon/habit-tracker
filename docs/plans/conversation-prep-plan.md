---
id: conversation-prep-plan
title: Conversation Prep & Personal Thinking Toolkit Plan
purpose: Hold the draft design for structured topic prep inside Life OS—combining arguments, counter-arguments, keywords, mind mapping, beliefs, questions, allegories, advice, theories, and quotes with existing Brain systems.
type: working
status: draft
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: []
source_of_truth: false
created: 2026-12-30
completion_condition: Promote approved patterns into docs/features.md and docs/history/timeline.md, then remove this file once implemented or superseded.
---

# Conversation prep & personal thinking toolkit plan

> **Trigger:** Revisit when ready to extend Knowledge Bank, Knowledge Graph, or Discover with structured topic cards, argument mapping, or belief/idea lenses.

Life OS helps users become sharper, clearer, and more independent thinkers. This draft explores a local-first **Topic & Conversation Prep** space inside the app's existing **Brain** (`Knowledge Bank`, `Knowledge Graph`, and `Memory Palace`)—not to win arguments through bluffing, but to understand ideas deeply and speak clearly.

## Psychological & philosophical basis

- **Steelmanning over strawmanning:** Understanding the strongest version of a counter-argument sharpens judgment and builds intellectual honesty.
- **Epistemic humility & updatable beliefs:** Treating beliefs as hypotheses (*"what I currently hold and what would change my mind"*) separates identity from opinion so revising a view feels like clarity rather than defeat.
- **Questions over performative certainty:** Knowing the right open question is often more insightful than claiming mastery.
- **Analogies & compression:** Allegories, mental models, and theories compress complex systems into shareable images that aid both recall and conversation.
- **Complements Step Away:** Together with [Step Away](step-away-plan.md), the two concepts balance external clarity (thinking well with others) with internal clarity (quiet presence alone).

## Core invariants

- **Offline-first & AI-optional:** Starter packs, manual topic briefs, and mind maps work fully locally with zero AI required. Optional AI acts as a devil's-advocate sparring partner via the Coach.
- **No new bottom-bar tab:** Reuse `Discover`, `Palace` / `Knowledge Bank`, and `Coach` (Decision #12).
- **Verifiable attribution:** Quotes and theories carry explicit sources/authors where known; avoid fabricated citations or unverified attributions.
- **Active recall over passive hoarding:** Tie keywords, theories, and quotes into existing spaced-repetition / Memory Palace recall so ideas stay usable in real conversations.

## Topic card anatomy

Each topic or concept can combine whichever blocks are useful—none are mandatory:

| Block | Role in thinking & conversation |
|---|---|
| **Framing & core claim** | Plain-language summary of what the topic is actually about |
| **Keywords & key terms** | 5–8 essential terms needed to follow or discuss the subject accurately |
| **Arguments & counter-arguments** | Main claims paired with steelmanned objections, trade-offs, and common weak spots |
| **Mind map links** | Visual node relationships (`Claim → Support → Counter → Rebuttal / Evidence`) reusing `knowledge-graph-card.js` |
| **Beliefs** | Personal current stance, confidence level, reason held, and *"what would change my mind"* |
| **Questions** | Sharp, honest questions to ask others or investigate further |
| **Allegories & analogies** | Metaphors, parables, or everyday comparisons that make an abstract idea click immediately |
| **Advice** | Actionable rules of thumb or situational guidance tied to the topic |
| **Theories & mental models** | Named frameworks explaining *why* a pattern occurs |
| **Quotes** | Short verbatim lines with author/source attribution (editable, verifiable) |

## Reusing existing Life OS seams

1. **Knowledge Bank (`js/ui/views/knowledge-cards.js`):** Add optional structured note subtypes or tags (`belief`, `question`, `allegory`, `advice`, `theory`, `quote`, `argument`) rather than creating a separate silo database.
2. **Knowledge Graph (`js/ui/views/knowledge-graph-card.js`):** Visualize linked claims, supports, counters, theories, and allegories using the existing graph view.
3. **Memory Palace (`js/ui/views/view-memory-palace.js`):** Let selected keywords, theories, quotes, or allegories become active-recall cues.
4. **Discover (`js/ui/views/view-discover.js`):** Curate starter topic packs (offline sample data) and bridge `technique`/`wiki` items straight into a topic brief.
5. **Coach (optional AI):** Offer a **Test my view** / devil's-advocate mode that surfaces missing counter-arguments, weak assumptions, or sharp follow-up questions.

## From reading to application (Brain → Limbs)

Psychology and self-help books—such as *The 48 Laws of Power*, *Influence*, *Never Split the Difference*, *How to Win Friends and Influence People*, and *Thinking, Fast and Slow*—are most useful as **practical lenses for lived reality, not theory to overload your brain**. Don't just read and stockpile highlights; apply one principle at a time, observe real human behavior, and keep only what genuinely holds up. Each applied pack entry pairs the core idea with a small real-world experiment and links straight into Life OS's existing application loop:

1. **Read & extract one usable idea** — save the practical principle as a `theory`, `argument`, `advice`, or `belief` (with author/book attribution in `source`), skipping trivia overload.
2. **Test once in real life** — run one low-stakes experiment in a real conversation, social moment, or boundary check (or promote it via **To task**).
3. **Log what actually happened** — use **Mark applied** / **Log application** in Knowledge Bank to record the outcome (feeding `list:stage:proven` and Garden nutrients—never rewarding passive reading alone).
4. **Understand & update your view** — notice how people actually responded, revise confidence, or add a counter-example if real life contradicted the book.

## Real-world strategy, hardball lens & choosing battles

Life OS should never hand people naive platitudes when they face unfairness, bad-faith arguments, office politics, or discrimination (for themselves or their family). At the same time, toughness is not mindless cruelty—it is **clear-eyed strategy and composure**.

- **Opt-in `Challenging` / Hardball lens:** Keep default guidance honest and grounded (`Supportive` / `Balanced`), and place blunt, unsentimental sparring behind an explicit opt-in lens so users choose when to be challenged hard.
- **Tit-for-tat firmness:** Default to fairness and honesty with people who act in good faith; recognize defection early (manipulation, shifting goalposts, status games, discrimination) and respond firmly—facts, boundaries, leverage, allies, or clean exit—without becoming bitter toward everyone.
- **Paired real-world analysis:** On tough topics or conflicts, pair *(1) How a bad-faith or ruthless actor plays this* (incentives, traps, hooks) with *(2) How a clear-headed person holds ground or wins without self-damage*.
- **Win without unnecessary war:** Drawing on classical Chinese strategy and philosophy (such as Sun Tzu's idea of prevailing without fighting and Daoist restraint) alongside Stoicism and modern psychology, teach users to **protect dignity, strategize calmly, and pick which battles deserve energy**—never defaulting to *"just forget it / forgive it"* when real action is warranted, and never fighting pointless ego wars that drain you.
- **Think → Debate → Write loop:** Test your own hidden assumptions, steelman both the fairest and most cynical counter-argument, and write concisely so every sentence carries weight.
- **Non-negotiable guardrails:** Attack weak premises and bad-faith tactics, never the user's worth; teach recognition and self-defense rather than harm to innocent people; always keep an exit ramp back to calm reflection (`Step Away`).

## Persons & thinkers in **Discover** (planned)

Extend **Discover** (`js/domain/discover-catalog.js`, alongside `book`, `movie`, `show`, `song`, `hobby`, `technique`, and `wiki`) with a **`person`** catalog type for philosophers, strategists, psychologists, and thinkers (for example: Sun Tzu, Laozi, Epictetus, Marcus Aurelius, Socrates, Daniel Kahneman, Robert Cialdini, Chris Voss).

That connects three layers cleanly:
- **Discover (`person`):** who the thinker is, their era/tradition, core lens, and linked books/works.
- **Knowledge Bank (`Brain`):** their `theories`, `arguments`, `allegories`, `advice`, `questions`, and verifiable `quotes`.
- **Plan (`Limbs`):** concrete experiments logged via **Mark applied** so wisdom becomes lived judgment.

## Minimal architecture sketch

- **Domain (`js/domain/`):** Pure `KNOWLEDGE_KINDS` (`idea`, `link`, `thought`, `topic`, `belief`, `question`, `allegory`, `advice`, `theory`, `quote`, `argument`) already shipped in `knowledge-bank.js` with `conversation-prep-sample.js` starter packs and `sync-slice-validate.js` reuse.
- **Planned next (`discover-catalog.js`):** Add `type: "person"` with optional links back to books and Knowledge Bank items (`relatedIds` / `source`).
- **UI (`js/ui/`):** Calm progressive-disclosure sections inside existing Knowledge Bank / Palace screens—keep default entry lightweight so users can jot a single quote or question in seconds without filling out a full template.

## Open questions before next phase

1. For **mind mapping**, should the first upgrade stay clickable inside `knowledge-graph-card.js`, or support direct node/edge creation?
2. Should **Beliefs** carry a lightweight *"what would change my mind"* field and revision log so users can see how their thinking evolved over time?
3. When adding **`type: "person"`** to **Discover**, which initial traditions/categories (e.g., *Chinese Strategy & Daoism*, *Stoicism*, *Modern Psychology*, *Negotiation*) should ship in the offline starter set?
