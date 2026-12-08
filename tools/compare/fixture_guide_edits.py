"""Every action on the Guide tab, one at a time, and what each one did.
Usage: python3 fixture_guide_edits.py out.json PORT   (needs /tmp/dom_js.txt, see README)
Covers: the starter plan (hide, show hidden, show again, add one, add everything), the weekly reflection, the coach settings (tone, on and off), the questionnaire
(stepping, stopping, finishing with and without answers, the limit of five focus areas), "Remove my profile" and its Undo, and the first-run prompt on the Log
(whose "Not now" button has no handler: the fixture records that it does nothing).
After each action the fixture stores the screen ("norm" and "raw" HTML), the data the Guide changes (profile, promptSeen, coachOn, the plan, reflections, rough and
rest days, and each habit WITHOUT its id: ids are made from a random number), the live value of every field on the screen, and the toasts the action showed.
Habit ids and category ids are random, so the plan is recorded as "skip" or "<habit>". The clock is frozen, so dates are the same in both builds.
settings.v5 must be set, or the app resets weekStart to Saturday on load."""
import json, re, sys
from datetime import date, datetime, timedelta, timezone
from playwright.sync_api import sync_playwright

out, port = sys.argv[1], sys.argv[2]
NOW = datetime(2026, 11, 18, 12, 0, 0, tzinfo=timezone.utc)
TODAY = date(2026, 11, 18)
day = lambda n: (TODAY - timedelta(days=n)).isoformat()
H = lambda **k: dict({"created": day(10), "cycles": 3, "freq": {"t": "daily"}, "done": {}, "notes": {}, "cat": "health", "type": "yes"}, **k)
profile = lambda **k: dict({"name": "Sam <S>", "age": "23-29", "role": "work", "focus": ["move", "food", "fun"], "rel": "partnered", "kids": "none", "money": "ok", "tone": "steady", "at": day(5)}, **k)
ws = "2026-11-14"   # the week that holds the frozen day, for a start on Saturday
base = lambda **k: dict({"v5": 1, "weekStart": 6, "weekend": [5, 6], "rollover": 4, "coachOn": True, "promptSeen": False, "goals": [], "profile": profile(), "plan": {},
                         "badges": {}, "reflections": {}}, **k)
mk = lambda s, h=None: {"v": 6, "settings": s, "cats": None, "habits": [] if h is None else h}
# "Water" already exists, so the plan shows its suggestion as added and offers no button for it
PLAN_HABITS = [H(id="w", name="Drink water", type="num", unit="glasses", target=8), H(id="r", name="Read", type="num", unit="pages", cat="study")]
STATES = {
    "plan": mk(base(), PLAN_HABITS),
    "dirty": mk(base(plan={"m_walk": "skip", "f_veg": "someid"}, reflections={ws: "Kept <this> & that", "2026-11-07": "Last"}, rough={day(0): 1, day(3): 2}, rest={day(3): ["w"]}, goals=[{"id": "g1", "name": "G", "status": "active", "created": day(5), "obj": []}]), PLAN_HABITS),
    "intro": mk(base(profile=None), []),
    "locked": mk(base(vault={"check": "x"}, reflections={ws: {"iv": "a", "ct": "b"}}), PLAN_HABITS),
}
WATCH = """window.__toasts = []; (() => { const d = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  Object.defineProperty(Element.prototype, 'innerHTML', { configurable: true, get: d.get, set(v) { if (this.id === 'toast') window.__toasts.push(String(v).replace(/<[^>]+>/g, '')); d.set.call(this, v); } }); })();"""
NORM = open("/tmp/dom_js.txt").read()
DATA = """async () => { const m = await import('/js/state.js'); const s = m.state, st = s.settings, cn = id => (s.cats.find(c => c.id === id) || {}).name;
  const plan = {}; Object.keys(st.plan || {}).forEach(k => { plan[k] = st.plan[k] === 'skip' ? 'skip' : '<habit>'; });
  return JSON.stringify({ profile: st.profile, promptSeen: st.promptSeen, coachOn: st.coachOn, plan, reflections: st.reflections, rough: st.rough, rest: st.rest, goals: st.goals.length,
    cats: s.cats.map(c => [c.name, c.color, c.icon]),
    habits: s.habits.map(h => [h.name, h.type, h.step || null, cn(h.cat), h.freq, h.by || null, h.unit || null, h.target || null, h.tiny || null, h.icon || null, h.desc || null, h.slots ? h.slots.map(x => [x.name, x.by]) : null, h.created, h.cycles, h.color]) }); }"""
FIELDS = """() => [...document.querySelectorAll('#view input, #view select, #view textarea')].map(e => ([e.id, e.dataset.refl, e.dataset.obset].filter(Boolean).join('/') || e.type) + ':' + (e.type === 'checkbox' ? e.checked : e.value))"""
res, errors, failed = {}, [], []


def open_guide(b, name, state, via="more"):
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True)
    pg = ctx.new_page()
    pg.route("**/fonts.*", lambda r: r.abort())
    pg.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
    pg.on("dialog", lambda d: d.accept())
    pg.clock.set_fixed_time(NOW)
    pg.add_init_script("if(!sessionStorage.getItem('seeded')){localStorage.setItem('habit-tracker-v1',%s);sessionStorage.setItem('seeded','1')}" % json.dumps(json.dumps(state)) + ";" + WATCH)
    pg.goto(f"http://127.0.0.1:{port}/")
    pg.wait_for_timeout(700)
    if via == "more":
        pg.locator('.bnav button[data-view="more"]').click(); pg.locator('[data-view="guide"]').first.click()
    else:
        pg.locator('.bnav button[data-view="day"]').click()
    pg.wait_for_timeout(200)
    pg.evaluate("() => { window.__mark = 0; }")
    return ctx, pg


def cap(pg, key):
    n0 = 1
    base = key
    while key in res:   # the same step name is used several times: keep every state
        n0 += 1
        key = f"{base} #{n0}"
    pg.wait_for_timeout(90)
    n = pg.evaluate("() => window.__toasts.length")
    toasts = pg.evaluate("(from) => window.__toasts.slice(from)", pg.evaluate("() => window.__mark"))
    pg.evaluate("(n) => { window.__mark = n; }", n)
    data, fields = pg.evaluate(DATA), json.dumps(pg.evaluate(FIELDS), ensure_ascii=False)
    tail = "\n@@data@@" + data + "\n@@fields@@" + fields + "\n@@toasts@@" + json.dumps(toasts, ensure_ascii=False)
    res[key] = {"norm": pg.evaluate(NORM) + tail, "raw": pg.evaluate('() => document.getElementById("view").innerHTML') + tail}


def click(pg, key, sel, nth=0):
    loc = pg.locator(sel).nth(nth)
    try:
        loc.click(timeout=1500)
    except Exception:
        try:
            loc.dispatch_event("click", timeout=1500)   # a toast can sit over the button for 5 seconds
        except Exception as e:
            failed.append(f"{key}: {sel}[{nth}] ({str(e)[:50]})")
    cap(pg, key)


def typed(pg, key, sel, value):
    try:
        loc = pg.locator(sel).first
        loc.fill(value); loc.dispatch_event("change")
    except Exception as e:
        failed.append(f"{key}: {sel} ({str(e)[:50]})")
    cap(pg, key)


def pick(pg, key, sel, value):
    try:
        pg.select_option(sel, value, timeout=2000)
    except Exception as e:
        failed.append(f"{key}: {sel}={value} ({str(e)[:50]})")
    cap(pg, key)


def tab(pg, name):
    click(pg, f"tab {name}", f'[data-gtab="{name}"]')


def walk(pg, p, choices):
    """From the first question to the summary. choices: what to answer at each step (a list of (selector, label) taps)."""
    for step, taps in choices:
        for sel in taps:
            click(pg, f"{p}|{step}|{sel}", sel)
        click(pg, f"{p}|{step}|next", "[data-obnext]")


with sync_playwright() as p:
    b = p.chromium.launch()
    # ---- the starter plan and the weekly reflection, the coach settings
    ctx, pg = open_guide(b, "plan", STATES["plan"])
    cap(pg, "plan|start")
    tab(pg, "plan")
    click(pg, "plan|hide first suggestion", "[data-stepskip]")
    click(pg, "plan|show hidden", "[data-showhidden]")
    click(pg, "plan|show it again", "[data-stepun]")
    click(pg, "plan|hide hidden list (none left)", "[data-showhidden]") if pg.locator("[data-showhidden]").count() else cap(pg, "plan|no hidden list")
    click(pg, "plan|add one", "[data-stepadd]")
    click(pg, "plan|add the next one", "[data-stepadd]")
    click(pg, "plan|hide another", "[data-stepskip]")
    click(pg, "plan|hide a third", "[data-stepskip]")
    click(pg, "plan|add everything (hidden ones stay out)", "[data-stepall]")
    if pg.locator("[data-showhidden]").count() and "Show" in pg.locator("[data-showhidden]").first.inner_text():   # the list may still be open from before
        click(pg, "plan|show hidden", "[data-showhidden]")
    click(pg, "plan|show one again", "[data-stepun]")
    click(pg, "plan|add everything again (the rest)", "[data-stepall]") if pg.locator("[data-stepall]").count() else cap(pg, "plan|no add-everything button")
    tab(pg, "week")
    typed(pg, "week|reflection <a> & b", "[data-refl]", "Proud <of> this & that")
    typed(pg, "week|reflection cleared", "[data-refl]", "")
    typed(pg, "week|reflection with spaces only", "[data-refl]", "   ")
    typed(pg, "week|reflection over 600 characters", "[data-refl]", "x" * 700)
    tab(pg, "today")
    click(pg, "coach|open settings", 'details[data-sec="coach"] > summary')
    for v in ("friend", "warm", "steady"):
        pick(pg, f"coach|tone={v}", "#tonesel", v)
    click(pg, "coach|notes off", "[data-coachtoggle]")
    click(pg, "coach|notes on", "[data-coachtoggle]")
    ctx.close()

    # ---- the questionnaire from a saved profile: step through, stop, then finish with changed answers
    ctx, pg = open_guide(b, "update", STATES["plan"])
    click(pg, "update|start the questionnaire", "[data-obstart]")
    click(pg, "update|next", "[data-obnext]"); click(pg, "update|next", "[data-obnext]"); click(pg, "update|back", "[data-obback]")
    click(pg, "update|stop for now", "[data-obquit]")
    click(pg, "update|start again", "[data-obstart]")
    typed(pg, "update|name changed", "#obn", "  Alex <A> & Co  ")
    typed(pg, "update|name over 30 characters", "#obn", "n" * 40)
    click(pg, "update|age", '[data-obset="age"][data-v="45-59"]')
    click(pg, "update|next", "[data-obnext]")
    click(pg, "update|role", '[data-obset="role"][data-v="self"]')
    click(pg, "update|next", "[data-obnext]")
    for i, f in enumerate(("career", "study", "skills", "money", "sleep", "mind", "body")):   # the sixth and seventh are over the limit of five
        click(pg, f"update|focus {f}", f'[data-obfocus="{f}"]')
    click(pg, "update|deselect a focus", '[data-obfocus="study"]')
    click(pg, "update|next", "[data-obnext]")
    click(pg, "update|clear an optional answer", '[data-obset="rel"][data-v="partnered"]')
    click(pg, "update|choose another", '[data-obset="kids"][data-v="young"]')
    click(pg, "update|next", "[data-obnext]")
    click(pg, "update|tone", '[data-obset="tone"][data-v="friend"]')
    click(pg, "update|tone again (not cleared)", '[data-obset="tone"][data-v="friend"]')
    click(pg, "update|next to the summary", "[data-obnext]")
    click(pg, "update|back from the summary", "[data-obback]")
    click(pg, "update|next to the summary", "[data-obnext]")
    click(pg, "update|build my plan", "[data-obfinish]")
    tab(pg, "plan"); tab(pg, "today")
    ctx.close()

    # ---- remove my profile, and undo it; the guidance data goes, everything else stays
    ctx, pg = open_guide(b, "reset", STATES["dirty"])
    cap(pg, "reset|start")
    tab(pg, "week")
    click(pg, "reset|open coach settings", 'details[data-sec="coach"] > summary')
    click(pg, "reset|remove my profile", "[data-profreset]")
    click(pg, "reset|undo", "[data-undo]")
    click(pg, "reset|remove again", "[data-profreset]")
    tab(pg, "plan") if pg.locator('[data-gtab="plan"]').count() else cap(pg, "reset|no tabs without a profile")
    ctx.close()

    # ---- no profile and no habits: the intro, then the whole questionnaire with no answers at all (default focus, warm tone)
    ctx, pg = open_guide(b, "intro", STATES["intro"])
    cap(pg, "intro|start")
    click(pg, "intro|take the questionnaire", "[data-obstart]")
    for i in range(6):
        click(pg, f"intro|next {i}", "[data-obnext]")
    click(pg, "intro|build my plan with no answers", "[data-obfinish]")
    click(pg, "intro|add everything", "[data-stepall]")
    click(pg, "intro|add everything again", "[data-stepall]") if pg.locator("[data-stepall]").count() else cap(pg, "intro|nothing left to add")
    ctx.close()
    # a questionnaire left at its first step: "Not now"
    ctx, pg = open_guide(b, "intro-notnow", STATES["intro"])
    click(pg, "notnow|take the questionnaire", "[data-obstart]")
    click(pg, "notnow|not now", "[data-obquit]")
    ctx.close()

    # ---- the first-run prompt on the Log: "Not now" has no handler, so it does nothing; "Take the questionnaire" opens the Guide
    ctx, pg = open_guide(b, "prompt", STATES["intro"], via="log")
    cap(pg, "prompt|start")
    click(pg, "prompt|not now (no handler)", "[data-pdismiss]")
    click(pg, "prompt|take the questionnaire", "[data-obstart]")
    click(pg, "prompt|stop for now", "[data-obquit]")
    cap(pg, "prompt|after stopping")
    ctx.close()

    # ---- the Guide with the reflection store locked
    ctx, pg = open_guide(b, "locked", STATES["locked"])
    for t in ("week", "plan"):
        tab(pg, t)
    ctx.close()
    b.close()
json.dump(res, open(out, "w"))
print("states:", len(res), "| page errors:", len(errors), "| failed:", len(failed))
for e in (errors + failed)[:14]:
    print("  ", e)
