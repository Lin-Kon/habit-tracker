import test from "node:test";
import assert from "node:assert/strict";
import {
    DEFAULT_GC_GRACE_MS,
    collectMediaRefs,
    computeStorageBreakdown,
    createMediaRef,
    isValidMediaId,
    planMediaGc,
} from "#domain/media-refs.js";
import {
    resolveLocaleFallbackChain,
    selectBestPack,
    validatePackManifest,
} from "#domain/pack-manifest.js";
import {
    MEDIA_DB_VERSION,
    decryptMediaBlob,
    encryptMediaBlob,
    hashMediaBytes,
    makeOwnerKey,
    putMedia,
    releaseMediaOwner,
    resetMediaDB,
    sealAllPrivateMedia,
    unsealAllPrivateMedia,
    getMediaBlob,
    getMediaMeta,
} from "#infrastructure/media-store.js";
import { pickSupportedAudioMime } from "#infrastructure/media-pipeline.js";
import { loadJsonPack } from "#infrastructure/pack-loader.js";
import {
    exportMediaArchive,
    importMediaArchive,
    readMediaArchiveManifest,
} from "#infrastructure/media-archive.js";
import { createMediaAudioStore } from "#ui/chat/media-audio-adapter.js";
import { registerInfra } from "#application/ports.js";
import {
    buildStorageBuckets,
    classifyStorageBucket,
    formatStorageBytes,
    getMediaStorageReport,
    runMediaGc,
} from "#application/media-commands.js";

const HASH_A = `sha256:${"a".repeat(64)}`;
const HASH_B = `sha256:${"b".repeat(64)}`;
const HASH_C = `sha256:${"c".repeat(64)}`;

test("media-refs validates sha256 IDs, creates normalized MediaRef, and collects live refs", () => {
    assert.equal(isValidMediaId(HASH_A), true);
    assert.equal(isValidMediaId("sha256:short"), false);
    assert.equal(createMediaRef({ id: "bad", kind: "image" }).ok, false);
    assert.equal(createMediaRef({ id: HASH_A, kind: "video" }).ok, false);

    const created = createMediaRef({
        id: HASH_A,
        kind: "image",
        mime: "image/webp",
        bytes: 42000,
        width: 1280.4,
        height: 720.2,
        thumbId: HASH_B,
        encrypted: true,
        ownerSlice: "memoryPalaces",
        ownerId: "mp1",
    });
    assert.equal(created.ok, true);
    assert.equal(created.ref.width, 1280);
    assert.equal(created.ref.height, 720);
    assert.equal(created.ref.thumbId, HASH_B);

    const live = collectMediaRefs({
        memoryPalaces: [{ coverMediaId: HASH_A, rooms: [{ bgMediaId: HASH_B, loci: [{ audioId: HASH_C }] }] }],
        friendMessages: [{ audioId: HASH_A }],
    });
    assert.deepEqual([...live].sort(), [HASH_A, HASH_B, HASH_C]);
});

test("media-refs storage breakdown and grace-window GC plan work accurately", () => {
    const nowMs = Date.parse("2026-12-26T12:00:00Z");
    const oldIso = new Date(nowMs - DEFAULT_GC_GRACE_MS - 60_000).toISOString();
    const freshIso = new Date(nowMs - 60_000).toISOString();
    const records = [
        { id: HASH_A, kind: "image", bytes: 1000, encrypted: true, ownerSlice: "memoryPalaces", createdAt: oldIso },
        { id: HASH_B, kind: "audio", bytes: 500, encrypted: false, ownerSlice: "chatAudio", createdAt: oldIso },
        { id: HASH_C, kind: "audio", bytes: 250, encrypted: false, ownerSlice: "chatAudio", createdAt: freshIso },
    ];

    const summary = computeStorageBreakdown(records, 10_000);
    assert.equal(summary.totalBytes, 1750);
    assert.equal(summary.encryptedBytes, 1000);
    assert.equal(summary.byKind.audio, 750);
    assert.equal(summary.bySlice.memoryPalaces, 1000);

    const gc = planMediaGc(records, new Set([HASH_A]), { nowMs, graceMs: DEFAULT_GC_GRACE_MS });
    assert.deepEqual(gc.deleteIds, [HASH_B]);
    assert.deepEqual(gc.keptOrphanIds, [HASH_C]);
    assert.equal(gc.reclaimBytes, 500);
});

test("media-store hashes deterministically and round-trips AES-GCM-256 encrypted blobs", async () => {
    const bytes = new TextEncoder().encode("lifeos private voice note");
    const h1 = await hashMediaBytes(bytes);
    const h2 = await hashMediaBytes(bytes);
    assert.equal(h1, h2);
    assert.equal(isValidMediaId(h1), true);

    const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    const enc = await encryptMediaBlob(bytes, key);
    assert.notDeepEqual(enc.bytes, bytes);
    const dec = await decryptMediaBlob(enc.bytes, enc.iv, key, "audio/webm");
    assert.equal(await dec.text(), "lifeos private voice note");
});

test("media-pipeline selects best supported audio MIME with Safari MP4 fallback", () => {
    assert.equal(pickSupportedAudioMime({ isTypeSupported: m => m === "audio/mp4" }), "audio/mp4");
    assert.equal(pickSupportedAudioMime({ isTypeSupported: m => m === "audio/webm;codecs=opus" }), "audio/webm;codecs=opus");
    assert.equal(pickSupportedAudioMime({ isTypeSupported: () => false }), "");
});

test("pack-manifest validates manifests, resolves fallback chains, and selects best locale pack", () => {
    assert.deepEqual(resolveLocaleFallbackChain("bn-BD"), ["bn-bd", "bn", "en"]);
    assert.deepEqual(resolveLocaleFallbackChain("en"), ["en"]);
    assert.equal(validatePackManifest({ id: "bad//id", category: "locales", url: "./x.json" }).ok, false);
    assert.equal(validatePackManifest({ id: "evil", category: "locales", url: "//evil.com/x.json" }).ok, false);
    assert.equal(validatePackManifest({ id: "http_bad", category: "locales", url: "http://evil.com/x.json" }).ok, false);
    assert.equal(validatePackManifest({ id: "bn-pack", category: "locales", locale: "bn", url: "./packs/bn.json" }).ok, true);

    const catalog = [
        { id: "en-l", category: "locales", locale: "en" },
        { id: "bn-l", category: "locales", locale: "bn" },
    ];
    assert.equal(selectBestPack(catalog, "locales", "bn-BD").id, "bn-l");
    assert.equal(selectBestPack(catalog, "locales", "fr-FR").id, "en-l");
});

test("pack-loader verifies SHA-256 hash and caches valid JSON packs", async () => {
    const body = JSON.stringify({ hello: "world" });
    const rawBytes = new TextEncoder().encode(body);
    const digest = await crypto.subtle.digest("SHA-256", rawBytes);
    const sha256 = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");

    const storeMap = new Map();
    const prevCaches = Object.getOwnPropertyDescriptor(globalThis, "caches");
    Object.defineProperty(globalThis, "caches", {
        configurable: true,
        writable: true,
        value: {
            async open() {
                return {
                    async match(url) { return storeMap.get(url) || null; },
                    async put(url, res) { storeMap.set(url, res); },
                    async keys() { return [...storeMap.keys()].map(url => ({ url })); },
                    async delete(url) { return storeMap.delete(url); },
                };
            },
            async delete() { storeMap.clear(); return true; },
        },
    });
    try {
        const manifest = { id: "demo", category: "samples", locale: "en", url: "./packs/demo.json", sha256 };
        const bad = await loadJsonPack({ ...manifest, sha256: "0".repeat(64) }, {
            fetchImpl: async () => new Response(body, { status: 200 }),
        });
        assert.equal(bad.ok, false);
        assert.match(bad.error, /integrity/i);

        let fetchCount = 0;
        const ok1 = await loadJsonPack(manifest, {
            fetchImpl: async () => { fetchCount += 1; return new Response(body, { status: 200 }); },
        });
        assert.equal(ok1.ok, true);
        assert.equal(ok1.source, "network");
        assert.deepEqual(ok1.data, { hello: "world" });

        const ok2 = await loadJsonPack(manifest, {
            fetchImpl: async () => { fetchCount += 1; return new Response(body, { status: 200 }); },
        });
        assert.equal(ok2.ok, true);
        assert.equal(ok2.source, "cache");
        assert.equal(fetchCount, 1);
    } finally {
        if (prevCaches) { Object.defineProperty(globalThis, "caches", prevCaches); }
        else { delete globalThis.caches; }
    }
});

test("media-audio-adapter routes chat voice notes via media port and fails closed when Vault locked", async () => {
    const saved = [];
    const deleted = [];
    registerInfra({
        media: {
            putMedia: async (_blob, meta, opts) => {
                const rec = { id: HASH_A, ...meta, encrypted: Boolean(opts?.encrypt) };
                saved.push(rec);
                return rec;
            },
            listMediaByOwner: async () => saved,
            getMediaBlob: async id => ({ locked: false, meta: saved.find(r => r.id === id), blob: new Blob(["ok"], { type: "audio/webm" }) }),
            releaseMediaOwner: async id => { deleted.push(id); return { deleted: true, remainingOwners: 0 }; },
            deleteMedia: async id => { deleted.push(id); },
        },
        vault: {
            vaultOn: () => true,
            vaultLocked: () => true,
            isVaultUnlocked: () => false,
            getVaultKey: () => null,
        },
    });
    const audioStore = createMediaAudioStore();
    assert.equal(await audioStore.saveClip("coach:", { blob: new Blob(["secret"]) }), null);
    assert.equal(saved.length, 0);

    const fakeKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    registerInfra({
        vault: {
            vaultOn: () => true,
            vaultLocked: () => false,
            isVaultUnlocked: () => true,
            getVaultKey: () => fakeKey,
        },
    });
    const savedClip = await audioStore.saveClip("coach:", { blob: new Blob(["secret"], { type: "audio/webm" }), durationSec: 3.5 });
    assert.equal(savedClip.encrypted, true);
    assert.equal(savedClip.durationSec, 3.5);
    const loaded = await audioStore.loadClips("coach:");
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].encrypted, true);
    await audioStore.clearTarget("coach:");
    assert.deepEqual(deleted, [HASH_A]);
});

test("media-store owner-set ref-counting preserves shared blobs and migrates private media on Vault seal/unseal", async () => {
    assert.equal(MEDIA_DB_VERSION, 2);
    assert.equal(makeOwnerKey("chatAudio", "friend:mira"), "chatAudio:friend%3Amira");

    const blobs = new Map();
    const metas = new Map();
    const makeFakeDb = () => ({
        objectStoreNames: { contains: () => true },
        close() {},
        transaction(_stores, _mode) {
            const pending = [];
            const tx = {
                oncomplete: null,
                onerror: null,
                onabort: null,
                objectStore(name) {
                    const map = name === "blobs" ? blobs : metas;
                    return {
                        get(k) {
                            const req = { result: undefined, onsuccess: null, onerror: null };
                            pending.push(() => { req.result = map.get(k); req.onsuccess?.(); });
                            return req;
                        },
                        put(val, k) {
                            const key = name === "blobs" ? k : val.id;
                            pending.push(() => { map.set(key, val); });
                        },
                        delete(k) {
                            pending.push(() => { map.delete(k); });
                        },
                        getAll() {
                            const req = { result: undefined, onsuccess: null, onerror: null };
                            pending.push(() => { req.result = [...map.values()]; req.onsuccess?.(); });
                            return req;
                        },
                    };
                },
            };
            queueMicrotask(() => {
                for (const fn of pending) { fn(); }
                tx.oncomplete?.();
            });
            return tx;
        },
    });
    const prevIdb = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
    Object.defineProperty(globalThis, "indexedDB", {
        configurable: true,
        writable: true,
        value: {
            open() {
                const req = { result: makeFakeDb(), onupgradeneeded: null, onsuccess: null, onerror: null };
                queueMicrotask(() => req.onsuccess?.());
                return req;
            },
        },
    });
    resetMediaDB();
    try {
        const bytes = new TextEncoder().encode("shared-private-clip");
        const r1 = await putMedia(bytes, { kind: "audio", mime: "audio/webm", ownerSlice: "chatAudio", ownerId: "coach:" });
        const r2 = await putMedia(bytes, { kind: "audio", mime: "audio/webm", ownerSlice: "chatAudio", ownerId: "friend:mira" });
        assert.equal(r1.id, r2.id);
        assert.equal(r2.owners.length, 2);

        // Releasing one owner keeps the blob alive for the other owner.
        const rel1 = await releaseMediaOwner(r1.id, "chatAudio", "coach:");
        assert.equal(rel1.deleted, false);
        assert.equal(rel1.remainingOwners, 1);
        assert.equal(blobs.has(r1.id), true);

        // Vault seal encrypts private media in place without touching public packs.
        const pubBytes = new TextEncoder().encode("public-garden-sprite");
        const pub = await putMedia(pubBytes, { kind: "sprite", mime: "image/webp", ownerSlice: "packs", ownerId: "garden" });
        const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
        const sealedRes = await sealAllPrivateMedia(key);
        assert.equal(sealedRes.sealed, 1);
        assert.equal(sealedRes.failed, 0);
        assert.equal((await getMediaMeta(r1.id)).encrypted, true);
        assert.equal((await getMediaMeta(pub.id)).encrypted, false);

        // Downgrade guard: calling putMedia with encrypt:false on an already encrypted hash keeps it encrypted.
        const noDowngrade = await putMedia(bytes, { kind: "audio", mime: "audio/webm", ownerSlice: "memoryPalaces", ownerId: "mp1" }, { encrypt: false });
        assert.equal(noDowngrade.encrypted, true);
        assert.equal(noDowngrade.owners.length, 2);

        // Vault unseal restores plaintext cleanly.
        const unsealedRes = await unsealAllPrivateMedia(key);
        assert.equal(unsealedRes.unsealed, 1);
        assert.equal(unsealedRes.failed, 0);
        const restored = await getMediaBlob(r1.id);
        assert.equal(await restored.blob.text(), "shared-private-clip");

        // Releasing final two owners deletes the blob completely.
        assert.equal((await releaseMediaOwner(r1.id, "chatAudio", "friend:mira")).deleted, false);
        assert.equal((await releaseMediaOwner(r1.id, "memoryPalaces", "mp1")).deleted, true);
        assert.equal(blobs.has(r1.id), false);
    } finally {
        resetMediaDB();
        if (prevIdb) { Object.defineProperty(globalThis, "indexedDB", prevIdb); }
        else { delete globalThis.indexedDB; }
    }
});

test("media-archive LOSM1 round-trips blobs verbatim, verifies SHA-256, and rejects tampered archives", async () => {
    const plainBytes = new TextEncoder().encode("palace-photo-bytes-123");
    const plainId = await hashMediaBytes(plainBytes);
    const encBytes = new Uint8Array([9, 8, 7, 6, 5]);
    const encId = HASH_B;

    const sourceStore = new Map([
        [plainId, {
            meta: { id: plainId, kind: "image", mime: "image/webp", bytes: plainBytes.byteLength, encrypted: false, ownerSlice: "memoryPalaces", ownerId: "mp1", owners: ["memoryPalaces:mp1"], alt: "Room photo", createdAt: "2026-12-26T00:00:00Z" },
            blob: new Blob([plainBytes], { type: "image/webp" }),
        }],
        [encId, {
            meta: { id: encId, kind: "audio", mime: "audio/webm", bytes: encBytes.byteLength, encrypted: true, iv: "AAAAAAAAAAAAAAAA", ownerSlice: "chatAudio", ownerId: "coach:", owners: ["chatAudio:coach%3A"], alt: "", createdAt: "2026-12-26T00:00:00Z" },
            blob: new Blob([encBytes], { type: "application/octet-stream" }),
        }],
    ]);

    const fakeSourceAdapter = {
        listAllMediaMeta: async () => [...sourceStore.values()].map(x => x.meta),
        getRawMediaBlob: async id => sourceStore.get(id) || null,
        getMediaBlob: async id => sourceStore.get(id) || null,
    };

    const exported = await exportMediaArchive(fakeSourceAdapter, { includeEncrypted: true });
    assert.equal(exported.ok, true);
    assert.equal(exported.entryCount, 2);
    assert.equal(exported.skippedEncrypted, 0);

    const parsed = await readMediaArchiveManifest(exported.blob);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.manifest.entries.length, 2);

    // Import into a fresh target adapter.
    const targetPlain = [];
    const targetEnc = [];
    const fakeTargetAdapter = {
        putMedia: async (bytes, meta) => { targetPlain.push({ id: meta.id, text: new TextDecoder().decode(bytes) }); },
        putRawEncryptedMedia: async (bytes, meta) => { targetEnc.push({ id: meta.id, bytes: [...bytes], iv: meta.iv }); },
    };
    const res = await importMediaArchive(exported.blob, fakeTargetAdapter);
    assert.equal(res.ok, true);
    assert.equal(res.imported, 2);
    assert.equal(targetPlain[0].text, "palace-photo-bytes-123");
    assert.deepEqual(targetEnc[0].bytes, [9, 8, 7, 6, 5]);

    // Flip 1 byte in the plaintext payload -> SHA-256 verification must reject it.
    const rawBuf = new Uint8Array(await exported.blob.arrayBuffer());
    rawBuf[parsed.payloadStart] ^= 0xff;
    const tampered = await importMediaArchive(new Blob([rawBuf]), fakeTargetAdapter);
    assert.equal(tampered.ok, false);
    assert.equal(tampered.failed, 1);
    assert.match(tampered.errors[0].error, /SHA-256/i);

    // Bad magic rejected immediately.
    const badMagic = await readMediaArchiveManifest(new Blob([new Uint8Array(24)]));
    assert.equal(badMagic.ok, false);
});

test("media-commands groups storage buckets, protects chatAudio clips, and runs grace-window GC", async () => {
    assert.equal(classifyStorageBucket("memoryPalaces"), "palace");
    assert.equal(classifyStorageBucket("chatAudio"), "voice");
    assert.equal(classifyStorageBucket("garden"), "garden");
    assert.equal(classifyStorageBucket("packs"), "other");
    assert.equal(classifyStorageBucket(""), "other");
    assert.equal(formatStorageBytes(0), "0 KB");
    assert.equal(formatStorageBytes(2048), "2.0 KB");

    const buckets = buildStorageBuckets({ memoryPalaces: 600, chatAudio: 200, garden: 100, packs: 100 }, 1000);
    assert.deepEqual(
        buckets.map(b => [b.label, b.bytes, b.pct]),
        [["Palace", 600, 60], ["Voice", 200, 20], ["Garden", 100, 10], ["Other", 100, 10]]
    );

    const nowMs = Date.parse("2026-12-26T12:00:00Z");
    const oldIso = new Date(nowMs - DEFAULT_GC_GRACE_MS - 60_000).toISOString();
    const freshIso = new Date(nowMs - 60_000).toISOString();
    const HASH_D = `sha256:${"d".repeat(64)}`;
    const deleted = [];
    const records = [
        { id: HASH_A, kind: "image", bytes: 1000, ownerSlice: "memoryPalaces", ownerId: "mp1", createdAt: oldIso },
        { id: HASH_B, kind: "audio", bytes: 500, ownerSlice: "chatAudio", ownerId: "coach:", createdAt: oldIso },
        { id: HASH_C, kind: "image", bytes: 400, ownerSlice: "memoryPalaces", ownerId: "mp-old", createdAt: oldIso },
        { id: HASH_D, kind: "image", bytes: 250, ownerSlice: "memoryPalaces", ownerId: "mp-undo", createdAt: freshIso },
    ];
    const srcState = { memoryPalaces: [{ bgMediaId: HASH_A }] };

    registerInfra({
        media: {
            listAllMediaMeta: async () => records,
            estimateMediaQuota: async () => ({ usage: 0, quota: 0 }),
            deleteMedia: async id => { deleted.push(id); },
        },
    });

    const report = await getMediaStorageReport({ srcState, nowMs });
    assert.equal(report.browserEstimate.supported, false);
    assert.equal(report.breakdown.totalBytes, 2150);
    assert.deepEqual(report.gcPlan.deleteIds, [HASH_C]);
    assert.deepEqual(report.gcPlan.keptOrphanIds, [HASH_D]);

    const dry = await runMediaGc({ srcState, nowMs, dryRun: true });
    assert.equal(dry.deletedCount, 0);
    assert.equal(deleted.length, 0);

    const res = await runMediaGc({ srcState, nowMs });
    assert.equal(res.deletedCount, 1);
    assert.equal(res.keptOrphanCount, 1);
    assert.equal(res.reclaimBytes, 400);
    assert.deepEqual(deleted, [HASH_C]);
});

test("media-sync plans missing hashes, fetches with SHA-256 verification, and deduplicates pushes", async () => {
    const { planMissingMediaSync, fetchMissingMediaBlobs, pushMediaBlobs } = await import("#infrastructure/media-sync.js");
    const goodBytes = new TextEncoder().encode("synced-palace-photo");
    const goodId = await hashMediaBytes(goodBytes);
    const localMap = new Map();
    const fakeMedia = {
        listAllMediaMeta: async () => [...localMap.values()].map(x => x.meta),
        getRawMediaBlob: async id => localMap.get(id) || null,
        getMediaBlob: async id => localMap.get(id) || null,
        putMedia: async (bytes, meta) => {
            localMap.set(meta.id, { meta, blob: new Blob([bytes]) });
            return meta;
        },
        putRawEncryptedMedia: async (bytes, meta) => {
            localMap.set(meta.id, { meta, blob: new Blob([bytes]) });
            return meta;
        },
    };

    const plan = await planMissingMediaSync({ memoryPalaces: [{ bgMediaId: goodId }] }, fakeMedia);
    assert.deepEqual(plan.missingIds, [goodId]);
    assert.deepEqual(plan.presentIds, []);

    const badFetch = await fetchMissingMediaBlobs(
        [goodId],
        async () => ({ ok: true, bytes: new TextEncoder().encode("tampered"), meta: { kind: "image" } }),
        fakeMedia
    );
    assert.equal(badFetch.ok, false);
    assert.equal(badFetch.failed, 1);
    assert.equal(localMap.has(goodId), false);

    const okFetch = await fetchMissingMediaBlobs(
        [goodId],
        async () => ({ ok: true, bytes: goodBytes, meta: { kind: "image", ownerSlice: "memoryPalaces" } }),
        fakeMedia
    );
    assert.equal(okFetch.ok, true);
    assert.equal(okFetch.fetched, 1);
    assert.equal(localMap.has(goodId), true);

    const uploadedIds = [];
    const push1 = await pushMediaBlobs(fakeMedia, {
        hasBlob: async () => false,
        uploadBlob: async id => { uploadedIds.push(id); return { ok: true }; },
    });
    assert.equal(push1.uploaded, 1);
    assert.equal(push1.deduplicated, 0);
    assert.deepEqual(uploadedIds, [goodId]);

    const push2 = await pushMediaBlobs(fakeMedia, {
        hasBlob: async () => true,
        uploadBlob: async id => { uploadedIds.push(id); return { ok: true }; },
    });
    assert.equal(push2.uploaded, 0);
    assert.equal(push2.deduplicated, 1);
});
