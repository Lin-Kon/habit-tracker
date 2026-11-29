"""The colour and icon pickers shared by Habits, Profile and Settings. Usage: python3 fixture_pickers.py out.json PORT
Profile draws swatches; Settings draws the icon picker once a category's icon is tapped. Needs /tmp/dom_js.txt and /tmp/seed.json."""
import json, sys
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright
out, port = sys.argv[1], sys.argv[2]
NOW = datetime(2026, 11, 18, 12, 0, 0, tzinfo=timezone.utc)
NORM = open("/tmp/dom_js.txt").read(); RAW = '() => document.getElementById("view").innerHTML'
res = {}; errors = []
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True)
    pg = ctx.new_page(); pg.route("**/fonts.*", lambda r: r.abort()); pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.clock.set_fixed_time(NOW)
    pg.add_init_script("if(!sessionStorage.getItem('seeded')){localStorage.setItem('habit-tracker-v1',%s);sessionStorage.setItem('seeded','1')}" % json.dumps(open('/tmp/seed.json').read()))
    pg.goto(f"http://127.0.0.1:{port}/"); pg.wait_for_timeout(700)
    def cap(k): pg.wait_for_timeout(80); res[k] = {"norm": pg.evaluate(NORM), "raw": pg.evaluate(RAW)}
    pg.locator('.bnav button[data-view="more"]').click(); pg.locator('[data-view="prof"]').first.click(); cap("profile")
    pg.locator('.bnav button[data-view="more"]').click(); pg.locator('[data-view="set"]').first.click()
    pg.locator('summary:has-text("Categories")').click(); cap("settings-categories")
    pg.locator('[data-cip]').first.click(); cap("settings-icon-picker")
    b.close()
json.dump(res, open(out, "w")); print("states:", len(res), "| page errors:", len(errors))
