import {test} from "node:test";
import assert from "node:assert/strict";
import {ev,reset,H} from "./helpers.js";

const study=()=>H({id:"n",type:"num",unit:"minutes",cat:"study",created:"2026-11-01",done:{"2026-11-16":90}});

test("a budget prompt appears when the limit is passed",()=>{
  reset({habits:[study()],budgets:{study:60}});
  assert.ok(ev(`attentionPrompts()`).some(p=>p.k==="budget:study"));
});

test("no budget prompt when under the limit",()=>{
  reset({habits:[study()],budgets:{study:120}});
  assert.equal(ev(`attentionPrompts()`).some(p=>p.k==="budget:study"),false);
});

test("a dismissed prompt stays hidden for the day",()=>{
  reset({habits:[study()],budgets:{study:60},dismissed:{"2026-11-16|budget:study":1}});
  assert.equal(ev(`attentionPrompts()`).some(p=>p.k==="budget:study"),false);
});

test("prompts can be turned off entirely",()=>{
  reset({habits:[study()],budgets:{study:60},prompts:false});
  assert.equal(ev(`attentionPrompts().length`),0);
});

test("a missed-yesterday prompt follows a run of three or more",()=>{
  const done={};for(let i=1;i<=14;i++){const d=ev(`addDays("2026-11-16",-${i+1})`);done[d]=1}
  reset({habits:[H({id:"m",created:"2026-11-01",done})]});
  assert.ok(ev(`attentionPrompts()`).some(p=>p.k==="miss:m"));
});