// How goals are measured and ordered. Tested by setting a state.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ev, H, reset } from "./helpers.js";

const setGoals = goals => { reset({ habits: [] }); ev(`state.settings.goals = ${JSON.stringify(goals)}`) };
const progress = o => JSON.parse(ev(`JSON.stringify(objProg(${JSON.stringify(o)}))`));
const obj = (id, mode, extra = {}) => ({ id, name: id, mode, created: "2026-11-01", ...extra });

test("a check objective is 100% when done and 0% when not", () => {
    assert.equal(progress(obj("a", "check", { done: true })).p, 100);
    assert.equal(progress(obj("b", "check", { done: false })).p, 0);
});

test("a counted objective is measured by its amount against its target", () => {
    const p = progress(obj("c", "num", { target: 10, cur: 4, unit: "pages" }));
    assert.equal(p.v, 4);
    assert.equal(p.t, 10);
    assert.equal(p.p, 40);
});

test("a goal's progress is the average of its objectives, and 100 once it is done", () => {
    setGoals([{ id: "g", name: "G", status: "active", created: "2026-11-01", due: "", obj: [obj("x", "check", { done: true }), obj("y", "check", { done: false })] }]);
    assert.equal(ev(`goalProg(state.settings.goals[0])`), 50);
    setGoals([{ id: "g", name: "G", status: "done", created: "2026-11-01", due: "", obj: [obj("y", "check", { done: false })] }]);
    assert.equal(ev(`goalProg(state.settings.goals[0])`), 100);
});

test("goals show active first, then paused, then done, each keeping its saved place within that", () => {
    setGoals([
        { id: "d", name: "Done", status: "done", obj: [] },
        { id: "a1", name: "Active 1", status: "active", obj: [] },
        { id: "p", name: "Paused", status: "paused", obj: [] },
        { id: "a2", name: "Active 2", status: "active", obj: [] },
    ]);
    const order = JSON.parse(ev(`JSON.stringify(goalsOrder().map(x => x.g.id))`));
    assert.deepEqual(order, ["a1", "a2", "p", "d"]);
});

test("a time objective converts linked habit minutes according to its unit (hours by default, min, or day)", () => {
    reset({
        habits: [H({
            mpu: 120,
            done: { "2026-11-01": 1 },
            obj: "t1",
        })],
    });
    assert.equal(progress(obj("t1", "time", { target: 4 })).v, 2);
    assert.equal(progress(obj("t1", "time", { target: 180, unit: "min" })).v, 120);
    assert.equal(progress(obj("t1", "time", { target: 1, unit: "day" })).v, 0.1);
});
