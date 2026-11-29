"""Every edit a person can make on the Habits tab, one at a time, and what each one did: the screen, the resulting data, and the toasts shown.
Usage: python3 fixture_habit_edits.py out.json PORT   (needs /tmp/dom_js.txt, see README)
After each action the fixture stores the screen ("norm" and "raw" HTML) and the habit data read from the live state (name, description, unit, goal, small step,
frequency, sessions, timer, background, objective, group, colour, icon, archived, cycles, the running timers, collapsing, the list view), plus the toasts
shown by that action. Bad input is part of it (an empty or taken name, a small step as big as the goal, a one-name session list).
The clock is frozen, so ids and logged minutes are the same in both builds."""
import json, re, sys
from datetime import date, datetime, timedelta, timezone
from playwright.sync_api import sync_playwright

out, port = sys.argv[1], sys.argv[2]
NOW = datetime(2026, 11, 18, 12, 0, 0, tzinfo=timezone.utc)
MS = int(NOW.timestamp() * 1000)
TODAY = date(2026, 11, 18)
day = lambda n: (TODAY - timedelta(days=n)).isoformat()
H = lambda **k: dict({"created": day(10), "cycles": 3, "freq": {"t": "daily"}, "done": {}, "notes": {}, "cat": "c1"}, **k)
cats = [{"id": "c1", "name": "Study", "color": "#3b82c4", "icon": "📚"}, {"id": "c2", "name": "Health & <body>", "color": "#2f9e6e", "icon": "💪"}, {"id": "c3", "name": "Fun", "color": "#e0568a", "icon": "🎬"}]
slots = [{"id": "a", "name": "Am", "by": "morning"}, {"id": "b", "name": "Pm", "by": "evening"}]
habits = [
    H(id="grp", name="Group G", type="group", color="#2f9e6e"),
    H(id="k1", name="Grammar", type="num", unit="minutes", target=45, timer=True, color="#8b5cf6", parent="grp"),
    H(id="k2", name="Vocabulary", type="yes", color="#e8833a", parent="grp"),
    H(id="n1", name="Read", type="num", unit="pages", target=20, tiny=5, color="#14a3b8", icon="📖", obj="o1", bg=True, done={day(1): 12}),
    H(id="t1", name="Wake up", type="time", target="06:30", color="#e0568a", cat="c2"),
    H(id="y1", name="Meditate", type="yes", color="#8b5cf6", cat="c2", slots=slots, need=2),
    H(id="w1", name="Run", type="num", unit="minutes", target=30, color="#2f9e6e", cat="c2", freq={"t": "weekly", "n": 3}),
    H(id="d1", name="Journal", type="yes", color="#3b82c4", freq={"t": "days", "days": [0, 2, 4]}, by="evening"),
    H(id="tr", name="Deep work", type="num", unit="minutes", target=90, timer=True, color="#2f9e6e"),
    H(id="du", name="Background", type="yes", bg=True, color="#e8833a", cat="c3"),
    H(id="pl", name="Plain", type="yes", color="#7a8a99", cat="c3"),
    H(id="tk", name="Taken name", type="yes", color="#7a8a99", cat="c3"),
    H(id="e5", name="Ends in five", type="yes", color="#3b82c4", created=day(60), cycles=1),
]
goals = [{"id": "g1", "name": "Goal one", "desc": "", "status": "active", "created": day(10), "obj": [
    {"id": "o1", "name": "Read ten books", "mode": "num", "target": 10, "cur": 3, "unit": "books", "created": day(10)},
    {"id": "o2", "name": "Finish it", "mode": "check", "done": False, "created": day(10)}]}]
pomo = {"on": False, "focus": 25, "short": 5, "long": 15, "every": 4, "n": 0, "nd": day(0), "bgKeep": True, "phase": None, "at": 0, "brk": None, "bgPaused": None}
base = {"v5": 1, "weekStart": 1, "weekend": [5, 6], "rollover": 4, "coachOn": False, "promptSeen": True, "goals": goals, "pomo": pomo, "place": {"country": "US"}}
mk = lambda **s: {"v": 6, "settings": dict(base, **s), "cats": cats, "habits": habits}
WATCH = """window.__toasts = []; (() => { const d = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  Object.defineProperty(Element.prototype, 'innerHTML', { configurable: true, get: d.get, set(v) { if (this.id === 'toast') window.__toasts.push(String(v).replace(/<[^>]+>/g, '')); d.set.call(this, v); } }); })();"""
NORM = open("/tmp/dom_js.txt").read()
DATA = """async () => { const m = await import('/js/state.js'); const s = m.state;
  return JSON.stringify({ habits: s.habits, hv: s.settings.hv, hcollapsed: s.settings.hcollapsed, run: s.settings.run, bg: s.settings.bg, orph: s.settings.orph, ivs: s.settings.ivs }); }"""
FIELDS = """() => [...document.querySelectorAll('#view input, #view select, #view textarea')].map(e => (e.dataset.f || e.id || e.dataset.slby || e.type) + (e.dataset.id ? '@' + e.dataset.id : '') + ':' + (e.type === 'checkbox' ? e.checked : e.value))"""
res, errors, failed = {}, [], []


def open_page(b, name, state):
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True)
    pg = ctx.new_page()
    pg.route("**/fonts.*", lambda r: r.abort())
    pg.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
    pg.on("dialog", lambda d: d.accept())
    pg.clock.set_fixed_time(NOW)
    pg.add_init_script("if(!sessionStorage.getItem('seeded')){localStorage.setItem('habit-tracker-v1',%s);sessionStorage.setItem('seeded','1')}" % json.dumps(json.dumps(state)) + ";" + WATCH)
    pg.goto(f"http://127.0.0.1:{port}/")
    pg.wait_for_timeout(700)
    pg.locator('.bnav button[data-view="plan"]').click(); pg.locator('[data-ptab="hab"]').click()
    pg.wait_for_timeout(200)
    pg.evaluate("() => { window.__mark = 0; }")
    return ctx, pg


def cap(pg, key):
    pg.wait_for_timeout(90)
    n = pg.evaluate("() => window.__toasts.length")
    toasts = pg.evaluate("(from) => window.__toasts.slice(from)", pg.evaluate("() => window.__mark"))
    pg.evaluate("(n) => { window.__mark = n; }", n)
    data = pg.evaluate(DATA)
    # what the fields show right now: a value put back into a field is a property, so it is not in the HTML
    fields = json.dumps(pg.evaluate(FIELDS), ensure_ascii=False)
    tail = "\n@@data@@" + data + "\n@@fields@@" + fields + "\n@@toasts@@" + json.dumps(toasts, ensure_ascii=False)
    res[key] = {"norm": pg.evaluate(NORM) + tail, "raw": pg.evaluate('() => document.getElementById("view").innerHTML') + tail}


def f(hid, name):
    return f'[data-f="{name}"][data-id="{hid}"]'


def edit(pg, hid):
    if not pg.locator(f(hid, "name")).count():
        try:
            pg.locator(f'[data-edit="{hid}"]').first.click(timeout=2500)
        except Exception:
            failed.append(f"open panel {hid}")
    pg.wait_for_timeout(60)


def do(pg, key, hid, field, how, value=None):
    """One edit on a field of a habit's panel, then capture. how: type, pick, check."""
    edit(pg, hid)
    try:
        sel = f(hid, field)
        if how == "type":
            pg.fill(sel, value); pg.locator(sel).dispatch_event("change")
        elif how == "pick":
            pg.select_option(sel, value, timeout=2500)
        elif how == "check":
            pg.set_checked(sel, value, timeout=2500)
    except Exception as e:
        failed.append(f"{key}: {field} ({str(e)[:60]})")
    cap(pg, key)


def click(pg, key, sel, hid=None):
    if hid:
        edit(pg, hid)
    try:
        pg.locator(sel).first.click(timeout=2500)
    except Exception:
        failed.append(f"{key}: {sel}")
    cap(pg, key)


with sync_playwright() as p:
    b = p.chromium.launch()
    # ---- one long session of edits on ordinary habits
    ctx, pg = open_page(b, "main", mk())
    cap(pg, "start")
    for v in ("", "Taken name", "  Reading <new> & more  ", "Plain"):
        do(pg, f"n1|name={v!r}", "n1", "name", "type", v)
    for v in ("Some <details> & more", ""):
        do(pg, f"n1|desc={v!r}", "n1", "desc", "type", v)
    for v in ("pages & co", ""):
        do(pg, f"n1|unit={v!r}", "n1", "unit", "type", v)
    for v in ("", "-5", "20", "99", "3"):
        do(pg, f"n1|tiny={v!r}", "n1", "tiny", "type", v)
    for v in ("30", "-5"):
        do(pg, f"n1|target={v!r}", "n1", "target", "type", v)
    for v in ("5", "0"):
        do(pg, f"n1|mpu={v!r}", "n1", "mpu", "type", v)
    do(pg, "n1|cat=c2", "n1", "cat", "pick", "c2")
    do(pg, "n1|parent=grp", "n1", "parent", "pick", "grp")
    do(pg, "n1|parent=none", "n1", "parent", "pick", "")
    for v in ("days", "weekly", "weekdays", "weekends", "daily"):
        do(pg, f"n1|freq={v}", "n1", "freq", "pick", v)
    for v in ("morning", ""):
        do(pg, f"n1|by={v!r}", "n1", "by", "pick", v)
    for v in ("o2", "", "o1"):
        do(pg, f"n1|obj={v!r}", "n1", "obj", "pick", v)
    do(pg, "n1|timer=on", "n1", "timer", "check", True)
    do(pg, "n1|timer=off", "n1", "timer", "check", False)
    do(pg, "n1|bg=off", "n1", "bg", "check", False)
    do(pg, "n1|bg=on", "n1", "bg", "check", True)
    do(pg, "n1|holPause=on", "n1", "holPause", "check", True)
    do(pg, "n1|holPause=off", "n1", "holPause", "check", False)
    # weekly habit
    for v in ("0", "9", "-3", "3"):
        do(pg, f"w1|fn={v!r}", "w1", "fn", "type", v)
    do(pg, "w1|weekPause=on", "w1", "weekPause", "check", True)
    do(pg, "w1|freq=daily", "w1", "freq", "pick", "daily")
    do(pg, "w1|freq=weekly-again", "w1", "freq", "pick", "weekly")
    # time-of-day habit
    for v in ("07:15", ""):
        do(pg, f"t1|target={v!r}", "t1", "target", "type", v)
    # sessions
    for v in ("Solo", "Am, Am", "Am, Noon, Pm"):
        do(pg, f"y1|slots={v!r}", "y1", "slots", "type", v)
    for v in ("0", "9", "2"):
        do(pg, f"y1|need={v!r}", "y1", "need", "type", v)
    edit(pg, "y1")
    sb = pg.locator('[data-slby][data-id="y1"]')
    try:
        sb.first.select_option("evening"); cap(pg, "y1|slot1-by=evening")
        sb.first.select_option(""); cap(pg, "y1|slot1-by=none")
    except Exception:
        failed.append("slot deadline")
    do(pg, "y1|slots=cleared", "y1", "slots", "type", "")
    # a timer habit gets several sessions: the timer is turned off
    do(pg, "k1|slots='Am, Pm'", "k1", "slots", "type", "Am, Pm")
    # group: category cascades to the sub-habits
    do(pg, "grp|cat=c3", "grp", "cat", "pick", "c3")
    # buttons on the panel: colour, icon, weekdays, extend the cycle
    click(pg, "n1|icons-open", 'details[data-sec="icn1"] summary', "n1")
    try:
        pg.locator('[data-ec="n1"]').nth(3).click(timeout=2500)
    except Exception:
        failed.append("colour")
    cap(pg, "n1|colour-4th")
    for v in ("📚", ""):
        click(pg, f"n1|icon={v!r}", f'[data-hic="n1"][data-v="{v}"]', "n1")
    for w in (3, 5, 3):
        click(pg, f"d1|weekday-toggle={w}", f'[data-ed="{w}"][data-id="d1"]', "d1")
    click(pg, "e5|extend-cycle", '[data-extend="e5"]', "e5")
    # archive, restore, delete (two taps)
    click(pg, "grp|archive", '[data-arch="grp"]', "grp")
    edit(pg, "grp") if pg.locator('[data-edit="grp"]').count() else None
    click(pg, "grp|restore", '[data-arch="grp"]', "grp")
    click(pg, "grp|delete-tap-1", '[data-rm="grp"]', "grp")
    click(pg, "grp|delete-tap-2", '[data-rm="grp"]', "grp")
    click(pg, "pl|delete-tap-1", '[data-rm="pl"]', "pl")
    click(pg, "pl|armed-then-edit-closes", '[data-edit="pl"]')
    # the list itself: collapsing and the view
    click(pg, "list|collapse-c1", '[data-hcc="c1"]')
    click(pg, "list|collapse-all", '[data-hall="collapse"]')
    click(pg, "list|expand-all", '[data-hall="expand"]')
    for m in ("cards", "compact", "list"):
        click(pg, f"list|mode={m}", f'[data-xhvm="{m}"]')
    pg.select_option("#hvsort", "az"); cap(pg, "list|sort=az")
    pg.select_option("#hvsort", "streak"); cap(pg, "list|sort=streak")
    ctx.close()
    # ---- a running timer: turning the timer off, or giving the habit several sessions, stops it
    for name, steps in (("timer-off", [("tr|timer=off-while-running", "tr", "timer", "check", False)]),
                        ("sessions", [("tr|slots-while-running", "tr", "slots", "type", "Am, Pm")])):
        ctx, pg = open_page(b, name, mk(run={"id": "tr", "at": MS - 600000}))
        cap(pg, f"{name}|start")
        for key, hid, field, how, v in steps:
            do(pg, key, hid, field, how, v)
        ctx.close()
    # ---- a running background timer: turning "can run in the background" off stops it
    ctx, pg = open_page(b, "bg-off", mk(run={"id": "tr", "at": MS - 600000}, bg={"id": "du", "at": MS - 300000}))
    cap(pg, "bg-off|start")
    do(pg, "du|bg=off-while-running", "du", "bg", "check", False)
    ctx.close()
    # ---- adding a habit
    ctx, pg = open_page(b, "add", mk())
    pg.locator("[data-newtoggle]").click(); pg.wait_for_timeout(100)
    pg.fill("#n", "Brand <new>"); pg.select_option("#t", "num"); pg.fill("#u", "reps"); pg.fill("#g", "5")
    pg.locator("#f .add").click(); cap(pg, "add|numeric-habit")
    ctx.close()
    b.close()
json.dump(res, open(out, "w"))
print("states:", len(res), "| page errors:", len(errors), "| failed:", len(failed))
for e in (errors + failed)[:12]:
    print("  ", e)
