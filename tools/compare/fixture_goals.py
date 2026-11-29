import json,sys
from datetime import date
from playwright.sync_api import sync_playwright
out,port=sys.argv[1],sys.argv[2]
T=date.today().isoformat()
H=lambda **k: dict({"created":"2026-11-01","cycles":3,"freq":{"t":"daily"},"done":{},"notes":{},"cat":"c1"}, **k)
habits=[H(id="tr",name="Timer",type="num",unit="minutes",target=45,color="#2f9e6e",obj="o3",done={T:1})]
goals=[
 {"id":"g1","name":"Pass the exam","desc":"Why it matters","status":"active","created":"2026-11-01","due":"2027-03-01","obj":[
   {"id":"o1","name":"Read the book","mode":"num","target":10,"cur":3,"unit":"pages","created":"2026-11-01"},
   {"id":"o2","name":"Finish syllabus","mode":"check","done":True,"created":"2026-11-01"},
   {"id":"o3","name":"Study hours","mode":"time","target":5,"created":"2026-11-01"}]},
 {"id":"g2","name":"Get fit","desc":"","status":"paused","created":"2026-11-01","obj":[]},
 {"id":"g3","name":"Done goal","desc":"","status":"done","created":"2026-11-01","obj":[{"id":"o4","name":"Old","mode":"check","done":False,"created":"2026-11-01"}]},
]
state={"v":6,"settings":{"weekStart":1,"weekend":[5,6],"rollover":4,"coachOn":False,"promptSeen":True,"goals":goals},"cats":None,"habits":habits}
JS=open('/tmp/dom_js.txt').read()
steps={
 "closed": [],
 "g1-open": [('[data-xgopen="g1"]',"click")],
 "g1-arm-objective-delete": [('[data-xgopen="g1"]',"click"),('[data-xodel="o2"]',"click")],
 "g1-add-objective-form": [('[data-xgopen="g1"]',"click"),('[data-xonew="g1"]',"click")],
 "g2-open": [('[data-xgopen="g2"]',"click")],
 "g1-arm-goal-delete": [('[data-xgopen="g1"]',"click"),('[data-xgdel="g1"]',"click")],
}
res={}
with sync_playwright() as p:
    b=p.chromium.launch()
    for name,acts in steps.items():
        ctx=b.new_context(viewport={"width":390,"height":844},is_mobile=True)
        pg=ctx.new_page(); pg.route("**/fonts.*",lambda r:r.abort())
        pg.add_init_script("if(!sessionStorage.getItem('seeded')){localStorage.setItem('habit-tracker-v1',%s);sessionStorage.setItem('seeded','1')}" % json.dumps(json.dumps(state)))
        pg.goto(f"http://127.0.0.1:{port}/"); pg.wait_for_timeout(600)
        pg.locator('.bnav button[data-view="plan"]').click(); pg.locator('[data-ptab="goals"]').click(); pg.wait_for_timeout(150)
        for sel,_ in acts:
            pg.locator(sel).first.click(); pg.wait_for_timeout(120)
        res[name]=pg.evaluate(JS)
        ctx.close()
    b.close()
json.dump(res,open(out,'w')); print({k:len(v) for k,v in res.items()})
