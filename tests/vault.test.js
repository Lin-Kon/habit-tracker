import test from "node:test";
import assert from "node:assert/strict";
import { state, ui } from "#domain/state.js";
import { clearAllData, loadSampleData } from "#application/data-commands.js";
import {
    fieldGet,
    fieldLocked,
    fieldSet,
    friendMsgKey,
    getVaultDecryptErrors,
    kbNoteKey,
    moodNoteKey,
    noteGet,
    noteSet,
    periodReflFieldKey,
    reflGet,
    reflSet,
    rehydratePlain,
    toB64,
    vaultClearPlain,
    vaultLock,
    vaultLocked,
    vaultOff,
    vaultSetup,
    vaultUnlock,
} from "#infrastructure/vault.js";

function resetStateForTest() {
    vaultLock();
    ui.vaultRecovery = "";
    state.habits = [
        { id: "h1", name: "Read", type: "bool", cat: "c1", done: {}, notes: {} },
    ];
    state.periods = [];
    state.reflections = {};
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
    assert.deepEqual(state.reflections, {});
    assert.equal(noteGet({ id: "h1", notes: { "2026-12-15": { iv: "x", ct: "y" } } }, "2026-12-15"), "");
});

test("loadSampleData + vaultClearPlain drops stale reflections from unlocked memory", async () => {
    resetStateForTest();
    await vaultSetup("another strong passphrase");
    await reflSet("2026-W50", "Should not survive sample load");

    await loadSampleData();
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
    assert.equal(state.reflections["2026-W51"], undefined);
});

test("vault tracks per-item decryption errors in openWith and resets on lock", async () => {
    resetStateForTest();
    await vaultSetup("decrypt error passphrase");
    await reflSet("2026-W52", "Good entry");
    state.reflections["2026-W53"] = { iv: "AAAAAAAAAAAAAAAA", ct: "BBBB" };
    vaultLock();
    assert.equal(getVaultDecryptErrors(), 0);

    const unlocked = await vaultUnlock("decrypt error passphrase");
    assert.equal(unlocked, true);
    assert.equal(reflGet("2026-W52"), "Good entry");
    assert.equal(getVaultDecryptErrors(), 1);

    vaultLock();
    assert.equal(getVaultDecryptErrors(), 0);
});

test("vault toB64 encodes >100KB buffers safely without stack overflow", () => {
    const big = new Uint8Array(120_000).fill(65);
    const encoded = toB64(big);
    assert.equal(encoded.length, 160_000);
});

test("vaultUnlock rejects out-of-bounds or invalid PBKDF2 iteration counts", async () => {
    resetStateForTest();
    await vaultSetup("bounded iter passphrase");
    vaultLock();

    for (const badIter of [1, 50_000, 999_999_999, NaN, "310000x"]) {
        state.settings.vault.iter = badIter;
        const ok = await vaultUnlock("bounded iter passphrase");
        assert.equal(ok, false);
        assert.equal(vaultLocked(), true);
    }
});

test("vault v3 seals, locks, unlocks, upgrades v2 plaintext, and unseals all sensitive slices", async () => {
    resetStateForTest();
    state.moodLogs = [{ date: "2026-12-26", mood: 4, energy: 3, tags: ["calm"], note: "Secret mood note" }];
    state.periodReflections = [{ id: "pr1", period: "weekly", text: "Deep reflection", whatMattered: "Health", learned: "Rest helps" }];
    state.friendMessages = [{ id: "fm1", friendId: "mira", from: "user", text: "Private chat", at: "2026-12-26T00:00:00Z" }];
    state.knowledgeBank = [{ id: "kb1", title: "Idea", summary: "Public summary", notes: "Private research note", tags: [] }];

    // Setup v3 seals all sensitive fields while keeping plaintext readable in cache while unlocked.
    await vaultSetup("vault v3 strong passphrase");
    assert.equal(state.settings.vault.v, 3);
    assert.equal(typeof state.moodLogs[0].note, "object");
    assert.equal(typeof state.periodReflections[0].text, "object");
    assert.equal(typeof state.periodReflections[0].whatMattered, "object");
    assert.equal(typeof state.periodReflections[0].learned, "object");
    assert.equal(typeof state.friendMessages[0].text, "object");
    assert.equal(typeof state.knowledgeBank[0].notes, "object");
    assert.equal(state.knowledgeBank[0].summary, "Public summary");
    assert.equal(fieldGet(state.moodLogs[0], "note", moodNoteKey(state.moodLogs[0])), "Secret mood note");
    assert.equal(fieldGet(state.periodReflections[0], "learned", periodReflFieldKey(state.periodReflections[0], "learned")), "Rest helps");
    assert.equal(fieldGet(state.friendMessages[0], "text", friendMsgKey(state.friendMessages[0])), "Private chat");
    assert.equal(fieldGet(state.knowledgeBank[0], "notes", kbNoteKey(state.knowledgeBank[0])), "Private research note");

    // Lock clears plaintext caches and blocks fieldSet writes (fail-closed).
    vaultLock();
    assert.equal(fieldLocked(state.moodLogs[0], "note"), true);
    assert.equal(fieldGet(state.moodLogs[0], "note", moodNoteKey(state.moodLogs[0])), "");
    assert.equal(await fieldSet(state.moodLogs[0], "note", moodNoteKey(state.moodLogs[0]), "Should fail"), false);

    // Simulate a legacy v2 vault containing newly added plaintext sensitive fields; unlock auto-upgrades to v3.
    state.settings.vault.v = 2;
    state.moodLogs.push({ date: "2026-12-27", mood: 2, energy: 2, tags: [], note: "Unsealed v2 mood" });
    assert.equal(await vaultUnlock("vault v3 strong passphrase"), true);
    assert.equal(state.settings.vault.v, 3);
    assert.equal(typeof state.moodLogs[1].note, "object");
    assert.equal(fieldGet(state.moodLogs[1], "note", moodNoteKey(state.moodLogs[1])), "Unsealed v2 mood");

    // In-flight fieldSet write is invalidated by vaultClearPlain().
    const pendingField = fieldSet(state.knowledgeBank[0], "notes", kbNoteKey(state.knowledgeBank[0]), "Stale note");
    vaultClearPlain();
    await pendingField;
    assert.equal(fieldGet(state.knowledgeBank[0], "notes", kbNoteKey(state.knowledgeBank[0])), "");

    // Re-unlock and turn vault off -> restores plaintext across all slices.
    assert.equal(await vaultUnlock("vault v3 strong passphrase"), true);
    assert.equal(vaultOff(), true);
    assert.equal(state.moodLogs[0].note, "Secret mood note");
    assert.equal(state.periodReflections[0].text, "Deep reflection");
    assert.equal(state.friendMessages[0].text, "Private chat");
    assert.equal(state.knowledgeBank[0].notes, "Private research note");

    // Clean up extra slices created by this test.
    state.moodLogs = [];
    state.periodReflections = [];
    state.friendMessages = [];
    state.knowledgeBank = [];
});

test("rehydratePlain refreshes caches after external slice reload and locks if vault header mismatches", async () => {
    resetStateForTest();
    await vaultSetup("rehydrate test passphrase");
    await reflSet("2026-W01", "Initial reflection");
    assert.equal(reflGet("2026-W01"), "Initial reflection");

    // Simulate external tab updating ciphertext of another key; rehydratePlain refreshes without re-entering passphrase.
    const savedHeader = { ...state.settings.vault };
    const r1 = await rehydratePlain();
    assert.equal(r1.ok, true);
    assert.equal(r1.locked, false);
    assert.equal(reflGet("2026-W01"), "Initial reflection");

    // Simulate external tab removing or replacing vault header -> must lock fail-closed.
    state.settings.vault = { ...savedHeader, check: { iv: "AAAAAAAAAAAAAAAA", ct: "BBBB" } };
    const r2 = await rehydratePlain();
    assert.equal(r2.ok, false);
    assert.equal(r2.locked, true);
    assert.equal(vaultLocked(), true);
});
