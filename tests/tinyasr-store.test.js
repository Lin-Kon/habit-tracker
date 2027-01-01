import test from "node:test";
import assert from "node:assert/strict";
import {
    TINYASR_ALLOWED_ORIGINS,
    TINYASR_MODEL_BASE_URL,
    TINYASR_SHARED_ASSETS,
    estimatePackTotalBytes,
    getPackSpec,
    isAllowedTinyAsrUrl,
    listSupportedPackLangs,
} from "#infrastructure/tinyasr-manifest.js";
import { createTinyAsrStore, sha256Hex } from "#infrastructure/tinyasr-store.js";

function createMemoryBackend() {
    const map = new Map();
    return {
        map,
        async get(key) { return map.has(key) ? new Uint8Array(map.get(key)) : null; },
        async put(key, bytes) { map.set(key, new Uint8Array(bytes)); },
        async delete(key) { return map.delete(key); },
        async keys() { return Array.from(map.keys()); },
    };
}

async function gzipBytes(text) {
    const input = new TextEncoder().encode(text);
    const cs = new CompressionStream("gzip");
    const writer = cs.writable.getWriter();
    const writePromise = writer.write(input).then(() => writer.close());
    const reader = cs.readable.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) { break; }
        chunks.push(value);
        total += value.byteLength;
    }
    await writePromise;
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
        out.set(c, offset);
        offset += c.byteLength;
    }
    return out;
}

test("manifest maps language codes, validates origins, and deduplicates shared packs", () => {
    const langs = listSupportedPackLangs();
    assert.ok(langs.includes("en"));
    assert.ok(langs.includes("bn"));
    assert.equal(getPackSpec("bn-BD")?.packId, "bn");
    assert.equal(getPackSpec("hi")?.packId, getPackSpec("ur")?.packId);
    assert.equal(getPackSpec("auto"), null);
    assert.equal(getPackSpec("xx"), null);

    assert.equal(isAllowedTinyAsrUrl(`${TINYASR_MODEL_BASE_URL}/bn.tzf.gz`), true);
    assert.equal(isAllowedTinyAsrUrl(TINYASR_MODEL_BASE_URL.replace("https://", "http://")), false);
    assert.equal(isAllowedTinyAsrUrl("https://other.invalid/bn.tzf.gz", TINYASR_ALLOWED_ORIGINS), false);

    const hiOnly = estimatePackTotalBytes(["hi"], { includeShared: false });
    const hiAndUr = estimatePackTotalBytes(["hi", "ur"], { includeShared: false });
    assert.equal(hiAndUr, hiOnly, "hi and ur share the same packId and must not double-count");
    assert.ok(estimatePackTotalBytes(["bn"], { includeShared: true }) > estimatePackTotalBytes(["bn"], { includeShared: false }));
});

test("store downloads, decompresses, reports usage, and cleans shared assets on last delete", async () => {
    const backend = createMemoryBackend();
    const bnGz = await gzipBytes("bn-model-bytes");
    const vadGz = await gzipBytes("silero-vad-bytes");
    const wasmRaw = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]);
    const progressEvents = [];

    const store = createTinyAsrStore({
        backend,
        fetchFn: async url => {
            if (url.endsWith("tinyasr.wasm")) {
                return new Response(wasmRaw, { status: 200, headers: { "content-length": String(wasmRaw.byteLength) } });
            }
            if (url.endsWith("silero_vad.onnx.gz")) {
                return new Response(vadGz, { status: 200, headers: { "content-length": String(vadGz.byteLength) } });
            }
            if (url.endsWith("bn.tzf.gz")) {
                return new Response(bnGz, { status: 200, headers: { "content-length": String(bnGz.byteLength) } });
            }
            return new Response("not found", { status: 404 });
        },
    });

    assert.deepEqual(await store.listInstalledPacks(), []);
    const res = await store.downloadPack("bn", { onProgress: ev => progressEvents.push(ev) });
    assert.equal(res.ok, true);
    assert.equal(res.lang, "bn");
    assert.equal(res.bytes, "bn-model-bytes".length);
    assert.ok(progressEvents.length >= 3);

    assert.equal(await store.isPackInstalled("bn-BD"), true);
    assert.deepEqual(await store.listInstalledPacks(), ["bn"]);
    assert.equal(await store.getPackBytes("bn"), "bn-model-bytes".length);
    const usage = await store.getAsrCacheUsage();
    assert.equal(usage.bucket, "lifeos-asr-v1");
    assert.equal(usage.assetCount, 3);
    assert.equal(usage.bytes, wasmRaw.byteLength + "silero-vad-bytes".length + "bn-model-bytes".length);

    const del = await store.deletePack("bn");
    assert.equal(del.ok, true);
    assert.equal(del.removedShared, true);
    assert.equal(backend.map.size, 0);
});

test("store rejects aborted downloads and exposes sha256Hex helper", async () => {
    const backend = createMemoryBackend();
    const controller = new AbortController();
    controller.abort();

    const store = createTinyAsrStore({
        backend,
        fetchFn: async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 }),
    });

    await assert.rejects(() => store.downloadPack("bn", { signal: controller.signal }), /cancelled/i);
    assert.equal(backend.map.size, 0);

    const digest = await sha256Hex(new TextEncoder().encode("abc"));
    assert.equal(digest, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");

    assert.equal(TINYASR_SHARED_ASSETS.vad.cacheKey, "silero_vad.onnx");
});

test("store manages optional tinylid auto-detect pack independently", async () => {
    const backend = createMemoryBackend();
    const lidGz = await gzipBytes("tinylid-model-bytes");
    const store = createTinyAsrStore({
        backend,
        fetchFn: async url => {
            if (url.endsWith("tinylid.bin.gz")) {
                return new Response(lidGz, { status: 200, headers: { "content-length": String(lidGz.byteLength) } });
            }
            return new Response("not found", { status: 404 });
        },
    });

    assert.equal(await store.isLidInstalled(), false);
    const res = await store.downloadLidPack();
    assert.equal(res.ok, true);
    assert.equal(res.bytes, "tinylid-model-bytes".length);
    assert.equal(await store.isLidInstalled(), true);
    const usage = await store.getAsrCacheUsage();
    assert.equal(usage.lidInstalled, true);

    await store.deleteLidPack();
    assert.equal(await store.isLidInstalled(), false);
});
