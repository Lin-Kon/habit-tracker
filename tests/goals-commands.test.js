import { test } from "node:test";
import assert from "node:assert/strict";
import { reset, H } from "./helpers.js";
import { state } from "#domain/state.js";
import { onCommit } from "#application/commit.js";
import * as G from "#application/goals-commands.js";

let commits = 0;
onCommit(() => commits++);
const tally = fn => { commits = 0; const result = fn(); return { result, commits }; };

test("adding a goal refuses an empty name without committing, and saves a valid goal with a due date", () => {
    reset({});
    const bad = tally(() => G.addGoal({ name: "   ", desc: "x", due: "2026-12-31" }));
    assert.equal(bad.result.ok, false);
    assert.ok(bad.result.error);
    assert.equal(bad.commits, 0);
    assert.equal(state.settings.goals.length, 0);

    const good = tally(() => G.addGoal({ name: " Pass BCS ", desc: " Study hard ", due: "2026-12-31" }));
    assert.equal(good.result.ok, true);
    assert.equal(good.commits, 1);
    assert.equal(good.result.goal.name, "Pass BCS");
    assert.equal(good.result.goal.desc, "Study hard");
    assert.equal(good.result.goal.due, "2026-12-31");
    assert.equal(good.result.goal.status, "active");
});

test("editing a goal updates its fields and refuses an empty name", () => {
    reset({});
    const { goal } = G.addGoal({ name: "Old", desc: "A", due: "2026-12-01" });
    const bad = tally(() => G.editGoal(goal.id, { name: "", desc: "B", due: "" }));
    assert.equal(bad.result.ok, false);
    assert.ok(bad.result.error);
    assert.equal(bad.commits, 0);
    assert.equal(goal.name, "Old");

    const good = tally(() => G.editGoal(goal.id, { name: "New", desc: "B", due: "2027-01-15" }));
    assert.equal(good.result.ok, true);
    assert.equal(good.commits, 1);
    assert.equal(goal.name, "New");
    assert.equal(goal.desc, "B");
    assert.equal(goal.due, "2027-01-15");
});

test("goal status can be paused, resumed, marked done, and reopened", () => {
    reset({});
    const { goal } = G.addGoal({ name: "G" });
    for (const status of ["paused", "active", "done", "active"]) {
        const res = tally(() => G.setGoalStatus(goal.id, status));
        assert.equal(res.result.ok, true);
        assert.equal(res.commits, 1);
        assert.equal(goal.status, status);
    }
});

test("deleting a goal removes it, unlinks habits from its objectives, and does not commit", () => {
    reset({ habits: [H({ id: "h1", obj: "o1" }), H({ id: "h2", obj: "other" })] });
    const { goal } = G.addGoal({ name: "G" });
    goal.obj.push({ id: "o1", name: "O1", mode: "check", created: "2026-11-01" });

    const res = tally(() => G.deleteGoal(goal.id));
    assert.equal(res.result.ok, true);
    assert.equal(res.commits, 0);
    assert.equal(state.settings.goals.length, 0);
    assert.equal(state.habits[0].obj, undefined);
    assert.equal(state.habits[1].obj, "other");
});

test("adding an objective refuses missing name or target 0 (for non-check), and sets mode-specific fields", () => {
    reset({});
    const { goal } = G.addGoal({ name: "G" });

    const noName = tally(() => G.addObjective(goal.id, { name: " ", mode: "check", target: 0 }));
    assert.equal(noName.result.ok, false);
    assert.ok(noName.result.error);
    assert.equal(noName.commits, 0);

    const zeroTarget = tally(() => G.addObjective(goal.id, { name: "Read", mode: "num", target: "0", unit: "pages" }));
    assert.equal(zeroTarget.result.ok, false);
    assert.ok(zeroTarget.result.error);
    assert.equal(zeroTarget.commits, 0);

    const checkObj = G.addObjective(goal.id, { name: "C", mode: "check" }).objective;
    assert.equal(checkObj.target, undefined);
    assert.equal(checkObj.unit, undefined);
    assert.equal(checkObj.cur, undefined);

    const daysObj = G.addObjective(goal.id, { name: "D", mode: "days", target: "10", unit: "ignored" }).objective;
    assert.equal(daysObj.target, 10);
    assert.equal(daysObj.unit, undefined);
    assert.equal(daysObj.cur, undefined);

    const numObj = G.addObjective(goal.id, { name: "N", mode: "num", target: "50", unit: "pages" }).objective;
    assert.equal(numObj.target, 50);
    assert.equal(numObj.unit, "pages");
    assert.equal(numObj.cur, 0);

    const timeObj = G.addObjective(goal.id, { name: "T", mode: "time", target: "12", unit: "h" }).objective;
    assert.equal(timeObj.target, 12);
    assert.equal(timeObj.unit, "h");
    assert.equal(timeObj.cur, undefined);
});

test("editing an objective that changes mode removes stale done, cur, unit, and target fields", () => {
    reset({});
    const { goal } = G.addGoal({ name: "G" });
    const { objective } = G.addObjective(goal.id, { name: "O", mode: "num", target: "10", unit: "pages" });
    objective.cur = 4;

    G.editObjective(objective.id, { name: "O", mode: "check", target: "10", unit: "pages" });
    assert.equal(objective.target, undefined);
    assert.equal(objective.unit, undefined);
    assert.equal(objective.cur, undefined);

    objective.done = true;
    G.editObjective(objective.id, { name: "O", mode: "days", target: "5", unit: "days" });
    assert.equal(objective.done, undefined);
    assert.equal(objective.unit, undefined);
    assert.equal(objective.cur, undefined);
    assert.equal(objective.target, 5);
});

test("toggling a check objective checks and unchecks done", () => {
    reset({});
    const { goal } = G.addGoal({ name: "G" });
    const { objective } = G.addObjective(goal.id, { name: "O", mode: "check" });

    G.toggleObjectiveDone(objective.id);
    assert.equal(objective.done, true);
    G.toggleObjectiveDone(objective.id);
    assert.equal(objective.done, false);
});

test("setting objective progress clamps negative numbers to 0", () => {
    reset({});
    const { goal } = G.addGoal({ name: "G" });
    const { objective } = G.addObjective(goal.id, { name: "O", mode: "num", target: "10", unit: "pages" });

    G.setObjectiveProgress(objective.id, "-5");
    assert.equal(objective.cur, 0);
    G.setObjectiveProgress(objective.id, "7");
    assert.equal(objective.cur, 7);
});

test("deleting an objective removes it, unlinks habits, and does not commit", () => {
    reset({ habits: [H({ id: "h1", obj: "o1" })] });
    const { goal } = G.addGoal({ name: "G" });
    goal.obj.push({ id: "o1", name: "O1", mode: "check", created: "2026-11-01" });

    const res = tally(() => G.deleteObjective("o1"));
    assert.equal(res.result.ok, true);
    assert.equal(res.commits, 0);
    assert.equal(goal.obj.length, 0);
    assert.equal(state.habits[0].obj, undefined);
});
