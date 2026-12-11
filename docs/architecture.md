# Architecture

Life OS is a static web app: plain ES modules, no build step, no server, works offline. The architecture is chosen for that.

## Decision

**A single state, explicit changes, one commit step, screens as functions of state.** Adopted now, in plain JavaScript.

Why this and not a framework:

- **No build step.** The app is served as files from GitHub Pages. A framework would add a bundler to every change and a dependency to every release.
- **Offline first.** Every file the app needs is in the service worker's cache list. Fewer, simpler files make that list easy to keep correct.
- **Testable rules.** The habit rules are pure functions, tested without a browser.
- **Scales by layers, not by size.** New features add a module in the right layer. The import graph stays acyclic (checked).

A component library (Preact with htm, vendored into the repo) remains an option once screens are split into components. It would give keyed updates and safer templates. It is deferred until the action layer below is in place, because it changes every screen.

**Update.** The goal now is a core that any front end can use, Vue or Svelte included. The template front end below is the first adapter over that core, not the only one possible. See "Using another front end".

## Layers

Four layers, inner to outer. A module may import from its own layer and from the layers inside it, never from one outside it. `tools/check-layers.mjs` holds the list of which file is in which layer. `npm run check` fails on a new violation, on a file that is in no layer, and on a domain or application module that uses the browser or does not load in plain Node.

| Layer | Contains | Rule |
|---|---|---|
| domain | `dates`, `holidays`, `state`, `core`, `today-logic`, `log-logic`, `home-logic`, `habits-logic`, `reports-logic`, `calendar-logic`, `goals-logic`, `habit-form-logic`, `timer-logic`, `badges`, `coach`, `templates`, `sample` | the rules and the data. No screen, no storage, no browser. Every module loads in plain Node and is tested there. The `*-logic` modules turn the data into what a screen shows, as plain data (view-models), never as HTML |
| infrastructure | `local-ai` | optional local `llama-server` client (`http://127.0.0.1:8080`) for health checks, streaming chat, subtask generation, and natural-language habit parsing |
| presentation | `coach-chat`, `view-*` | screen rendering and `<dialog>` UI; `coach-chat` connects `coach.coachContextSnapshot()` with `local-ai.streamCoachChat()` |
| application | `commit`, `habit-commands`, `settings-commands`, `log-commands`, `guide-commands` | what happens when something is done. `commit` saves and tells whoever is listening. `habit-commands`, `settings-commands`, `log-commands` and `guide-commands` are every change a person can make to a habit, or in Settings, or on the Log as functions that return a plain result |
| infrastructure | `store`, `sync-core`, `vault`, `qr` | adapters to the outside world: storage, encryption, device sync, QR codes. May use the domain, never a screen |
| ui | `template`, `ui-kit`, `ui`, `nav`, `toast`, `app`, `main`, `actions`, `goals`, `mentor`, `insights`, `timers`, `lan-sync`, `sync-ui`, every `view-*` | the template front end: draws screens, handles clicks, shows toasts. A Vue or Svelte front end replaces this layer |

The inner layers reach the outside without importing it, through small ports that the outer layer fills in:

- **Saving.** `setPersistence(fn)` in `core.js`. `app.js` plugs `persistState` from `store.js` in. Until then saving writes nothing, which is what a test wants.
- **After a change.** `onCommit(fn)` in `commit.js`. `ui.js` subscribes `render`.
- **During a save, and after the data is cleaned.** `onSave(fn)` and `onNormalize(fn)` in `core.js`.
- **A badge was earned.** `onBadgesUnlocked(fn)` in `badges.js`. `ui.js` shows the toast.
- **The lock closed**, by the button or the idle timer. `onLocked(fn)` in `vault.js`. `view-lock.js` redraws and shows the toast.
- **Something to tell the user.** A rule returns it instead of showing it: `logMessage` in `coach.js` returns the coach's line, `endFocus` in `timer-logic.js` returns the length of the break, and the screen decides how to show it.

## The one way to change state

1. An event handler changes `state` (directly, for now).
2. It calls `commit()`. `commit()` saves the data, then tells every listener. The template front end is one listener: it redraws the current screen.
3. Nothing else saves or redraws. `tools/check-js.mjs` fails the build if `save()` is followed by `render()` anywhere else.

Modules register what they need instead of replacing each other's functions: `onNormalize`, `onSave`, `onCommit`, `onAction` and `onInput` (event handlers), `onOverlayClose` (sync sheet cleanup), `setRenderer` (the screen drawer).

## Checks

`npm run check` enforces the layers and conventions:

- `check-cycles.mjs`: no module imports another that imports it back.
- `check-layers.mjs`: the layer rule above. A list of known violations in the file may only shrink; it is empty now.
- `check-js.mjs`: one way to finish a change (`commit()`).
- `check-css.mjs`: colours only in tokens; `!important` only where allowed.
- `check-sw.mjs`: the offline list matches the files.

## Using another front end (Vue, Svelte)

This is the contract the code supports now. No Vue or Svelte front end has been built against it yet, so treat it as a design that is checked by the layer rule, not as something proven.

1. **Read.** `state` (`state.js`) holds the data. The `*-logic` modules turn it into what a screen shows: `resolveScope`, `weeklyCompletion`, `timeSpent` (Reports), `habitsGroups`, `calRows`, `reportCards` and so on. They return plain objects and arrays. Call them from a Vue `computed` or a Svelte `$:` statement.
2. **Change.** For habits, call the functions in `habit-commands.js`: `setHabitField(id, field, text)`, `setHabitFlag`, `toggleArchived`, `deleteHabit`, `addHabit`, `toggleWeekday`, `extendCycle` and the rest. For Settings, call `settings-commands.js`: the preferences (`setWeekStart`, `setKeepDays` ...), `setAccessibility`, holidays, `setPeriodField`, `setCategoryField`, `addCategory`, `deleteCategory`, `setBudget`, and the off days (`addOffDays`, `removeOffDay`, `toggleOffDay`, which the Log uses too). For the Log, call `log-commands.js`: `toggleDone`, `setAmount`, `setTimeOfDay`, `takeSmallStep`, `toggleSkip`, `useGraceDay` and `undoGraceDay`, and the switches `toggleSectionCollapsed`, `toggleHideDone` and `dismissPrompt`; a change to a value also returns `was` (whether the habit was already done), which the coach's line (`logMessage`) needs. Each changes the data, finishes with `commit()` (or with `save()` where a redraw would take the cursor out of a field) and returns a result: `error` and `restore` for a refusal, `value` for what was actually kept, `notice` for a side effect. For timers use the functions in `timer-logic.js` (`runStart`, `runStop`, `startBg`, `stopBg`), for entries `setVal` and `addEntry` in `core.js`. For the Guide, call `guide-commands.js`: `saveProfile` (the finished questionnaire), `dismissQuestionnaire`, `addPlanStep`, `addAllPlanSteps`, `skipPlanStep`, `unskipPlanStep`, and `removeProfile`, which only changes the data and is meant to run inside `destroy()` (that saves, redraws and offers Undo). The other screens still write some of their changes inside the handlers of the `view-*` files (see below), so a new front end cannot reuse those yet.
3. **Notice changes.** `onCommit(fn)` returns a function that stops listening. The data is one mutable object, so do not rely on a framework's deep reactivity to see it change. Tell the framework on every commit and read the data again. A Svelte store: `export const app = { subscribe(run) { run(state); return onCommit(() => run(state)); } };`. In Vue: `const tick = shallowRef(0); onCommit(() => { tick.value++; });` and read `tick.value` inside the computed values.
4. **Start.** Plug storage in with `setPersistence(persistState)`, load with `loadStored()` from `store.js`, then `norm()`. Today `boot()` in `app.js` does this; it is in the ui layer, so a new front end would copy it.
5. **Screen state.** `ui` in `state.js` (which screen, which tab, which scope) belongs to the template front end. A framework keeps its own.

What is not ready yet, with the numbers from the last check:

- **Some state changes still live in the screen files.** The `view-*` files hold 106 handler registrations. Lines that assign to `state` or call `save()` or `commit()`, counted with one grep (the same grep on the build before this round): `view-home` 7, `view-day` 1, `view-lock` 1, and none in `view-guide` (it had 9). An earlier round counted by another method and listed `view-today` 2 and `view-habits` 1; compare only numbers made the same way. (Before the Habits, Settings, Log changes moved to `habit-commands.js`, `settings-commands.js` and `log-commands.js` the figure was about 144, and the view files were 1,760 lines; they are 1,374 now.) The private-note handler stays in `view-day.js` on purpose: notes go through the vault, which is infrastructure and cannot be imported by the application layer. The rest of the Settings screen's actions are still in `actions.js` (backup, import, templates, sample data) and `timers.js` (the pomodoro fields). Those rules are covered by the browser fixtures, not by Node tests, and a new front end would have to write them again.
- **Screens that still call rules themselves.** Rule functions imported straight from `core.js`: `view-day` 20, `view-calendar` 13, `view-habits` 9 (the words and flags the edit panel draws), `view-guide` 6, `view-home` 2, `view-reports` 2, `view-today` 1. `view-badges`, `view-goals`, `view-lock`, `view-plan`, `view-profile`, `view-settings` and `ui-kit` import none. Reports was moved onto view-model functions earlier; the others have part of theirs in a `*-logic` module and part in the view.
- **Start-up is in the ui layer** (`app.js`).
- **`sync-core.js` and `vault.js`** are in the infrastructure layer but use the browser (storage, the idle timer). A framework can reuse them as they are; they are not unit-tested in Node.

## The action table

Every click or change that the app handles is registered by the feature that owns it:

- `onAction(attr, fn)` for clicks on a button or element carrying `attr`.
- `onChange(attr, fn)` for changes to a field carrying `attr`. A handler returns `false` to pass the field to the next handler.
- `onInput(id, fn)` for changes to a field with that `id`.

Done so far: goals and objectives (`goals.js`), the timers, pomodoro and background timer (`timers.js`), the habit list's view mode and sort, and the habit edit panel's background and objective fields (`view-habits.js`). `events.js` has been retired.

Also moved: the guide and onboarding, the starter plan, rest and rough days, grace days, the Plan and Insights tabs, the settings templates and coach switch, habit management, categories, report ranges and drill-down, the Log (check-off, notes, skip, small steps, off days, collapsing), timer log entries, navigation (bottom bar, Back and Forward, days, calendar, opening a day), backup, restore, import, export, sample data, clear, undo, notifications, the profile reset, the reflections lock (`view-lock.js`), and the sync pairing buttons.

**All clicks, changes and submits are on the action table.** `check-js.mjs` fails the build if an if-chain on attributes or element ids comes back. `app.js` now holds start-up, the screen-timer intervals, and one listener that remembers which sections are open.

## Data model & API surface

The app exposes a small, stable contract:
- **State**: `state` (app data) + `ui` (screen state), exported from `js/state.js`.
- **Commands**: pure functions in `*-commands.js` that mutate state and end with `commit()`.
- **Commit/observe**: `commit()` saves to IndexedDB and notifies listeners; screens subscribe via `onCommit(fn)`.

See [`docs/api.md`](docs/api.md) for the full reference: data shapes, command signatures, return types, and error codes.

## Formatting

The source is formatted with the TypeScript printer, which reformats JavaScript with consistent indentation, one statement per line, and comments kept. Each file was checked to keep its meaning: the original and the formatted version parse to the same tree, ignoring positions and layout.

Long lines that remain are HTML template strings in the screens. Splitting them would change the program's structure, so they are left for step 3, when screens become template functions.

When Prettier and ESLint can be added to CI, use them for every future change to keep the style, and keep the tree check for any automated rewrite.

## Screen functions

Each screen is split in two: a **logic** module that decides what the screen shows (no HTML), and a **view** module that draws it. The logic is tested by setting a state.

- Done: the Log (`log-logic.js` decides; `view-day.js` draws).
- Done: Today's list (`today-logic.js` decides; `view-today.js` draws), and the Today timer area (`home-logic.js` decides; `view-home.js` draws).
- Done: Reports' summary cards (`reports-logic.js` decides; `view-reports.js` draws).
- Each was checked against the previous build, captured at the same moment: no difference on any element in 156 states. The Reports summary cards for a single habit are covered by unit tests, because the visual comparison covers the combined view.
- Done: the Habits list's grouping and order (`habits-logic.js` decides; `view-habits.js` draws). Checked against the previous build, captured at the same moment: no difference on any element in 156 states.
- Done: the Calendar (`calendar-logic.js` decides the scope, the grouping of rows, and each week cell's state; `view-calendar.js` draws). Checked against the previous build: no style difference on any element in 156 states.
- Done: Goals (`goals-logic.js` measures goals and objectives and orders them; `view-goals.js` draws). Checked against the previous build: no difference on any element in 156 states.
- Done: the habit edit panel's field rules (`habit-form-logic.js` decides which fields a habit offers and why; `view-habits.js` draws them). Each open panel was compared with the previous build: identical for each habit type in the seed.
- Done: the new-habit form (`habit-form-logic.js` decides the fields each type shows, the start-date window, and builds the habit or the error; the form's handler reads the fields and shows the result). Checked: the form's markup and its field visibility for every type match the previous build.

Every screen now keeps its rules in a logic module that is tested without a page. The views draw what the logic decides.

## Templates: status

Converted to templates and compared on the normalised HTML of every screen, with both builds captured at the same moment: the Log (frame, rows, cards), Today (header, controls, goal blocks, the list and its mentor card), and the Today timer area in its ready state. Identical in every case.

The timer cards while a timer, a break or the background timer is running: identical too, with a frozen clock and one fixture time for both builds.

Reports: the whole screen is templates (scope picker, range tabs, summary cards, the time and timed-minutes splits, the two bar charts, the By category, By group and By habit rows, recent notes). Checked with `tools/compare/fixture_reports.py`: every scope (combined, each category, group and habit) at every range, two week-start settings, sections opened, no overlap data, no habits and only archived habits, 87 states in all, plus the 13 screens of `dom_html.py`. Normalised and exact HTML are identical in every state. Names and units contain `<`, `&` and quotes, so escaping twice or not at all would show. A deliberate double-escape was injected as a control and the comparison failed on exactly the states it affects.

`rsec` (also used by the overlap block in `insights.js`) takes a string as markup built elsewhere, and anything else (a template result or an array of them) through the template. The summary labels in `reports-logic.js` are plain text now; the template escapes them once.

Sync sheet: the Send, Receive, Review and Merged screens in `sync-ui.js` and the Wi-Fi screens in `lan-sync.js` are templates. `openOv` and `ovHtml` take a template result or a string of markup built elsewhere, and both end up as `innerHTML`. Checked with `tools/compare/fixture_sync.py`, which runs real devices: page A makes real codes, page B pastes them, merges, sends back encrypted, and A receives. 36 states: every send target and its hint, size and speed, pause and resume, copy and save, the share button (stubbed), sending to a remembered device without encryption support, the desktop and the handheld receive views (the camera fallback), a bad code, a review with an account mismatch and a new device, a trusted-device review, nothing to change, the merged screen with Send mine back, and over Wi-Fi: both pages, a real connection, both reviews and the Wi-Fi merged screen. Normalised and exact HTML are identical in every state, and so are Profile (17 states), the pickers and the 13 screens. A control that escaped the sender's name twice failed exactly the 3 reviews that show it. The text of the code and the frame count are masked, and timers made after load are switched off so the animated code does not move. Not captured: "Connecting" and "Connected", which last milliseconds, and "Could not connect", which needs a failed connection.

Lock: the panel in Settings is one small template per lock state (off, locked, unlocked) plus the recovery-key box, and the print sheet is a template too. `lockPanelHtml` returns a template result; Settings takes it through `markup()`, which passes results through, so Settings needed no change. Checked with `tools/compare/fixture_lock.py`, which drives the real forms, because the vault uses real WebCrypto and cannot be seeded: setting a passphrase (too short, not matching, accepted), the recovery-key box with and without being acknowledged, printing, the idle-time choices, changing the passphrase (too short, accepted), a new recovery key, locking, a wrong passphrase and a wrong recovery key, unlocking with the passphrase and with the recovery key (read from the screen), and turning the lock off. 19 states in all. The recovery key is random, so the fixture replaces its text with KEY before comparing. Normalised and exact HTML are identical in every state, and the 44 Settings states are still identical with the new return type. A control with one wrong word in the idle-time labels failed the 10 unlocked states. Fixture note: the recovery box is recognised by `data-vrecack`, not by the words "recovery key", which also appear in the unlocked panel's own text.

Profile: the avatar (photo, emoji or initials, shown on the screen and in the header), the name and avatar card, the sync card, the device list, this device's options and the how-sync-works text are templates. `avatarHtml` returns a template result; the header sets it as `innerHTML`, which takes its markup. The mentor editor (`mentor.js`) still returns a string and goes in through `markup()`. Checked with `tools/compare/fixture_profile.py`: each kind of avatar (emoji with a photo, emoji only, initials, no name, a colour that is not a hex value, a photo address with a quote in it, an account created on the fly), the device list, one change against three, this device's QR options, and the edits (remove photo, another emoji, initials, another colour, size, speed, a new name, a new device name). 17 states in all, each capturing the screen and the header avatar. Normalised and exact HTML are identical in every state. A control that left the mentor editor unwrapped made all 17 fail. The "This device" card still starts with a `<summary>` outside any `<details>`; it displays as a plain line and was left as it was. Fixture note: the name edits commit on the `change` event, so a fixture must fire it after filling the field.

Guide and Badges: the questionnaire (one small function per step, the summary after the last), Today, My plan, This week, the Badges screen and the intro are templates. Checked with `tools/compare/fixture_guide.py`: the intro with no profile, all four tabs in five situations (steps due, everything done, nothing scheduled, a locked reflection store, no profile), hiding and showing suggestions, adding one and adding all, saving a reflection, the whole questionnaire from the first step to Build my plan, the focus limit of five, and the Badges screen reached from Insights. 60 states in all. Normalised and exact HTML are identical in every state. A control that passed `' class="on"'` through an interpolation, so the quotes were escaped, made the 24 questionnaire states fail. Reminder for the screens still to do: text that has to appear inside a tag (an attribute, or `class="on"`) cannot go through `${}` as a string. Use two templates, or put the whole attribute in a template.

Settings: all sixteen sections (templates, categories, times of day, preferences, accessibility, budgets, off days, holidays, reminders, coach, time tracking, sync, backup, testing, rules) are templates, one small function per section, and so are `offSection` and `holSettings`. The lock panel is still built by `view-lock.js` as a string and goes in through `markup()`, so it keeps working now and after the lock is converted. Checked with `tools/compare/fixture_settings.py`: all sections closed and open, every select, both holiday country pickers, the icon picker, armed delete, the off-day range switch and form errors, adding a category and an off day and removing it, and variants (no profile, notifications on, lock on, a device that has merged, no off days, other week starts). 44 states in all. Normalised and exact HTML are identical in every state. A control that left the lock panel unwrapped made all 44 fail. Same small difference as before, on purpose: the category icon, the category colour and the period times used to be written without escaping and are escaped now, so only hostile data (an imported file) can look different.

Calendar: the scope picker, week grid, month grid with holiday marks, day detail and the screen are templates. Checked with `tools/compare/fixture_calendar.py`: every scope in week and month mode, day detail on a public holiday, an own holiday, an off day and a home-country holiday, stepping to both limits of the calendar, the today button, three week starts, no holidays, no habits. 145 states in all. Normalised and exact HTML are identical in every state. A control where `holDot` returned an empty template instead of an empty string made 114 of them fail: `holLine` tests the result for truthiness, so `holDot` must return `""` when there is no holiday. Small fix: week cells used to write `data-open` and `data-pat` with no space between them; the browser repaired it, so the page is the same, and the template writes the space.

Habits: the list (every view mode and sort), the edit panel with all its field groups, the new-habit form, reorder mode, the cycle chips and the shared pickers (`swatches`, `catSel`, `iconPicker`, `periodSel`) are templates. Checked with `tools/compare/fixture_habits.py`: 6 sorts in each of 3 view modes, the edit panel of every habit (groups, a group's child, archived, sessions, weekly, specific days, timer, objectives, holiday pause, the four cycle states), armed delete, switching how often a habit repeats, the new-habit form for each type with its errors and a successful add, reorder mode, collapsing, and no habits. 70 states in all, with and without goals and holiday settings and with another week start. Normalised and exact HTML are identical in every state. `fixture_pickers.py` covers the pickers where Profile and Settings use them, and `dom_html.py` the 13 screens. A control that dropped one `raw()` made 65 of the 70 states fail.

The pickers take their attribute markup as a string or as a template result: `markup()` in `template.js` is the one place that rule lives (a string is taken as markup built elsewhere; anything else is left to the template). `rsec` in Reports uses it too. One difference, on purpose: the row's "by <period>" text used to be written without escaping, and is escaped now, so a period name containing `<` can no longer become markup. The fixtures use plain period names, so they do not show it.

Goals: the goal cards, objective cards and the screen itself are templates. Identical in six states (closed, open, an objective delete armed, the objective form open, a paused goal open, a goal delete armed). The goal and objective forms stay as static markup, wrapped in raw().

### Rules out of the screens and the layer check

`timer-logic.js` holds the timer rules (it was inside `timers.js`, mixed with the bars and the tick); `endFocus` returns the break instead of notifying. `reports-logic.js` now decides every number and list on Reports (scope, range, the weekly and weekday bars, the time split, the timed minutes, the roll-ups, the line under each habit) and `view-reports.js` only draws, which dropped 13 rule imports from the view. `commit()` no longer imports a screen, `core.js` no longer imports storage, `badges.js` and `coach.js` no longer import `toast`, and `vault.js` no longer imports a screen: the layer check went from 5 violations to 0 in this round. Tests went from 70 to 99, with new files for the timer rules (12), the commit seam (3), Reports (7 added), badges (2), the coach's line (3) and the persistence port (2); each was mutation-checked, and one weak test was found and strengthened that way (an average that two logged days made indistinguishable from a wrong one).

`fixture_seams.py` checks what unit tests cannot: that the wiring is really connected. It drives the app and compares the order of the toasts (the badge first, then the coach's line), that a change survives a reload, that a quiet start says nothing, and the lock by the button (no toast) and by the idle timer (toast and redraw), using a controllable clock. A control that removed the three registrations (the badge listener, the storage plug-in, the lock listener) failed 5 of its 10 states. The whole suite is 17 fixtures and 706 states, all identical to the version before this round.

### Configurable avatar sizing

`avatarSize(context)` in `js/core.js` maps `state.settings.avatarSize` (`small`, `medium`, `large`, defaulting to `medium` and validated in `norm()`) to pixel sizes for `nav`, `profile`, and `list` contexts. `avatarHtml(px)` in `js/view-profile.js` keeps its `--s:${px}px` contract, and `view-settings.js` exposes the **Avatar size** selector under Accessibility & display via `setAvatarSize()`.

### Habit changes out of the screen file

`habit-commands.js` (application layer) holds everything a person can change about a habit: fourteen functions, from `setHabitField` (name, details, unit, goal, small step, minutes per unit, category, group, how often, days per week, finish by, sessions, objective) and `setHabitFlag` (background, timer, the two holiday boxes) to archive, delete, weekdays, extend the cycle, add, and the list's collapsing, view and sort. The handlers in `view-habits.js` went from 270 lines to 74: they read the element, call the command, and put `restore` or `value` back in the field and show `error` and `notice`. The view file went from 402 lines to 206.

Rules that are now tested in Node, 15 tests, each mutation-checked with 16 deliberate mistakes: a name must be there and unused (archived habits count), a group's category follows to its sub-habits, switching to days per week keeps the chosen days and drops the finish-by, days per week and sessions needed are kept in range and the kept value is returned, giving a habit several sessions turns off its timer and stops it if it runs, a small step must be below the goal, turning a box off stops a running timer, archiving and deleting a group, and that a text field saves without a redraw while a choice or a box redraws (a redraw would take the cursor out of the field).

`fixture_habit_edits.py` performs every one of these on the real screen, 85 actions including bad input (an empty or taken name, a small step as big as the goal, a one-name session list, a running timer when its box is turned off). After each action it records the screen, the resulting habit data read from the live state, the live value of every field on the screen, and the toasts shown. It found that its own first version could not see a value put back into a field (a property, not HTML); recording field values closed that. A control whose handler forgot to put the returned values back failed 14 of the 85 states. The suite is now 18 fixtures and 791 states.

One quirk found and kept, so the page is unchanged: a refused small step shows its message twice (the field changes again when it loses focus after the redraw), and when the habit has no goal the message reads "smaller than your goal (undefined)".

### Settings changes out of the screen file

`settings-commands.js` (application layer) holds what a person can change in Settings, 23 functions: the preferences (week start, weekend, when a day starts, grace days, how long timer entries keep their start times), the coach (tone, on and off), prompts, notifications, accessibility, the two countries, holidays switched off and typed dates, the names and starts of the times of day, categories (icon, name, colour, add, delete, daily limit) and the off days (add a date or a range, remove, toggle). The off-day removal and the Log's off-day button moved here from `view-day.js`, so the off-day rules are in one place. The Settings handlers went from 192 lines to 90 of wiring, and `view-settings.js` now has no state-writing line and imports no rule function.

Rules now tested in Node (12 tests, each mutation-checked with 17 deliberate mistakes): a name must be there and unused (a category's own name is fine), the periods follow each other with at least 30 minutes each and a changed start moves the previous end, deleting a category moves its habits to the first one left (not to itself) and the last category cannot be deleted, a new category takes the next colour, a daily limit of zero or less is removed, a typed holiday date only counts in its own year, off days are a date or a range of up to 31 days within the next year (exactly a year ahead is allowed, a day more is not; 31 days is allowed, 32 is not), and that typing in a name field saves without a redraw while a choice or a button redraws.

`fixture_settings_edits.py` performs every one of these on the real screen, 96 actions including the limit cases (the last category, every off-day refusal, overlapping periods, a holiday date in the wrong year, notifications refused and allowed, the two buttons on the Log). After each action it records the screen, the resulting settings, categories and the category of every habit, the live value of every field, and the toasts. A control that removed three handler duties (putting a refused value back in the field, the category error, the off-day error) failed 14 of the 96 states, exactly the refusal cases. The control also showed that the fixture's own "add a category with a taken name" step never reached the duplicate path (an earlier step had renamed that category), which was fixed. Two mutations survived at first, both because the tests could not tell two equal-looking results apart (deleting the second category could not distinguish "the first one left" from "the first one"; setting the same number of days twice could not distinguish "went down" from "did not go up"). Tests were added for both. The suite is now 19 fixtures and 887 states.

### Log changes out of the screen file

`log-commands.js` (application layer) holds what a person can do on the Log, 10 functions: check a habit off (or one session of it), type an amount or a time, take the small step, skip a day, use or undo a grace day, fold a category or group, hide done habits and dismiss a prompt. A change to a habit's value returns the habit and `was`, whether it was already done before, because the coach's line after logging depends on it: the handler passes it to `logMessage` and shows the result. The Log's handlers went from 117 lines to 64 of wiring, and `view-day.js` from 327 lines to 275. The private-note handler is left in the view: it goes through the vault, which is infrastructure.

Rules now tested in Node (11 tests): checking toggles a value and a session toggles its own value, a typed amount for one value a day is kept only when above zero while a session keeps the number typed (even below zero) and drops what is not a number, a small step on a habit measured by its timer becomes a timer entry of that many minutes, skipping removes the value logged for the day, and that each change saves and redraws once. Fourteen deliberate mistakes were tried: thirteen were caught. The fourteenth keeps `NaN` where the code keeps zero, and no test can tell them apart because `setVal` treats both as "no value". One real gap showed up on the way: no test said that typing a time redraws the screen, and one was added. The grace-day rules keep their own tests; the commands are only checked to pass the answer on and redraw.

`fixture_log_edits.py` performs every action on the real screen, 70 of them, including typed amounts (a number, zero, below zero, nothing, for one value a day and for sessions), small steps, skipping from a habit's More panel, notes, folding, prompts, grace days (used, undone, none left) and another day. It records the screen, each habit's values, skips, timer entries and notes, the settings the Log changes, the live value of every field and the toasts (the coach's lines and the grace messages included). A control that removed the coach's line after logging, the closing of the grace panel and the grace toast failed 14 of the 70 states. The first version of that control deleted a line that was the body of an `if`, which left a syntax error: the page never loaded and the run only timed out. A control is now syntax-checked before it is run. The suite is now 20 fixtures and 957 states.

### Guide changes out of the screen file

`guide-commands.js` (application layer) holds what a person changes from the Guide, 7 functions: `saveProfile` (the finished questionnaire becomes the profile, the coach turns on, no focus chosen means movement, sleep and calm, no tone means warm), `dismissQuestionnaire`, `addPlanStep`, `addAllPlanSteps` (skips hidden suggestions and any that already have a habit), `skipPlanStep`, `unskipPlanStep` and `removeProfile`. `removeProfile` does not commit: `destroy()` in `actions.js` calls it, saves, redraws and offers Undo. `view-guide.js` went from 143 lines to 133 and has no line that writes state. Left in the view on purpose: the questionnaire's draft answers, the open tab and "show hidden" (screen state), and the weekly reflection, which goes through the vault (infrastructure).

Rules tested in Node (8 tests, each mutation-checked with 27 deliberate mistakes; two survived the first round and were real gaps, not equivalent mutants: "add everything" must not add a suggestion again after its habit was renamed, and must not count a suggestion whose name an unrelated habit already uses. A test was added for both and all 27 are now caught).

`fixture_guide_edits.py` performs every action on the real screen, 84 states: hiding, showing and re-adding suggestions, add everything, the reflection (a value, empty, spaces only, over 600 characters), the coach tone and switch, the questionnaire stepped, stopped and finished with changed answers and with no answers, the limit of five focus areas, Remove my profile and its Undo, the first-run prompt on the Log, and a locked reflection store. After each action it records the screen, the profile, plan, reflections, rough and rest days, each habit without its id (ids are random), the live value of every field and the toasts. Stable on the unchanged build (two runs identical), and identical before and after the change. Seven wiring bugs were planted one at a time in a copy of the views: five were caught (a lost toast, a handler that forgot to dismiss, "show again" hiding instead, a wrong message on Remove my profile, a hide button that did nothing). Two were not, because the screen cannot reach them: the message "That habit already exists." and the message "Everything in your plan is already added." never show, since a suggestion whose name is taken has no Add button, and the Add everything button is not drawn when nothing is left to add. Both branches are kept as they were.

Found and kept so the page is unchanged: the "Not now" button on the Log's first-run prompt (`data-pdismiss`) has no handler and does nothing; `saveProfile` stores `promptSeen` as `1` while stopping the questionnaire stores `true`; the questionnaire's name field commits on the `change` event only (the older `fixture_guide.py` fired `input`, which does nothing).

Harness problems found this round, not in the app: since the More menu opens on hover, a fixture whose browser reports `hover: hover` (Chromium with `is_mobile` but no touch) opens the menu on pointer-enter and the click then closes it, so every fixture that opens a screen through More failed before reaching its first state. However, later the touch feature has been removed along with more menu options. Three fixtures are out of date on the unchanged build as well, because Categories moved from Settings to Habits, Manage: `fixture_settings`, `fixture_settings_edits` and `fixture_pickers` still look for it in Settings. They are not fixed yet.

Whole suite this round, `compare_all.py` with the sync fixture left out and those three failing on the baseline: 17 fixtures, 862 states, all identical to the version before. The sync fixture was not run.

### Every piece of markup is a template

Nothing builds markup from strings any more. The last pieces were converted after the screens: `ic`, `ci` and `typeLabel` in `view-day.js` (`ic` and `ci` return a template result, or an empty string when there is no icon; `typeLabel` is plain text), `todayMeta`, `behindHtml`, `cycleHtml` and `attentionHtml`, `subSwitch` in `view-plan.js`, `moreView` in `nav.js`, `toast.js`, the overlap block, the timeline and the pomodoro section in `insights.js`, the header bar and the stopped-main-task bar in `timers.js`, `goalForm` and `objForm`, `mentorEditor`, and `ring` and `chipRow` in `ui-kit.js`. `selectBox` (in `ui-kit.js`) replaced two identical copies, one in `view-profile.js` and one in `sync-ui.js`. `chips` in `view-guide.js` was left next to `chipRow` on purpose: its markup is different (another container class, no group role, a `data-obset` and `data-v` pair instead of one attribute), so merging them would change the page. With them, about thirty `raw()` wrappers around `ic(...)` and `ci(...)` are gone, and `raw()` is no longer called outside `template.js`. `markup()` is what is left for the places that take either a string or a template result.

`chipRow` takes the text of a chip as plain text or a template result: plain text is escaped (it used to be written as markup, and Today passed it pre-escaped). Lists stay as arrays of template results; they are no longer joined into a string and wrapped again, and "all done" in a category now means that no item was drawn.

Checked with the whole suite, `python3 tools/compare/compare_all.py PREVIOUS .`: 696 states in 16 fixtures, all identical, including the new `fixture_chrome.py` (33 states: Today with every chip, the timeline, the More sheet, both goal forms, the header bar in eight situations, three toasts). Two controls, planted in one copy, were both found: dropping `String()` from the chip's `aria-pressed` (28 of 33 chrome states, `aria-pressed=""` for `"false"`) and losing the ", " in the overlap block (the Reports states that show it). `computed_styles` first differed from itself between two runs of the unchanged build, because it ran on the real clock and the Today screen shows countdowns; it and `dom_html` now freeze the clock like the timers fixture does.

To find string-built markup again, search for a quoted or untagged back-tick string that starts with `<` (`'<`, `"<`, `` `< ``). An earlier count of this missed the untagged back-tick strings in `mentor.js` and `ui-kit.js`; the figure of 24 lines in the previous round was too low (the real count then was 39 lines in 9 files, and is 0 now).

# CI/CD pipeline
1. Checkout repository
   
   Fetch source and intended branch.
2. Setup Node.js
   
   Use a pinned Node.js version and npm cache.
3. Install dependencies
   
   npm ci
4. Synchronize vendor dependencies
   
   npm run sync:vendor
5. Check repository consistency
   
   git diff, staged and untracked file checks.
6. Static validation
   
   npm run check
7. Automated testing
   
   Unit tests + Playwright.
8. Production artifact generation
   
   Generate the exact files intended for GitHub Pages.
9. Deployment simulation
   
   HTTP checks, MIME checks, dependency loading and browser smoke tests.
10. Upload deployment artifact
    
    Only after all validation succeeds.
11. Deploy to GitHub Pages
    
    Only from main, following successful validation.

## Local AI Coach & Habit Builder

`local-ai.js` (infrastructure) talks to a local `llama-server` on `http://127.0.0.1:8080` with no cloud dependency:
- `checkLocalAI()` probes `/health` and falls back to `/v1/models` (3.5s timeout).
- `streamCoachChat()` streams SSE deltas to `coach-chat.js`, which injects `coachContextSnapshot()` from `coach.js` (today's due/remaining habits, rough/rest day status, per-habit goals, 7-day & 30-day completion rates, and current/best streaks).
- `parseHabitPrompt()` and `generateSubtasks()` power the AI Habit & Sub-habit Builder in `view-habits.js`, pre-filling the new-habit form and creating groups + sub-habits via `addHabit()` in `habit-commands.js`.

## Tests

Each rule is tested once, at the level where it is decided. Browser tests cover the flows (create, edit, lock, sync), not every rule again. Before this round, a few rules were tested twice; the duplicates were removed.

## Next steps, in order

1. **State changes out of the screen files**, one screen at a time, the way Habits, Settings and the Log were done: application-layer modules that return plain results and are tested in Node, with a browser fixture that performs every action first. The handler keeps only the wiring: read the element, call the function, show the result. Habits, Settings, the Log and the Guide are done. Next, by the number of state-writing lines: Home (7), then the lock (1), `view-day` (1) and `actions.js` (backup, import, templates, sample data). Run `tools/compare/compare_all.py` after each screen.
2. **Start-up into the application layer**, so a new front end calls one `start()` instead of copying `boot()`.
3. **View-models for the rest** of the screens, in the order of the numbers above: `view-day`, `view-calendar`, `view-habits`, `view-guide`.
4. **Prettier and ESLint in CI**, once the package registry is reachable. It was not reachable from the build machine used so far, so no configuration was added: it could not be installed or run there. Run `compare_all.py` after the first Prettier pass, since formatting inside templates could change whitespace.
5. **A small proof with Vue or Svelte** (a page that lists today's habits and logs one), after step 1, to test the contract above against a real framework. It needs the package registry or a vendored copy of the framework.
