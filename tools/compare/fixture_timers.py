import json,sys
from datetime import date,datetime,timedelta
from playwright.sync_api import sync_playwright
out,port=sys.argv[1],sys.argv[2]
import os
now=datetime.now().replace(microsecond=0) if not os.path.exists("/tmp/ts_now.txt") else datetime.fromisoformat(open("/tmp/ts_now.txt").read().strip())
open("/tmp/ts_now.txt","w").write(now.isoformat())
ms=int(now.timestamp()*1000)
T=date.today().isoformat()
H=lambda **k: dict({"created":"2026-11-01","cycles":3,"freq":{"t":"daily"},"done":{},"notes":{},"cat":"c1"}, **k)
habits=[H(id="tr",name="Timer",type="num",unit="minutes",target=45,timer=True,color="#2f9e6e"),
        H(id="du",name="Background task",type="yes",color="#3b82c4",bg=True)]
base={"v":6,"settings":{"weekStart":1,"weekend":[5,6],"rollover":4,"coachOn":True,"promptSeen":True,
  "profile":{"name":"Sam","tone":"warm","focus":["move"],"at":"2026-11-01"},"goals":[],
  "pomo":{"on":True,"focus":25,"short":5,"long":15,"every":4,"n":1,"nd":T,"bgKeep":True,"phase":"focus","at":ms-60000,"brk":None,"bgPaused":None}},
  "cats":[{"id":"c1","name":"Study","color":"#3b82c4","icon":"📚"}],"habits":habits}
states={
 "timer-running": dict(base, settings=dict(base["settings"], run={"id":"tr","at":ms-120000})),
 "timer-break":   dict(base, settings=dict(base["settings"], pomo=dict(base["settings"]["pomo"], phase="break", brk={"hid":"tr","kind":"short","until":ms+60000,"over":False}))),
 "background":    dict(base, settings=dict(base["settings"], bg={"id":"du","at":ms-30000})),
}
JS=open('/tmp/dom_js.txt').read()
res={}
with sync_playwright() as p:
    b=p.chromium.launch()
    for name,state in states.items():
        ctx=b.new_context(viewport={"width":390,"height":844},is_mobile=True)
        pg=ctx.new_page(); pg.route("**/fonts.*",lambda r:r.abort())
        pg.clock.set_fixed_time(now)
        pg.add_init_script("if(!sessionStorage.getItem('seeded')){localStorage.setItem('habit-tracker-v1',%s);sessionStorage.setItem('seeded','1')}" % json.dumps(json.dumps(state)))
        pg.goto(f"http://127.0.0.1:{port}/"); pg.wait_for_timeout(700)
        pg.locator('.bnav button[data-view="home"]').click(); pg.wait_for_timeout(200)
        res[name]=pg.evaluate(JS)
        ctx.close()
    b.close()
json.dump(res,open(out,'w')); print({k:len(v) for k,v in res.items()})
