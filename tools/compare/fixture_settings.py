"""Settings screen: all sections closed and open, each select, the holiday pickers, the category and off-day forms and their errors,
and variants (no profile, notifications on, lock on, a device that has merged, no off days).
Usage: python3 fixture_settings.py out.json PORT   (needs /tmp/dom_js.txt, see README)
Each state is stored as "norm" and "raw", like the other fixtures. Names contain < & and quotes on purpose.
Period names stay plain: they also appear in other screens that are not part of this comparison. The clock is frozen."""
import json, sys
from datetime import date, datetime, timedelta, timezone
from playwright.sync_api import sync_playwright

out, port = sys.argv[1], sys.argv[2]
NOW = datetime(2026, 11, 18, 12, 0, 0, tzinfo=timezone.utc)
MS = int(NOW.timestamp() * 1000)
TODAY = date(2026, 11, 18)
day = lambda n: (TODAY - timedelta(days=n)).isoformat()
H = lambda **k: dict({"created": day(10), "cycles": 3, "freq": {"t": "daily"}, "done": {}, "notes": {}, "cat": "c1"}, **k)

cats = [
    {"id": "c1", "name": "Study & <more>", "color": "#3b82c4", "icon": "📚"},
    {"id": "c2", "name": "Health", "color": "#2f9e6e", "icon": "💪"},
    {"id": "c3", "name": 'Fun "time"', "color": "#e0568a", "icon": ""},
]
habits = [H(id="a", name="Read", type="num", unit="pages", target=10, done={day(1): 12}), H(id="b", name="Walk", type="yes", cat="c2", done={day(1): 1})]
profile = {"name": "Sam <S>", "age": "23-29", "role": "work", "focus": ["move"], "rel": "", "kids": "", "money": "", "tone": "steady", "at": day(5)}
base = {"v5": 1, "weekStart": 1, "weekend": [5, 6], "rollover": 4, "coachOn": True, "promptSeen": True, "goals": [], "profile": profile,
        "place": {"country": "BD", "home": "US"}, "holOff": {"BD|lang": 1}, "holOverride": {"BD|eidfitr|2026": "2026-03-20", "BD|eidfitr|2027": "2027-03-10"},
        "days": {"2026-11-20": {"n": "Trip <away> & co", "k": "holiday"}, "2026-11-21": {"n": "", "k": "off"}}, "grace": {"max": 5, "days": {}},
        "budgets": {"c1": 90}, "prompts": False, "keepDays": 66,
        "a11y": {"contrast": True, "motion": "reduce", "text": 115, "patterns": True, "dyslexic": True}}
mk = lambda **k: {"v": 6, "settings": dict(base, **k), "cats": cats, "habits": habits}
STATES = {
    "main": mk(),
    "plain": mk(profile=None, place={}, days={}, a11y={}, budgets={}, prompts=True, keepDays=30, holOff={}, holOverride={}),
    "coach-off-notify": mk(coachOn=False, notify=True, place={"country": "US"}, weekStart=0, weekend=[6, 0], rollover=0),
    "lock-on": mk(vault={"check": "x"}),
}
DEVICE = {"id": "d1", "name": "", "opts": {}, "last": {"at": MS - 5 * 60000, "from": "Sam's <phone>", "n": 3}, "log": []}
NORM = open("/tmp/dom_js.txt").read()
RAW = '() => document.getElementById("view").innerHTML'
res, errors, failed = {}, [], []


def open_settings(b, name, state):
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True)
    pg = ctx.new_page()
    pg.route("**/fonts.*", lambda r: r.abort())
    pg.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
    pg.clock.set_fixed_time(NOW)
    js = "if(!sessionStorage.getItem('seeded')){localStorage.setItem('habit-tracker-v1',%s);" % json.dumps(json.dumps(state))
    if name == "main":
        js += "localStorage.setItem('habit-tracker-v1-device',%s);" % json.dumps(json.dumps(DEVICE))
    pg.add_init_script(js + "sessionStorage.setItem('seeded','1')}")
    pg.goto(f"http://127.0.0.1:{port}/")
    pg.wait_for_timeout(700)
    pg.locator('.bnav button[data-view="more"]').click()
    pg.locator('[data-view="set"]').first.click()
    pg.wait_for_timeout(200)
    return ctx, pg


def cap(pg, key):
    pg.wait_for_timeout(50)
    res[key] = {"norm": pg.evaluate(NORM), "raw": pg.evaluate(RAW)}


def click(pg, sel, key):
    try:
        pg.locator(sel).first.click(timeout=2000)
        return True
    except Exception:
        failed.append(f"{key}: {sel}")
        return False


def pick(pg, sel, value, key):
    try:
        pg.select_option(sel, value, timeout=2000)
    except Exception:
        failed.append(f"{key}: {sel}={value}")


with sync_playwright() as p:
    b = p.chromium.launch()
    for name, state in STATES.items():
        ctx, pg = open_settings(b, name, state)
        cap(pg, f"{name}|closed")
        for i in range(pg.locator("details[data-sec] > summary").count()):
            pg.locator("details[data-sec] > summary").nth(i).click()
        cap(pg, f"{name}|all-open")
        if name == "main":
            for v in ("6", "0", "1"):
                pick(pg, "#ws", v, name); cap(pg, f"{name}|ws|{v}")
            for v in ("6,0", "5", "5,6"):
                pick(pg, "#wk", v, name); cap(pg, f"{name}|wk|{v}")
            for v in ("0", "3", "6"):
                pick(pg, "#ro", v, name); cap(pg, f"{name}|ro|{v}")
            for v in ("US", "", "BD"):
                pick(pg, "#hcur", v, name); cap(pg, f"{name}|hcur|{v or 'none'}")
            for v in ("", "BD", "US"):
                pick(pg, "#hhome", v, name); cap(pg, f"{name}|hhome|{v or 'none'}")
            for sel, vals in (("#a11ym", ("auto", "full")), ("#a11yt", ("90", "130")), ("#tonesel", ("warm", "friend")), ("#kd", ("7", "90")), ("#gmax", ("3", "10"))):
                for v in vals:
                    pick(pg, sel, v, name); cap(pg, f"{name}|{sel[1:]}|{v}")
            click(pg, "[data-cip]", name); cap(pg, f"{name}|icon-picker-1")
            pg.locator("[data-cip]").nth(1).click(); cap(pg, f"{name}|icon-picker-2")
            click(pg, "[data-cdel]", name); cap(pg, f"{name}|armed-delete")
            click(pg, "[data-offr]", name); cap(pg, f"{name}|offday-range-on")
            click(pg, "#offf .add", name); cap(pg, f"{name}|offday-error")
            click(pg, "[data-offr]", name); cap(pg, f"{name}|offday-range-off")
            click(pg, "#cfm .add", name); cap(pg, f"{name}|category-error-empty")
            pg.fill("#cn", "Health"); click(pg, "#cfm .add", name); cap(pg, f"{name}|category-error-duplicate")
            pg.fill("#cn", "New <cat> & more"); click(pg, "#cfm .add", name); cap(pg, f"{name}|category-added")
            pg.fill("#offd", "2026-11-25"); pg.fill("#offn", "Rest <day>"); click(pg, "#offf .add", name); cap(pg, f"{name}|offday-added")
            click(pg, "[data-offdel]", name); cap(pg, f"{name}|offday-removed")
        ctx.close()
    b.close()
json.dump(res, open(out, "w"))
print("states:", len(res), "| page errors:", len(errors), "| failed clicks:", len(failed))
for e in (errors + failed)[:8]:
    print("  ", e)
