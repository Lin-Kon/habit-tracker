import test from "node:test";
import assert from "node:assert/strict";
import {
    classifyTinyAsrError,
    createTinyAsrWorkerHandler,
    detectRelaxedSimd,
    parseTinyAsrSegments,
} from "#infrastructure/tinyasr-worker.js";
import {
    createTinyAsrClient,
    mapMicError,
    resampleTo16kMono,
} from "#infrastructure/tinyasr-client.js";

test("worker helpers parse segments, classify errors, and probe relaxed SIMD safely", () => {
    assert.equal(
        parseTinyAsrSegments(JSON.stringify([{ text: "hello", start: 0, end: 1 }, { text: "world", start: 1, end: 2 }])),
        "hello world",
    );
    assert.equal(parseTinyAsrSegments("plain text"), "plain text");
    assert.equal(parseTinyAsrSegments(""), "");

    assert.equal(classifyTinyAsrError(new Error("out of memory")).code, "out-of-memory");
    assert.equal(classifyTinyAsrError(new Error("WebAssembly compile failed")).code, "wasm-unsupported");
    assert.equal(classifyTinyAsrError(new Error("pack missing")).code, "pack-missing");
    assert.equal(classifyTinyAsrError(new Error("boom")).code, "init-failed");

    assert.equal(detectRelaxedSimd(null), false);
    assert.equal(detectRelaxedSimd({ validate: () => true }), true);
    assert.equal(detectRelaxedSimd({ validate: () => false }), false);
});

test("worker handler runs init, start, audio, stop, dispose and falls back to baseline WASM", async () => {
    const events = [];
    const loadedKeys = [];
    let disposed = false;

    const fakeAssets = new Map([
        ["tinyasr.wasm", new Uint8Array([0, 97, 115, 109])],
        ["silero_vad.onnx", new Uint8Array([1, 2, 3])],
        ["models/bn.tzf", new Uint8Array([4, 5, 6])],
    ]);

    const handler = createTinyAsrWorkerHandler({
        postMessage: msg => events.push(msg),
        hasRelaxedSimd: () => true, // relaxed missing -> should fall back to baseline
        loadAsset: async key => {
            loadedKeys.push(key);
            return fakeAssets.get(key) || null;
        },
        instantiateWasm: async () => ({
            load() {},
            start(lang) { assert.equal(lang, "bn"); },
            push() { return ["আমি"]; },
            finish() { return ["ভালো আছি"]; },
            dispose() { disposed = true; },
        }),
    });

    await handler({ type: "start", lang: "bn" });
    assert.ok(loadedKeys.includes("tinyasr-relaxed.wasm"));
    assert.ok(loadedKeys.includes("tinyasr.wasm"));
    assert.equal(events[0].type, "ready");

    await handler({ type: "audio", samples: new Float32Array([0.1, -0.1, 0.2]) });
    assert.deepEqual(events[1], { type: "partial", text: "আমি", lang: "bn" });

    await handler({ type: "stop" });
    assert.deepEqual(events[2], { type: "final", text: "আমি ভালো আছি", lang: "bn" });

    await handler({ type: "dispose" });
    assert.equal(disposed, true);
});

test("worker handler emits pack-missing when assets are absent", async () => {
    const events = [];
    const handler = createTinyAsrWorkerHandler({
        postMessage: msg => events.push(msg),
        loadAsset: async () => null,
    });

    await handler({ type: "start", lang: "bn" });
    assert.equal(events.length, 1);
    assert.equal(events[0].type, "error");
    assert.equal(events[0].code, "pack-missing");
});

test("resampleTo16kMono downsamples 48kHz to 16kHz and clamps out-of-range samples", () => {
    const src = new Float32Array(480);
    src.fill(0.5);
    src[0] = 2.0;
    src[3] = -2.0;

    const out = resampleTo16kMono(src, 48_000, 16_000);
    assert.equal(out.length, 160);
    assert.equal(out[0], 1);
    assert.equal(out[1], -1);
    assert.equal(out[10], 0.5);
});

test("client checks installed pack and maps mic-denied cleanly", async () => {
    const errors = [];
    const workerCalls = [];

    const missingClient = createTinyAsrClient({
        store: { isPackInstalled: async () => false },
        workerFactory: () => {
            workerCalls.push("created");
            return { postMessage() {}, terminate() {} };
        },
        onError: err => errors.push(err),
    });

    const missingRes = await missingClient.start({ lang: "bn" });
    assert.equal(missingRes.ok, false);
    assert.equal(missingRes.error.code, "pack-missing");
    assert.equal(workerCalls.length, 0, "worker must stay lazy when pack is missing");

    const deniedErr = mapMicError(Object.assign(new Error("denied"), { name: "NotAllowedError" }));
    assert.equal(deniedErr.code, "mic-denied");

    const deniedClient = createTinyAsrClient({
        store: { isPackInstalled: async () => true },
        getUserMedia: async () => {
            throw Object.assign(new Error("blocked"), { name: "PermissionDeniedError" });
        },
        workerFactory: () => ({ postMessage() {}, terminate() {} }),
        onError: err => errors.push(err),
    });

    const deniedRes = await deniedClient.start({ lang: "bn" });
    assert.equal(deniedRes.ok, false);
    assert.equal(deniedRes.error.code, "mic-denied");
    assert.equal(deniedClient.getState(), "idle");
});
