import {test} from "node:test";
import assert from "node:assert/strict";
import {ev,reset,H} from "./helpers.js";

test("a national holiday pauses only habits that opt in",()=>{
  reset({place:{country:"BD"},habits:[H({id:"b",created:"2026-12-01"})]});
  assert.equal(ev(`isDue(state.habits[0],"2026-12-16")`),true);
  ev(`state.habits[0].holPause=true`);
  assert.equal(ev(`isDue(state.habits[0],"2026-12-16")`),false);
});

test("a home-country holiday is shown but never pauses a habit",()=>{
  reset({place:{country:"US",home:"BD"},habits:[H({id:"c",created:"2026-12-01",holPause:true})]});
  assert.equal(ev(`isDue(state.habits[0],"2026-12-16")`),true);
  assert.equal(ev(`holidaysOn("2026-12-16").some(x=>x.src==="home")`),true);
});

test("current-country holidays appear in the day list",()=>{
  reset({place:{country:"US"}});
  assert.equal(ev(`holidaysOn("2026-11-26").some(x=>x.name==="Thanksgiving"&&x.src==="cur")`),true);
});

test("fixed US holidays fall on the right dates in 2026",()=>{
  reset({place:{country:"US"}});
  assert.equal(ev(`holidaysOn("2026-11-26").some(x=>x.name==="Thanksgiving")`),true); // 4th Thursday of November
  assert.equal(ev(`holidaysOn("2026-05-25").some(x=>x.name==="Memorial Day")`),true);  // last Monday of May
});

test("every fixed preset date is a valid YYYY-MM-DD",()=>{
  reset();
  const out=ev(`Object.values(HOLIDAY_PACKS).flatMap(p=>p.holidays).filter(h=>h.r.t!=="moon").map(h=>ruleDate(h.r,2026))`);
  assert.ok(out.length>0);
  assert.ok(out.every(x=>/^\d{4}-\d{2}-\d{2}$/.test(x)),"bad date in: "+out.join(", "));
});

test("a moon-based holiday shows nothing until a date is entered",()=>{
  reset({place:{country:"BD"}});
  assert.equal(ev(`holidaysOn("2026-03-20").length`),0);
});

test("a date entered for one year does not carry to the next",()=>{
  reset({place:{country:"BD"},holOverride:{"BD|eidfitr|2026":"2026-03-20"}});
  assert.equal(ev(`holidaysOn("2026-03-20").some(x=>x.name==="Eid-ul-Fitr")`),true);
  assert.equal(ev(`holidaysOn("2027-03-20").length`),0);
});

test("a hidden preset holiday is removed",()=>{
  reset({place:{country:"BD"},holOff:{"BD|victory":1}});
  assert.equal(ev(`holidaysOn("2026-12-16").length`),0);
});