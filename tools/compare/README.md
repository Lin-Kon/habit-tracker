# Before-and-after comparison tools

Use these to prove a refactor did not change what the user sees. Identical output is the bar.

## Run everything

```
unzip the previous project zip into ../previous
python3 tools/compare/compare_all.py ../previous .
```

`compare_all.py BEFORE_DIR AFTER_DIR` starts a server for each folder, makes the files the fixtures read from `/tmp`, runs every fixture on the before build and then the after build (back to back), and prints one line each. When a fixture differs it runs the before build once more, to say whether the fixture itself is stable. Exit code 1 if anything differs. Options: `--only a,b` and `--skip x,y` match on the fixture name (`--skip sync` leaves out the two-minute sync fixture). A full run (21 fixtures; three of them are out of date, see the last list) takes about fifteen minutes; run it in the background (`setsid nohup ... &`) and read the log.

These scripts use Playwright for Python and the Chromium it installs. To run one fixture by hand: `python3 tools/compare/fixture_X.py out.json PORT` against each build, then `python3 tools/compare/diff_json.py before.json after.json`. By hand you also need `/tmp/dom_js.txt` (the contents of `normalise.js`) and `/tmp/seed.json` (`seedState()` from `tests/e2e/seed.js`); the runner makes both.

## What each fixture covers

| Fixture | States | Covers |
| --- | --- | --- |
| `dom_html` | 13 | every screen, normalised |
| `computed_styles` | 156 | the same screens under 12 display variants (themes, text size, contrast, motion, dyslexia font, patterns), computed styles and sizes |
| `fixture_rich_log`, `fixture_log_cards` | 2, 2 | the Log with groups, sessions, timers, notes, small steps; every card on the Log |
| `fixture_log_edits` | 70 | every action on the log, one at a time: typed amounts, sessions, small steps, skips, notes, folding, prompts, grace days; the screen, the habit data, the live value of every field and the toasts after each |
| `fixture_timers` | 3 | the Today tab's timer area |
| `fixture_goals` | 6 | Goals and the objective form |
| `fixture_chrome` | 33 | Today (every sort and category chip), the Log timeline, the More sheet, both goal forms, the header bar for running timers (main, pomodoro, break, background, the stopped-main-task question), toasts |
| `fixture_seams` | 10 | the wiring between rules and screen: the order of the toasts after logging (the badge, then the coach's line), a change surviving a reload, a quiet start, locking by the button and by the idle timer (driven with a controllable clock) |
| `fixture_reports` | 87 | Reports, every scope and range, the overlap block |
| `fixture_habit_edits` | 85 | every action on the Habits tab, one at a time, with bad input: the screen, the habit data, the live value of every field, and the toasts after each |
| `fixture_habits` | 70 | the Habits list in every mode and sort, every habit's edit panel, the new-habit form and its errors, reorder |
| `fixture_calendar` | 145 | Calendar scopes, week and month, day detail on holidays, both limits |
| `fixture_settings_edits` | 96 | every action in Settings and the two off-day buttons on the Log, with bad input and limit cases: the screen, the settings and categories, the live value of every field, and the toasts after each |
| `fixture_settings` | 44 | Settings sections closed and open, every select, the holiday pickers, the category and off-day forms |
| `fixture_guide` | 60 | the Guide and Badges, all tabs in five situations, the whole questionnaire |
| `fixture_guide_edits` | 84 | every action on the Guide, one at a time: the starter plan, the reflection, the coach settings, the questionnaire (stepped, stopped, finished, the limit of five), Remove my profile and Undo, the first-run prompt; the screen, the profile and plan data, each habit without its id, the live value of every field, and the toasts |
| `fixture_profile` | 17 | Profile and the header avatar, each kind of avatar, the edits |
| `fixture_lock` | 19 | the lock panel, driven through the real forms (WebCrypto cannot be seeded) |
| `fixture_pickers` | 3 | the colour and icon pickers where Profile and Settings use them |
| `fixture_sync` | 36 | the sync sheet with two real devices, including a real Wi-Fi pairing |

Most fixtures store each state twice: `norm` (whitespace-normalised, the bar) and `raw` (exact `innerHTML`). `diff_json.py` compares both and exits with 1 on any difference.

## Trusting a pass

- Check the harness before trusting it. Run a fixture twice against the same build (the runner does this when it finds a difference), and against a copy with a deliberate one-character change (it must fail). Every round so far did both.
- Names and units in the fixtures contain `<`, `&` and quotes on purpose, so a value escaped twice, or not at all, shows up.
- Time: the fixtures freeze the clock with `page.clock.set_fixed_time`. `fixture_timers`, `computed_styles` and `dom_html` share one instant through `/tmp/ts_now.txt` (the runner clears it before each fixture; a file older than an hour is ignored), so the two builds see the same moment however far apart they run. Without it, a countdown such as "in 59 min" against "in 58 min" shows up as a difference.
- A fixture that sets `weekStart` must also set `settings.v5`, or the app resets it to Saturday on load.
- Name fields commit on the `change` event. Playwright's `fill` only fires `input`, so fire `change` after it.
- A toast can sit over a button for five seconds. A real click is then blocked; a fixture may dispatch the click instead (the Guide fixture does).
- Random text is masked before comparing: the recovery key (lock) and the code text and frame count (sync). Timers made after load are switched off in the sync fixture so the animated code does not move.
- Check what a fixture reaches, not only that it passes: look for a marker that is only present in the state you meant (for example `data-vrecack`, not the words "recovery key", which also appear elsewhere).
- Need to give every browser context `has_touch=True` if the More menu opens on hover, and Chromium with `is_mobile` but no touch reports `hover: hover`: the pointer-enter opens the menu and the click closes it, so the first click on More seems to do nothing. The e2e tests are not affected (they run as a Pixel 7).
- Out of date on the unchanged build: `fixture_settings`, `fixture_settings_edits` and `fixture_pickers` look for the Categories section in Settings, which now lives in Habits, Manage. They fail before any change is made.
- Two fixtures of the same state must give each recorded state a unique key; a repeated step name overwrites the earlier state (`fixture_guide_edits` adds " #2", " #3" itself).
- Habit and category ids made by the app contain a random number. Record habits without their ids, and the plan as "skip" or "<habit>".
- Never remove a line that is the body of an `if` when planting a bug; replace it with `void 0;`, and syntax-check the copy with `node --input-type=module --check < file`. After a planted run, delete the output file first: a fixture that crashes leaves the last run's file behind, and the comparison then seems to say something it does not.
