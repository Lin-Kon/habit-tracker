/* tinyasr-store.js: Lazy Cache API store (with IndexedDB/in-memory fallback) for TinyASR packs.
   Downloads on explicit user action only, stream-decompresses .gz assets, verifies optional
   SHA-256 digests, and never leaves partial/corrupt entries behind on abort or error. */

import { normalizeVoiceLangCode } from "#domain/voice-prefs.js";
import {
    TINYASR_ALLOWED_ORIGINS,
    TINYASR_CACHE_NAME,
    TINYASR_PACK_MANIFEST,
    TINYASR_SHARED_ASSETS,
    estimatePackTotalBytes,
    getPackSpec,
    isAllowedTinyAsrUrl,
    toCacheUrl,
} from "./tinyasr-manifest.js";

const IDB_DB_NAME = "lifeos-asr-fallback";
const IDB_STORE_NAME = "assets";

function normalizeBytes(input) {
    if (input instanceof Uint8Array) { return input; }
    if (input instanceof ArrayBuffer) { return new Uint8Array(input); }
    if (ArrayBuffer.isView(input)) {
        return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    }
    return new Uint8Array(0);
}

/** Compute lowercase hex SHA-256 digest when Web Crypto is available. */
export async function sha256Hex(bytes, cryptoObj = globalThis.crypto) {
    const subtle = cryptoObj?.subtle;
    if (!subtle || typeof subtle.digest !== "function") {
        throw new Error("SHA-256 verification unavailable in this environment.");
    }
    const data = /** @type {BufferSource} */ (normalizeBytes(bytes));
    const digest = await subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

/** Decompress a gzip Uint8Array using native DecompressionStream when available. */
export async function gunzipBytes(compressedBytes, DecompressionStreamCtor = globalThis.DecompressionStream) {
    if (typeof DecompressionStreamCtor !== "function") {
        throw new Error("DecompressionStream('gzip') is not supported in this browser.");
    }
    const ds = new DecompressionStreamCtor("gzip");
    const writer = ds.writable.getWriter();
    const writePromise = writer.write(/** @type {BufferSource} */ (normalizeBytes(compressedBytes))).then(() => writer.close());
    const reader = ds.readable.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) { break; }
        const chunk = normalizeBytes(value);
        chunks.push(chunk);
        total += chunk.byteLength;
    }
    await writePromise;
    const out = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        out.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return out;
}

function createIdbAdapter(indexedDBObj = globalThis.indexedDB) {
    if (!indexedDBObj || typeof indexedDBObj.open !== "function") { return null; }
    let dbPromise = null;
    const openDb = () => {
        if (dbPromise) { return dbPromise; }
        dbPromise = new Promise((resolve, reject) => {
            const req = indexedDBObj.open(IDB_DB_NAME, 1);
            req.onupgradeneeded = () => {
                if (!req.result.objectStoreNames.contains(IDB_STORE_NAME)) {
                    req.result.createObjectStore(IDB_STORE_NAME);
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error || new Error("IndexedDB open failed"));
        });
        return dbPromise;
    };
    return {
        async get(key) {
            const db = await openDb();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(IDB_STORE_NAME, "readonly");
                const req = tx.objectStore(IDB_STORE_NAME).get(key);
                req.onsuccess = () => resolve(req.result ? normalizeBytes(req.result) : null);
                req.onerror = () => reject(req.error);
            });
        },
        async put(key, bytes) {
            const db = await openDb();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(IDB_STORE_NAME, "readwrite");
                const req = tx.objectStore(IDB_STORE_NAME).put(normalizeBytes(bytes), key);
                req.onsuccess = () => resolve(undefined);
                req.onerror = () => reject(req.error);
            });
        },
        async delete(key) {
            const db = await openDb();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(IDB_STORE_NAME, "readwrite");
                const req = tx.objectStore(IDB_STORE_NAME).delete(key);
                req.onsuccess = () => resolve(true);
                req.onerror = () => reject(req.error);
            });
        },
        async keys() {
            const db = await openDb();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(IDB_STORE_NAME, "readonly");
                const req = tx.objectStore(IDB_STORE_NAME).getAllKeys();
                req.onsuccess = () => resolve((req.result || []).map(String));
                req.onerror = () => reject(req.error);
            });
        },
    };
}

function createCacheApiAdapter(cachesObj = globalThis.caches, cacheName = TINYASR_CACHE_NAME) {
    if (!cachesObj || typeof cachesObj.open !== "function") { return null; }
    let cachePromise = null;
    const openCache = () => {
        if (!cachePromise) { cachePromise = cachesObj.open(cacheName); }
        return cachePromise;
    };
    return {
        async get(key) {
            const cache = await openCache();
            const res = await cache.match(toCacheUrl(key));
            if (!res) { return null; }
            return new Uint8Array(await res.arrayBuffer());
        },
        async put(key, bytes) {
            const cache = await openCache();
            const payload = normalizeBytes(bytes);
            const headers = {
                "Content-Type": "application/octet-stream",
                "Content-Length": String(payload.byteLength),
            };
            await cache.put(toCacheUrl(key), new Response(/** @type {BodyInit} */ (payload), { headers }));
        },
        async delete(key) {
            const cache = await openCache();
            return cache.delete(toCacheUrl(key));
        },
        async keys() {
            const cache = await openCache();
            const reqs = await cache.keys();
            const prefix = "https://lifeos-asr.local/";
            return reqs.map(r => {
                const url = typeof r === "string" ? r : r.url;
                return url.startsWith(prefix) ? url.slice(prefix.length) : url;
            });
        },
    };
}

/** Create an injectable TinyASR pack store instance. */
export function createTinyAsrStore({
    backend = null,
    cachesObj = globalThis.caches,
    indexedDBObj = globalThis.indexedDB,
    fetchFn = globalThis.fetch,
    DecompressionStreamCtor = globalThis.DecompressionStream,
    cryptoObj = globalThis.crypto,
    allowedOrigins = TINYASR_ALLOWED_ORIGINS,
    preferRelaxed = false,
} = {}) {
    const resolveBackend = () => {
        if (backend) { return backend; }
        const cache = createCacheApiAdapter(cachesObj, TINYASR_CACHE_NAME);
        if (cache) { return cache; }
        const idb = createIdbAdapter(indexedDBObj);
        if (idb) { return idb; }
        throw new Error("No persistent storage backend available for TinyASR packs.");
    };

    const getWasmAsset = () => (
        preferRelaxed ? TINYASR_SHARED_ASSETS.wasmRelaxed : TINYASR_SHARED_ASSETS.wasmBaseline
    );

    /** @param {Response} res @param {{ totalHint?: number, onChunk?: (loaded: number, total: number) => void, signal?: AbortSignal }} [opts] */
    async function readStreamWithProgress(res, { totalHint = 0, onChunk, signal } = {}) {
        if (signal?.aborted) {
            throw Object.assign(new Error("Download cancelled."), { name: "AbortError" });
        }
        const contentLen = Number(res.headers?.get?.("content-length") || 0) || totalHint;
        if (!res.body || typeof res.body.getReader !== "function") {
            const buf = new Uint8Array(await res.arrayBuffer());
            if (typeof onChunk === "function") { onChunk(buf.byteLength, contentLen || buf.byteLength); }
            return buf;
        }
        const reader = res.body.getReader();
        const chunks = [];
        let received = 0;
        while (true) {
            if (signal?.aborted) {
                await reader.cancel().catch(() => {});
                throw Object.assign(new Error("Download cancelled."), { name: "AbortError" });
            }
            const { done, value } = await reader.read();
            if (done) { break; }
            const chunk = normalizeBytes(value);
            chunks.push(chunk);
            received += chunk.byteLength;
            if (typeof onChunk === "function") { onChunk(received, contentLen || received); }
        }
        const out = new Uint8Array(totalOrSum(chunks, received));
        let offset = 0;
        for (const c of chunks) {
            out.set(c, offset);
            offset += c.byteLength;
        }
        return out;
    }

    function totalOrSum(chunks, known) {
        return known || chunks.reduce((sum, c) => sum + c.byteLength, 0);
    }

    /** @param {any} asset @param {{ onProgress?: (info: { asset: string, loaded: number, total: number }) => void, signal?: AbortSignal }} [opts] */
    async function fetchAndStoreAsset(asset, { onProgress, signal } = {}) {
        if (!isAllowedTinyAsrUrl(asset.url, allowedOrigins)) {
            throw new Error(`Blocked TinyASR download origin: ${asset.url}`);
        }
        if (typeof fetchFn !== "function") {
            throw new Error("Fetch API is unavailable.");
        }
        const res = await fetchFn(asset.url, { signal, credentials: "omit" });
        if (!res || !res.ok) {
            throw new Error(`Failed to download ${asset.cacheKey} (${res?.status || "network error"}).`);
        }
        const raw = await readStreamWithProgress(res, {
            totalHint: asset.approxBytes,
            signal,
            onChunk: (loaded, total) => {
                if (typeof onProgress === "function") {
                    onProgress({ asset: asset.cacheKey, loaded, total });
                }
            },
        });
        if (signal?.aborted) {
            throw Object.assign(new Error("Download cancelled."), { name: "AbortError" });
        }
        const finalBytes = asset.compressed
            ? await gunzipBytes(raw, DecompressionStreamCtor)
            : raw;
        if (asset.sha256) {
            const actual = await sha256Hex(finalBytes, cryptoObj);
            if (actual !== asset.sha256.toLowerCase()) {
                throw new Error(`Checksum mismatch for ${asset.cacheKey}.`);
            }
        }
        const store = resolveBackend();
        await store.put(asset.cacheKey, finalBytes);
        return finalBytes.byteLength;
    }

    async function listKeys() {
        try {
            const store = resolveBackend();
            return await store.keys();
        } catch {
            return [];
        }
    }

    async function listInstalledPacks() {
        const keySet = new Set(await listKeys());
        const installed = [];
        for (const [code, spec] of Object.entries(TINYASR_PACK_MANIFEST)) {
            if (keySet.has(spec.cacheKey)) {
                installed.push(code);
            }
        }
        return installed;
    }

    async function isPackInstalled(lang) {
        const spec = getPackSpec(lang);
        if (!spec) { return false; }
        const keySet = new Set(await listKeys());
        return keySet.has(spec.cacheKey);
    }

    async function getPackBytes(lang) {
        const spec = getPackSpec(lang);
        if (!spec) { return 0; }
        try {
            const store = resolveBackend();
            const data = await store.get(spec.cacheKey);
            return data ? data.byteLength : 0;
        } catch {
            return 0;
        }
    }

    /** @param {string} lang @param {{ onProgress?: (info: any) => void, signal?: AbortSignal }} [opts] */
    async function downloadPack(lang, { onProgress, signal } = {}) {
        const spec = getPackSpec(lang);
        if (!spec) {
            throw new Error(`Unsupported TinyASR language pack: ${normalizeVoiceLangCode(lang) || lang}`);
        }
        const existing = new Set(await listKeys());
        const queue = [];
        const wasmAsset = getWasmAsset();
        if (!existing.has(wasmAsset.cacheKey)) { queue.push(wasmAsset); }
        if (!existing.has(TINYASR_SHARED_ASSETS.vad.cacheKey)) { queue.push(TINYASR_SHARED_ASSETS.vad); }
        if (!existing.has(spec.cacheKey)) { queue.push(spec); }

        const totalBytes = queue.reduce((sum, item) => sum + (item.approxBytes || 0), 0);
        let completedBytes = 0;

        for (const asset of queue) {
            await fetchAndStoreAsset(asset, {
                signal,
                onProgress: ({ asset: key, loaded }) => {
                    if (typeof onProgress === "function") {
                        const overallLoaded = Math.min(totalBytes || loaded, completedBytes + loaded);
                        const ratio = totalBytes > 0 ? overallLoaded / totalBytes : 0;
                        onProgress({
                            lang: spec.code,
                            asset: key,
                            loaded: overallLoaded,
                            total: totalBytes,
                            ratio,
                        });
                    }
                },
            });
            completedBytes += asset.approxBytes || 0;
        }

        const bytes = await getPackBytes(spec.code);
        return { ok: true, lang: spec.code, packId: spec.packId, bytes };
    }

    async function deletePack(lang) {
        const spec = getPackSpec(lang);
        if (!spec) { return { ok: false, removedShared: false }; }
        const store = resolveBackend();
        await store.delete(spec.cacheKey);

        const remaining = await listInstalledPacks();
        let removedShared = false;
        if (remaining.length === 0) {
            await Promise.all([
                store.delete(TINYASR_SHARED_ASSETS.wasmRelaxed.cacheKey),
                store.delete(TINYASR_SHARED_ASSETS.wasmBaseline.cacheKey),
                store.delete(TINYASR_SHARED_ASSETS.vad.cacheKey),
            ]);
            removedShared = true;
        }
        return { ok: true, lang: spec.code, packId: spec.packId, removedShared };
    }

    async function loadAssetBytes(cacheKey) {
        const store = resolveBackend();
        return store.get(cacheKey);
    }

    async function isLidInstalled() {
        const keySet = new Set(await listKeys());
        return keySet.has(TINYASR_SHARED_ASSETS.lid.cacheKey);
    }

    async function getLidBytes() {
        try {
            const store = resolveBackend();
            const data = await store.get(TINYASR_SHARED_ASSETS.lid.cacheKey);
            return data ? data.byteLength : 0;
        } catch {
            return 0;
        }
    }

    /** @param {{ onProgress?: (info: any) => void, signal?: AbortSignal }} [opts] */
    async function downloadLidPack({ onProgress, signal } = {}) {
        const asset = TINYASR_SHARED_ASSETS.lid;
        await fetchAndStoreAsset(asset, {
            signal,
            onProgress: ({ asset: key, loaded, total }) => {
                if (typeof onProgress === "function") {
                    onProgress({
                        lang: "auto",
                        asset: key,
                        loaded,
                        total: total || asset.approxBytes,
                        ratio: (total || asset.approxBytes) ? loaded / (total || asset.approxBytes) : 0,
                    });
                }
            },
        });
        return { ok: true, packId: asset.id, bytes: await getLidBytes() };
    }

    async function deleteLidPack() {
        const store = resolveBackend();
        await store.delete(TINYASR_SHARED_ASSETS.lid.cacheKey);
        return { ok: true, packId: TINYASR_SHARED_ASSETS.lid.id };
    }

    async function getAsrCacheUsage() {
        const keys = await listKeys();
        let bytes = 0;
        const store = keys.length ? resolveBackend() : null;
        if (store) {
            for (const key of keys) {
                const data = await store.get(key);
                if (data) { bytes += data.byteLength; }
            }
        }
        return {
            bucket: TINYASR_CACHE_NAME,
            bytes,
            packs: await listInstalledPacks(),
            lidInstalled: keys.includes(TINYASR_SHARED_ASSETS.lid.cacheKey),
            assetCount: keys.length,
        };
    }

    return {
        listInstalledPacks,
        isPackInstalled,
        getPackBytes,
        isLidInstalled,
        getLidBytes,
        downloadLidPack,
        deleteLidPack,
        estimateTotalBytes: (langs, opts) => estimatePackTotalBytes(langs, { preferRelaxed, ...opts }),
        downloadPack,
        deletePack,
        loadAssetBytes,
        getAsrCacheUsage,
    };
}

export const defaultTinyAsrStore = createTinyAsrStore();
export const listInstalledPacks = () => defaultTinyAsrStore.listInstalledPacks();
export const isPackInstalled = lang => defaultTinyAsrStore.isPackInstalled(lang);
export const isLidInstalled = () => defaultTinyAsrStore.isLidInstalled();
export const getLidBytes = () => defaultTinyAsrStore.getLidBytes();
export const downloadLidPack = opts => defaultTinyAsrStore.downloadLidPack(opts);
export const deleteLidPack = () => defaultTinyAsrStore.deleteLidPack();
export const getPackBytes = lang => defaultTinyAsrStore.getPackBytes(lang);
export const estimateTotalBytes = (langs, opts) => defaultTinyAsrStore.estimateTotalBytes(langs, opts);
export const downloadPack = (lang, opts) => defaultTinyAsrStore.downloadPack(lang, opts);
export const deletePack = lang => defaultTinyAsrStore.deletePack(lang);
export const loadAssetBytes = key => defaultTinyAsrStore.loadAssetBytes(key);
export const getAsrCacheUsage = () => defaultTinyAsrStore.getAsrCacheUsage();
