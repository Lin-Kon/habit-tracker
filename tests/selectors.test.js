import { test } from "node:test";
import assert from "node:assert/strict";
import { state } from "#domain/state.js";
import { selectGoals, selectActiveGoals, taskDueDate } from "#domain/selectors.js";
import { buildTagDetail } from "#domain/tags.js";
import { dispatch, resetDispatcher } from "#application/dispatcher.js";
import { registerAllCommands } from "#application/register-commands.js";
import { reset } from "./helpers.js";

test("selectors prefer canonical settings.goals and task.dueAt over legacy fallbacks", () => {
    const src = {
        goals: [{ id: "legacy", name: "Legacy" }],
        settings: {
            goals: [
                { id: "g1", name: "Active Goal", status: "active" },
                { id: "g2", name: "Paused Goal", status: "paused" },
                { id: "g3", name: "Done Goal", status: "done" },
                { id: "g4", name: "Archived Goal", archived: true },
            ],
        },
    };
    assert.deepEqual(selectGoals(src).map(g => g.id), ["g1", "g2", "g3", "g4"]);
    assert.deepEqual(selectActiveGoals(src).map(g => g.id), ["g1"]);
    assert.deepEqual(selectGoals({ goals: [{ id: "legacy-only" }] }).map(g => g.id), ["legacy-only"]);

    assert.equal(taskDueDate({ dueAt: "2027-02-10T09:00:00Z", due: "2026-01-01" }), "2027-02-10");
    assert.equal(taskDueDate({ due: "2026-01-01" }), "2026-01-01");
    assert.equal(taskDueDate({}), "");
});

test("buildTagDetail indexes goals from canonical settings.goals", () => {
    const detail = buildTagDetail({
        settings: {
            goals: [
                { id: "g-mar", name: "Run Marathon", desc: "Endurance training plan", tags: ["running"] },
            ],
        },
        habits: [],
        tasks: [],
        promises: [],
        knowledgeBank: [],
        moodLogs: [],
        experiments: [],
    }, "running");

    const goalHits = detail.relatedGoals || [];
    assert.equal(goalHits.length, 1);
    assert.equal(goalHits[0].item.id, "g-mar");
    assert.equal(goalHits[0].explicit, true);
});

test("knowledge/findRelevant resolves activeGoalIds from canonical settings.goals", () => {
    reset();
    state.knowledgeBank = [];
    state.settings = {
        ...state.settings,
        goals: [
            { id: "g-live", title: "Learn Memory", status: "active", archived: false },
            { id: "g-paused", title: "Paused", status: "paused", archived: false },
        ],
    };
    resetDispatcher();
    registerAllCommands();

    try {
        dispatch("knowledge/create", { title: "Spaced repetition", summary: "Recall intervals", goalId: "g-live" });
        dispatch("knowledge/create", { title: "Paused spaced note", summary: "Recall intervals", goalId: "g-paused" });
        const matches = dispatch("knowledge/findRelevant", { query: "recall", limit: 5 }).matches;
        const byTitle = new Map(matches.map(m => [m.item.title, m.goalAligned]));
        assert.equal(byTitle.get("Spaced repetition"), true);
        assert.equal(byTitle.get("Paused spaced note"), false);
    } finally {
        resetDispatcher();
    }
});
