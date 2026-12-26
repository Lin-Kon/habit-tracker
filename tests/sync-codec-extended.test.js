import { test } from "node:test";
import assert from "node:assert/strict";
import {
    CODE_PREFIX,
    b64u,
    unb64u,
    canon,
    vh,
    kidOf,
    newSecret,
    pipeBytes,
    syncPack,
    syncEncrypt,
    unpackSyncPayload,
    syncFrames,
    frameAssembler
} from "../js/infrastructure/sync-codec.js";

test("sync-codec covers canon, vh, b64u/unb64u, and pipeBytes size limit", async () => {
    assert.equal(canon(null), "null");
    assert.equal(canon({ b: 1, a: 2 }), canon({ a: 2, b: 1 }));
    assert.equal(vh({ b: 1, a: 2 }), vh({ a: 2, b: 1 }));

    const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255]);
    assert.deepEqual(unb64u(b64u(bytes)), bytes);

    const big = new TextEncoder().encode("a".repeat(2000));
    const gz = await pipeBytes(big, CompressionStream);
    await assert.rejects(
        () => pipeBytes(gz, DecompressionStream, 100),
        /allowed size limit/
    );
});

test("unpackSyncPayload validates prefix, format, raw packets, encryption errors, and _auth stripping", async () => {
    const emptyDev = { devices: {}, pending: {} };

    await assert.rejects(() => unpackSyncPayload("BAD!!", emptyDev), /not a Life OS sync code/);

    // Raw uncompressed packet with prefix and spoofed _auth stripped.
    const rawCode = CODE_PREFIX + "r" + b64u(new TextEncoder().encode(JSON.stringify({ ok: 1, _auth: "spoof" })));
    const parsedRaw = await unpackSyncPayload(rawCode, emptyDev);
    assert.deepEqual(parsedRaw, { ok: 1 });
    assert.equal("_auth" in parsedRaw, false);

    // Invalid JSON inside raw packet.
    const badJson = "r" + b64u(new TextEncoder().encode("{not-json"));
    await assert.rejects(() => unpackSyncPayload(badJson, emptyDev), /damaged/);

    // Compressed packet round-trip.
    const packed = await syncPack({ hello: "world" });
    assert.equal(packed[0], "z");
    assert.deepEqual(await unpackSyncPayload(packed, emptyDev), { hello: "world" });

    // Encrypted packet round-trip via pending device and known device.
    const secret = newSecret();
    const kid = kidOf(secret);
    const enc = await syncEncrypt({ secretMsg: 42 }, secret);
    assert.equal(enc[0], "e");

    await assert.rejects(() => unpackSyncPayload(enc, emptyDev), /pairing this device does not have/);

    const fromPending = await unpackSyncPayload(enc, { devices: {}, pending: { [kid]: { secret } } });
    assert.equal(fromPending.secretMsg, 42);
    assert.equal(fromPending._auth.pending, true);
    assert.equal(fromPending._auth.kid, kid);

    const devRec = { id: "d1", kid, secret };
    const fromKnown = await unpackSyncPayload(enc, { devices: { d1: devRec }, pending: {} });
    assert.equal(fromKnown.secretMsg, 42);
    assert.equal(fromKnown._auth.pending, false);
    assert.equal(fromKnown._auth.device, devRec);

    // Tampered ciphertext rejected by AES-GCM.
    const tampered = enc.slice(0, -2) + (enc.endsWith("AA") ? "BB" : "AA");
    await assert.rejects(() => unpackSyncPayload(tampered, { devices: { d1: devRec }, pending: {} }), /could not be decrypted/);
});

test("syncFrames and frameAssembler handle out-of-order, duplicates, bad frames, checksum errors, and reset", () => {
    const payload = "abcdefghijklmnopqrstuvwxyz0123456789";
    const frames = syncFrames(payload, 10);
    assert.equal(frames.length, 4);

    const asm = frameAssembler();
    assert.deepEqual(asm.add("not-a-frame"), { bad: "notframe" });
    assert.deepEqual(asm.add("LOS1|ab12|5|2|chk|data"), { bad: "notframe" });

    // Out-of-order + duplicate frame.
    const s1 = asm.add(frames[2]);
    assert.equal(s1.got, 1);
    assert.equal(s1.fresh, true);
    const dup = asm.add(frames[2]);
    assert.equal(dup.got, 1);
    assert.equal(dup.fresh, false);

    // Mismatched count/checksum for same session rejected.
    const parts = frames[0].split("|");
    assert.deepEqual(asm.add(`LOS1|${parts[1]}|0|9|${parts[4]}|data`), { bad: "notframe" });

    asm.add(frames[0]);
    asm.add(frames[3]);
    const finalState = asm.add(frames[1]);
    assert.equal(finalState.done, payload);

    // Checksum mismatch resets assembler.
    asm.reset();
    const badChkFrames = syncFrames("hello1234567890", 10).map(f => {
        const p = f.split("|");
        p[4] = "wrongchk";
        return p.join("|");
    });
    asm.add(badChkFrames[0]);
    assert.deepEqual(asm.add(badChkFrames[1]), { bad: "checksum" });
});
