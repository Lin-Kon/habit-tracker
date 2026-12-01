"""Every action on the Settings tab (and the two off-day buttons on the Log), one at a time, and what each one did.
Usage: python3 fixture_settings_edits.py out.json PORT   (needs /tmp/dom_js.txt, see README)
After each action the fixture stores the screen ("norm" and "raw" HTML), the resulting settings and categories and the category of every habit (read from the
live state), the live value of every field on the screen, and the toasts that action showed. Bad input is part of it: an empty or taken category name, a period
name or time that overlaps its neighbour, an off-day range that is too long or too far ahead, deleting the last category.
The clock is frozen, so dates, ids and the one-year limit are the same in both builds."""
import json, re, sys
from datetime import date, datetime, timedelta, timezone
from playwright.sync_api import sync_playwright

out, port = sys.argv[1], sys.argv[2]
NOW = datetime(2026, 11, 18, 12, 0, 0, tzinfo=timezone.utc)
TODAY = date(2026, 11, 18)
day = lambda n: (TODAY - timedelta(days=n)).isoformat()
H = lambda **k: dict({"created": day(10), "cycles": 3, "freq": {"t": "daily"}, "done": {}, "notes": {}, "cat": "c1", "type": "yes"}, **k)
cats = [
    {"id": "c1", "name": "Study & <more>", "color": "#3b82c4", "icon": "📚"},
    {"id": "c2", "name": "Health", "color": "#2f9e6e", "icon": "💪"},
    {"id": "c3", "name": 'Fun "time"', "color": "#e0568a", "icon": ""},
]
habits = [H(id="a", name="Read"), H(id="b", name="Walk", cat="c2"), H(id="c", name="Play", cat="c3"), H(id="d", name="Game", cat="c3"),
          H(id="t", name="Timed", type="num", unit="minutes", timer=True, ent={day(40): [{"t": "09:00", "d": 600}], day(1): [{"t": "09:30", "d": 900}]})]
profile = {"name": "Sam", "age": "23-29", "role": "work", "focus": ["move"], "rel": "", "kids": "", "money": "", "tone": "steady", "at": day(5)}
base = {"v5": 1, "weekStart": 1, "weekend": [5, 6], "rollover": 4, "coachOn": True, "promptSeen": True, "goals": [], "profile": profile,
        "place": {"country": "BD", "home": "US"}, "holOff": {"BD|lang": 1}, "holOverride": {}, "days": {"2026-11-20": {"n": "Trip <away>", "k": "holiday"}},
        "grace": {"max": 5, "days": {}}, "budgets": {"c1": 90}, "prompts": True, "keepDays": 30, "a11y": {}}
mk = lambda **s: {"v": 6, "settings": dict(base, **s), "cats": cats, "habits": habits}
WATCH = """window.__toasts = []; (() => { const d = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  Object.defineProperty(Element.prototype, 'innerHTML', { configurable: true, get: d.get, set(v) { if (this.id === 'toast') window.__toasts.push(String(v).replace(/<[^>]+>/g, '')); d.set.call(this, v); } }); })();"""
NORM = open("/tmp/dom_js.txt").read()
DATA = """async () => { const m = await import('/js/state.js'); const s = m.state;
  const st = { ...s.settings }; delete st.account;   /* a random id, made at load */
  return JSON.stringify({ settings: st, cats: s.cats, habitCats: s.habits.map(h => [h.id, h.cat]), ents: s.habits.map(h => [h.id, h.ent || null]) }); }"""
FIELDS = """() => [...document.querySelectorAll('#view input, #view select, #view textarea')].map(e => ([e.id, e.dataset.cf, e.dataset.cid, e.dataset.pi, e.dataset.pf, e.dataset.bud, e.dataset.hon, e.dataset.hdate].filter(Boolean).join('/') || e.type) + ':' + (e.type === 'checkbox' ? e.checked : e.value))"""
res, errors, failed = {}, [], []


def open_settings(b, name, state, **ctxopts):
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, **ctxopts)
    pg = ctx.new_page()
    pg.route("**/fonts.*", lambda r: r.abort())
    pg.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
    pg.on("dialog", lambda d: d.accept())
    pg.clock.set_fixed_time(NOW)
    pg.add_init_script("if(!sessionStorage.getItem('seeded')){localStorage.setItem('habit-tracker-v1',%s);sessionStorage.setItem('seeded','1')}" % json.dumps(json.dumps(state)) + ";" + WATCH)
    pg.goto(f"http://127.0.0.1:{port}/")
    pg.wait_for_timeout(700)
    pg.locator('.bnav button[data-view="more"]').click(); pg.locator('[data-view="set"]').first.click()
    pg.wait_for_timeout(150)
    for i in range(pg.locator("details[data-sec] > summary").count()):
        pg.locator("details[data-sec] > summary").nth(i).click()
    pg.evaluate("() => { window.__mark = 0; }")
    return ctx, pg


def cap(pg, key):
    pg.wait_for_timeout(90)
    n = pg.evaluate("() => window.__toasts.length")
    toasts = pg.evaluate("(from) => window.__toasts.slice(from)", pg.evaluate("() => window.__mark"))
    pg.evaluate("(n) => { window.__mark = n; }", n)
    data, fields = pg.evaluate(DATA), json.dumps(pg.evaluate(FIELDS), ensure_ascii=False)
    tail = "\n@@data@@" + data + "\n@@fields@@" + fields + "\n@@toasts@@" + json.dumps(toasts, ensure_ascii=False)
    res[key] = {"norm": pg.evaluate(NORM) + tail, "raw": pg.evaluate('() => document.getElementById("view").innerHTML') + tail}


def pick(pg, key, sel, value):
    try:
        pg.select_option(sel, value, timeout=2500)
    except Exception as e:
        failed.append(f"{key}: {sel}={value} ({str(e)[:50]})")
    cap(pg, key)


def text(pg, key, sel, value, nth=0):
    try:
        loc = pg.locator(sel).nth(nth)
        loc.fill(value); loc.dispatch_event("change")
    except Exception as e:
        failed.append(f"{key}: {sel} ({str(e)[:50]})")
    cap(pg, key)


def check(pg, key, sel, on, nth=0):
    try:
        pg.locator(sel).nth(nth).set_checked(on, timeout=2500)
    except Exception as e:
        failed.append(f"{key}: {sel} ({str(e)[:50]})")
    cap(pg, key)


def click(pg, key, sel, nth=0):
    try:
        pg.locator(sel).nth(nth).click(timeout=2500)
    except Exception as e:
        failed.append(f"{key}: {sel} ({str(e)[:50]})")
    cap(pg, key)


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx, pg = open_settings(b, "main", mk())
    cap(pg, "start")
    # ---- preferences
    for v in ("6", "0", "1"): pick(pg, f"week start={v}", "#ws", v)
    for v in ("6,0", "5", "5,6"): pick(pg, f"weekend={v}", "#wk", v)
    for v in ("0", "3", "6", "4"): pick(pg, f"new day starts={v}", "#ro", v)
    for v in ("3", "10", "5"): pick(pg, f"grace days={v}", "#gmax", v)
    for v in ("7", "90", "30", "66"): pick(pg, f"keep entries={v}", "#kd", v)
    for v in ("warm", "friend"): pick(pg, f"coach tone={v}", "#tonesel", v)
    check(pg, "prompts=off", "#prm", False); check(pg, "prompts=on", "#prm", True)
    click(pg, "coach=off", "[data-coachtoggle]"); click(pg, "coach=on", "[data-coachtoggle]")
    # ---- accessibility
    check(pg, "a11y contrast=on", "#a11yc", True)
    for v in ("full", "reduce", "auto"): pick(pg, f"a11y motion={v}", "#a11ym", v)
    for v in ("130", "90", "100"): pick(pg, f"a11y text={v}", "#a11yt", v)
    check(pg, "a11y patterns=on", "#a11yp", True); check(pg, "a11y dyslexia=on", "#a11yd", True)
    check(pg, "a11y contrast=off", "#a11yc", False); check(pg, "a11y patterns=off", "#a11yp", False)
    # ---- holidays
    for v in ("US", "", "BD"): pick(pg, f"holidays country={v or 'none'}", "#hcur", v)
    for v in ("", "BD", "US"): pick(pg, f"holidays home={v or 'none'}", "#hhome", v)
    check(pg, "holiday off", "[data-hon]", False); check(pg, "holiday on", "[data-hon]", True)
    text(pg, "holiday date ok", "[data-hdate]", "2026-03-20")
    text(pg, "holiday date wrong year", "[data-hdate]", "2025-03-20")
    text(pg, "holiday date ok again", "[data-hdate]", "2026-03-21")
    text(pg, "holiday date cleared", "[data-hdate]", "")
    # ---- times of day: names and starts, valid and not
    text(pg, "period name ok", '[data-pi="1"][data-pf="name"]', "Early")
    text(pg, "period name empty", '[data-pi="1"][data-pf="name"]', "")
    text(pg, "period name taken", '[data-pi="1"][data-pf="name"]', "evening")
    text(pg, "period start ok", '[data-pi="2"][data-pf="from"]', "13:00")
    text(pg, "period start too early", '[data-pi="2"][data-pf="from"]', "05:10")
    text(pg, "period start too late", '[data-pi="2"][data-pf="from"]', "20:50")
    text(pg, "last period start ok", '[data-pi="4"][data-pf="from"]', "22:00")
    text(pg, "last period start too late", '[data-pi="4"][data-pf="from"]', "23:50")
    # ---- categories
    click(pg, "icon picker open", "[data-cip]")
    click(pg, "icon picked", '[data-cic][data-v="🎯"]')
    click(pg, "icon picker open again", "[data-cip]", 2)
    click(pg, "icon picker closed", "[data-cip]", 2)
    text(pg, "category name empty", '[data-cf="name"]', "", 1)
    text(pg, "category name taken", '[data-cf="name"]', " study & <more> ", 1)
    text(pg, "category name ok", '[data-cf="name"]', "Fitness <new>", 1)
    text(pg, "category colour", '[data-cf="color"]', "#112233", 1)
    text(pg, "budget set", '[data-bud="c2"]', "120")
    text(pg, "budget removed (zero)", '[data-bud="c1"]', "0")
    text(pg, "budget removed (negative)", '[data-bud="c2"]', "-5")
    pg.fill("#cn", ""); click(pg, "add category empty", "#cfm .add")
    pg.fill("#cn", " STUDY & <more> "); click(pg, "add category taken", "#cfm .add")
    pg.fill("#cn", "Reading <club>"); click(pg, "add category ok", "#cfm .add")
    click(pg, "delete category tap 1", "[data-cdel]", 2)
    click(pg, "delete category tap 2 (its habits move)", "[data-cdel]", 2)
    click(pg, "delete next category tap 1", "[data-cdel]", 1)
    click(pg, "delete next category tap 2", "[data-cdel]", 1)
    click(pg, "delete next category tap 1 (3rd)", "[data-cdel]", 1)
    click(pg, "delete next category tap 2 (3rd)", "[data-cdel]", 1)
    click(pg, "delete the last category tap 1", "[data-cdel]", 0)
    click(pg, "delete the last category tap 2", "[data-cdel]", 0)
    # ---- off days
    def offday(key, d1, d2=None, kind="off", name=""):
        pg.fill("#offd", d1)
        if d2 is not None:
            if pg.locator("#offtowrap").evaluate("e => e.hidden"):
                pg.locator("[data-offr]").click()
            pg.fill("#offd2", d2)
        elif not pg.locator("#offtowrap").evaluate("e => e.hidden"):
            pg.locator("[data-offr]").click()
        pg.select_option("#offk", kind); pg.fill("#offn", name)
        click(pg, key, "#offf .add")
    offday("off day: no date", "")
    offday("off day: one date", "2026-11-25", None, "holiday", "Rest <day> & more")
    offday("off day: range of three", "2026-12-01", "2026-12-03", "off", "Trip")
    offday("off day: end before start", "2026-12-10", "2026-12-05")
    offday("off day: too far ahead", "2027-12-01", "2027-12-02")
    offday("off day: range over 31 days", "2026-12-01", "2027-01-15")
    offday("off day: range with no end", "2026-12-01", "")
    offday("off day: exactly 31 days", "2026-12-10", "2027-01-09")
    click(pg, "off day removed", "[data-offdel]")
    ctx.close()
    # ---- notifications: refused (the default in a headless browser) and allowed
    ctx, pg = open_settings(b, "notify-default", mk())
    click(pg, "notifications: ask", "[data-notify]"); pg.wait_for_timeout(300); cap(pg, "notifications: after the answer")
    ctx.close()
    ctx, pg = open_settings(b, "notify-granted", mk(), permissions=["notifications"])
    click(pg, "notifications on", "[data-notify]"); pg.wait_for_timeout(300); cap(pg, "notifications on: after the answer")
    click(pg, "notifications off", "[data-notifyoff]")
    ctx.close()
    # ---- the two off-day buttons on the Log
    ctx, pg = open_settings(b, "log", mk())
    pg.locator('.bnav button[data-view="day"]').click(); pg.wait_for_timeout(150)
    click(pg, "log: make today an off day", "[data-offtoggle]")
    click(pg, "log: make it a working day again", "[data-offtoggle]")
    click(pg, "log: next day", '[data-nav="1"]'); click(pg, "log: day after", '[data-nav="1"]')
    click(pg, "log: remove the trip day", "[data-offdel]")
    ctx.close()
    b.close()
json.dump(res, open(out, "w"))
print("states:", len(res), "| page errors:", len(errors), "| failed:", len(failed))
for e in (errors + failed)[:14]:
    print("  ", e)
