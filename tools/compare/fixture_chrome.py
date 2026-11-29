"""The small pieces around the screens: the header bar for running timers, the More sheet, the Log timeline, Today (rings and chips), Home (rings, the main-task-stopped bar, a
background timer), both goal forms, and the toast (plain, with Undo, with hostile text).
Usage: python3 fixture_chrome.py out.json PORT   (needs /tmp/dom_js.txt, see README)
Each state is stored as "norm" and "raw", like the other fixtures. Names contain < & and quotes on purpose. The clock is frozen."""
import json, re, sys
from datetime import date, datetime, timedelta, timezone
from playwright.sync_api import sync_playwright

out, port = sys.argv[1], sys.argv[2]
NOW = datetime(2026, 11, 18, 12, 0, 0, tzinfo=timezone.utc)
MS = int(NOW.timestamp() * 1000)
TODAY = date(2026, 11, 18)
day = lambda n: (TODAY - timedelta(days=n)).isoformat()
T = day(0)
H = lambda **k: dict({"created": day(30), "cycles": 3, "freq": {"t": "daily"}, "done": {}, "notes": {}, "cat": "c1"}, **k)
cats = [
    {"id": "c1", "name": "Study & <more>", "color": "#3b82c4", "icon": "📚"},
    {"id": "c2", "name": "Health", "color": "#2f9e6e", "icon": "💪"},
    {"id": "c3", "name": 'Fun "time"', "color": "#e0568a", "icon": ""},
]
habits = [
    H(id="tr", name='Deep <work> & "focus"', type="num", unit="minutes", target=90, timer=True, color="#2f9e6e", icon="💻", obj="o3", done={T: 40},
      ent={T: [{"t": "05:30", "d": 1800}, {"t": "13:15", "d": 2700}, {"t": "22:00", "d": 600, "s": "b"}], day(1): [{"t": "09:00", "d": 1500}]}),
    H(id="du", name="Background <task>", type="yes", bg=True, color="#3b82c4", cat="c3", icon="🎧", done={T: 1}, ent={T: [{"t": "13:00", "d": 3600, "s": "b"}]}),
    H(id="rd", name="Read & learn", type="num", unit="pages", target=20, color="#14a3b8", obj="o1", done={T: 22, day(1): 5}),
    H(id="wk", name="Walk", type="yes", color="#e8833a", cat="c2", obj="o2", done={day(1): 1}),
    H(id="ws", name="Wake up", type="time", target="06:30", color="#e0568a", cat="c2", done={T: "06:10"}),
    H(id="zz", name="Not yet", type="yes", color="#7a8a99", cat="c3"),
]
goals = [{"id": "g1", "name": 'Goal <one> & "two"', "desc": "", "status": "active", "created": day(10), "due": "2027-03-01", "obj": [
    {"id": "o1", "name": "Read <10> books", "mode": "num", "target": 10, "cur": 3, "unit": "books", "created": day(10)},
    {"id": "o2", "name": "Finish & done", "mode": "check", "done": False, "created": day(10)},
    {"id": "o3", "name": "Study hours", "mode": "time", "target": 5, "created": day(10)}]}]
pomo = {"on": False, "focus": 25, "short": 5, "long": 15, "every": 4, "n": 0, "nd": T, "bgKeep": True, "phase": "focus", "at": 0, "brk": None, "bgPaused": None}
base = {"v5": 1, "weekStart": 6, "weekend": [5, 6], "rollover": 4, "coachOn": False, "promptSeen": True, "goals": goals, "pomo": pomo}
mk = lambda **s: {"v": 6, "settings": dict(base, **s), "cats": cats, "habits": habits}
DEV = {"id": "dalpha1", "name": "Me", "opts": {"density": "m", "speed": 4, "photo": False}, "last": None, "log": [],
       "devices": {"x1": {"id": "x1", "name": 'Kim\'s <tab> & "pc"', "secret": "s", "last": None}}}
NORM = open("/tmp/dom_js.txt").read()
res, errors, failed = {}, [], []


def open_page(b, name, state, dev=None):
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True)
    pg = ctx.new_page()
    pg.route("**/fonts.*", lambda r: r.abort())
    pg.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
    pg.on("dialog", lambda d: d.accept())
    pg.clock.set_fixed_time(NOW)
    js = "if(!sessionStorage.getItem('seeded')){localStorage.setItem('habit-tracker-v1',%s);" % json.dumps(json.dumps(state))
    if dev:
        js += "localStorage.setItem('habit-tracker-v1-device',%s);" % json.dumps(json.dumps(dev))
    pg.add_init_script(js + "sessionStorage.setItem('seeded','1')}")
    pg.goto(f"http://127.0.0.1:{port}/")
    pg.wait_for_timeout(700)
    return ctx, pg


def cap(pg, key):
    pg.wait_for_timeout(80)
    res[key] = {"norm": pg.evaluate(NORM), "raw": pg.evaluate('() => document.getElementById("view").innerHTML')}


def cap_toast(pg, key):
    pg.wait_for_timeout(80)
    raw = pg.evaluate('() => { const t = document.getElementById("toast"); return t ? t.outerHTML : "(no toast)"; }')
    res[key] = {"norm": re.sub(r"\s+", " ", raw), "raw": raw}


def cap_runbar(pg, key):
    pg.wait_for_timeout(80)
    raw = pg.evaluate('() => document.getElementById("runbar").innerHTML')
    res[key] = {"norm": re.sub(r"\s+", " ", raw), "raw": raw}


def click(pg, sel, key, nth=0):
    try:
        pg.locator(sel).nth(nth).click(timeout=2500)
        return True
    except Exception:
        failed.append(f"{key}: {sel}")
        return False


def nav(pg, view):
    pg.locator(f'.bnav button[data-view="{view}"]').click()
    pg.wait_for_timeout(150)


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx, pg = open_page(b, "main", mk())
    cap(pg, "today")
    for attr, label in (("data-tsort", "sort"), ("data-tcat", "category")):
        vals = pg.eval_on_selector_all(f"[{attr}]", "(els, a) => els.map(e => e.getAttribute(a))", attr)
        for v in vals:
            click(pg, f'[{attr}="{v}"]', f"{label}={v}"); cap(pg, f"today|{label}={v or 'all'}")
    click(pg, '[data-tcat=""]', "reset-category")
    nav(pg, "home"); cap(pg, "home")
    nav(pg, "day"); cap(pg, "log-with-timeline")
    click(pg, '[data-nav="-1"]', "prev-day"); cap(pg, "log-previous-day")
    click(pg, '[data-nav="-1"]', "prev-day-2"); cap(pg, "log-two-days-back-no-timers")
    nav(pg, "more"); cap(pg, "more-sheet")
    nav(pg, "plan"); click(pg, '[data-ptab="goals"]', "goals"); cap(pg, "goals")
    click(pg, "[data-xgnew]", "xgnew"); cap(pg, "goals-new-goal-form")
    click(pg, "[data-xgnew]", "xgnew-cancel")
    click(pg, '[data-xgopen="g1"]', "xgopen"); click(pg, '[data-xonew="g1"]', "xonew"); cap(pg, "goals-new-objective-form")
    ctx.close()
    # the "main task stopped" bar and a background timer on Home
    ctx, pg = open_page(b, "orphan", mk(bg={"id": "du", "at": MS - 600000}, orph=MS - 600000))
    nav(pg, "home"); cap(pg, "home-main-task-stopped-bar")
    click(pg, "[data-xorphyes]", "orphyes"); cap(pg, "home-after-keep")
    ctx.close()
    ctx, pg = open_page(b, "orphan2", mk(bg={"id": "du", "at": MS - 600000}, orph=MS - 600000))
    nav(pg, "home"); click(pg, "[data-xorphno]", "orphno"); cap(pg, "home-after-stop-it")
    ctx.close()
    ctx, pg = open_page(b, "bg", mk(bg={"id": "du", "at": MS - 30000}))
    nav(pg, "home"); cap(pg, "home-background-running")
    ctx.close()
    # the compact bar in the header (above every tab except Today): a running timer with and without a pomodoro round, a break, a background timer, the stopped-main-task question
    P_FOCUS = dict(pomo, on=True, phase="focus", at=MS - 300000)
    BARS = {
        "runbar-main-timer": dict(run={"id": "tr", "at": MS - 754000}),
        "runbar-main-timer-pomodoro-focus": dict(run={"id": "tr", "at": MS - 754000}, pomo=P_FOCUS),
        "runbar-break": dict(pomo=dict(pomo, on=True, phase="break", brk={"kind": "short", "until": MS + 120000, "over": False, "habit": "tr"})),
        "runbar-break-over": dict(pomo=dict(pomo, on=True, phase="break", brk={"kind": "short", "until": MS - 1000, "over": True, "habit": "tr"})),
        "runbar-background": dict(bg={"id": "du", "at": MS - 30000}),
        "runbar-main-and-background": dict(run={"id": "tr", "at": MS - 754000}, bg={"id": "du", "at": MS - 30000}),
        "runbar-main-stopped-question": dict(bg={"id": "du", "at": MS - 600000}, orph=MS - 600000),
        "runbar-nothing": dict(),
    }
    for name, extra in BARS.items():
        ctx, pg = open_page(b, name, mk(**extra))
        nav(pg, "day"); cap_runbar(pg, name)
        ctx.close()
    # toasts: plain, with Undo, and with hostile text
    ctx, pg = open_page(b, "toast1", mk())
    nav(pg, "more"); click(pg, '[data-view="set"]', "set"); click(pg, 'details[data-sec="bak"] > summary', "bak")
    click(pg, '[data-exp="json"]', "export"); cap_toast(pg, "toast-plain")
    click(pg, 'details[data-sec="test"] > summary', "test"); click(pg, "[data-clear]", "clear"); cap_toast(pg, "toast-with-undo")
    click(pg, "[data-undo]", "undo"); cap_toast(pg, "toast-after-undo")
    ctx.close()
    ctx, pg = open_page(b, "toast2", mk(), DEV)
    pg.locator("#avatar").click(); pg.wait_for_timeout(200)
    click(pg, '[data-pa="forget"]', "forget"); cap_toast(pg, "toast-hostile-device-name")
    ctx.close()
    b.close()
json.dump(res, open(out, "w"))
print("states:", len(res), "| page errors:", len(errors), "| failed clicks:", len(failed))
for e in (errors + failed)[:10]:
    print("  ", e)
