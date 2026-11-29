"""The reflections lock panel in Settings: off, on and locked, on and unlocked, with and without the recovery-key box, and the print sheet.
The vault uses real WebCrypto, so the fixture drives the real forms instead of seeding a state.
Usage: python3 fixture_lock.py out.json PORT
Each state is stored as "norm" and "raw", like the other fixtures, and holds the lock section of Settings. The recovery key is random,
so its text is replaced by KEY before comparing. The clock is frozen."""
import json, re, sys
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright

out, port = sys.argv[1], sys.argv[2]
NOW = datetime(2026, 11, 18, 12, 0, 0, tzinfo=timezone.utc)
state = {"v": 6, "settings": {"v5": 1, "weekStart": 6, "weekend": [5, 6], "rollover": 4, "coachOn": False, "promptSeen": True, "goals": []}, "cats": None, "habits": []}
SECTION = '() => document.querySelector(\'details[data-sec="lock"]\').outerHTML'
res, errors, failed = {}, [], []
mask = lambda s: re.sub(r'(<p class="rkey">)[^<]*', r"\1KEY", s)


def cap(pg, key):
    pg.wait_for_timeout(80)
    raw = mask(pg.evaluate(SECTION))
    res[key] = {"norm": re.sub(r"\s+", " ", raw), "raw": raw}


def click(pg, sel, key):
    try:
        pg.locator(sel).first.click(timeout=2500)
        return True
    except Exception:
        failed.append(f"{key}: {sel}")
        return False


def wait(pg, sel, key):
    try:
        pg.wait_for_selector(sel, timeout=8000)
    except Exception:
        failed.append(f"{key}: waiting for {sel}")


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True)
    pg = ctx.new_page()
    pg.route("**/fonts.*", lambda r: r.abort())
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("dialog", lambda d: d.accept())
    pg.clock.set_fixed_time(NOW)
    pg.add_init_script("if(!sessionStorage.getItem('seeded')){localStorage.setItem('habit-tracker-v1',%s);sessionStorage.setItem('seeded','1')}" % json.dumps(json.dumps(state)))
    pg.goto(f"http://127.0.0.1:{port}/")
    pg.wait_for_timeout(700)
    pg.evaluate("() => { window.print = () => {}; }")
    pg.locator('.bnav button[data-view="more"]').click()
    pg.locator('[data-view="set"]').first.click()
    click(pg, 'details[data-sec="lock"] > summary', "open")
    cap(pg, "1-off")
    # setting up: errors first, then a real passphrase
    pg.fill("#vp", "short"); pg.fill("#vp2", "short"); click(pg, "[data-von]", "von-short"); cap(pg, "2-off-short-error")
    pg.fill("#vp", "passphrase-one"); pg.fill("#vp2", "passphrase-two"); click(pg, "[data-von]", "von-mismatch"); cap(pg, "3-off-mismatch-error")
    pg.fill("#vp", "passphrase-one"); pg.fill("#vp2", "passphrase-one"); click(pg, "[data-von]", "von")
    wait(pg, "#lidle", "von"); cap(pg, "4-unlocked-with-recovery-box")
    key = pg.evaluate("() => (document.querySelector('.rkey') || {}).textContent || ''")
    click(pg, "[data-vprint]", "print")
    res["5-print-sheet"] = {"norm": re.sub(r"\s+", " ", mask(pg.evaluate("() => document.getElementById('vprint').outerHTML"))), "raw": mask(pg.evaluate("() => document.getElementById('vprint').outerHTML"))}
    click(pg, "[data-vrecack]", "ack"); cap(pg, "6-unlocked")
    for v in ("1", "30", "15"):
        pg.select_option("#lidle", v); cap(pg, f"7-idle-{v}")
    pg.fill("#vn", "short"); pg.fill("#vn2", "short"); click(pg, "[data-vchange]", "vchange-short"); cap(pg, "8-change-short-error")
    pg.fill("#vn", "passphrase-new"); pg.fill("#vn2", "passphrase-new"); click(pg, "[data-vchange]", "vchange"); pg.wait_for_timeout(600); cap(pg, "9-changed")
    click(pg, "[data-vnewrec]", "newrec"); wait(pg, ".rkey", "newrec"); cap(pg, "10-new-recovery-box")
    key = pg.evaluate("() => (document.querySelector('.rkey') || {}).textContent || ''") or key
    click(pg, "[data-vlock]", "lock"); cap(pg, "11-locked-with-recovery-box")
    click(pg, "[data-vrecack]", "ack2"); cap(pg, "12-locked")
    pg.fill("#vp", "wrong-passphrase"); click(pg, "[data-vunlock]", "wrong"); pg.wait_for_timeout(600); cap(pg, "13-locked-wrong-passphrase")
    pg.fill("#vr", "not a key"); click(pg, "[data-vunlockrec]", "wrongrec"); pg.wait_for_timeout(600); cap(pg, "14-locked-wrong-recovery")
    pg.fill("#vp", "passphrase-new"); click(pg, "[data-vunlock]", "unlock"); wait(pg, "#lidle", "unlock"); cap(pg, "15-unlocked-by-passphrase")
    click(pg, "[data-vlock]", "lock2")
    pg.fill("#vr", key); click(pg, "[data-vunlockrec]", "unlockrec"); wait(pg, "#lidle", "unlockrec"); cap(pg, "16-unlocked-by-recovery-key")
    click(pg, "[data-voff]", "off"); pg.wait_for_timeout(400); cap(pg, "17-off-again")
    b.close()
json.dump(res, open(out, "w"))
print("states:", len(res), "| page errors:", len(errors), "| failed:", len(failed))
for e in (errors + failed)[:8]:
    print("  ", e)
