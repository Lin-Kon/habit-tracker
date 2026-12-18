import { test } from "node:test";
import assert from "node:assert/strict";
import { reset, H } from "./helpers.js";
import { state } from "#domain/state.js";
import { start } from "#application/start.js";

test("start handles empty storage and applies v5 defaults", async () => {
    reset({ habits: [] });
    delete state.settings.v5;
    state.settings.weekStart = 0;
    let persisted = 0;
    const res = await start({
        load: async () => ({ data: null, storeMode: "idb", storeErr: "" }),
        persist: () => { persisted++; }
    });
    assert.deepEqual(res, { storeMode: "idb", storeErr: "" });
    assert.equal(state.habits.length, 0);
    assert.equal(state.settings.v5, 1);
    assert.equal(state.settings.weekStart, 6);
    assert.equal(persisted, 1);
});

test("start migrates legacy array storage", async () => {
    reset({ habits: [] });
    delete state.settings.v5;
    await start({
        load: async () => ({ data: [H({ id: "h1", name: "Walk" })], storeMode: "ls", storeErr: "No IDB" })
    });
    assert.deepEqual(state.habits.map(h => h.id), ["h1"]);
    assert.equal(state.settings.v5, 1);
    assert.equal(state.settings.weekStart, 6);
});

test("start preserves v5 settings when already set and merges cats", async () => {
    reset({ habits: [] });
    await start({
        load: async () => ({
            data: {
                habits: [H({ id: "h2" })],
                settings: { v5: 1, weekStart: 1 },
                cats: [{ id: "c1", name: "Health" }]
            },
            storeMode: "idb",
            storeErr: ""
        })
    });
    assert.deepEqual(state.habits.map(h => h.id), ["h2"]);
    assert.equal(state.settings.weekStart, 1);
    assert.equal(state.settings.v5, 1);
    assert.deepEqual(state.cats.map(c => c.id), ["c1"]);
});

test("start returns fallback storeMode and storeErr for caller toast", async () => {
    reset({ habits: [] });
    const res = await start({
        load: async () => ({ data: undefined, storeMode: "local", storeErr: "IndexedDB blocked" })
    });
    assert.deepEqual(res, { storeMode: "local", storeErr: "IndexedDB blocked" });
});
