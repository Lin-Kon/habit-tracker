import {test} from "node:test";
import assert from "node:assert/strict";
import {ev,reset,H} from "./helpers.js";

const weekly=(extra={})=>H({id:"w",freq:{t:"weekly",n:3},created:"2026-11-02",done:{"2026-11-09":1,"2026-11-10":1,"2026-11-12":1},...extra});

test("a weekly goal drops by one off day when the habit opts in",()=>{
  reset({habits:[weekly({weekPause:true})]});
  ev(`setOffDay("2026-11-11","off","")`);
  assert.equal(ev(`needOf(state.habits[0],"2026-11-09")`),2);
});

test("a weekly goal stays the same when the habit has not opted in",()=>{
  reset({habits:[weekly({weekPause:false})]});
  ev(`setOffDay("2026-11-11","off","")`);
  assert.equal(ev(`needOf(state.habits[0],"2026-11-09")`),3);
});