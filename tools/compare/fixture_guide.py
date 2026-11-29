"""Guide screen and the Badges screen: the intro, all four tabs in several situations, the plan actions, reflections, and the whole
questionnaire. Usage: python3 fixture_guide.py out.json PORT   (needs /tmp/dom_js.txt, see README)
Each state is stored as "norm" and "raw", like the other fixtures. Names contain < & and quotes on purpose. The clock is frozen."""
import json, sys
from datetime import date, datetime, timedelta, timezone
from playwright.sync_api import sync_playwright

out, port = sys.argv[1], sys.argv[2]
NOW = datetime(2026, 11, 18, 12, 0, 0, tzinfo=timezone.utc)
TODAY = date(2026, 11, 18)
day = lambda n: (TODAY - timedelta(days=n)).isoformat()
H = lambda **k: dict({"created": day(70), "cycles": 3, "freq": {"t": "daily"}, "done": {}, "notes": {}, "cat": "study"}, **k)
dense = lambda n, mod, val=1, skip=0: {day(i): val for i in range(skip, n) if mod == 0 or (i * 5 + 2) % mod != 0}


def habits(done_today=False):
    return [
        H(id="a", name='Read & <learn>', type="num", unit='pages & "x"', target=20, tiny=5, step="sk_read", icon="📖", done=dense(60, 3, 22, 0 if done_today else 1)),
        H(id="b", name="Walk", type="num", unit="minutes", target=20, cat="health", step="m_walk", done=dense(40, 0, 25, 0 if done_today else 1)),
        H(id="c", name="Journal", type="yes", cat="self", done=dense(66, 0, 1, 0 if done_today else 1)),
        H(id="d", name="Water", type="num", unit="glasses", target=8, cat="health", done=dense(30, 4, 8, 0 if done_today else 1)),
        H(id="e", name="Run", type="num", unit="minutes", target=30, cat="health", freq={"t": "weekly", "n": 3}, done=dense(20, 3, 30, 0 if done_today else 1)),
    ]


profile = lambda **k: dict({"name": "Sam <S>", "age": "23-29", "role": "work", "focus": ["move", "food", "fun", "body", "career"], "rel": "partnered", "kids": "none", "money": "ok", "tone": "warm", "at": day(5)}, **k)
ws = "2026-11-14"   # the week that holds the frozen day, for a start on Saturday (weekStart is set below)
base = lambda **k: dict({"v5": 1, "weekStart": 6, "weekend": [5, 6], "rollover": 4, "coachOn": True, "promptSeen": True, "goals": [], "profile": profile(),
                         "plan": {"m_stretch": "skip"}, "badges": {"s3": day(30), "v1": day(60)},
                         "reflections": {ws: "This week <went> well & fine", "2026-11-07": "Last week", "2026-10-31": "Two weeks ago", "2026-10-24": "Three", "2026-10-17": "Four", "2026-10-10": "Five"}}, **k)
mk = lambda s, h=None: {"v": 6, "settings": s, "cats": None, "habits": habits() if h is None else h}
STATES = {
    "main": mk(base()),
    "all-done": mk(base(plan={}, profile=profile(focus=[], tone="friend", age="60+", role="pause", kids="expecting", rel="married")), habits(True)),
    "no-habits": mk(base(plan={}, reflections={}, badges={}, profile=profile(tone="steady", age="u18", role="school", focus=["sleep", "mind"])), []),
    "locked": mk(base(vault={"check": "x"})),
    "no-profile": mk({"v5": 1, "weekStart": 6, "weekend": [5, 6], "rollover": 4, "coachOn": True, "promptSeen": True, "goals": [], "badges": {}}, []),
}
NORM = open("/tmp/dom_js.txt").read()
RAW = '() => document.getElementById("view").innerHTML'
res, errors, failed = {}, [], []


def open_guide(b, name, state):
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True)
    pg = ctx.new_page()
    pg.route("**/fonts.*", lambda r: r.abort())
    pg.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
    pg.clock.set_fixed_time(NOW)
    pg.add_init_script("if(!sessionStorage.getItem('seeded')){localStorage.setItem('habit-tracker-v1',%s);sessionStorage.setItem('seeded','1')}" % json.dumps(json.dumps(state)))
    pg.goto(f"http://127.0.0.1:{port}/")
    pg.wait_for_timeout(700)
    pg.locator('.bnav button[data-view="more"]').click()
    pg.locator('[data-view="guide"]').first.click()
    pg.wait_for_timeout(200)
    return ctx, pg


def cap(pg, key):
    pg.wait_for_timeout(50)
    res[key] = {"norm": pg.evaluate(NORM), "raw": pg.evaluate(RAW)}


def click(pg, sel, key, nth=0):
    loc = pg.locator(sel).nth(nth)
    try:
        loc.click(timeout=1500)
        return True
    except Exception:
        try:
            loc.dispatch_event("click", timeout=1500)   # a toast can sit over the button for 5 seconds
            return True
        except Exception:
            failed.append(f"{key}: {sel}[{nth}]")
            return False


def tabs(pg, name):
    for t in ("today", "plan", "week", "badges"):
        if click(pg, f'[data-gtab="{t}"]', f"{name}|{t}"):
            cap(pg, f"{name}|{t}")


with sync_playwright() as p:
    b = p.chromium.launch()
    for name, state in STATES.items():
        ctx, pg = open_guide(b, name, state)
        cap(pg, f"{name}|start")
        if name != "no-profile":
            tabs(pg, name)
        if name == "main":
            click(pg, '[data-gtab="plan"]', name)
            click(pg, "[data-stepskip]", name); cap(pg, f"{name}|plan|skip-one")
            click(pg, "[data-showhidden]", name); cap(pg, f"{name}|plan|show-hidden")
            click(pg, "[data-stepun]", name); cap(pg, f"{name}|plan|unhide")
            click(pg, "[data-showhidden]", name); cap(pg, f"{name}|plan|hide-hidden")
            click(pg, "[data-stepadd]", name); cap(pg, f"{name}|plan|add-one")
            click(pg, "[data-stepall]", name); cap(pg, f"{name}|plan|add-all")
            click(pg, '[data-gtab="week"]', name)
            pg.fill("[data-refl]", "New <reflection> & more"); pg.locator("[data-refl]").dispatch_event("change"); cap(pg, f"{name}|week|reflection-saved")
            click(pg, '[data-gtab="today"]', name)
            click(pg, "[data-obstart]", name); cap(pg, f"{name}|ob|update-step1")
            for i in range(2, 7):
                click(pg, "[data-obnext]", name); cap(pg, f"{name}|ob|update-step{i}")
            click(pg, "[data-obback]", name); cap(pg, f"{name}|ob|back-to-5")
            click(pg, "[data-obquit]", name); cap(pg, f"{name}|ob|quit")
            pg.locator('.bnav button[data-view="insights"]').click()
            click(pg, '[data-itab="badges"]', name); cap(pg, f"{name}|insights-badges")
        if name == "no-profile":
            pg.locator('.bnav button[data-view="insights"]').click()
            click(pg, '[data-itab="badges"]', name); cap(pg, f"{name}|insights-badges")
            pg.locator('.bnav button[data-view="more"]').click()
            pg.locator('[data-view="guide"]').first.click()
            click(pg, "[data-obstart]", name); cap(pg, f"{name}|ob|step0")
            click(pg, "[data-obnext]", name); cap(pg, f"{name}|ob|step1")
            pg.fill("#obn", "Kim <K> & co"); pg.locator("#obn").dispatch_event("input")
            click(pg, '[data-obset="age"][data-v="30-44"]', name); cap(pg, f"{name}|ob|step1-age")
            click(pg, "[data-obnext]", name)
            click(pg, '[data-obset="role"][data-v="grad"]', name); cap(pg, f"{name}|ob|step2-role")
            click(pg, "[data-obnext]", name)
            for i, f in enumerate(("career", "study", "skills", "money", "move", "food")):
                click(pg, f'[data-obfocus="{f}"]', name)
                cap(pg, f"{name}|ob|step3-focus{i + 1}")
            click(pg, '[data-obfocus="study"]', name); cap(pg, f"{name}|ob|step3-deselect")
            click(pg, "[data-obnext]", name)
            for a, v in (("rel", "dating"), ("kids", "young"), ("money", "tight"), ("kids", "young")):
                click(pg, f'[data-obset="{a}"][data-v="{v}"]', name); cap(pg, f"{name}|ob|step4-{a}-{v}")
            click(pg, "[data-obnext]", name)
            for v in ("friend", "steady"):
                click(pg, f'[data-obset="tone"][data-v="{v}"]', name); cap(pg, f"{name}|ob|step5-{v}")
            click(pg, "[data-obnext]", name); cap(pg, f"{name}|ob|step6-summary")
            click(pg, "[data-obfinish]", name); cap(pg, f"{name}|ob|finished-plan")
            tabs(pg, f"{name}-after")
        ctx.close()
    b.close()
json.dump(res, open(out, "w"))
print("states:", len(res), "| page errors:", len(errors), "| failed clicks:", len(failed))
for e in (errors + failed)[:8]:
    print("  ", e)
