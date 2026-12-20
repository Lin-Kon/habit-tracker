import {test} from "node:test";
import assert from "node:assert/strict";
import {ev,reset,H} from "./helpers.js";
import { todayHabits } from "#domain/today-logic.js";
import { state } from "#domain/state.js";
import { setOffDay } from "#domain/schedule-rules.js";

/* Fixed clock for these tests: 11:00. Default periods: Morning ends 12:00, Afternoon ends 17:00. */
const plan=(opts={})=>JSON.parse(ev(`JSON.stringify(planToday(${JSON.stringify({now:660,...opts})}))`));
const names=list=>list.map(h=>h.name);
const setGoals=goals=>ev(`state.settings.goals=${JSON.stringify(goals)}`);
const goal=(id,objIds,status="active")=>({id,name:"Goal "+id,status,created:"2026-11-01",obj:objIds.map(o=>({id:o,name:"Objective "+o,mode:"check",done:false}))});

test("smart order: overdue first, then due within the hour, then the rest",()=>{
  reset({habits:[H({id:"c",name:"Evening task",by:"evening"}),H({id:"b",name:"Afternoon task",by:"afternoon"}),H({id:"a",name:"Morning task",by:"morning"})]});
  // at 16:30 the morning deadline (12:00) has passed, the afternoon one (17:00) is within the hour, the evening one is later
  assert.deepEqual(names(plan({now:990}).pending),["Morning task","Afternoon task","Evening task"]);
});

test("deadline sort orders by the nearest deadline",()=>{
  reset({habits:[H({id:"a",name:"Afternoon",by:"afternoon"}),H({id:"b",name:"Morning",by:"morning"})]});
  assert.deepEqual(names(plan({sort:"deadline"}).pending),["Morning","Afternoon"]);
});

test("streak sort puts the longest current streak first",()=>{
  reset({habits:[
    H({id:"a",name:"Short",done:{"2026-11-15":1}}),
    H({id:"b",name:"Long",done:{"2026-11-13":1,"2026-11-14":1,"2026-11-15":1}})]});
  assert.deepEqual(names(plan({sort:"streak"}).pending),["Long","Short"]);
});

test("a habit with a deadline and a live goal shows in both Due soon and its goal",()=>{
  reset({habits:[H({id:"a",name:"Read",by:"morning",obj:"o1"})]});
  setGoals([goal("g1",["o1"])]);
  const p=plan();
  assert.deepEqual(names(p.due),["Read"]);
  assert.deepEqual(names(p.goals[0].objectives[0].habits),["Read"]);
});

test("standalone habits exclude deadline habits already surfaced in Due soon",()=>{
  reset({habits:[H({id:"a",name:"Due",by:"morning"}),H({id:"b",name:"Loose"})]});
  const p=plan();
  assert.deepEqual(names(p.due),["Due"]);
  assert.deepEqual(names(p.standalone),["Loose"]);
});

test("standalone habits exclude those linked to a live goal",()=>{
  reset({habits:[H({id:"a",name:"Linked",obj:"o1"}),H({id:"b",name:"Loose"})]});
  setGoals([goal("g1",["o1"])]);
  assert.deepEqual(names(plan().standalone),["Loose"]);
});

test("a finished goal releases its habits to standalone",()=>{
  reset({habits:[H({id:"a",name:"Was linked",obj:"o1"})]});
  setGoals([goal("g1",["o1"],"done")]);
  assert.deepEqual(names(plan().standalone),["Was linked"]);
});

test("the category filter keeps only that category",()=>{
  reset({habits:[H({id:"a",name:"Study A",cat:"study"}),H({id:"b",name:"Health B",cat:"health"})]});
  assert.deepEqual(names(plan({cat:"health"}).pending),["Health B"]);
});

test("done and skipped habits move to finished, not pending",()=>{
  reset({habits:[H({id:"a",name:"Done",done:{"2026-11-16":1}}),H({id:"b",name:"Skipped"}),H({id:"c",name:"Open"})]});
  ev(`state.habits[1].skip={"2026-11-16":1}`);
  const p=plan();
  assert.deepEqual(names(p.finished).sort(),["Done","Skipped"]);
  assert.deepEqual(names(p.pending),["Open"]);
});

test("minutesLeft is Infinity without a deadline and negative once it has passed",()=>{
  reset({habits:[H({id:"a",by:"morning"}),H({id:"b"})]});
  assert.equal(ev(`minutesLeft(state.habits[1],660,"2026-11-16")`),Infinity);
  assert.equal(ev(`minutesLeft(state.habits[0],800,"2026-11-16")`)<0,true);
});

test("todayHabits omits a weekly habit once its off-day-reduced needOf target is met", () => {
    setOffDay("2026-12-16", "p", "Personal");
    state.habits = [{
        id: "w1",
        name: "Run",
        type: "yes",
        cat: "health",
        freq: { t: "weekly", n: 3 },
        weekPause: true,
        created: "2026-12-01",
        cycles: 1,
        done: { "2026-12-14": 1, "2026-12-15": 1 },
        notes: {},
    }];

    assert.equal(todayHabits("2026-12-16").length, 0);
});
