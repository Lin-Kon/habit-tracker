import json,sys
from playwright.sync_api import sync_playwright
import os, time
from datetime import datetime
# Both builds must see the same moment (some screens show countdowns), so the instant is shared through a file; one older than an hour is ignored.
_f = "/tmp/ts_now.txt"
now = datetime.fromisoformat(open(_f).read().strip()) if os.path.exists(_f) and time.time() - os.path.getmtime(_f) < 3600 else datetime.now().replace(microsecond=0)
open(_f, "w").write(now.isoformat())
out,port=sys.argv[1],sys.argv[2]
JS='''() => [...document.querySelectorAll("body *")].map(el=>{const cs=getComputedStyle(el);const r=el.getBoundingClientRect();
  const k=["display","color","background-color","background-image","font-family","font-size","font-weight","padding-top","padding-right","padding-bottom","padding-left","margin-top","margin-right","margin-bottom","margin-left","border-top-width","border-right-width","border-bottom-width","border-left-width","border-top-style","border-left-style","border-top-color","border-left-color","border-radius","opacity","box-shadow","outline-style","gap","grid-template-columns","text-decoration-line","line-height","letter-spacing","position","z-index","overflow-x","overflow-y","filter","transform"];
  const txt=(el.childElementCount===0)?(el.textContent||"").trim().slice(0,30):"";
  return [el.tagName+"."+String(el.className&&el.className.baseVal===undefined?el.className:"").trim().replace(/\\s+/g,"."), txt, k.map(x=>cs.getPropertyValue(x)).join("|"), Math.round(r.width)+"x"+Math.round(r.height)]})'''
A=[("today",None),("log",'.bnav button[data-view="day"]'),("plan-cal",'.bnav button[data-view="plan"]'),("plan-month",'[data-cmode="month"]'),("plan-hab",'[data-ptab="hab"]'),("habits-reorder",'[data-reorder]'),("plan-goals",'[data-ptab="goals"]'),("insights",'.bnav button[data-view="insights"]'),("badges",'[data-itab="badges"]'),("more",'.bnav button[data-view="more"]'),("guide",'[data-view="guide"]'),("settings",'[data-view="set"]'),("profile",'[data-view="prof"]')]
VARIANTS=[("normal",{}),("large-text",{"data-text":"130"}),("high-contrast",{"data-contrast":"high"}),("reduced-motion",{"data-motion":"reduce"}),("dyslexia",{"body":"dys"}),("patterns",{"body":"pat"})]
res={}
with sync_playwright() as p:
    b=p.chromium.launch()
    for scheme in ["light","dark"]:
        for vname,attrs in VARIANTS:
            ctx=b.new_context(viewport={"width":390,"height":844},color_scheme=scheme,is_mobile=True)
            pg=ctx.new_page(); pg.route("**/fonts.*",lambda r:r.abort()); pg.clock.set_fixed_time(now)
            pg.add_init_script("if(!sessionStorage.getItem('seeded')){localStorage.setItem('habit-tracker-v1',%s);sessionStorage.setItem('seeded','1')}" % json.dumps(open('/tmp/seed.json').read()))
            pg.goto(f"http://127.0.0.1:{port}/"); pg.wait_for_timeout(700)
            for k,v in attrs.items():
                if k=="body": pg.evaluate(f"document.body.classList.add('{v}')")
                else: pg.evaluate(f"document.documentElement.setAttribute('{k}','{v}')")
            for name,sel in A:
                if sel and name!="today":
                    try:
                        if name in("plan-month",): pg.locator('.bnav button[data-view="plan"]').click(); pg.wait_for_timeout(100)
                        if name in("guide","settings","profile"): pg.locator('.bnav button[data-view="more"]').click(); pg.wait_for_timeout(100)
                        if name=="habits-reorder": pg.locator('.bnav button[data-view="plan"]').click(); pg.locator('[data-ptab="hab"]').click(); pg.wait_for_timeout(100)
                        if name=="plan-hab" or name=="plan-goals": pg.locator('.bnav button[data-view="plan"]').click()
                        if name=="badges": pg.locator('.bnav button[data-view="insights"]').click()
                        pg.locator(sel).first.click(timeout=3000); pg.wait_for_timeout(200)
                    except Exception as e:
                        res[f"{scheme}:{vname}:{name}"]="ERR"; continue
                elif name=="today":
                    pg.locator('.bnav button[data-view="home"]').click(); pg.wait_for_timeout(150)
                res[f"{scheme}:{vname}:{name}"]=pg.evaluate(JS)
            ctx.close()
    b.close()
json.dump(res,open(out,'w'))
print("states:",len(res),"errors:",sum(1 for v in res.values() if v=="ERR"),"elements:",sum(len(v) for v in res.values() if isinstance(v,list)))
