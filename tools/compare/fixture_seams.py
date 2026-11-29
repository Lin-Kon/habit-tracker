"""The wiring between the rules and the screen: what the user is told after a change (the order of the toasts), that a change survives a reload,
and what happens when the lock closes, by the button and by the idle timer.
Usage: python3 fixture_seams.py out.json PORT
Unit tests cannot see a listener that was never registered, so this drives the real app. Each state is stored as "norm" and "raw"."""
import json, re, sys
from datetime import date, datetime, timedelta, timezone
from playwright.sync_api import sync_playwright

out, port = sys.argv[1], sys.argv[2]
NOW = datetime(2026, 11, 18, 12, 0, 0, tzinfo=timezone.utc)
TODAY = date(2026, 11, 18)
day = lambda n: (TODAY - timedelta(days=n)).isoformat()
H = lambda **k: dict({"created": day(10), "cycles": 3, "freq": {"t": "daily"}, "done": {}, "notes": {}, "cat": "study", "type": "yes"}, **k)
base = {"v5": 1, "weekStart": 6, "weekend": [5, 6], "rollover": 4, "coachOn": True, "promptSeen": True, "goals": [], "badges": {},
        "profile": {"name": "Sam", "age": "23-29", "role": "work", "focus": [], "tone": "warm", "at": day(5)}}
STATE = {"v": 6, "settings": base, "cats": None, "habits": [H(id="a", name="Read"), H(id="b", name="Walk", cat="health")]}
# records the text of every toast at the moment it is written, so two toasts set in the same moment are both seen
WATCH = """window.__toasts = []; (() => { const d = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  Object.defineProperty(Element.prototype, 'innerHTML', { configurable: true, get: d.get, set(v) { if (this.id === 'toast') window.__toasts.push(String(v).replace(/<[^>]+>/g, '')); d.set.call(this, v); } }); })();"""
res, errors, failed = {}, [], []


def put(key, value):
    s = json.dumps(value, ensure_ascii=False)
    res[key] = {"norm": s, "raw": s}


def page(b, state, install_clock=False):
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True)
    pg = ctx.new_page()
    pg.route("**/fonts.*", lambda r: r.abort())
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("dialog", lambda d: d.accept())
    if install_clock:
        pg.clock.install(time=NOW)
    else:
        pg.clock.set_fixed_time(NOW)
    pg.add_init_script("if(!sessionStorage.getItem('seeded')){localStorage.setItem('habit-tracker-v1',%s);sessionStorage.setItem('seeded','1')}" % json.dumps(json.dumps(state)) + ";" + WATCH)
    pg.goto(f"http://127.0.0.1:{port}/")
    pg.wait_for_timeout(700)
    return ctx, pg


def toasts(pg):
    return pg.evaluate("() => window.__toasts.slice()")


def click(pg, sel, key):
    try:
        pg.locator(sel).first.click(timeout=3000)
        return True
    except Exception:
        failed.append(f"{key}: {sel}")
        return False


with sync_playwright() as p:
    b = p.chromium.launch()
    # ---- logging habits: the badge toast, then the coach's line; the data survives a reload; a quiet start says nothing
    ctx, pg = page(b, STATE)
    put("start|toasts-at-load", toasts(pg))
    click(pg, 'button.chk[data-id="a"]', "check-a"); pg.wait_for_timeout(300)
    put("after first habit|toasts-in-order", toasts(pg))
    put("after first habit|a-is-done", pg.evaluate('() => document.querySelector(\'button.chk[data-id="a"]\').getAttribute("aria-pressed")'))
    click(pg, 'button.chk[data-id="b"]', "check-b"); pg.wait_for_timeout(300)
    put("after second habit|toasts-in-order", toasts(pg))
    pg.reload(); pg.wait_for_timeout(900)
    put("after reload|a-and-b-are-done", pg.evaluate('() => ["a","b"].map(i => document.querySelector(`button.chk[data-id="${i}"]`).getAttribute("aria-pressed"))'))
    put("after reload|toasts-at-load", toasts(pg))
    ctx.close()
    # ---- the lock: by the button and by the idle timer (a controllable clock moves time on)
    for how in ("lock-now-button", "idle-timer"):
        ctx, pg = page(b, STATE, install_clock=True)
        pg.locator('.bnav button[data-view="more"]').click(); pg.locator('[data-view="set"]').first.click()
        click(pg, 'details[data-sec="lock"] > summary', "lock-section")
        pg.fill("#vp", "passphrase-one"); pg.fill("#vp2", "passphrase-one"); click(pg, "[data-von]", "von")
        pg.wait_for_selector("#lidle", timeout=8000)
        click(pg, "[data-vrecack]", "ack")
        pg.select_option("#lidle", "1")
        before = len(toasts(pg))
        if how == "lock-now-button":
            click(pg, "[data-vlock]", "vlock")
        else:
            pg.clock.run_for(61000)
        pg.wait_for_timeout(300)
        put(f"lock by {how}|toasts-since", toasts(pg)[before:])
        put(f"lock by {how}|panel-text", re.sub(r"\s+", " ", pg.evaluate('() => document.querySelector(\'details[data-sec="lock"]\').innerText')))
        ctx.close()
    b.close()
json.dump(res, open(out, "w"))
print("states:", len(res), "| page errors:", len(errors), "| failed:", len(failed))
for e in (errors + failed)[:8]:
    print("  ", e)
