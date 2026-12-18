import test from "node:test";
import assert from "node:assert/strict";
import { state } from "#domain/state.js";
import { importHabits } from "#application/data-commands.js";

test("importHabits rejects malformed payloads without mutating live state", () => {
    state.habits = [{ id: "h1", name: "Walk", type: "bool", cat: "c1", done: {}, notes: {} }];
    state.cats = [{ id: "c1", name: "Health" }];
    state.settings.theme = "dark";

    // Serialize live state before running bad imports to assert atomic no-op behavior on every failure.
    const before = JSON.stringify({ habits: state.habits, cats: state.cats, settings: state.settings });
    // Cover non-object roots, null/array habit maps, bad notes, null/incomplete cats, and array settings.
    const badPayloads = [
        null,
        "not-an-object",
        [{ id: "h2", name: "Null done", done: null }],
        [{ id: "h2", name: "Array done", done: [] }],
        [{ id: "h2", name: "Bad notes", done: {}, notes: "oops" }],
        { habits: [{ id: "h2", name: "Valid", done: {} }], cats: [null] },
        { habits: [{ id: "h2", name: "Valid", done: {} }], cats: [{ id: "c2" }] },
        { habits: [{ id: "h2", name: "Valid", done: {} }], settings: ["not-an-object"] },
    ];

    for (const payload of badPayloads) {
        const res = importHabits(payload);
        assert.equal(res.ok, false);
        assert.equal(
            JSON.stringify({ habits: state.habits, cats: state.cats, settings: state.settings }),
            before
        );
    }
});
