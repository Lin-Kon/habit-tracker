---
id: companion-content-guidelines
title: Companion Content & Media Guidelines
purpose: Define exact schemas, voice rules, and asset specs for generating friend dialogue, offline Coach replies, and pet SVG/GIF animations in another chat.
type: standard
status: active
owner: product
audience: [user, developer, agent, maintainer]
authoritative_for: []
source_of_truth: false
---

# Companion Content & Media Guidelines

Use this guide in a separate content/design chat to generate friend dialogue packs, offline Coach fallback lines, and pet visual assets (SVG/GIF/WebP) that plug straight into Life OS.

## 1. Core Invariants (Non-Negotiable)

- **Non-punitive:** Never guilt, shame, threaten loss, or scold absence. Returning after a break is always valid.
- **No silent mutations:** Dialogue and suggestions are drafts only; they never claim to have edited habits, tasks, or plans.
- **Local-first & offline-ready:** Every companion must feel warm and complete with zero network or AI server.
- **Short & human:** 1–2 sentences max for friend replies and pet lines (easy to scan on mobile).
- **Accessible:** Provide `alt`/aria descriptions for every animated asset and respect `prefers-reduced-motion`.

## 2. Friend Dialogue Pack Schema (`js/domain/friends.js`)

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
// Paste directly into INTENT_REPLIES[style][intent] in js/domain/friends.js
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

### Style greetings & recommendations

- `STYLE_GREETINGS[style]`: 4–6 short welcome-back lines (no mention of missed streaks).
- `friends/recommend`: 4–6 optional draft ideas per style (1 sentence each, actionable without pressure).

## 3. Offline Coach Fallback Replies (`js/domain/coach-offline.js`)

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

## 4. Pet Media & Animation Spec (SVG / GIF / WebP)

Pet chat renders a visual stage inside `.cchat-pet-stage` inside `js/ui/coach-chat.js`.

### Supported species

- `cat` (`Tom`)
- `dog` (`Biscuit`)
- `snake` (`Noodle`)
- `bird` (`Peep`)

### Mood & action states

Provide one asset (or SVG variant) per `(species, state)`:

| State | Trigger | Suggested visual |
|---|---|---|
| `resting` | Default / idle | Calm curled-up / relaxed posture, gentle breathing |
| `sleeping` | Rest action | Eyes closed, slow `Zzz` or cozy blanket |
| `content` | Feed action | Happy blinking, tiny bowl/treat, soft glow |
| `playful` | Play action | Bouncing, wagging, toy/feather motion |
| `petting` | Pet action / tap | Eyes squinting happily, subtle heart or purr wave |

### Technical spec

- **Recommended folder:** `assets/pets/<species>/<state>.svg` (preferred) or `.webp` / `.gif`.
- **Dimensions:** Square `160×160` viewBox (cleanly scales down to `96×96` on mobile).
- **Palette:** Avoid hard-coded dark/light clashes—use transparent backgrounds and friendly mid-tone strokes or CSS `currentColor` where possible.
- **Reduced motion:** If animated (SVG `<animate>` or GIF), provide a calm static first frame or CSS class hook so `@media (prefers-reduced-motion: reduce)` pauses motion cleanly.
- **File size:** Keep each SVG under `25 KB` and each GIF/WebP under `150 KB` for offline Service Worker caching.

### Companion text lines (`js/domain/garden.js` -> `PET_PROFILES`)

For each species and action (`feed`, `play`, `rest`, `pet`), provide 4–6 playful 1-sentence lines that capture the pet's personality without ever complaining about neglect.
