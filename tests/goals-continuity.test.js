import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { state } from "#domain/state.js";
import { goalHistorySummary, snapshotGoalChange } from "#domain/goals-logic.js";
import { addGoal, addObjective, editGoal, setGoalStatus, toggleObjectiveDone } from "#application/goals-commands.js";

beforeEach(() => {
    state.habits = [];
    state.settings.goals = [];
});

test("editing a goal retains prior context, replaced fields, and carried-forward objectives", () => {
    const added = addGoal({ name: "Pass exam", desc: "Initial plan", due: "2027-01-15" });
    assert.equal(added.ok, true);
    const goal = added.goal;

    const obj = addObjective(goal.id, { name: "Finish chapter 1", mode: "check" });
    assert.equal(obj.ok, true);
    toggleObjectiveDone(obj.objective.id);

    const noop = editGoal(goal.id, { name: "Pass exam", desc: "Initial plan", due: "2027-01-15" });
    assert.equal(noop.ok, true);
    assert.equal(noop.change, null);
    assert.equal(goalHistorySummary(goal).count, 0);

    const edited = editGoal(goal.id, { name: "Pass exam with honors", desc: "Updated plan", due: "2027-02-01" });
    assert.equal(edited.ok, true);
    assert.ok(edited.change);
    assert.deepEqual(edited.change.replaced, ["name", "desc", "due"]);
    assert.equal(edited.change.previous.name, "Pass exam");
    assert.equal(edited.change.previous.progress, 100);
    assert.deepEqual(edited.change.carriesForward.objectiveIds, [obj.objective.id]);

    const summary = goalHistorySummary(goal);
    assert.equal(summary.count, 1);
    assert.equal(summary.carriesForwardCount, 1);
    assert.deepEqual(summary.replacedFields, ["name", "desc", "due"]);
});

test("changing goal status records prior status while carrying progress forward", () => {
    const { goal } = addGoal({ name: "Daily walk", due: "2027-03-01" });
    const paused = setGoalStatus(goal.id, "paused");
    assert.equal(paused.ok, true);
    assert.equal(paused.change.previous.status, "active");
    assert.deepEqual(paused.change.replaced, ["status"]);
    assert.equal(goalHistorySummary(goal).count, 1);

    const snap = snapshotGoalChange(goal, { name: goal.name, desc: goal.desc, due: goal.due, status: "paused" });
    assert.equal(snap, null);
});
