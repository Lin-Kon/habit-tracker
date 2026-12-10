# Life OS: habit tracker

An offline-first habit tracker: habits, goals, timers, a mentor and reflections. It runs entirely in the browser. There is no backend, no account and no paid service. Your data stays on your device, and it syncs between your own devices when they are on the same Wi-Fi.

## Run it

Open the published page, or serve the folder with any static server. Modules need http, so opening `index.html` straight from disk will not work.

```bash
python3 -m http.server 8000    # then open http://localhost:8000
```

## Tests

```bash
npm install                # once: installs Playwright for the browser tests
npm test                   # rule tests (Node 18 or newer)
npx playwright install chromium   # once: the browser for the next command
npm run e2e                # browser tests: every screen, the timer, offline mode
npm run check              # offline list, import cycles, layers, style rules and rule tests (no browser)

habit-tracker>npx playwright test tests/e2e/smoke.spec.js --headed
habit-tracker>npx playwright test tests/e2e/smoke.spec.js:120 --project=phone-chromium --trace on
habit-tracker>node --test tests/timer-logic.test.js
```

The browser tests start the app themselves (`tools/serve.mjs`) and fail on any uncaught error.

## Publish on GitHub Pages (free)

1. Push this folder to a GitHub repository, branch `main`.
2. In the repository, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Each push runs the tests and then publishes the site. The page appears at `https://<user>.github.io/<repo>/`.

## Layout

```
index.html              the page (one module script)
js/main.js              entry point: imports every module in load order
js/state.js             all shared state: `state` (app data) and `ui` (screen state)
js/core.js              rules, dates, statistics; no DOM
js/*-logic.js           what each screen shows, as plain data (today, log, home, habits, reports, calendar, goals, timers); no DOM
js/commit.js            finish a change: save, then tell the listeners (the screen is one)
js/habit-commands.js    every change a person can make to a habit, as functions with plain results; no DOM
js/settings-commands.js the same for Settings: preferences, periods, categories, off days; no DOM
js/log-commands.js      the same for the Log: values, small steps, skips, grace days, what the Log shows; no DOM
js/guide-commands.js    the same for the Guide: the finished questionnaire, the starter plan, remove my profile; no DOM
js/ui.js                render() and the screen table
js/ui-kit.js            shared rings, handler registry, chip rows
js/view-*.js            one file per screen
js/timers.js            the timers on screen: bars, the tick, notifications (the rules are in timer-logic.js)
js/store.js             IndexedDB storage with a fallback
js/sync-*.js, lan-sync.js, qr.js, vault.js   device sync and encryption
styles/                 six stylesheets, one concern each (see Styles below)
sw.js                   offline cache (generated, see below)
tests/                  rule tests (node --test)
tools/                  build-sw.mjs and check-sw.mjs keep the offline list correct; check-cycles.mjs, check-layers.mjs and check-css.mjs enforce conventions;
                        compare/ proves a refactor changed nothing the user sees (see tools/compare/README.md)
```

## Architecture

See [docs/architecture.md](docs/architecture.md): the four layers and how the rules reach the screen without importing it, the one way to change state, the checks, and what a Vue or Svelte front end would use.

## Styles

Plain CSS, no build step. Six files, each wrapped in its own layer, so the order is set by the file, not by how the page links them:

| File | Layer | Holds |
|---|---|---|
| `tokens.css` | tokens | every colour, radius and shadow; light and dark palettes |
| `base.css` | base | element defaults: type, forms, `details`, focus |
| `layout.css` | layout | page frame, bottom bar, segmented controls, run bar, toast, sheet |
| `components.css` | components | reusable parts: buttons, chips, habit cards, rings, meters, mentor card |
| `screens.css` | screens | rules for one screen: Today, Home, Calendar, Reports, Badges, Guide |
| `accessibility.css` | accessibility | settings the user chooses (text size, contrast, motion, patterns, dyslexia font) and print |

Rules for changing styles:

- **Use tokens, never literal colours.** Add a new colour to `tokens.css` (light and dark) first. Colours have one meaning each: emerald is done, indigo is goals, amber is the mentor and warnings.
- **Put a rule in the file for its concern.** A rule for one screen goes in `screens.css`, a reusable part in `components.css`.
- **No `!important`** except for the hidden attribute (`base.css`) and the overrides in `accessibility.css`.
- `npm run check` fails if any of these rules is broken.

## Conventions

- **State lives in `state.js`.** Modules read and change `state.habits`, `state.settings` and `ui.view`. No module reassigns another module's variable.
- **Extend, do not patch.** A feature adds its code where it is used, or registers a hook (`onNormalize`, `onAction`, `onInput`). Nothing replaces a function at run time.
- **Screens are functions that return HTML.** `ui.js` holds the table that maps each view to its function.
- **Adding a file** under `js/` or `styles/`: run `npm run sw`, so the offline list includes it. `npm run check` fails if it is out of date.
- **No import cycles.** A module may import another only if the other does not import it back, directly or through others. `npm run check` enforces this. If you need one, the shared piece belongs in a module both can import (see `ui-kit.js` for `render` and `onOverlayClose`).

## Notes

- Notifications and timers only run while the page is open. A browser cannot run a true background timer without a server.

## Local AI Coach & Habit Builder

Optional, 100% local LLM integration via `llama-server` on `http://127.0.0.1:8080` (no cloud calls; everything stays on your device).

- **Start the local server**: Run the VS Code task **Start Local AI (Qwen 2.5 Coder 1.5B)** in `.vscode/tasks.json`, or start `llama-server` on port `8080`.
- **AI Coach Chat (`js/coach-chat.js`, `js/coach.js`)**: Streaming `<dialog>` chat grounded in `coachContextSnapshot()`—includes today's due/remaining habits, rough/rest day status, per-habit goals, 7-day & 30-day completion rates, and current/best streaks.
- **AI Habit & Sub-habit Builder (`js/view-habits.js`, `js/local-ai.js`)**:
  - **✨ Parse (AI)**: Parses natural-language descriptions (e.g. `"Read 20 pages every weekday morning"`) into full habit fields (`name`, `cat`, `type`, `target`, `unit`, `fr`, `by`, `timer`, `bg`, `slots`, `tiny`).
  - **✨ Break into sub-habits (AI)**: Generates 3 actionable steps via `generateSubtasks()` and lets you one-click add them as sub-habits under a group.
- **Adding or Switching Models**:
  - Place `.gguf` models in `./models` or `~/AI-Models` (for 8 GB RAM CPUs, `qwen2.5-3b-instruct-q4_k_m.gguf` or `Llama-3.2-3B-Instruct-Q4_K_M.gguf` are recommended).
  - Run **Switch / Start Local AI Model** in VS Code (`tools/switch-ai.ps1`) to pick and start a model on port `8080`.
  - To customize the server binary, models directory, host, or port, copy `.env.example` to `.env`, or configure a custom endpoint & API key under **Settings → Local AI**.
- **Notes for Future Upgrades**:
  - Client settings are stored in `localStorage` under `ai_base_url`, `ai_api_key`, `ai_model`, and `ai_show_model`.
  - Any OpenAI-compatible server exposing `/v1/models` and `/v1/chat/completions` (SSE streaming) works out of the box.
  - Model capability/tier labels in the chat selector are derived from model IDs in `describeModel()` (`js/local-ai.js`).


