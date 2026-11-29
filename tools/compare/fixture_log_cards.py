import json,sys
from datetime import date,timedelta,datetime
from playwright.sync_api import sync_playwright
out,port=sys.argv[1],sys.argv[2]
t=date.today(); T=t.isoformat()
C={"id":"c1","name":"Study","color":"#3b82c4","icon":"📚"}
H=lambda **k: dict({"created":"2026-11-01","cycles":3,"freq":{"t":"daily"},"done":{},"notes":{},"cat":"c1"}, **k)
habits=[
 H(id="tr",name="Timer",type="num",unit="minutes",target=45,timer=True,color="#2f9e6e",ent={T:[{"t":"09:10","d":900,"man":1}]},done={}),
 H(id="du",name="Due morning",type="yes",color="#3b82c4",by="morning",done={}),
 H(id="cy",name="Old cycle",type="yes",color="#8b5cf6",created=(t-timedelta(days=69)).isoformat(),cycles=1,done={}),
]
state={"v":6,"settings":{"weekStart":1,"weekend":[5,6],"rollover":4,"coachOn":True,"promptSeen":True,
  "profile":{"name":"Sam","tone":"warm","focus":["move"],"at":"2026-11-01"},"goals":[],
  "budgets":{"c1":5},"grace":{"max":6,"days":{T:"medical"}},"days":{T:1}},"cats":[C],"habits":habits}
res={}
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":390,"height":844},is_mobile=True)
    pg=ctx.new_page(); pg.route("**/fonts.*",lambda r:r.abort())
    pg.clock.set_fixed_time(datetime.now().replace(hour=15, minute=0, second=0, microsecond=0))
    pg.add_init_script("if(!sessionStorage.getItem('seeded')){localStorage.setItem('habit-tracker-v1',%s);sessionStorage.setItem('seeded','1')}" % json.dumps(json.dumps(state)))
    pg.goto(f"http://127.0.0.1:{port}/"); pg.wait_for_timeout(700)
    pg.locator('.bnav button[data-view="day"]').click(); pg.wait_for_timeout(200)
    JS=open('/tmp/dom_js.txt').read()
    res['cards-closed']=pg.evaluate(JS)
    pg.locator('[data-rough]').first.click(); pg.wait_for_timeout(150)
    res['cards-rough-open']=pg.evaluate(JS)
    b.close()
json.dump(res,open(out,'w')); print("captured", list(res))
