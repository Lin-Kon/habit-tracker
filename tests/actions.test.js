import { test } from "node:test";
import assert from "node:assert/strict";
import { reset, H } from "./helpers.js";
import { state, ui } from "#domain/state.js";
import { DEFAULT_CATS } from "#domain/habits.js";
import { ACTION_HANDLERS } from "#ui/kit/ui-kit.js";

globalThis.document = globalThis.document || {
    addEventListener: () => {},
    getElementById: () => null,
    createElement: () => ({ className: "", textContent: "", setAttribute: () => {}, remove: () => {} }),
    body: { appendChild: () => {} },
};
const { exportObj, csvq } = await import("#ui/actions.js");

function runAction(attr, dataset = {}) {
    const entry = ACTION_HANDLERS.find(([a]) => a === attr);
    assert.ok(entry, `Action ${attr} should be registered`);
    return entry[1]({ dataset });
}

test("data-sample loads habits, goals, default cats, profile, and resets transient data", () => {
    reset({ habits: [H({ id: "old" })] });
    Object.assign(state.settings, {
        goals: [{ id: "g_old", name: "Old goal", obj: [] }],
        badges: { streak7: "2026-01-01" },
        plan: { "2026-01-01": "old" },
        reflections: { "2026-01-01": "old" },
        rough: { "2026-01-01": 1 },
        rest: { "2026-01-01": 1 },
        adjLog: [{ id: "x" }],
        collapsed: { health: true },
        hcollapsed: { old: true },
    });

    runAction("data-sample");

    assert.equal(state.habits.length, 14);
    assert.equal(state.settings.goals.length, 2);
    assert.equal(state.cats.length, DEFAULT_CATS.length);
    assert.ok(state.settings.profile && state.settings.profile.name === "Sam");
    assert.deepEqual(state.settings.badges, {});
    assert.deepEqual(state.settings.plan, {});
    assert.deepEqual(state.settings.reflections, {});
    assert.deepEqual(state.settings.rough, {});
    assert.deepEqual(state.settings.rest, {});
    assert.deepEqual(state.settings.adjLog, []);
    assert.deepEqual(state.settings.collapsed, {});
    assert.deepEqual(state.settings.hcollapsed, {});
    assert.ok(ui.snap, "data-sample should save an undo snapshot");
});

test("data-clear clears all user data while preserving app preferences", () => {
    reset({ habits: [H({ id: "a" })] });
    state.cats = [{ id: "custom", name: "Custom", color: "#000000" }];
    Object.assign(state.settings, {
        weekStart: 1,
        weekend: [0, 6],
        rollover: 3,
        coachOn: false,
        goals: [{ id: "g1", name: "Goal", obj: [] }],
        badges: { b1: "2026-01-01" },
        plan: { "2026-01-01": "p" },
        reflections: { "2026-01-01": "r" },
        rough: { "2026-01-01": 1 },
        rest: { "2026-01-01": 1 },
        adjLog: [{ id: "x" }],
        collapsed: { c1: true },
        hcollapsed: { h1: true },
        periods: [{ id: "p1" }],
        profile: { name: "Alex" },
    });

    runAction("data-clear");

    assert.deepEqual(state.habits, []);
    assert.equal(state.cats.length, DEFAULT_CATS.length);
    assert.deepEqual(state.settings.goals, []);
    assert.deepEqual(state.settings.badges, {});
    assert.deepEqual(state.settings.plan, {});
    assert.deepEqual(state.settings.reflections, {});
    assert.deepEqual(state.settings.rough, {});
    assert.deepEqual(state.settings.rest, {});
    assert.deepEqual(state.settings.adjLog, []);
    assert.deepEqual(state.settings.collapsed, {});
    assert.deepEqual(state.settings.hcollapsed, {});
    assert.equal(state.settings.periods.length, 5);
    assert.equal(state.settings.profile, null);

    // App preferences remain intact
    assert.equal(state.settings.weekStart, 1);
    assert.deepEqual(state.settings.weekend, [0, 6]);
    assert.equal(state.settings.rollover, 3);
    assert.equal(state.settings.coachOn, false);
    assert.ok(ui.snap, "data-clear should save an undo snapshot");
});

test("data-undo restores state from the previous snapshot", () => {
    reset({ habits: [H({ id: "keep", name: "Keep Me" })] });
    state.settings.goals = [{ id: "g1", name: "Keep Goal", obj: [] }];

    runAction("data-clear");
    assert.deepEqual(state.habits, []);
    assert.deepEqual(state.settings.goals, []);

    runAction("data-undo");
    assert.equal(state.habits.length, 1);
    assert.equal(state.habits[0].id, "keep");
    assert.equal(state.settings.goals.length, 1);
    assert.equal(state.settings.goals[0].name, "Keep Goal");
});

test("exportObj returns versioned snapshot of state", () => {
    reset({ habits: [H({ id: "h1" })] });
    state.settings.goals = [{ id: "g1", name: "Goal", obj: [] }];
    const out = exportObj();
    assert.equal(out.v, 6);
    assert.ok(typeof out.exported === "string");
    assert.equal(out.habits.length, 1);
    assert.equal(out.settings.goals.length, 1);
    assert.equal(out.cats, state.cats);
});

test("csvq escapes quotes and wraps values in double quotes", () => {
    assert.equal(csvq("plain"), '"plain"');
    assert.equal(csvq('say "hi"'), '"say ""hi"""');
    assert.equal(csvq(42), '"42"');
});
