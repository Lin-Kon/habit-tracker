// The rules behind the new-habit form: the fields each type shows, the start-date window, the errors, and the habit made.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ev, reset, H } from "./helpers.js";

const build = v => { reset({ habits: [] }); return JSON.parse(ev(`JSON.stringify(buildNewHabit(${JSON.stringify(v)}, "2026-11-16", 0))`)); };
const base = { name: "Read", type: "yes", cat: "study", start: "", unit: "", goal: NaN, time: "" };

test("each habit type shows only its own fields", () => {
    assert.deepEqual(JSON.parse(ev(`JSON.stringify(newHabitFields("num"))`)), { numeric: true, timed: false, startDate: true });
    assert.deepEqual(JSON.parse(ev(`JSON.stringify(newHabitFields("time"))`)), { numeric: false, timed: true, startDate: true });
    assert.equal(JSON.parse(ev(`JSON.stringify(newHabitFields("group"))`)).startDate, false);
});

test("the start date may be up to a week either side of today, and no further", () => {
    assert.deepEqual(JSON.parse(ev(`JSON.stringify(startWindow("2026-11-16"))`)), { min: "2026-11-09", max: "2026-11-23" });
    assert.equal(build({ ...base, start: "2026-11-23" }).habit !== undefined, true);
    assert.match(build({ ...base, start: "2026-11-24" }).error, /7 days before or after today/);
});

test("a name is required before anything else is checked", () => {
    assert.equal(build({ ...base, name: "" }).onName, true);
});

test("a counted habit keeps its unit, and a goal only when it is above zero", () => {
    const with_goal = build({ ...base, type: "num", unit: " pages ", goal: 20 }).habit;
    assert.equal(with_goal.unit, "pages");
    assert.equal(with_goal.target, 20);
    const no_goal = build({ ...base, type: "num", unit: "pages", goal: 0 }).habit;
    assert.equal(no_goal.target, undefined);
});

test("a timed habit keeps its time, and a group gets the folder icon", () => {
    assert.equal(build({ ...base, type: "time", time: "21:00" }).habit.target, "21:00");
    assert.equal(build({ ...base, type: "group", name: "Plan" }).habit.icon, "📁");
});

test("a habit starting today runs one cycle; one starting in the past counts the days it has been running", () => {
    assert.equal(build(base).habit.cycles, 1);
    assert.equal(build({ ...base, start: "2026-11-09" }).habit.cycles, 1);
    assert.equal(build({ ...base, start: "2026-11-09" }).habit.created, "2026-11-09");
});
