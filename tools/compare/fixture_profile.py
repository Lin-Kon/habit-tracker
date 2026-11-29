"""Profile screen and the header avatar: each kind of avatar, the device list, the merge line, this device's options, and the edits.
Usage: python3 fixture_profile.py out.json PORT   (needs /tmp/dom_js.txt, see README)
These edits commit on the "change" event, so the fixture fires it after fill. Each state is stored as "norm" and "raw", like the other fixtures, and holds the screen followed by the header avatar's markup.
Names contain < & and quotes on purpose. The clock is frozen."""
import json, sys
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright

out, port = sys.argv[1], sys.argv[2]
NOW = datetime(2026, 11, 18, 12, 0, 0, tzinfo=timezone.utc)
MS = int(NOW.timestamp() * 1000)
PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
HOSTILE_IMG = 'data:image/png;base64,AAA"onerror="alert(1)'

base = {"v5": 1, "weekStart": 6, "weekend": [5, 6], "rollover": 4, "coachOn": True, "promptSeen": True, "goals": [],
        "mentor": {"name": "Big <Bro> & co", "emoji": "🧑‍🏫", "color": "#8b5cf6"}}
acct = lambda name, **av: {"id": "a1", "name": name, "created": MS, "avatar": av}
mk = lambda **s: {"v": 6, "settings": dict(base, **s), "cats": None, "habits": []}
DEV_MAIN = {"id": "d1", "name": "My <laptop> & \"tab\"", "opts": {"density": "l", "speed": 6, "photo": True},
            "last": {"at": MS - 5 * 60000, "from": "Sam's <phone>", "n": 3}, "log": [],
            "devices": {"x1": {"id": "x1", "name": 'Sam\'s <phone> & "tab"', "last": {"at": MS - 3 * 3600000, "n": 2}},
                        "x2": {"id": "x2", "name": "Old tablet", "last": None},
                        "x3": {"id": "x3", "name": "Work PC", "last": {"at": MS - 3 * 864e5, "n": 1}}}}
DEV_ONE = {"id": "d1", "name": "", "opts": {"density": "s", "speed": 2, "photo": False}, "last": {"at": MS - 20000, "from": "Kim", "n": 1}, "log": [], "devices": {}}
STATES = {
    "emoji-photo-on": (mk(account=acct("Kim <K> & \"co\"", emoji="🦊", color="#3b82c4", photo=True), avatarImg=PNG), DEV_MAIN),
    "emoji-only": (mk(account=acct("Kim K", emoji="🐼", color="#2f9e6e")), DEV_MAIN),
    "initials": (mk(account=acct("Kim Lee Park", emoji="", color="#e0568a")), DEV_ONE),
    "no-name": (mk(account=acct("", emoji="", color="#e8833a")), None),
    "bad-colour": (mk(account=acct("Kim", emoji="", color="red")), None),
    "hostile-photo": (mk(account=acct("Kim", emoji="", color="#14a3b8", photo=True), avatarImg=HOSTILE_IMG), DEV_ONE),
    "account-created-on-the-fly": (mk(profile={"name": "Sam <S>", "tone": "warm", "focus": ["move"], "at": "2026-11-10"}), None),
}
NORM = open("/tmp/dom_js.txt").read()
VIEW = 'document.getElementById("view").innerHTML'
AV = '(document.getElementById("avatar") || {innerHTML: "(no avatar button)"}).innerHTML'
res, errors, failed = {}, [], []


def open_profile(b, name, state, dev):
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True)
    pg = ctx.new_page()
    pg.route("**/fonts.*", lambda r: r.abort())
    pg.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
    pg.clock.set_fixed_time(NOW)
    js = "if(!sessionStorage.getItem('seeded')){localStorage.setItem('habit-tracker-v1',%s);" % json.dumps(json.dumps(state))
    if dev:
        js += "localStorage.setItem('habit-tracker-v1-device',%s);" % json.dumps(json.dumps(dev))
    pg.add_init_script(js + "sessionStorage.setItem('seeded','1')}")
    pg.goto(f"http://127.0.0.1:{port}/")
    pg.wait_for_timeout(700)
    pg.locator("#avatar").click()
    pg.wait_for_timeout(200)
    return ctx, pg


def cap(pg, key):
    pg.wait_for_timeout(50)
    res[key] = {"norm": pg.evaluate(NORM) + "\n@@avatar@@" + pg.evaluate("() => " + AV), "raw": pg.evaluate("() => " + VIEW) + "\n@@avatar@@" + pg.evaluate("() => " + AV)}


def click(pg, sel, key, nth=0):
    try:
        pg.locator(sel).nth(nth).click(timeout=2000)
        return True
    except Exception:
        failed.append(f"{key}: {sel}")
        return False


with sync_playwright() as p:
    b = p.chromium.launch()
    for name, (state, dev) in STATES.items():
        ctx, pg = open_profile(b, name, state, dev)
        cap(pg, f"{name}|start")
        if name == "emoji-photo-on":
            click(pg, '[data-pa="nophoto"]', name); cap(pg, f"{name}|photo-removed")
            click(pg, '[data-pa="emoji"][data-v="🐼"]', name); cap(pg, f"{name}|emoji-panda")
            click(pg, '[data-pa="emoji"][data-v=""]', name); cap(pg, f"{name}|initials")
            click(pg, "[data-pcol]", name, 3); cap(pg, f"{name}|colour-4th")
            for sel, v in (("#pf-dens", "s"), ("#pf-dens", "m"), ("#pf-speed", "2"), ("#pf-speed", "4")):
                try:
                    pg.select_option(sel, v, timeout=2000)
                except Exception:
                    failed.append(f"{name}: {sel}={v}")
                cap(pg, f"{name}|{sel[1:]}|{v}")
            pg.fill("#pf-name", "Alex <A> & Co"); pg.locator("#pf-name").dispatch_event("change"); cap(pg, f"{name}|renamed")
            pg.fill("#pf-dev", "Tablet <2>"); pg.locator("#pf-dev").dispatch_event("change"); cap(pg, f"{name}|device-renamed")
        ctx.close()
    b.close()
json.dump(res, open(out, "w"))
print("states:", len(res), "| page errors:", len(errors), "| failed clicks:", len(failed))
for e in (errors + failed)[:8]:
    print("  ", e)
