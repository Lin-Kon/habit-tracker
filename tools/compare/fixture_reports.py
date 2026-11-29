"""Reports screen, every scope x range, plus special states. Usage: python3 fixture_reports.py out.json PORT
Captures two strings per state: "norm" (whitespace-normalised, the comparison bar) and "raw" (exact innerHTML, stricter).
Names contain < & and quotes on purpose, so a value escaped twice, or not at all, shows up as a difference.
settings.v5 must be set, or the app resets weekStart to Saturday on load. The clock is frozen, so both builds see the same day."""
import json, sys
from datetime import date, datetime, timedelta, timezone
from playwright.sync_api import sync_playwright

out, port = sys.argv[1], sys.argv[2]
NOW = datetime(2026, 11, 18, 12, 0, 0, tzinfo=timezone.utc)
MS = int(NOW.timestamp() * 1000)
TODAY = date(2026, 11, 18)
day = lambda n: (TODAY - timedelta(days=n)).isoformat()

H = lambda **k: dict({"created": day(70), "cycles": 3, "freq": {"t": "daily"}, "done": {}, "notes": {}, "cat": "c1"}, **k)
dense = lambda n, mod, val=1, skip=0: {day(i): val for i in range(skip, n) if (i * 7 + n) % mod != 0}

cats = [
    {"id": "c1", "name": "Study", "color": "#3b82c4", "icon": "📚"},
    {"id": "c2", "name": "Health & <body>", "color": "#2f9e6e", "icon": "💪"},
    {"id": "c3", "name": "Fun", "color": "#e0568a", "icon": "🎬"},
    {"id": "c4", "name": "Unused", "color": "#7a8a99", "icon": "📌"},
]
slots = [{"id": "a", "name": "Am", "by": "morning"}, {"id": "b", "name": "Pm", "by": "evening"}]
habits = [
    H(id="grp", name='English <BCS> & "co"', type="group", color="#2f9e6e", icon="🎓"),
    H(id="k1", name="Grammar", type="num", unit="minutes", target=45, tiny=10, color="#8b5cf6", parent="grp", done=dense(60, 4, 30)),
    H(id="k2", name="Vocabulary", type="yes", color="#e8833a", parent="grp", done=dense(60, 3)),
    H(id="grp2", name="Empty group", type="group", color="#b7860b"),
    H(id="n1", name="Read & learn", type="num", unit='pages & "x"', target=20, color="#14a3b8", icon="📖", desc="Some <b>detail</b> & more",
      done=dense(60, 3, 18), notes={day(1): "Good <session>", day(2): {"c": "x"}, day(3): "Another"}, skip={day(5): 1, day(6): 1}),
    H(id="n0", name="Never logged", type="num", unit="reps", color="#7a8a99"),
    H(id="t1", name="Wake <up>", type="time", target="06:30", color="#e0568a", cat="c2", done={day(i): "0%d:%02d" % (5 + i % 3, (i * 11) % 60) for i in range(0, 40) if i % 5}),
    H(id="t0", name="Dinner", type="time", target="21:00", color="#66736c", cat="c2"),
    H(id="y1", name="Meditate", type="yes", mpu=10, color="#8b5cf6", cat="c2", done=dense(50, 3), created=day(50)),
    H(id="w1", name="Run", type="num", unit="minutes", target=30, color="#2f9e6e", cat="c2", freq={"t": "weekly", "n": 3}, done=dense(60, 2, 35)),
    H(id="d1", name="Journal", type="yes", color="#3b82c4", freq={"t": "days", "days": [0, 2, 4]}, done=dense(60, 3)),
    H(id="s1", name="Water", type="num", unit="glasses", target=8, color="#14a3b8", cat="c2", slots=slots,
      done={day(i): {"a": 2, "b": 3} for i in range(0, 20)}),
    H(id="tr", name="Deep work", type="num", unit="minutes", target=90, timer=True, color="#2f9e6e", cat="c1",
      ent={day(0): [{"t": "05:30", "d": 1800, "man": 1}, {"t": "13:15", "d": 2700}, {"t": "", "d": 600, "c": 1}],
           day(1): [{"t": "22:00", "d": 3600}], day(3): [{"t": "09:00", "d": 1500}, {"t": "17:30", "d": 1200}]}),
    H(id="tv", name="TV episodes", type="num", unit="episodes", mpu=40, color="#e0568a", cat="c3", done=dense(40, 2, 2)),
    H(id="du", name="Background task", type="yes", bg=True, color="#e8833a", cat="c3", done=dense(30, 4)),
    H(id="ar", name="Archived one", type="yes", color="#7a8a99", archived=True, done=dense(30, 2)),
]
ivs = [
    {"h": "tr", "a": MS - 3 * 3600000, "b": MS - 2 * 3600000, "s": "p"},
    {"h": "du", "a": MS - 150 * 60000, "b": MS - 90 * 60000, "s": "b"},
    {"h": "k1", "a": MS - 20 * 864e5, "b": MS - 20 * 864e5 + 3600000, "s": "p"},
    {"h": "du", "a": MS - 20 * 864e5 + 1800000, "b": MS - 20 * 864e5 + 5400000, "s": "b"},
]
settings = lambda **k: dict({"v5": 1, "weekStart": 1, "weekend": [5, 6], "rollover": 4, "coachOn": False, "promptSeen": True, "goals": [], "ivs": ivs}, **k)
STATES = {
    "main": {"v": 6, "settings": settings(), "cats": cats, "habits": habits},
    "weekstart-sat": {"v": 6, "settings": settings(weekStart=6), "cats": cats, "habits": habits},
    "no-overlap": {"v": 6, "settings": settings(ivs=[]), "cats": cats, "habits": habits},
    "no-habits": {"v": 6, "settings": settings(), "cats": cats, "habits": []},
    "only-archived": {"v": 6, "settings": settings(), "cats": cats, "habits": [habits[-1]]},
}
NORM = open("/tmp/dom_js.txt").read()
RAW = '() => document.getElementById("view").innerHTML'
res, errors = {}, []


def open_reports(b, name, state):
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True)
    pg = ctx.new_page()
    pg.route("**/fonts.*", lambda r: r.abort())
    pg.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
    pg.clock.set_fixed_time(NOW)
    pg.add_init_script("if(!sessionStorage.getItem('seeded')){localStorage.setItem('habit-tracker-v1',%s);sessionStorage.setItem('seeded','1')}" % json.dumps(json.dumps(state)))
    pg.goto(f"http://127.0.0.1:{port}/")
    pg.wait_for_timeout(700)
    pg.locator('.bnav button[data-view="insights"]').click()
    pg.wait_for_timeout(200)
    return ctx, pg


def cap(pg, key):
    pg.wait_for_timeout(60)
    res[key] = {"norm": pg.evaluate(NORM), "raw": pg.evaluate(RAW)}


with sync_playwright() as p:
    b = p.chromium.launch()
    for name, state in STATES.items():
        ctx, pg = open_reports(b, name, state)
        cap(pg, f"{name}|start")
        if name in ("main", "weekstart-sat"):
            scopes = pg.eval_on_selector_all("#scope option", "els => els.map(e => e.value)")
            for sv in scopes if name == "main" else ["all"]:
                pg.select_option("#scope", sv)
                for r in (7, 30, 90, 0):
                    if pg.locator(f'[data-rng="{r}"]').count():
                        pg.locator(f'[data-rng="{r}"]').click()
                    cap(pg, f"{name}|{sv}|{r}")
        if name == "main":
            pg.select_option("#scope", "all")
            pg.locator('[data-rng="30"]').click()
            for sec in ("rh", "rc", "rg"):
                pg.locator(f'summary:has-text("By {dict(rh="habit", rc="category", rg="group")[sec]}")').click()
            pg.locator('[data-rng="90"]').click()
            cap(pg, "main|all|sections-open")
            pg.locator('summary:has-text("Summary")').first.click()
            pg.locator('[data-rng="7"]').click()
            cap(pg, "main|all|summary-closed")
        ctx.close()
    b.close()
json.dump(res, open(out, "w"))
print("states:", len(res), "| page errors:", len(errors))
for e in errors[:5]:
    print("  ", e)
