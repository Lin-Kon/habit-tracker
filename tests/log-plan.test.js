// The Log's decisions: which habits show on a day, how they group, and what counts as done. Tested without a page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ev, reset, H } from "./helpers.js";

const plan = () => JSON.parse(ev("JSON.stringify(logPlan(ui.sel))"));
const DAY = "2026-11-16"; // the fixed test day (a Monday)

test("a habit done on the day counts toward its category", () => {
    reset({ habits: [H({ id: "a", name: "A", cat: "study", done: { [DAY]: 1 } }), H({ id: "b", name: "B", cat: "study" })] });
    const [s] = plan().sections;
    assert.equal(s.done, 1);
    assert.equal(s.total, 2);
});

test("with Hide done on, a finished habit is not shown but still counts", () => {
    reset({ habits: [H({ id: "a", name: "A", cat: "study", done: { [DAY]: 1 } }), H({ id: "b", name: "B", cat: "study" })] });
    ev("state.settings.hideDone = true");
    const [s] = plan().sections;
    assert.deepEqual(s.items.map(it => [it.habit.name, it.shown]), [["A", false], ["B", true]]);
    assert.equal(s.done, 1);
});

test("a habit not scheduled today is left out, and counted as off for the day", () => {
    reset({ habits: [H({ id: "w", name: "Weekend only", cat: "study", freq: { t: "weekends" } })] });
    const p = plan();
    assert.deepEqual(p.sections, []);
    assert.equal(p.offCount, 1);
});

test("Show them lists the habits that are not scheduled today", () => {
    reset({ habits: [H({ id: "w", name: "Weekend only", cat: "study", freq: { t: "weekends" } })] });
    ev("ui.showOff = true");
    assert.equal(plan().sections[0].items[0].habit.name, "Weekend only");
});

test("a group stays visible while a child is pending, and hides when every child is done", () => {
    reset({
        habits: [
            H({ id: "g", name: "Group", type: "group", cat: "study" }),
            H({ id: "k", name: "Child", type: "yes", cat: "study", parent: "g" }),
        ],
    });
    let [s] = plan().sections;
    assert.equal(s.items[0].group.id, "g");
    assert.equal(s.items[0].showGroup, true);
    assert.deepEqual(s.items[0].shown.map(x => x.id), ["k"]);

    reset({
        habits: [
            H({ id: "g", name: "Group", type: "group", cat: "study" }),
            H({ id: "k", name: "Child", type: "yes", cat: "study", parent: "g", done: { [DAY]: 1 } }),
        ],
    });
    ev("state.settings.hideDone = true");
    [s] = plan().sections;
    assert.equal(s.items[0].showGroup, false);
});
