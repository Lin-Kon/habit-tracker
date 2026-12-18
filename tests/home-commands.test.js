import { test } from "node:test";
import assert from "node:assert/strict";
import { ev, reset, H } from "./helpers.js";
import { state } from "#domain/state.js";
import { onCommit } from "#application/commit.js";
import * as HC from "#application/home-commands.js";

let commits = 0;
onCommit(() => commits++);
const tally = fn => { commits = 0; const result = fn(); return { result, commits }; };
const today = () => ev("TODAY()");

test("setRoughDay marks today as rough (1) and clearRoughDay removes it, each committing once", () => {
    reset();
    const set = tally(() => HC.setRoughDay());
    assert.equal(set.commits, 1);
    assert.equal(state.settings.rough[today()], 1);

    const clr = tally(() => HC.clearRoughDay());
    assert.equal(clr.commits, 1);
    assert.equal(today() in state.settings.rough, false);
});

test("takeRestDay marks today as rest (2) and returns the count, and undoRestDay clears it", () => {
    reset({ habits: [H({ id: "a" }), H({ id: "b" })] });
    const rest = tally(() => HC.takeRestDay());
    assert.equal(rest.commits, 1);
    assert.equal(rest.result, 2);
    assert.equal(state.settings.rough[today()], 2);

    const undo = tally(() => HC.undoRestDay());
    assert.equal(undo.commits, 1);
    assert.equal(today() in state.settings.rough, false);
});

test("toggleSleep starts sleep when inactive and logs mins when waking", () => {
    reset();
    const start = tally(() => HC.toggleSleep());
    assert.equal(start.commits, 1);
    assert.equal(start.result.started, true);
    assert.equal(start.result.paused, null);
    assert.ok(state.settings.sleep.active > 0);

    state.settings.sleep.active = Date.now() - 120000;
    const wake = tally(() => HC.toggleSleep());
    assert.equal(wake.commits, 1);
    assert.equal(wake.result.woke, true);
    assert.ok(wake.result.mins >= 2);
    assert.equal(state.settings.sleep.active, null);
    assert.ok(state.settings.sleep.log[today()]);
});
