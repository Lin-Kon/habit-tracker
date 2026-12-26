import test from "node:test";
import assert from "node:assert/strict";
import {
    MAX_UNPACK_BYTES,
    frameAssembler,
    pipeBytes,
    syncPack,
    unpackSyncPayload,
} from "#infrastructure/sync-codec.js";
import {
    cleanValue,
} from "#infrastructure/sync-validate.js";
import {
    DEVICE,
    SYNC_SET,
    ensureAccount,
    forgetDevice,
    keyCache,
    syncApply,
    syncFlat,
    syncPlan,
} from "#infrastructure/sync-core.js";
import { migrateState } from "#domain/core.js";
import { vaultLock, vaultSetup } from "#infrastructure/vault.js";
import { STATE_VERSION, state } from "#domain/state.js";

test("frameAssembler rejects frames with mismatched checksum under same session id", () => {
    const asm = frameAssembler();
    const first = asm.add("LOS1|ab12|0|2|chk111|partA");
    assert.equal(first.got, 1);
    const bad = asm.add("LOS1|ab12|1|2|chk999|partB");
    assert.equal(bad.bad, "notframe");
});

test("pipeBytes enforces decompression byte limit against gzip bombs", async () => {
    if (typeof CompressionStream !== "function" || typeof DecompressionStream !== "function") {
        return;
    }
    const big = new Uint8Array(120_000).fill(65);
    const compressed = await pipeBytes(big, CompressionStream, 1_000_000);
    await assert.rejects(
        () => pipeBytes(compressed, DecompressionStream, 50_000),
        /size limit/i
    );
    assert.equal(MAX_UNPACK_BYTES, 2_000_000);
});

test("syncFlat strips moodLogs notes when Vault is active and sanitizers strip unknown fields", async () => {
    const prevMood = state.moodLogs;
    const prevVault = state.settings.vault;
    const prevPalaces = state.memoryPalaces;
    try {
        state.moodLogs = [{ date: "2026-12-26", mood: 4, energy: 3, tags: ["calm"], note: "private feeling" }];
        await vaultSetup("sync security test pass");
        const flat = syncFlat();
        assert.equal(SYNC_SET.includes("moodLogs"), true);
        assert.equal(flat["s|moodLogs"][0].note, "");
        assert.equal(flat["s|moodLogs"][0].mood, 4);

        const cleanedMood = cleanValue("s|moodLogs", [{ date: "2026-12-26", mood: 99, energy: 0, note: { iv: "x", ct: "y" }, extra: "drop-me" }]);
        assert.equal(cleanedMood[0].mood, 5);
        assert.equal(cleanedMood[0].energy, 1);
        assert.equal(cleanedMood[0].note, "");
        assert.equal("extra" in cleanedMood[0], false);

        const cleanedPalace = cleanValue("s|memoryPalaces", [{
            id: "mp_1",
            name: "Home",
            theme: "home",
            rooms: [{ id: "r1", name: "Hall", props: [{ id: "p1", kind: "invalid_prop", x: 5, y: 5 }, { id: "p2", kind: "lamp", x: 999, y: 10 }], loci: [] }],
            evil: true,
        }]);
        assert.equal(cleanedPalace.length, 1);
        assert.equal("evil" in cleanedPalace[0], false);
        assert.equal(cleanedPalace[0].rooms[0].props.length, 1);
        assert.equal(cleanedPalace[0].rooms[0].props[0].x, 365);
        assert.equal(cleanedPalace[0].rooms[0].props[0].y, 54);
    } finally {
        vaultLock();
        if (prevVault) { state.settings.vault = prevVault; } else { delete state.settings.vault; }
        state.moodLogs = prevMood;
        state.memoryPalaces = prevPalaces;
    }
});

test("forgetDevice evicts pairing secret from in-memory keyCache", () => {
    const fakeId = "dtestforget1";
    const fakeSecret = "secret-key-cache-evict-test";
    DEVICE.devices[fakeId] = { id: fakeId, name: "Temp", secret: fakeSecret, kid: "00000000001" };
    keyCache[fakeSecret] = { cached: true };
    forgetDevice(fakeId);
    assert.equal(DEVICE.devices[fakeId], undefined);
    assert.equal(keyCache[fakeSecret], undefined);
});

test("syncPack and unpackSyncPayload round-trip safely", async () => {
    const pkt = { app: "lifeos", v: 1, acct: "a1", an: "Test", dev: "d1234", dn: "PC", at: Date.now(), n: 0, r: {} };
    const packed = await syncPack(pkt);
    const unpacked = await unpackSyncPayload(packed, { devices: {}, pending: {} });
    assert.equal(unpacked.app, "lifeos");
    assert.equal(unpacked.acct, "a1");
});

test("schema v8 migrates settings.account to settings.syncAccount while keeping wire key a|me", () => {
    assert.equal(STATE_VERSION, 8);

    const legacyV7 = {
        v: 7,
        account: { mode: "local", email: "" },
        settings: { account: { id: "a_legacy123", name: "Alex", avatar: { emoji: "🌱", color: "#2d5a3d" }, created: 1000 } },
    };
    const migrated = migrateState(legacyV7);
    assert.equal(migrated.v, 8);
    assert.equal("account" in migrated.settings, false);
    assert.equal(migrated.settings.syncAccount.id, "a_legacy123");
    assert.deepEqual(migrated.account, { mode: "local", email: "" });

    const prevCloud = state.account;
    const prevSync = state.settings.syncAccount;
    const prevLegacy = state.settings.account;
    try {
        delete state.settings.syncAccount;
        state.account = { enabled: true, userId: "u_cloud_1", handle: "alex", backupEnabled: true, shareSlices: { habits: true, goals: false, mood: false, reflections: false }, lastSyncAt: null };
        state.settings.account = { id: "a_peer456", name: "OldPeer", avatar: { emoji: "🙂", color: "#2d5a3d" }, created: 2000 };

        const ensured = ensureAccount();
        assert.equal(ensured.id, "a_peer456");
        assert.equal(state.settings.syncAccount.id, "a_peer456");
        assert.equal("account" in state.settings, false);
        assert.equal(state.account.userId, "u_cloud_1");

        const flat = syncFlat();
        assert.equal(flat["a|me"].id, "a_peer456");

        const now = Date.now();
        const plan = syncPlan({
            app: "lifeos",
            v: 1,
            acct: "a_peer456",
            an: "NewName",
            dev: "d_other12",
            dn: "Phone",
            at: now,
            n: 1,
            r: {
                [now]: [["a|me", { id: "a_peer456", name: "NewName", avatar: { emoji: "🌿", color: "#2d5a3d", photo: false }, created: 2000 }]],
            },
        });
        syncApply(plan);
        assert.equal(state.settings.syncAccount.name, "NewName");
        assert.equal("account" in state.settings, false);
        assert.equal(state.account.userId, "u_cloud_1");
    } finally {
        state.account = prevCloud;
        if (prevSync === undefined) { delete state.settings.syncAccount; } else { state.settings.syncAccount = prevSync; }
        if (prevLegacy === undefined) { delete state.settings.account; } else { state.settings.account = prevLegacy; }
    }
});
