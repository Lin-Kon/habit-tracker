import json,sys
from datetime import date,timedelta
from playwright.sync_api import sync_playwright
out,port=sys.argv[1],sys.argv[2]
t=date.today(); T=t.isoformat(); Y=(t-timedelta(days=1)).isoformat()
C={"id":"c1","name":"Study","color":"#3b82c4","icon":"📚"}
H=lambda **k: dict({"created":"2026-11-01","cycles":3,"freq":{"t":"daily"},"done":{},"notes":{},"cat":"c1"}, **k)
habits=[
 H(id="grp",name="Plan",type="group",color="#2f9e6e"),
 H(id="k1",name="Sub one",type="yes",color="#8b5cf6",parent="grp",done={T:1}),
 H(id="k2",name="Sub two",type="num",unit="pages",color="#e8833a",parent="grp",target=10,done={T:4}, tiny=2),
 H(id="sl",name="Sessions",type="yes",color="#b7860b",slots=[{"id":"s1","name":"Morning","by":"morning"},{"id":"s2","name":"Night","by":"night"}],need=2,done={T:{"s1":1}}),
 H(id="sn",name="Sessions num",type="num",unit="glasses",target=8,color="#14a3b8",slots=[{"id":"a","name":"Am","by":"morning"},{"id":"b","name":"Pm","by":"evening"}],done={T:{"a":2}}),
 H(id="tm",name="Timed",type="time",target="21:00",color="#e0568a",done={T:"22:30"}),
 H(id="tr",name="Timer",type="num",unit="minutes",target=45,timer=True,color="#2f9e6e",ent={T:[{"t":"09:10","d":900,"man":1},{"t":"","d":600,"c":1}]},done={}),
 H(id="sk",name="Skipped",type="yes",color="#7a8a99",skip={T:1}),
 H(id="nt",name="Noted",type="yes",color="#66736c",notes={T:"Felt good",Y:"Short"},done={T:1},desc="Some detail"),
 H(id="du",name="Due",type="yes",color="#3b82c4",by="morning",done={}),
]
state={"v":6,"settings":{"weekStart":1,"weekend":[5,6],"rollover":4,"coachOn":True,"promptSeen":True,"profile":{"name":"Sam","tone":"warm","focus":["move"],"at":"2026-11-01"},"goals":[]},"cats":[C],"habits":habits}
res={}
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":390,"height":844},is_mobile=True)
    pg=ctx.new_page(); pg.route("**/fonts.*",lambda r:r.abort())
    pg.add_init_script("if(!sessionStorage.getItem('seeded')){localStorage.setItem('habit-tracker-v1',%s);sessionStorage.setItem('seeded','1')}" % json.dumps(json.dumps(state)))
    pg.goto(f"http://127.0.0.1:{port}/"); pg.wait_for_timeout(700)
    pg.locator('.bnav button[data-view="day"]').click(); pg.wait_for_timeout(200)
    JS=open('/tmp/dom_js.txt').read()
    res['log-closed']=pg.evaluate(JS)
    for hid in ["tr","nt","sl","sn","k2"]:
        pg.locator(f'[data-nt="{hid}"]').first.click(); pg.wait_for_timeout(100)
    res['log-open']=pg.evaluate(JS)
    b.close()
json.dump(res,open(out,'w')); print("captured", list(res))
