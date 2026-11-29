import {test} from "node:test";
import assert from "node:assert/strict";
import {ev,reset,H} from "./helpers.js";

test("an off day is not due and keeps a daily streak",()=>{
  reset({habits:[H({id:"a",created:"2026-11-10",done:{"2026-11-10":1,"2026-11-11":1,"2026-11-12":1,"2026-11-14":1,"2026-11-15":1,"2026-11-16":1}})]});
  ev(`setOffDay("2026-11-13","off","")`);
  assert.equal(ev(`isDue(state.habits[0],"2026-11-13")`),false);
  assert.equal(ev(`streak(state.habits[0])`),6);
});

test("removing an off day makes the habit due again",()=>{
  reset({habits:[H({id:"a",created:"2026-11-10"})]});
  ev(`setOffDay("2026-11-13","off","")`);
  ev(`setOffDay("2026-11-13",null)`);
  assert.equal(ev(`isDue(state.habits[0],"2026-11-13")`),true);
});

test("a five-day range creates five off days",()=>{
  reset();
  ev(`span("2026-11-20","2026-11-24").forEach(d=>setOffDay(d,"off",""))`);
  assert.equal(ev(`Object.keys(state.settings.days).length`),5);
});

test("the toggle reflects only the user's own off days, not presets",()=>{
  reset({place:{country:"BD"}});
  assert.equal(!!ev(`manualOff("2026-12-16")`),false);
});