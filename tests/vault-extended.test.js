import test from "node:test";
import assert from "node:assert/strict";
import { state, ui } from "#domain/state.js";
import {
    armIdle,
    fieldGet,
    fieldLocked,
    fieldSet,
    idleMins,
    lockNow,
    noteGet,
    noteLocked,
    noteSet,
    onLocked,
    reflGet,
    reflSet,
    registerMediaMigrator,
    vaultLock,
    vaultLocked,
    vaultNewRecovery,
    vaultOff,
    vaultOffAsync,
    vaultOn,
    vaultRekey,
    vaultSetup,
    vaultUnlock,
    vaultUnlockRecovery,
} from "#infrastructure/vault.js";

function resetVault() {
    vaultLock();
    ui.vaultRecovery = "";
    state.habits = [{ id: "h1", name: "Read", type: "yes", cat: "c1", done: {}, notes: {} }];
    state.reflections = {};
    state.moodLogs = [];
    delete state.settings.vault;
    delete state.settings.lockMins;
}

test("vaultRekey rotates passphrase and rejects old passphrase", async () => {
    resetVault();
    assert.equal(await vaultRekey("nope"), false);

    await vaultSetup("old passphrase 123");
    await reflSet("2026-W01", "Keep me safe");
    assert.equal(await vaultRekey("new passphrase 456"), true);

    vaultLock();
    assert.equal(await vaultUnlock("old passphrase 123"), false);
    assert.equal(await vaultUnlock("new passphrase 456"), true);
    assert.equal(reflGet("2026-W01"), "Keep me safe");
});

test("vaultNewRecovery and vaultUnlockRecovery validate codes and recover access", async () => {
    resetVault();
    assert.equal(await vaultNewRecovery(), false);

    await vaultSetup("recovery test pass");
    const firstCode = ui.vaultRecovery;
    assert.equal(await vaultNewRecovery(), true);
    const secondCode = ui.vaultRecovery;
    assert.notEqual(secondCode, firstCode);

    vaultLock();
    assert.equal(await vaultUnlockRecovery("short"), false);
    assert.equal(await vaultUnlockRecovery("0".repeat(32)), false);
    assert.equal(await vaultUnlockRecovery(secondCode), true);
    assert.equal(vaultLocked(), false);
});

test("vaultOff and vaultOffAsync invoke media migrator and restore plaintext", async () => {
    resetVault();
    const calls = [];
    registerMediaMigrator({
        async seal() { calls.push("seal"); },
        async unseal() { calls.push("unseal"); return { ok: true }; },
    });
    try {
        assert.equal(vaultOff(), false);
        assert.deepEqual(await vaultOffAsync(), { ok: false, media: null });

        await vaultSetup("migrator test pass");
        assert.ok(calls.includes("seal"));
        await noteSet(state.habits[0], "2026-12-20", "Habit note");
        const mood = { date: "2026-12-20", note: "" };
        state.moodLogs = [mood];
        await fieldSet(mood, "note", "mood|2026-12-20|note", "Mood note");

        const res = await vaultOffAsync();
        assert.equal(res.ok, true);
        assert.deepEqual(res.media, { ok: true });
        assert.ok(calls.includes("unseal"));
        assert.equal(vaultOn(), false);
        assert.equal(state.habits[0].notes["2026-12-20"], "Habit note");
        assert.equal(mood.note, "Mood note");
    } finally {
        registerMediaMigrator(null);
    }
});

test("reflSet, noteSet, and fieldSet respect unlocked, locked, and off states including deletion", async () => {
    resetVault();
    const mood = { date: "2026-12-21", note: "" };
    assert.equal(await reflSet("2026-W02", "plain refl"), true);
    assert.equal(await reflSet("2026-W02", ""), true);
    assert.equal(await noteSet(state.habits[0], "2026-12-21", "plain note"), true);
    assert.equal(await noteSet(state.habits[0], "2026-12-21", ""), true);
    assert.equal(await fieldSet(null, "note", "k", "x"), false);
    assert.equal(await fieldSet(mood, "note", "k", "hello"), true);
    assert.equal(fieldGet(mood, "note", "k"), "hello");
    assert.equal(fieldGet(null, "note", "k"), "");

    await vaultSetup("state test pass");
    await reflSet("2026-W03", "secret");
    await reflSet("2026-W03", "");
    await noteSet(state.habits[0], "2026-12-22", "secret note");
    await noteSet(state.habits[0], "2026-12-22", "");
    await fieldSet(mood, "note", "mood|2026-12-21|note", "secret mood");
    await fieldSet(mood, "note", "mood|2026-12-21|note", null);

    await noteSet(state.habits[0], "2026-12-23", "locked check");
    vaultLock();
    assert.equal(noteLocked(state.habits[0], "2026-12-23"), true);
    assert.equal(noteGet(state.habits[0], "2026-12-23"), "");
    assert.equal(await reflSet("2026-W04", "blocked"), false);
    assert.equal(await noteSet(state.habits[0], "2026-12-24", "blocked"), false);
    assert.equal(await fieldSet(mood, "note", "k", "blocked"), false);
    assert.equal(fieldLocked(mood, "note"), false);
});

test("idleMins, armIdle, and lockNow notify listeners cleanly", async () => {
    resetVault();
    assert.equal(idleMins(), 5);
    state.settings.lockMins = 15;
    assert.equal(idleMins(), 15);
    state.settings.lockMins = 99;
    assert.equal(idleMins(), 5);

    let fired = 0;
    onLocked(() => { fired++; });
    lockNow();
    assert.equal(fired, 0);

    await vaultSetup("idle lock test pass");
    armIdle();
    lockNow();
    assert.equal(fired, 1);
    assert.equal(vaultLocked(), true);
});
