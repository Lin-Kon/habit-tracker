"""Habits screen: every view mode and sort, the edit panel of every habit and its switches, the new-habit form, reorder mode,
collapsing, empty states. Usage: python3 fixture_habits.py out.json PORT   (needs /tmp/dom_js.txt, see README)
Each state is stored as "norm" and "raw", like fixture_reports.py. Names contain < & and quotes on purpose.
Period names stay plain: the old "by <period>" text was never escaped, so a hostile period name would differ by design.
settings.v5 must be set, or the app resets weekStart to Saturday on load. The clock is frozen, so both builds see the same day and the same new-habit id."""
import json, sys
from datetime import date, datetime, timedelta, timezone
from playwright.sync_api import sync_playwright

out, port = sys.argv[1], sys.argv[2]
NOW = datetime(2026, 11, 18, 12, 0, 0, tzinfo=timezone.utc)
TODAY = date(2026, 11, 18)
day = lambda n: (TODAY - timedelta(days=n)).isoformat()
H = lambda **k: dict({"created": day(10), "cycles": 3, "freq": {"t": "daily"}, "done": {}, "notes": {}, "cat": "c1"}, **k)

cats = [
    {"id": "c1", "name": "Study", "color": "#3b82c4", "icon": "📚"},
    {"id": "c2", "name": "Health & <body>", "color": "#2f9e6e", "icon": "💪"},
    {"id": "c3", "name": "Fun", "color": "#e0568a", "icon": "🎬"},
    {"id": "c4", "name": "Unused", "color": "#7a8a99", "icon": "📌"},
]
slots = [{"id": "a", "name": "Am <1>", "by": "morning"}, {"id": "b", "name": "Pm", "by": "evening"}]
habits = [
    H(id="grp", name='Group <A> & "b"', type="group", color="#2f9e6e", icon="🎓"),
    H(id="k1", name="Grammar", type="num", unit="minutes", target=45, tiny=10, timer=True, color="#8b5cf6", parent="grp", by="morning"),
    H(id="k2", name="Vocabulary", type="yes", color="#e8833a", parent="grp"),
    H(id="n1", name="Read & learn", type="num", unit='pages & "x"', target=20, color="#14a3b8", icon="📖", desc="Some <b>detail</b> & more",
      obj="o1", bg=True, by="morning", mpu=2),
    H(id="t1", name="Wake <up>", type="time", target="06:30", color="#e0568a", cat="c2", holPause=True),
    H(id="y1", name="Meditate", type="yes", color="#8b5cf6", cat="c2", slots=slots, need=2),
    H(id="s1", name="Water", type="num", unit="glasses", target=8, color="#14a3b8", cat="c2", slots=slots),
    H(id="w1", name="Run", type="num", unit="minutes", target=30, color="#2f9e6e", cat="c2", freq={"t": "weekly", "n": 3}, weekPause=True),
    H(id="d1", name="Journal", type="yes", color="#3b82c4", freq={"t": "days", "days": [0, 2, 4]}, by="evening"),
    H(id="wd", name="Plan the day", type="yes", color="#b7860b", freq={"t": "weekdays"}, by="afternoon", mpu=10),
    H(id="we", name="Long walk", type="yes", color="#7a8a99", cat="c2", freq={"t": "weekends"}),
    H(id="tv", name="TV episodes", type="num", unit="episodes", mpu=40, color="#e0568a", cat="c3", timer=True),
    H(id="e5", name="Ends in five", type="yes", color="#3b82c4", created=day(60), cycles=1),
    H(id="e0", name="Ends today", type="yes", color="#3b82c4", created=day(65), cycles=1),
    H(id="e1", name="Ends tomorrow", type="yes", color="#3b82c4", created=day(64), cycles=1),
    H(id="ec", name="Cycle complete", type="yes", color="#3b82c4", created=day(70), cycles=1),
    H(id="fu", name="Starts later", type="yes", color="#3b82c4", created=day(-3), cat="c3"),
    H(id="ar", name="Archived one", type="yes", color="#7a8a99", archived=True, done={day(2): 1}),
    H(id="ag", name="Old group", type="group", color="#7a8a99", archived=True),
    H(id="ak", name="Old kid", type="yes", color="#7a8a99", parent="ag", archived=True),
]
goals = [
    {"id": "g1", "name": 'Goal <one> & "two"', "desc": "", "status": "active", "created": day(10), "obj": [
        {"id": "o1", "name": "Read <10> books", "mode": "num", "target": 10, "cur": 3, "unit": "books", "created": day(10)},
        {"id": "o2", "name": "Finish & done", "mode": "check", "done": False, "created": day(10)}]},
    {"id": "g2", "name": "No objectives", "desc": "", "status": "active", "created": day(10), "obj": []},
]
settings = lambda **k: dict({"v5": 1, "weekStart": 1, "weekend": [5, 6], "rollover": 4, "coachOn": False, "promptSeen": True, "goals": goals, "place": {"country": "BD"}}, **k)
STATES = {
    "main": {"v": 6, "settings": settings(), "cats": cats, "habits": habits},
    "sat-no-place": {"v": 6, "settings": settings(weekStart=6, place={}), "cats": cats, "habits": habits},
    "no-goals": {"v": 6, "settings": settings(goals=[]), "cats": cats, "habits": habits},
    "no-habits": {"v": 6, "settings": settings(), "cats": cats, "habits": []},
}
NORM = open("/tmp/dom_js.txt").read()
RAW = '() => document.getElementById("view").innerHTML'
res, errors, failed = {}, [], []


def open_habits(b, name, state):
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True)
    pg = ctx.new_page()
    pg.route("**/fonts.*", lambda r: r.abort())
    pg.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
    pg.clock.set_fixed_time(NOW)
    pg.add_init_script("if(!sessionStorage.getItem('seeded')){localStorage.setItem('habit-tracker-v1',%s);sessionStorage.setItem('seeded','1')}" % json.dumps(json.dumps(state)))
    pg.goto(f"http://127.0.0.1:{port}/")
    pg.wait_for_timeout(700)
    pg.locator('.bnav button[data-view="plan"]').click()
    pg.locator('[data-ptab="hab"]').click()
    pg.wait_for_timeout(200)
    return ctx, pg


def cap(pg, key):
    pg.wait_for_timeout(60)
    res[key] = {"norm": pg.evaluate(NORM), "raw": pg.evaluate(RAW)}


def click(pg, sel, key):
    try:
        pg.locator(sel).first.click(timeout=2000)
    except Exception:
        failed.append(f"{key}: {sel}")


with sync_playwright() as p:
    b = p.chromium.launch()
    for name, state in STATES.items():
        ctx, pg = open_habits(b, name, state)
        cap(pg, f"{name}|start")
        ids = [h["id"] for h in state["habits"]]
        if name == "main":
            sorts = pg.eval_on_selector_all("#hvsort option", "els => els.map(e => e.value)")
            for mode in ("list", "cards", "compact"):
                click(pg, f'[data-xhvm="{mode}"]', f"{name}|{mode}")
                for s in sorts:
                    pg.select_option("#hvsort", s)
                    cap(pg, f"{name}|{mode}|{s}")
            click(pg, '[data-xhvm="list"]', name)
            pg.select_option("#hvsort", "manual")
        if name in ("main", "sat-no-place", "no-goals"):
            for hid in ids if name == "main" else ["n1", "d1", "y1", "grp", "w1"]:
                click(pg, f'[data-edit="{hid}"]', f"{name}|edit|{hid}")
                cap(pg, f"{name}|edit|{hid}")
                click(pg, f'[data-edit="{hid}"]', f"{name}|close|{hid}")
        if name == "main":
            click(pg, '[data-edit="n1"]', "n1")
            click(pg, '[data-rm="n1"]', "armed")
            cap(pg, "main|n1|armed-delete")
            click(pg, 'details[data-sec="icn1"] summary', "icons")
            cap(pg, "main|n1|icons-open")
            for f in ("days", "weekly", "weekdays", "days"):
                pg.select_option('[data-f="freq"][data-id="n1"]', f)
                cap(pg, f"main|n1|freq-{f}")
            click(pg, '[data-ed="3"]', "weekday-toggle")
            click(pg, '[data-ed="5"]', "weekday-toggle")
            cap(pg, "main|n1|weekdays-toggled")
            click(pg, '[data-edit="n1"]', "n1")
            click(pg, '[data-hall]', "collapse-all")
            cap(pg, "main|collapsed-all")
            click(pg, '[data-hall]', "expand-all")
            click(pg, '[data-hcc="c1"]', "collapse-c1")
            cap(pg, "main|collapsed-c1")
            click(pg, '[data-hcc="c1"]', "expand-c1")
            click(pg, '[data-reorder]', "reorder")
            cap(pg, "main|reorder")
            click(pg, '[data-reorder]', "reorder-done")
        if name in ("main", "no-habits"):
            click(pg, '[data-newtoggle]', f"{name}|new")
            cap(pg, f"{name}|new-form")
            if name == "main":
                for t in ("num", "time", "group", "yes"):
                    pg.select_option("#t", t)
                    cap(pg, f"{name}|new-form|{t}")
                click(pg, "#f .add", "submit-empty")
                cap(pg, f"{name}|new-form|error-empty")
                pg.fill("#n", "Read & learn")
                click(pg, "#f .add", "submit-dup")
                cap(pg, f"{name}|new-form|error-duplicate")
                pg.select_option("#t", "num")
                pg.fill("#n", "Brand <new>")
                pg.fill("#u", "reps")
                pg.fill("#g", "5")
                click(pg, "#f .add", "submit-ok")
                cap(pg, f"{name}|new-form|added")
        ctx.close()
    b.close()
json.dump(res, open(out, "w"))
print("states:", len(res), "| page errors:", len(errors), "| failed clicks:", len(failed))
for e in (errors + failed)[:8]:
    print("  ", e)
