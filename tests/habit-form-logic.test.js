// Which fields a habit's edit panel offers. Tested by setting a state.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ev, reset, H } from "./helpers.js";

const plan = o => JSON.parse(ev(`JSON.stringify(habitFieldPlan(state.habits.find(x => x.id === ${JSON.stringify(o.id)})))`));

test("a timed habit offers no sessions, no timer and no per-unit minutes", () => {
    reset({ habits: [H({ id: "t", type: "time", target: "07:00" })] });
    const p = plan({ id: "t" });
    assert.equal(p.timed, true);
    assert.equal(p.sessions, false);
    assert.equal(p.timer, false);
    assert.equal(p.minutesPerUnit, false);
    assert.equal(p.background, false);
});

test("a habit with sessions cannot also use a timer", () => {
    reset({ habits: [H({ id: "s", type: "yes", slots: [{ id: "a", name: "Morning" }, { id: "b", name: "Night" }] })] });
    const p = plan({ id: "s" });
    assert.equal(p.sessions, true);
    assert.equal(p.timer, false);
    assert.equal(p.background, false);
});

test("a days-per-week goal has no finish-by time, and offers the weekly holiday rule", () => {
    reset({ habits: [H({ id: "w", type: "yes", freq: { t: "weekly", n: 3 } })] });
    const p = plan({ id: "w" });
    assert.equal(p.finishBy, false);
    assert.equal(p.weeklyPause, true);
});

test("a group has no frequency, no finish-by, and reports its sub-habits", () => {
    reset({ habits: [H({ id: "g", type: "group" }), H({ id: "k", type: "yes", parent: "g" })] });
    const p = plan({ id: "g" });
    assert.equal(p.group, true);
    assert.equal(p.finishBy, false);
    assert.equal(p.showGroupPicker, false);
    assert.equal(p.subHabitCount, 1);
});

test("the holiday rule is offered only once a country is set", () => {
    reset({ habits: [H({ id: "a", type: "yes" })] });
    assert.equal(plan({ id: "a" }).holidayPause, false);
    ev(`state.settings.place = { country: "BD" }`);
    assert.equal(plan({ id: "a" }).holidayPause, true);
});
