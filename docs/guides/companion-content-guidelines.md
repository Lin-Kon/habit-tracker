---
id: companion-content-guidelines
title: Companion Content & Media Guidelines
purpose: Define exact schemas, voice rules, and asset specs for generating friend dialogue, pet dialogue packs, offline Coach replies, and pet SVG/GIF animations in another chat.
type: standard
status: active
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: []
source_of_truth: false
---

# Companion Content & Media Guidelines

Use this guide in a separate content/design chat to generate friend dialogue packs, pet species packs, offline Coach fallback lines, and pet visual assets (SVG/GIF/WebP) that plug straight into Life OS.

## 1. Core Invariants (Non-Negotiable)

- **Non-punitive:** Never guilt, shame, threaten loss, or scold absence. Returning after a break is always valid.
- **No silent mutations:** Dialogue and suggestions are drafts only; they never claim to have edited habits, tasks, or plans.
- **Local-first & offline-ready:** Every companion must feel warm and complete with zero network or AI server.
- **Short & human:** 1–2 sentences max for friend replies and pet lines (easy to scan on mobile).
- **Accessible:** Provide `alt`/aria descriptions for every animated asset and respect `prefers-reduced-motion`.
- **Pure JS modules:** All dialogue packs live as pure, browser-free ES modules under `js/domain/dialogue/` (no `fetch()`, no DOM globals, no `.json` files) so Node tests, offline Service Worker caching, and layer checks work identically.

## 2. Module Map (Logic vs. Dialogue Packs)

Keep domain rules separate from authored copy:

| File | Role | What Belongs Inside |
|---|---|---|
| `js/domain/dialogue/friend-dialogue.js` | Static friend copy | `FRIEND_STYLE_TIPS`, `STYLE_GREETINGS`, `INTENT_REPLIES`, `FRIEND_RECOMMENDATIONS` |
| `js/domain/friends.js` | Friend rules & selection | `detectFriendIntent()`, `replyAsFriend()`, `greetAsFriend()`, `recommendAsFriend()` |
| `js/domain/dialogue/pet-<species>.js` | Static pet copy (per species) | `<SPECIES>_PROFILE` (`name`, `emoji`, `intro`, `care`) and `<SPECIES>_PROACTIVE_LINES` |
| `js/domain/dialogue/pet-dialogue.js` | Pet barrel & user lines | Aggregates `PET_PROFILES`, `PROACTIVE_PET_LINES`, and `USER_CARE_LINES` |
| `js/domain/pets.js` | Pet state & bond machine | `petBondLabel()`, `describePetCare()`, `getPetState()`, `selectPet()`, `careForPet()`, `proactivePetMessage()` |

## 3. Friend Dialogue Pack Schema (`js/domain/dialogue/friend-dialogue.js`)

Existing friend archetypes:

| ID | Name | Style | Voice |
|---|---|---|---|
| `mira` | Mira | `curious` | Warm, observant, asks one gentle open question |
| `orin` | Orin | `playful` | Light humor, tiny experiments, zero scoreboard pressure |
| `sana` | Sana | `quiet` | Calm, brief, reassuring presence, no rush to fix |

### Required intents

Generate 4–6 varied lines per `(style, intent)` pair:

- `rest` — tired, sleepy, overwhelmed, quiet evening, rough day
- `learn` — books, ideas, Knowledge Bank, Memory Palace, studying
- `effort` — habits, tasks, goals, focus, starting small
- `garden` — tree, roots, seasons, pets
- `warm` — proud, happy, grateful, small win
- `default` — general fallback when no keyword matches

### Output format

```js
// Paste directly into INTENT_REPLIES[style][intent] in js/domain/dialogue/friend-dialogue.js
{
  curious: {
    rest: ["...", "..."],
    learn: ["...", "..."],
    effort: ["...", "..."],
    garden: ["...", "..."],
    warm: ["...", "..."],
    default: ["...", "..."]
  }
}
```

### Style tips, greetings & recommendations (`js/domain/dialogue/friend-dialogue.js`)

- `FRIEND_STYLE_TIPS[style]`: 1 short subtitle describing the companion's conversational style (displayed in Explore Home and empty chat state).
- `STYLE_GREETINGS[style]`: 4–6 short welcome-back lines (no mention of missed streaks).
- `FRIEND_RECOMMENDATIONS[style]`: 4–6 optional draft ideas per style (1 sentence each, actionable without pressure, consumed by `recommendAsFriend()` in `js/domain/friends.js`).

## 4. Pet Dialogue Pack Schema (`js/domain/dialogue/pet-<species>.js`)

Each species has its own module (`pet-cat.js`, `pet-dog.js`, `pet-snake.js`, `pet-bird.js`) re-exported by `js/domain/dialogue/pet-dialogue.js`.

### Required exports per species file

```js
// Example: js/domain/dialogue/pet-cat.js
export const CAT_PROFILE = {
  name: "Tom",
  emoji: "😾",
  intro: "Tom is plotting against the curtains.", // Shown at top of pet chat history
  care: {
    feed: ["...", "..."], // 4–6 playful 1-sentence reactions (mood: "content")
    play: ["...", "..."], // 4–6 playful 1-sentence reactions (mood: "playful")
    rest: ["...", "..."], // 4–6 cozy 1-sentence reactions (mood: "sleeping")
    pet:  ["...", "..."], // 4–6 affectionate 1-sentence reactions (mood: "petting")
  },
};

export const CAT_PROACTIVE_LINES = [
  // 3–5 pet-initiated check-ins (no user bubble above; suppressed during Focus Mode)
  { mood: "resting", line: "Tom spotted you from the windowsill and flicked his tail in greeting." },
  { mood: "playful", line: "Tom just batted a stray paperclip under your desk—available for a quick break?" },
  { mood: "content", line: "Tom is loafing nearby, keeping watch over your workspace." },
];
```

### Shared user care prompts (`USER_CARE_LINES` in `pet-dialogue.js`)

- Used when the user taps an action chip (`pet`, `feed`, `play`, `rest`) without typing custom text.
- Keep 3–5 lighthearted action descriptions per key (`pet`, `feed`, `play`, `rest`), ending with a matching emoji (`🤍`, `🍪`, `🎾`, `💤`).

## 5. Offline Coach Fallback Replies (`js/domain/coach-offline.js`)

Offline Coach combines live local state (`habits`, `tasks`, `knowledgeBank`, `garden`, `techniques`) with a tone wrapper:

| Tone | Guideline |
|---|---|
| `compassionate` | Warm, forgiving, validates effort and rest |
| `neutral` | Clear, concise, factual, zero fluff |
| `strict` | Direct, firm, pushes one concrete step (never abusive) |
| `dark_humor` | Dry, playful wit while staying kind and useful |

When generating new offline templates:
- Keep output under 80 words.
- Use bullet lists (`- `) for readability in the mobile chat dialog.
- Reference placeholders like `{habitCount}`, `{taskCount}`, `{gardenLabel}`, `{seasonLabel}`.

## 6. Pet Media & Animation Spec (SVG / GIF / WebP)

Pet chat renders a visual stage inside `.cchat-pet-stage` and per-reply art slots (`.cchat-pet-reply-art`) inside `js/ui/coach-chat.js`.

### Supported species

- `cat` (`Tom`)
- `dog` (`Biscuit`)
- `snake` (`Noodle`)
- `bird` (`Peep`)

### Mood & action states

Provide one asset (or SVG variant) per `(species, state)`:

| State | Trigger | Suggested visual |
|---|---|---|
| `resting` | Default / idle / intro | Calm curled-up / relaxed posture, gentle breathing |
| `sleeping` | Rest action | Eyes closed, slow `Zzz` or cozy blanket |
| `content` | Feed action | Happy blinking, tiny bowl/treat, soft glow |
| `playful` | Play action | Bouncing, wagging, toy/feather motion |
| `petting` | Pet action / tap | Eyes squinting happily, subtle heart or purr wave |

### Technical spec

- **Recommended folder:** `assets/pets/<species>/<state>.svg` (preferred) or `.webp` / `.gif`.
- **Dimensions:** Square `160×160` viewBox (scales cleanly to `56×56` in `.cchat-pet-stage` and `76×76` in `.cchat-pet-reply-art`).
- **Fallback behavior:** `<img>` falls back gracefully to the species emoji (`onerror`) if an SVG file is not yet added.
- **Palette:** Avoid hard-coded dark/light clashes—use transparent backgrounds and friendly mid-tone strokes or CSS `currentColor` where possible.
- **Reduced motion:** If animated (SVG `<animate>` or GIF), provide a calm static first frame or CSS class hook so `@media (prefers-reduced-motion: reduce)` pauses motion cleanly.
- **File size:** Keep each SVG under `25 KB` and each GIF/WebP under `150 KB` for offline Service Worker caching.

## 7. Authoring & Verification Checklist

After adding or editing any dialogue or media file:
1. Run `node tools/build-sw.mjs` so `sw.js` caches new files under `js/domain/dialogue/` or `assets/pets/`.
2. Run `node tools/check-layers.mjs && node tools/check-imports.mjs && node tools/check-cycles.mjs && node tools/check-docs.mjs` to verify layer boundaries, named exports, and doc links.
3. Tell user to run `node --test` to confirm all dialogue pools and companion behaviors pass unit tests.
4. don't run any browser tests
