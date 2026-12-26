import test from "node:test";
import assert from "node:assert/strict";
import { state, ui } from "#domain/state.js";
import { norm } from "#domain/core.js";
import { buildBackupPayload, validateBackupPayload } from "#domain/account-rules.js";
import { decryptSnapshot, encryptSnapshot } from "#infrastructure/cloud-backup-crypto.js";
import { registerCloudAdapter, resetCloudAdapter } from "#infrastructure/cloud-adapter.js";
import { registerInfra } from "#application/ports.js";
import { registerAllCommands } from "#application/register-commands.js";
import { clearAllData } from "#application/data-commands.js";
import { dispatch, resetDispatcher } from "#application/dispatcher.js";
import { start } from "#application/start.js";
import { H, reset } from "./helpers.js";

function createMemoryCloudAdapter() {
    let session = null;
    const snapshots = new Map();
    return {
        id: "memory-test",
        isConfigured: () => true,
        auth: {
            async signUp({ handle }) {
                return { ok: true, userId: "u_1", handle, session: { userId: "u_1", handle } };
            },
            async signIn({ handle }) {
                return { ok: true, userId: "u_1", handle, session: { userId: "u_1", handle } };
            },
            async signOut() {
                return { ok: true };
            },
            getSession: () => session,
            setSession: s => { session = s; }
        },
        encryptedBackup: {
            async uploadSnapshot({ userId, envelope }) {
                snapshots.set(userId, envelope);
                return { ok: true };
            },
            async downloadLatestSnapshot({ userId }) {
                const envelope = snapshots.get(userId);
                return envelope ? { ok: true, envelope } : { ok: false, error: "Not found" };
            }
        },
        publicFeed: {
            publishHabit: async () => ({ ok: true }),
            unpublishHabit: async () => ({ ok: true }),
            fetchFeed: async () => ({ ok: true, items: [] }),
            reportItem: async () => ({ ok: true })
        },
        circles: {
            createInvite: async () => ({ ok: true }),
            acceptInvite: async () => ({ ok: true }),
            sendSuggestion: async () => ({ ok: true }),
            fetchCircleUpdates: async () => ({ ok: true, suggestions: [], checkIns: [] })
        },
        _snapshots: snapshots
    };
}

test("buildBackupPayload respects shareSlices and strips locked vault notes/reflections", () => {
    const src = {
        account: {
            enabled: true,
            shareSlices: { habits: true, goals: false, mood: false, reflections: true }
        },
        habits: [{ id: "h1", name: "Read", notes: { "2026-12-20": "secret" } }],
        cats: [{ id: "c1", name: "Mind" }],
        settings: { goals: [{ id: "g1", title: "Private goal" }] },
        moodLogs: [{ date: "2026-12-20", mood: 4 }],
        reflections: { "2026-12-20": "Locked journal entry" }
    };

    const lockedPayload = buildBackupPayload(src, { vaultLocked: true });
    assert.equal(lockedPayload.slices.habits.length, 1);
    assert.equal(lockedPayload.slices.habits[0].notes, undefined);
    assert.equal(lockedPayload.slices.goals, undefined);
    assert.equal(lockedPayload.slices.moodLogs, undefined);
    assert.equal(lockedPayload.slices.reflections, undefined);

    const unlockedPayload = buildBackupPayload(src, { vaultLocked: false });
    assert.deepEqual(unlockedPayload.slices.reflections, { "2026-12-20": "Locked journal entry" });
});

test("buildBackupPayload decrypts portable Vault blobs when unlocked and drops unresolved blobs", () => {
    const src = {
        account: {
            enabled: true,
            shareSlices: { habits: true, goals: false, mood: true, reflections: true }
        },
        habits: [{ id: "h1", name: "Read", notes: { "2026-12-20": { iv: "iv1", ct: "ct1" }, "2026-12-21": { iv: "iv2", ct: "ct2" } } }],
        cats: [{ id: "c1", name: "Mind" }],
        moodLogs: [{ date: "2026-12-20", mood: 4, note: { iv: "iv3", ct: "ct3" } }],
        reflections: { "2026-12-20": { iv: "iv4", ct: "ct4" } }
    };

    const payload = buildBackupPayload(src, {
        vaultLocked: false,
        resolveNote: (_h, d) => (d === "2026-12-20" ? "Portable habit note" : ""),
        resolveMoodNote: () => "Portable mood note",
        resolveRefl: () => "Portable reflection",
    });

    assert.deepEqual(payload.slices.habits[0].notes, { "2026-12-20": "Portable habit note" });
    assert.equal(payload.slices.moodLogs[0].note, "Portable mood note");
    assert.deepEqual(payload.slices.reflections, { "2026-12-20": "Portable reflection" });

    // Without resolvers, raw { iv, ct } blobs are dropped instead of poisoning another device.
    const noResolver = buildBackupPayload(src, { vaultLocked: false });
    assert.deepEqual(noResolver.slices.habits[0].notes, {});
    assert.equal(noResolver.slices.moodLogs[0].note, "");
    assert.deepEqual(noResolver.slices.reflections, {});
});

test("encryptSnapshot and decryptSnapshot round-trip and reject wrong passphrase", async () => {
    const envelope = await encryptSnapshot({ v: 1, createdAt: 1, slices: { habits: [] } }, "correct-horse-battery");
    assert.equal(envelope.v, 1);
    assert.ok(envelope.ct && envelope.iv && envelope.salt);

    const out = await decryptSnapshot(envelope, "correct-horse-battery");
    assert.equal(validateBackupPayload(out).ok, true);

    await assert.rejects(() => decryptSnapshot(envelope, "wrong-passphrase"));
});

test("decryptSnapshot honors valid custom envelope.iter and rejects out-of-range iterations", async () => {
    const customIter = 120000;
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode("custom-iter-pass"), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: customIter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify({ v: 1, createdAt: 1, slices: { habits: [] } })));
    const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
    const envelope = { v: 1, iter: customIter, salt: b64(salt), iv: b64(iv), ct: b64(ct) };

    const restored = await decryptSnapshot(envelope, "custom-iter-pass");
    assert.equal(validateBackupPayload(restored).ok, true);

    await assert.rejects(() => decryptSnapshot({ ...envelope, iter: 10 }, "custom-iter-pass"), /iteration/i);
    await assert.rejects(() => decryptSnapshot({ ...envelope, iter: 99999999 }, "custom-iter-pass"), /iteration/i);
});

test("account sign-up, encrypted upload, restore, session reload, and sign-out preserve local data", async () => {
    reset({ habits: [H({ id: "h_local", name: "Morning Walk", notes: { "2026-12-20": "vault secret" } })] });
    resetDispatcher();
    registerAllCommands();

    const adapter = createMemoryCloudAdapter();
    registerCloudAdapter(adapter);
    registerInfra({ vault: { vaultLocked: () => true, vaultOn: () => true } });

    state.reflections = { "2026-12-20": "encrypted-blob" };
    norm();

    const up = dispatch("account/signUp", { handle: "monirul", password: "password123" });
    const upRes = await up.result;
    assert.equal(upRes.ok, true);
    assert.equal(state.account.userId, "u_1");

    dispatch("account/setBackupEnabled", { enabled: true });
    const bak = dispatch("account/uploadBackup", { passphrase: "backup-passphrase-99" });
    const bakRes = await bak.result;
    assert.equal(bakRes.ok, true);

    const storedRaw = JSON.stringify(adapter._snapshots.get("u_1"));
    assert.equal(storedRaw.includes("Morning Walk"), false);
    assert.equal(storedRaw.includes("vault secret"), false);

    reset({ habits: [] });
    const rest = dispatch("account/restoreBackup", { passphrase: "backup-passphrase-99" });
    const restRes = await rest.result;
    assert.equal(restRes.ok, true);
    assert.equal(state.habits.length, 1);
    assert.equal(state.habits[0].name, "Morning Walk");

    // Simulate reload: persisted habits + account loaded from storage, session restored from adapter
    const savedSnapshot = JSON.parse(JSON.stringify({ habits: state.habits, account: { ...state.account, userId: null } }));
    reset({ habits: [] });
    await start({ load: async () => ({ data: savedSnapshot }) });
    assert.equal(state.account.userId, "u_1");
    assert.equal(state.habits.length, 1);

    const out = dispatch("account/signOut");
    await out.result;
    assert.equal(state.account.userId, null);
    assert.equal(state.habits.length, 1);
});

test("encryptSnapshot and decryptSnapshot handle >200KB payloads without stack overflow", async () => {
    const largeReflections = {};
    for (let i = 0; i < 400; i++) {
        largeReflections[`2026-01-${String(i).padStart(3, "0")}`] = "x".repeat(600);
    }
    const payload = { v: 1, createdAt: 1, slices: { reflections: largeReflections } };
    const envelope = await encryptSnapshot(payload, "large-payload-passphrase");
    assert.ok(envelope.ct.length > 200000);
    const restored = await decryptSnapshot(envelope, "large-payload-passphrase");
    assert.equal(validateBackupPayload(restored).ok, true);
    assert.equal(Object.keys(restored.slices.reflections).length, 400);
});

test("restoreEncryptedBackup saves pre-restore state into ui.snap for undo", async () => {
    reset({ habits: [H({ id: "h_remote", name: "Cloud Habit" })] });
    resetDispatcher();
    registerAllCommands();
    const adapter = createMemoryCloudAdapter();
    registerCloudAdapter(adapter);
    registerInfra({ vault: { vaultLocked: () => false, vaultOn: () => false } });

    await dispatch("account/signUp", { handle: "monirul", password: "password123" }).result;
    dispatch("account/setBackupEnabled", { enabled: true });
    await dispatch("account/uploadBackup", { passphrase: "backup-passphrase-99" }).result;

    reset({ habits: [H({ id: "h_local_before", name: "Local Pre-Restore Habit" })] });
    state.account.enabled = true;
    state.account.backupEnabled = true;
    state.account.userId = "u_1";
    ui.snap = null;

    const rest = await dispatch("account/restoreBackup", { passphrase: "backup-passphrase-99" }).result;
    assert.equal(rest.ok, true);
    assert.equal(state.habits[0].name, "Cloud Habit");
    assert.ok(ui.snap, "restoreBackup should populate ui.snap before overwriting local state");
    const snapParsed = JSON.parse(ui.snap);
    assert.equal(snapParsed.habits[0].name, "Local Pre-Restore Habit");

    resetCloudAdapter();
    resetDispatcher();
});

test("clearAllData wipes account/circles state and clears persisted cloud session across reloads", async () => {
    reset({ habits: [H({ id: "h1", name: "Walk" })] });
    resetDispatcher();
    registerAllCommands();
    const adapter = createMemoryCloudAdapter();
    let signOutCalls = 0;
    const origSignOut = adapter.auth.signOut;
    adapter.auth.signOut = async (...args) => {
        signOutCalls += 1;
        return origSignOut(...args);
    };
    registerCloudAdapter(adapter);

    await dispatch("account/signUp", { handle: "monirul", password: "password123" }).result;
    assert.equal(state.account.userId, "u_1");
    assert.equal(adapter.auth.getSession()?.userId, "u_1");

    clearAllData();
    assert.equal(state.account, null);
    assert.equal(state.circles, null);
    assert.equal(adapter.auth.getSession(), null);
    assert.equal(signOutCalls, 1);

    await start({ load: async () => ({ data: null }) });
    assert.equal(state.account.userId, null);

    resetCloudAdapter();
    resetDispatcher();
});
