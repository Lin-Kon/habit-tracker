import {test} from "node:test";
import assert from "node:assert/strict";
import {ev,reset,H} from "./helpers.js";

test("six grace days per window, and the seventh is refused",()=>{
  reset({habits:[H({id:"d",created:"2026-11-01"})]});
  ["02","03","04","05","06","07"].forEach(x=>assert.equal(ev(`useGrace("2026-11-${x}","medical")`),"ok"));
  assert.equal(ev(`useGrace("2026-11-08","work")`),"none");
  assert.equal(ev(`graceLeft()`),0);
});

test("a grace day pauses the habit, and undo restores it",()=>{
  reset({habits:[H({id:"d",created:"2026-11-01"})]});
  ev(`useGrace("2026-11-02","medical")`);
  assert.equal(ev(`state.habits[0].skip["2026-11-02"]`),1);
  assert.equal(ev(`isDue(state.habits[0],"2026-11-02")`),false);
  ev(`undoGrace("2026-11-02")`);
  assert.equal(ev(`state.habits[0].skip["2026-11-02"]`),undefined);
  assert.equal(ev(`graceLeft()`),6);
});

test("grace days older than the 66-day window do not count",()=>{
  reset({grace:{"2026-08-01":"medical"}});
  assert.equal(ev(`graceLeft()`),6);
});

test("weekly habits cannot use a grace day",()=>{
  reset({habits:[H({id:"w",freq:{t:"weekly",n:3},created:"2026-11-02"})]});
  assert.equal(ev(`useGrace("2026-11-09","personal")`),"ok");
  assert.equal(ev(`state.habits[0].skip`),undefined);
});