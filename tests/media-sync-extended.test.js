import { test } from "node:test";
import assert from "node:assert/strict";
import { hashMediaBytes } from "../js/infrastructure/media-store.js";
import {
    planMissingMediaSync,
    fetchMissingMediaBlobs,
    pushMediaBlobs
} from "../js/infrastructure/media-sync.js";

test("planMissingMediaSync handles missing media store and partitions present vs missing refs", async () => {
    const idA = await hashMediaBytes(new Uint8Array([1, 2, 3]));
    const idB = await hashMediaBytes(new Uint8Array([4, 5, 6]));
    const remoteState = {
        mediaRefs: [idA, idB]
    };

    const noMedia = await planMissingMediaSync(remoteState, null);
    assert.deepEqual(noMedia.presentIds, []);
    assert.equal(noMedia.missingIds.length, 2);

    const media = {
        listAllMediaMeta: async () => [{ id: idA }, { id: "not-a-valid-hash" }]
    };
    const planned = await planMissingMediaSync(remoteState, media);
    assert.deepEqual(planned.presentIds, [idA]);
    assert.deepEqual(planned.missingIds, [idB]);
});

test("fetchMissingMediaBlobs covers guard clauses, blob/bytes payloads, hash mismatch, encrypted store, and errors", async () => {
    const emptyGuard = await fetchMissingMediaBlobs([], null, null);
    assert.equal(emptyGuard.ok, false);
    assert.equal(emptyGuard.fetched, 0);

    const goodBytes = new Uint8Array([10, 20, 30]);
    const goodId = await hashMediaBytes(goodBytes);
    const encBytes = new Uint8Array([99, 98, 97]);
    const encId = await hashMediaBytes(encBytes);
    const blobBytes = new Uint8Array([7, 8, 9]);
    const blobId = await hashMediaBytes(blobBytes);
    const badHashId = await hashMediaBytes(new Uint8Array([11, 22, 33]));
    const notFoundId = await hashMediaBytes(new Uint8Array([44, 55, 66]));
    const noPayloadId = await hashMediaBytes(new Uint8Array([77, 88, 99]));
    const throwId = await hashMediaBytes(new Uint8Array([12, 34, 56]));

    const stored = [];
    const storedEnc = [];
    const media = {
        putMedia: async (bytes, meta, opts) => { stored.push({ bytes, meta, opts }); },
        putRawEncryptedMedia: async (bytes, meta) => { storedEnc.push({ bytes, meta }); }
    };

    const fetcher = async id => {
        if (id === goodId) { return { ok: true, bytes: goodBytes, meta: { mime: "image/png" } }; }
        if (id === encId) { return { ok: true, bytes: encBytes, meta: { encrypted: true } }; }
        if (id === blobId) { return { ok: true, blob: new Blob([blobBytes]), meta: { mime: "image/webp" } }; }
        if (id === badHashId) { return { ok: true, bytes: new Uint8Array([0, 0, 0]) }; }
        if (id === notFoundId) { return { ok: false, error: "404 missing" }; }
        if (id === noPayloadId) { return { ok: true }; }
        if (id === throwId) { throw new Error("network boom"); }
        return null;
    };

    const res = await fetchMissingMediaBlobs(
        ["invalid-id", goodId, encId, blobId, badHashId, notFoundId, noPayloadId, throwId],
        fetcher,
        media
    );
    assert.equal(res.ok, false);
    assert.equal(res.skipped, 1);
    assert.equal(res.fetched, 3);
    assert.equal(res.failed, 4);
    assert.equal(stored.length, 2);
    assert.equal(storedEnc.length, 1);
    assert.ok(res.errors.some(e => e.id === badHashId && /SHA-256/.test(e.error)));
    assert.ok(res.errors.some(e => e.id === notFoundId && /404/.test(e.error)));
    assert.ok(res.errors.some(e => e.id === noPayloadId && /no binary payload/i.test(e.error)));
    assert.ok(res.errors.some(e => e.id === throwId && /network boom/.test(e.error)));
});

test("pushMediaBlobs covers guards, allowlist, encrypted skip, dedup, missing payload, upload failure, and throw", async () => {
    const guard = await pushMediaBlobs(null, null);
    assert.equal(guard.ok, false);

    const idUpload = await hashMediaBytes(new Uint8Array([1]));
    const idDedup = await hashMediaBytes(new Uint8Array([2]));
    const idEnc = await hashMediaBytes(new Uint8Array([3]));
    const idFiltered = await hashMediaBytes(new Uint8Array([4]));
    const idMissing = await hashMediaBytes(new Uint8Array([5]));
    const idFail = await hashMediaBytes(new Uint8Array([6]));
    const idThrow = await hashMediaBytes(new Uint8Array([7]));

    const media = {
        listAllMediaMeta: async () => [
            { id: "bad-id" },
            { id: idUpload },
            { id: idDedup },
            { id: idEnc, encrypted: true },
            { id: idFiltered },
            { id: idMissing },
            { id: idFail },
            { id: idThrow }
        ],
        getRawMediaBlob: async id => {
            if (id === idMissing) { return null; }
            return { blob: new Blob([new Uint8Array([1, 2])]) };
        }
    };

    const uploader = {
        hasBlob: async id => id === idDedup,
        uploadBlob: async id => {
            if (id === idFail) { return { ok: false, error: "quota" }; }
            if (id === idThrow) { throw new Error("upload crash"); }
            return { ok: true };
        }
    };

    const res = await pushMediaBlobs(media, uploader, {
        onlyIds: [idUpload, idDedup, idEnc, idMissing, idFail, idThrow],
        includeEncrypted: false
    });
    assert.equal(res.ok, false);
    assert.equal(res.uploaded, 1);
    assert.equal(res.deduplicated, 1);
    assert.equal(res.skippedEncrypted, 1);
    assert.equal(res.failed, 3);
    assert.ok(res.errors.some(e => e.id === idMissing && /missing/i.test(e.error)));
    assert.ok(res.errors.some(e => e.id === idFail && /quota/.test(e.error)));
    assert.ok(res.errors.some(e => e.id === idThrow && /upload crash/.test(e.error)));
});
