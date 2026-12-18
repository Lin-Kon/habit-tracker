import test from "node:test";
import assert from "node:assert/strict";
import { state, ui } from "#domain/state.js";
import { clearAllData, loadSampleData } from "#application/data-commands.js";
import {
    noteGet,
    noteSet,
    reflGet,
    reflSet,
    vaultClearPlain,
    vaultLock,
    vaultLocked,
    vaultSetup,
} from "#infrastructure/vault.js";

function resetStateForTest() {
    vaultLock();
    ui.vaultRecovery = "";
    state.habits = [
        { id: "h1", name: "Read", type: "bool", cat: "c1", done: {}, notes: {} },
    ];
    state.settings.periods = [];
    state.settings.reflections = {};
    delete state.settings.vault;
}

test("clearAllData + vaultClearPlain wipes unlocked plaintext caches while keeping vault unlocked", async () => {
    resetStateForTest();
    await vaultSetup("correct horse battery staple");
    assert.equal(vaultLocked(), false);

    await reflSet("2026-W50", "Private weekly reflection");
    await noteSet(state.habits[0], "2026-12-15", "Private daily note");
    assert.equal(reflGet("2026-W50"), "Private weekly reflection");
    assert.equal(noteGet(state.habits[0], "2026-12-15"), "Private daily note");

    clearAllData();
    vaultClearPlain();

    assert.equal(vaultLocked(), false);
    assert.equal(reflGet("2026-W50"), "");
    assert.deepEqual(state.settings.reflections, {});
    assert.equal(noteGet({ id: "h1", notes: { "2026-12-15": { iv: "x", ct: "y" } } }, "2026-12-15"), "");
});

test("loadSampleData + vaultClearPlain drops stale reflections from unlocked memory", async () => {
    resetStateForTest();
    await vaultSetup("another strong passphrase");
    await reflSet("2026-W50", "Should not survive sample load");

    loadSampleData();
    vaultClearPlain();

    assert.equal(vaultLocked(), false);
    assert.equal(reflGet("2026-W50"), "");
});

test("vaultClearPlain invalidates an in-flight reflSet encryption write", async () => {
    resetStateForTest();
    await vaultSetup("epoch guard passphrase");

    // Start encryption without awaiting, then clear before AES-GCM resolves.
    const pendingWrite = reflSet("2026-W51", "Stale in-flight reflection");
    clearAllData();
    vaultClearPlain();
    await pendingWrite;

    assert.equal(reflGet("2026-W51"), "");
    assert.equal(state.settings.reflections["2026-W51"], undefined);
});
