import test from "node:test";
import assert from "node:assert/strict";
import { undoGrace, useGrace } from "#domain/habits.js";
import { TODAY } from "#domain/time-math.js";
import { state } from "#domain/state.js";

test("undoGrace removes only grace-added skips and preserves prior manual skips", () => {
    const today = TODAY();
    state.settings.grace = { max: 6, days: {} };
    state.habits = [
        {
            id: "manual",
            name: "Stretch",
            type: "yes",
            cat: "health",
            created: today,
            cycles: 1,
            done: {},
            skip: { [today]: 1 },
            notes: {},
        },
        {
            id: "due",
            name: "Read",
            type: "yes",
            cat: "study",
            created: today,
            cycles: 1,
            done: {},
            skip: {},
            notes: {},
        },
    ];

    assert.equal(useGrace(today, "personal"), "ok");
    assert.equal(state.habits[0].skip[today], 1);
    assert.equal(state.habits[1].skip[today], 1);

    undoGrace(today);
    assert.equal(state.habits[0].skip[today], 1);
    assert.equal(state.habits[1].skip[today], undefined);
    assert.equal(state.settings.grace.days[today], undefined);
    assert.equal(state.settings.grace.skipped[today], undefined);
});
