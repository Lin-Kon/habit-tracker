"""Calendar screen: every scope in week and month mode, day detail on holidays and ordinary days, stepping to both limits,
other week starts, no holidays, no habits. Usage: python3 fixture_calendar.py out.json PORT   (needs /tmp/dom_js.txt, see README)
Each state is stored as "norm" and "raw", like the other fixtures. Names contain < & and quotes on purpose.
settings.v5 must be set, or the app resets weekStart to Saturday on load. The clock is frozen, so both builds see the same day."""
import json, sys
from datetime import date, datetime, timedelta, timezone
from playwright.sync_api import sync_playwright

out, port = sys.argv[1], sys.argv[2]
NOW = datetime(2026, 11, 18, 12, 0, 0, tzinfo=timezone.utc)
TODAY = date(2026, 11, 18)
day = lambda n: (TODAY - timedelta(days=n)).isoformat()
H = lambda **k: dict({"created": day(40), "cycles": 3, "freq": {"t": "daily"}, "done": {}, "notes": {}, "cat": "c1"}, **k)
dense = lambda n, mod, val=1: {day(i): val for i in range(0, n) if (i * 5 + 2) % mod != 0}

cats = [
    {"id": "c1", "name": "Study", "color": "#3b82c4", "icon": "📚"},
    {"id": "c2", "name": "Health & <body>", "color": "#2f9e6e", "icon": "💪"},
    {"id": "c3", "name": "Fun", "color": "#e0568a", "icon": "🎬"},
    {"id": "c4", "name": "Unused", "color": "#7a8a99", "icon": "📌"},
]
slots = [{"id": "a", "name": "Am", "by": "morning"}, {"id": "b", "name": "Pm", "by": "evening"}]
habits = [
    H(id="grp", name='Group <A> & "b"', type="group", color="#2f9e6e", icon="🎓"),
    H(id="k1", name="Grammar", type="num", unit="minutes", target=45, tiny=10, color="#8b5cf6", parent="grp", done={**dense(30, 3, 50), day(1): 20, day(2): 5}),
    H(id="k2", name="Vocabulary", type="yes", color="#e8833a", parent="grp", done=dense(30, 4)),
    H(id="n1", name="Read & learn", type="num", unit='pages & "x"', target=20, color="#14a3b8", icon="📖", done=dense(30, 3, 22), skip={day(4): 1, day(5): 1}),
    H(id="t1", name="Wake <up>", type="time", target="06:30", color="#e0568a", cat="c2", done={day(i): "06:%02d" % (10 + i * 3 % 50) for i in range(0, 25) if i % 4}),
    H(id="y1", name="Meditate", type="yes", color="#8b5cf6", cat="c2", slots=slots, need=2, done={day(i): {"a": 1, "b": 1} if i % 2 else {"a": 1} for i in range(0, 14)}),
    H(id="s1", name="Water", type="num", unit="glasses", target=8, color="#14a3b8", cat="c2", slots=slots, done={day(i): {"a": 3, "b": 2} for i in range(0, 10)}),
    H(id="w1", name="Run", type="num", unit="minutes", target=30, color="#2f9e6e", cat="c2", freq={"t": "weekly", "n": 3}, done={day(0): 35, day(2): 40, day(3): 10, day(9): 30}),
    H(id="d1", name="Journal", type="yes", color="#3b82c4", freq={"t": "days", "days": [0, 2, 4]}, done=dense(30, 3)),
    H(id="wd", name="Plan the day", type="yes", color="#b7860b", freq={"t": "weekdays"}, done=dense(30, 3)),
    H(id="we", name="Long walk", type="yes", color="#7a8a99", cat="c2", freq={"t": "weekends"}, done={day(4): 1, day(5): 1}),
    H(id="tv", name="TV episodes", type="num", unit="episodes", mpu=40, color="#e0568a", cat="c3", done=dense(12, 2, 2)),
    H(id="new", name="Started recently", type="yes", color="#3b82c4", created=day(6), done={day(1): 1, day(3): 1}),
    H(id="old", name="Cycle ended", type="yes", color="#3b82c4", created=day(70), cycles=1, done={day(8): 1}),
    H(id="fu", name="Starts later", type="yes", color="#3b82c4", created=day(-3), cat="c3"),
    H(id="ar", name="Archived one", type="yes", color="#7a8a99", archived=True, done={day(2): 1}),
]
own_days = {"2026-11-17": {"n": "Trip <away> & co", "k": "holiday"}, "2026-11-14": {"n": "Rest day", "k": "off"}}
settings = lambda **k: dict({"v5": 1, "weekStart": 1, "weekend": [5, 6], "rollover": 4, "coachOn": False, "promptSeen": True, "goals": [],
                             "place": {"country": "US", "home": "BD"}, "days": own_days}, **k)
STATES = {
    "main": {"v": 6, "settings": settings(), "cats": cats, "habits": habits},
    "sat-start": {"v": 6, "settings": settings(weekStart=6), "cats": cats, "habits": habits},
    "sun-start-no-holidays": {"v": 6, "settings": settings(weekStart=0, place={}, days={}), "cats": cats, "habits": habits},
    "no-habits": {"v": 6, "settings": settings(), "cats": cats, "habits": []},
}
NORM = open("/tmp/dom_js.txt").read()
RAW = '() => document.getElementById("view").innerHTML'
res, errors, failed = {}, [], []


def open_calendar(b, name, state):
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True)
    pg = ctx.new_page()
    pg.route("**/fonts.*", lambda r: r.abort())
    pg.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
    pg.clock.set_fixed_time(NOW)
    pg.add_init_script("if(!sessionStorage.getItem('seeded')){localStorage.setItem('habit-tracker-v1',%s);sessionStorage.setItem('seeded','1')}" % json.dumps(json.dumps(state)))
    pg.goto(f"http://127.0.0.1:{port}/")
    pg.wait_for_timeout(700)
    pg.locator('.bnav button[data-view="plan"]').click()
    pg.locator('[data-ptab="cal"]').click()
    pg.wait_for_timeout(200)
    return ctx, pg


def cap(pg, key):
    pg.wait_for_timeout(40)
    res[key] = {"norm": pg.evaluate(NORM), "raw": pg.evaluate(RAW)}


def click(pg, sel, key):
    try:
        pg.locator(sel).first.click(timeout=2000)
        return True
    except Exception:
        failed.append(f"{key}: {sel}")
        return False


def walk(pg, name, mode, step):
    """Step to the limit in one direction, capturing the first two steps and the last state (its button is disabled)."""
    for i in range(40):
        btn = pg.locator(f'[data-cnav="{step}"]').first
        if btn.is_disabled():
            break
        btn.click()
        if i < 2:
            cap(pg, f"{name}|{mode}|walk{step}|{i + 1}")
    cap(pg, f"{name}|{mode}|walk{step}|limit")


with sync_playwright() as p:
    b = p.chromium.launch()
    for name, state in STATES.items():
        ctx, pg = open_calendar(b, name, state)
        cap(pg, f"{name}|start")
        if name == "no-habits":
            ctx.close()
            continue
        click(pg, '[data-cmode="month"]', name)
        cap(pg, f"{name}|month")
        click(pg, '[data-calpick="2026-11-18"]', name)
        cap(pg, f"{name}|month|pick-today")
        click(pg, '[data-cmode="week"]', name)
        if name == "main":
            scopes = pg.eval_on_selector_all("#calScope option", "els => els.map(e => e.value)")
            for sv in scopes:
                pg.select_option("#calScope", sv)
                cap(pg, f"{name}|{sv}|week")
                click(pg, '[data-cmode="month"]', name)
                cap(pg, f"{name}|{sv}|month")
                for d in ("2026-11-18", "2026-11-11", "2026-11-17", "2026-11-14"):
                    click(pg, f'[data-calpick="{d}"]', f"{name}|{sv}|{d}")
                    cap(pg, f"{name}|{sv}|pick|{d}")
                click(pg, '[data-cmode="week"]', name)
            pg.select_option("#calScope", "all")
            for mode in ("week", "month"):
                click(pg, f'[data-cmode="{mode}"]', name)
                walk(pg, name, mode, "-1")
                click(pg, "[data-ctoday]", name)
                cap(pg, f"{name}|{mode}|today-button")
                walk(pg, name, mode, "1")
                click(pg, "[data-ctoday]", name)
                if mode == "month":
                    click(pg, '[data-cnav="1"]', name)
                    click(pg, '[data-calpick="2026-12-16"]', name)
                    cap(pg, f"{name}|month|pick-home-holiday")
                    click(pg, "[data-ctoday]", name)
        ctx.close()
    b.close()
json.dump(res, open(out, "w"))
print("states:", len(res), "| page errors:", len(errors), "| failed clicks:", len(failed))
for e in (errors + failed)[:8]:
    print("  ", e)
