import { test } from "node:test";
import assert from "node:assert/strict";
import { reset, H } from "./helpers.js";
import { onSave, persist, save, setPersistence } from "#domain/core.js";
import { state } from "#domain/state.js";

test("before any storage is plugged in, saving writes nothing and does not fail", () => {
    reset({ habits: [H({ id: "a" })] });
    assert.doesNotThrow(() => persist());
});

test("saving hands the whole data to the plugged-in storage, then runs the save hooks", () => {
    reset({ habits: [H({ id: "a" })] });
    const order = [], got = [];
    setPersistence(snapshot => { order.push("stored"); got.push(snapshot); });
    onSave(() => order.push("hook"));
    save();
    assert.deepEqual(order, ["stored", "hook"]);
    assert.equal(got[0].v, 6);
    assert.equal(got[0].habits, state.habits);
    assert.equal(got[0].settings, state.settings);
    assert.equal(got[0].cats, state.cats);
    setPersistence(() => { });
});
