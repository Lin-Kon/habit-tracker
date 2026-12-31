import test from "node:test";
import assert from "node:assert/strict";
import { setPersistence } from "#domain/core.js";
import { commit } from "#application/commit.js";
import { dispatch, registerCommand, resetDispatcher } from "#application/dispatcher.js";
import { snapshotSlices } from "#infrastructure/store-dirty.js";

test("dispatch forwards ctx.dirty and result.dirtySlices through commit() to persistence", () => {
    const calls = [];
    setPersistence((_snap, dirtyKeys) => { calls.push(dirtyKeys); });
    resetDispatcher();

    registerCommand("test/dirtyCtx", (_payload, ctx) => {
        ctx.dirty("tasks");
        ctx.dirty(["goals", "v", "tasks"]);
        return { ok: true };
    });
    registerCommand("test/dirtyResult", () => ({
        ok: true,
        dirtySlices: ["habits", "settings"],
    }));
    registerCommand("test/dirtyNone", () => ({ ok: true }));

    try {
        dispatch("test/dirtyCtx");
        dispatch("test/dirtyResult");
        dispatch("test/dirtyNone");
        commit(["promises"]);
        commit();

        assert.deepEqual(calls, [
            ["tasks", "goals"],
            ["habits", "settings"],
            null,
            ["promises"],
            null,
        ]);
    } finally {
        resetDispatcher();
        setPersistence(() => { });
    }
});

test("snapshotSlices skips serializing untouched slices when dirtyKeys is provided", () => {
    let untouchedReads = 0;
    const state = {
        v: 8,
        tasks: [{ id: "t1" }],
        get knowledgeBank() {
            untouchedReads += 1;
            return [{ id: "k1" }];
        },
    };
    const existing = new Map([
        ["tasks", JSON.stringify([{ id: "t0" }])],
        ["knowledgeBank", JSON.stringify([{ id: "k1" }])],
    ]);

    const next = snapshotSlices(state, new Set(["tasks"]), existing);
    assert.equal(next.get("tasks"), JSON.stringify([{ id: "t1" }]));
    assert.equal(untouchedReads, 0);
});
