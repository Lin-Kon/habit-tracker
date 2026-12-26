import { test } from "node:test";
import assert from "node:assert/strict";
import "./helpers.js";
import { onSave } from "#domain/core.js";
import { commit, onCommit } from "#application/commit.js";

test("a commit saves first, then tells every listener in the order they subscribed", () => {
    const seen = [];
    onSave(() => seen.push("saved"));
    onCommit(() => seen.push("first"));
    onCommit(() => seen.push("second"));
    commit();
    assert.deepEqual(seen, ["saved", "first", "second"]);
});

test("a listener that has stopped listening is not told, and the others still are", () => {
    const seen = [];
    const stop = onCommit(() => seen.push("stopped"));
    onCommit(() => seen.push("kept"));
    stop();
    commit();
    assert.deepEqual(seen.filter(x => x === "stopped" || x === "kept"), ["kept"]);
});

test("a listener may stop listening while a commit is being announced", () => {
    let calls = 0;
    const stop = onCommit(() => { calls++; stop(); });
    commit();
    commit();
    assert.equal(calls, 1);
});

test("a throwing listener does not prevent subsequent listeners from firing", () => {
    let ranAfter = false;
    const prevErr = console.error;
    console.error = () => {};
    const stopBad = onCommit(() => { throw new Error("boom"); });
    const stopGood = onCommit(() => { ranAfter = true; });
    try {
        commit();
        assert.equal(ranAfter, true);
    } finally {
        stopBad();
        stopGood();
        console.error = prevErr;
    }
});
