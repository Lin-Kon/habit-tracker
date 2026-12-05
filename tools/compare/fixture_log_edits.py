"""Every action on the Log tab, one at a time, and what each one did.
Usage: python3 fixture_log_edits.py out.json PORT   (needs /tmp/dom_js.txt, see README)
After each action the fixture stores the screen ("norm" and "raw" HTML), the data the Log changes (each habit's values, skipped days, timer entries and notes; the
collapsed sections, hidden-done switch, dismissed prompts and grace days), the live value of every field on the screen, and the toasts the action showed
(the coach's lines and the grace-day messages included). Typed amounts are part of it: a number, zero, a negative number, nothing, for one value a day and for sessions.
The clock is frozen, so dates, ids and logged minutes are the same in both builds."""
import json, re, sys
from datetime import date, datetime, timedelta, timezone
from playwright.sync_api import sync_playwright

out, port = sys.argv[1], sys.argv[2]
NOW = datetime(2026, 11, 18, 12, 0, 0, tzinfo=timezone.utc)
TODAY = date(2026, 11, 18)
day = lambda n: (TODAY - timedelta(days=n)).isoformat()
T = day(0)
H = lambda **k: dict({"created": day(30), "cycles": 3, "freq": {"t": "daily"}, "done": {}, "notes": {}, "cat": "c1", "type": "yes"}, **k)
cats = [{"id": "c1", "name": "Study & <more>", "color": "#3b82c4", "icon": "📚"}, {"id": "c2", "name": "Health", "color": "#2f9e6e", "icon": "💪"},
        {"id": "c3", "name": "Fun", "color": "#e0568a", "icon": "🎬"}]
slots = [{"id": "a", "name": "Am", "by": "morning"}, {"id": "b", "name": "Pm", "by": "evening"}]
habits = [
    H(id="y", name="Read & <learn>", type="yes"),
    H(id="grp", name="Group G", type="group", color="#2f9e6e"),
    H(id="k1", name="Grammar", type="yes", parent="grp"),
    H(id="k2", name="Vocabulary", type="yes", parent="grp"),
    H(id="n", name="Pages", type="num", unit="pages", target=20, tiny=5, color="#14a3b8"),
    H(id="nt", name="Deep work", type="num", unit="minutes", target=60, tiny=10, timer=True, color="#2f9e6e", cat="c2"),
    H(id="t", name="Wake up", type="time", target="06:30", color="#e0568a", cat="c2"),
    H(id="s", name="Meditate", type="yes", slots=slots, need=2, color="#8b5cf6", cat="c2"),
    H(id="sn", name="Water", type="num", unit="glasses", target=8, slots=slots, color="#14a3b8", cat="c2"),
    H(id="sk", name="Skippable", type="yes", color="#7a8a99", cat="c3"),
    H(id="w", name="Run", type="num", unit="minutes", target=30, freq={"t": "weekly", "n": 3}, color="#2f9e6e", cat="c2"),
    H(id="mc", name="Missed yesterday", type="yes", color="#e8833a", cat="c3", done={day(2): 1, day(3): 1, day(4): 1, day(5): 1}),
    H(id="bd", name="Budgeted", type="num", unit="minutes", target=60, color="#3b82c4", done={T: 45}),
]
profile = {"name": "Sam", "age": "23-29", "role": "work", "focus": ["move"], "rel": "", "kids": "", "money": "", "tone": "warm", "at": day(5)}
base = {"v5": 1, "weekStart": 1, "weekend": [5, 6], "rollover": 4, "coachOn": True, "promptSeen": True, "goals": [], "profile": profile, "prompts": True,
        "budgets": {"c1": 30}, "grace": {"max": 5, "days": {}}}
mk = lambda **s: {"v": 6, "settings": dict(base, **s), "cats": cats, "habits": habits}
WATCH = """window.__toasts = []; (() => { const d = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  Object.defineProperty(Element.prototype, 'innerHTML', { configurable: true, get: d.get, set(v) { if (this.id === 'toast') window.__toasts.push(String(v).replace(/<[^>]+>/g, '')); d.set.call(this, v); } }); })();"""
NORM = open("/tmp/dom_js.txt").read()
DATA = """async () => { const m = await import('/js/state.js'); const s = m.state;
  return JSON.stringify({ habits: s.habits.map(h => [h.id, h.done, h.skip || null, h.ent || null, h.notes]), collapsed: s.settings.collapsed, hideDone: s.settings.hideDone,
    dismissed: s.settings.dismissed || null, grace: s.settings.grace, rest: s.settings.rest, days: s.settings.days }); }"""
FIELDS = """() => [...document.querySelectorAll('#view input, #view select, #view textarea')].map(e => ([e.id, e.dataset.id, e.dataset.d, e.dataset.slot, e.dataset.note !== undefined ? 'note' : ''].filter(Boolean).join('/') || e.type) + ':' + (e.type === 'checkbox' ? e.checked : e.value))"""
res, errors, failed = {}, [], []


def open_log(b, name, state):
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True)
    pg = ctx.new_page()
    pg.route("**/fonts.*", lambda r: r.abort())
    pg.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
    pg.on("dialog", lambda d: d.accept())
    pg.clock.set_fixed_time(NOW)
    pg.add_init_script("if(!sessionStorage.getItem('seeded')){localStorage.setItem('habit-tracker-v1',%s);sessionStorage.setItem('seeded','1')}" % json.dumps(json.dumps(state)) + ";" + WATCH)
    pg.goto(f"http://127.0.0.1:{port}/")
    pg.wait_for_timeout(700)
    pg.locator('.bnav button[data-view="day"]').click(); pg.wait_for_timeout(150)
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


def click(pg, key, sel, nth=0):
    try:
        pg.locator(sel).nth(nth).click(timeout=2500)
    except Exception as e:
        failed.append(f"{key}: {sel} ({str(e)[:50]})")
    cap(pg, key)


def typed(pg, key, sel, value, nth=0):
    try:
        loc = pg.locator(sel).nth(nth)
        loc.fill(value); loc.dispatch_event("change")
    except Exception as e:
        failed.append(f"{key}: {sel} ({str(e)[:50]})")
    cap(pg, key)


def chk(hid, slot=None, d=T):
    return f'button.chk[data-id="{hid}"][data-d="{d}"]' + (f'[data-slot="{slot}"]' if slot else "")


def num(hid, slot=None, d=T):
    return f'input[type="number"][data-id="{hid}"][data-d="{d}"]' + (f'[data-slot="{slot}"]' if slot else "")


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx, pg = open_log(b, "main", mk())
    cap(pg, "start")
    # ---- check habits off and on: one value a day, a group's sub-habits, sessions
    click(pg, "yes habit: done", chk("y")); click(pg, "yes habit: undone", chk("y"))
    click(pg, "group: first sub-habit", chk("k1")); click(pg, "group: second sub-habit (group done)", chk("k2")); click(pg, "group: first undone", chk("k1"))
    click(pg, "sessions: first", chk("s", "a")); click(pg, "sessions: second (done)", chk("s", "b")); click(pg, "sessions: first undone", chk("s", "a"))
    # ---- typed amounts
    for v in ("12", "25", "0", "-3", "7.5", ""):
        typed(pg, f"amount={v!r}", num("n"), v)
    for v in ("3", "-2", "0", "5", ""):
        typed(pg, f"session amount a={v!r}", num("sn", "a"), v)
    typed(pg, "session amount b=4", num("sn", "b"), "4")
    typed(pg, "session amount a=4 (done)", num("sn", "a"), "4")
    for v in ("06:10", "07:30", ""):
        typed(pg, f"time={v!r}", f'input[type="time"][data-id="t"][data-d="{T}"]', v)
    # ---- small steps
    click(pg, "small step: number habit", '[data-tiny="n"]')
    click(pg, "small step: timed habit adds an entry", '[data-tiny="nt"]')
    # ---- skip a day, from a habit's More panel
    click(pg, "more panel: open", '[data-nt="sk"]')
    click(pg, "skip", '[data-skip="sk"]'); click(pg, "unskip", '[data-skip="sk"]')
    click(pg, "more panel: open (done habit)", '[data-nt="y"]')
    click(pg, "yes habit done again", chk("y"))
    click(pg, "skip a done habit (its value goes)", '[data-skip="y"]')
    # ---- a private note
    typed(pg, "note", 'input[data-note][data-id="y"]', "private <note> & more")
    typed(pg, "note cleared", 'input[data-note][data-id="y"]', "")
    # ---- sections
    click(pg, "collapse category", '[data-cc="c1"]'); click(pg, "expand category", '[data-cc="c1"]')
    click(pg, "collapse group", '[data-gc="grp"]'); click(pg, "expand group", '[data-gc="grp"]')
    click(pg, "hide done: on", "[data-hide]"); click(pg, "hide done: off", "[data-hide]")
    # ---- prompts
    click(pg, "dismiss prompt 1", "[data-pdis]"); click(pg, "dismiss prompt 2", "[data-pdis]")
    # ---- grace day: open, use, undo
    click(pg, "grace: open the choices", "[data-gopen]")
    click(pg, "grace: used (medical)", '[data-guse="medical"]')
    click(pg, "grace: undone", "[data-gundo]")
    click(pg, "grace: open again", "[data-gopen]"); click(pg, "grace: close", "[data-gopen]")
    # ---- another day
    click(pg, "previous day", '[data-nav="-1"]')
    click(pg, "previous day: yes habit done", chk("y", None, day(1)))
    typed(pg, "previous day: amount", num("n", None, day(1)), "9")
    click(pg, "previous day: back to today", "[data-today]")
    ctx.close()
    # ---- no grace days left, and a day that has one already
    ctx, pg = open_log(b, "grace-none", mk(grace={"max": 1, "days": {day(5): "work"}}))
    cap(pg, "grace none left: start")
    click(pg, "grace none left: open", "[data-gopen]")
    click(pg, "grace none left: try to use one", '[data-guse="personal"]')
    ctx.close()
    # ---- coach off: no encouraging line; prompts off: no prompt
    ctx, pg = open_log(b, "quiet", mk(coachOn=False, prompts=False))
    cap(pg, "quiet: start")
    click(pg, "quiet: yes habit done", chk("y")); click(pg, "quiet: small step", '[data-tiny="n"]')
    ctx.close()
    # ---- all habits of the day done: the coach's closing line
    ctx, pg = open_log(b, "finish", mk(budgets={}, prompts=False))
    for key, sel in (("y", chk("y")), ("k1", chk("k1")), ("k2", chk("k2")), ("s a", chk("s", "a")), ("s b", chk("s", "b")), ("sk", chk("sk")), ("mc", chk("mc"))):
        click(pg, f"finish: {key}", sel)
    typed(pg, "finish: pages", num("n"), "20"); typed(pg, "finish: water a", num("sn", "a"), "4"); typed(pg, "finish: water b", num("sn", "b"), "4")
    typed(pg, "finish: wake up", f'input[type="time"][data-id="t"][data-d="{T}"]', "06:00")
    click(pg, "finish: small step on the timed habit", '[data-tiny="nt"]')
    ctx.close()
    b.close()
json.dump(res, open(out, "w"))
print("states:", len(res), "| page errors:", len(errors), "| failed:", len(failed))
for e in (errors + failed)[:14]:
    print("  ", e)