import json,sys
from playwright.sync_api import sync_playwright
import os, time
from datetime import datetime
# Both builds must see the same moment (some screens show countdowns), so the instant is shared through a file; one older than an hour is ignored.
_f = "/tmp/ts_now.txt"
now = datetime.fromisoformat(open(_f).read().strip()) if os.path.exists(_f) and time.time() - os.path.getmtime(_f) < 3600 else datetime.now().replace(microsecond=0)
open(_f, "w").write(now.isoformat())
out,port=sys.argv[1],sys.argv[2]
JS='''() => {
  const root = document.getElementById("view").cloneNode(true);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const drop = []; while (walker.nextNode()) { const t = walker.currentNode; if (!t.nodeValue.trim()) drop.push(t); }
  drop.forEach(t => t.remove());
  return root.innerHTML.replace(/\\s+/g, " ").replace(/> </g, "><").replace(/\\s+>/g, ">").replace(/\\s+\\/>/g, "/>");
}'''
A=[("today",None),("log",'.bnav button[data-view="day"]'),("plan-cal",'.bnav button[data-view="plan"]'),("plan-month",'[data-cmode="month"]'),("plan-hab",'[data-ptab="hab"]'),("habits-reorder",'[data-reorder]'),("plan-goals",'[data-ptab="goals"]'),("insights",'.bnav button[data-view="insights"]'),("badges",'[data-itab="badges"]'),("more",'.bnav button[data-view="more"]'),("guide",'[data-view="guide"]'),("settings",'[data-view="set"]'),("profile",'[data-view="prof"]')]
VARIANTS=[("normal",{})]
res={}
with sync_playwright() as p:
    b=p.chromium.launch()
    for scheme in ["light"]:
        for vname,attrs in VARIANTS:
            ctx=b.new_context(viewport={"width":390,"height":844},color_scheme=scheme,is_mobile=True)
            pg=ctx.new_page(); pg.route("**/fonts.*",lambda r:r.abort()); pg.clock.set_fixed_time(now)
            pg.add_init_script("if(!sessionStorage.getItem('seeded')){localStorage.setItem('habit-tracker-v1',%s);sessionStorage.setItem('seeded','1')}" % json.dumps(open('/tmp/seed.json').read()))
            pg.goto(f"http://127.0.0.1:{port}/"); pg.wait_for_timeout(700)
            for name,sel in A:
                try:
                    if name=="today": pg.locator('.bnav button[data-view="home"]').click(); pg.wait_for_timeout(150)
                    else:
                        if name in("guide","settings","profile"): pg.locator('.bnav button[data-view="more"]').click(); pg.wait_for_timeout(100)
                        if name=="habits-reorder": pg.locator('.bnav button[data-view="plan"]').click(); pg.locator('[data-ptab="hab"]').click(); pg.wait_for_timeout(100)
                        if name in("plan-hab","plan-goals"): pg.locator('.bnav button[data-view="plan"]').click()
                        if name=="plan-month": pg.locator('.bnav button[data-view="plan"]').click()
                        if name=="badges": pg.locator('.bnav button[data-view="insights"]').click()
                        pg.locator(sel).first.click(timeout=3000); pg.wait_for_timeout(200)
                except Exception: res[name]="ERR"; continue
                res[name]=pg.evaluate(JS)
            ctx.close()
    b.close()
json.dump(res,open(out,'w'))
print("screens:",len(res),"| errors:",sum(1 for v in res.values() if v=="ERR"))
