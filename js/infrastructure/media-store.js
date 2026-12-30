/* media-store.js: Content-addressed multimedia Blob store for Life OS.
   Primary storage uses an optional OPFS driver when registered; default falls back to a
   dedicated IndexedDB database (`lifeos-media-v1`) with `byOwner` and `byKind` indexes
   (never calling full-table getAll() scans for routine lookups).
   Also provides ref-counted ObjectURL lifecycle tracking and per-blob AES-GCM encryption. */

export const MEDIA_DB_NAME = "lifeos-media-v1";
export const MEDIA_DB_VERSION = 2;
export const MEDIA_STORE_NAME = "blobs";
export const MEDIA_META_STORE = "meta";
export const PRIVATE_MEDIA_SLICES = new Set([
    "chatAudio",
    "memoryPalaces",
    "periodReflections",
    "friendMessages",
    "knowledgeBank",
]);

let mediaDbPromise = null;
let opfsBackend = null;
const urlCache = new Map(); // id -> { url: string, refs: number }

export function makeOwnerKey(ownerSlice, ownerId) {
    const s = String(ownerSlice || "");
    const id = String(ownerId || "");
    if (!s && !id) { return ""; }
    return `${encodeURIComponent(s)}:${encodeURIComponent(id)}`;
}

function normalizeOwners(meta) {
    const set = new Set();
    if (Array.isArray(meta?.owners)) {
        for (const k of meta.owners) {
            if (typeof k === "string" && k) { set.add(k); }
        }
    }
    const legacy = makeOwnerKey(meta?.ownerSlice, meta?.ownerId);
    if (legacy) { set.add(legacy); }
    return [...set];
}

function decodeOwnerKey(key) {
    const sep = String(key || "").indexOf(":");
    if (sep < 0) { return { ownerSlice: "", ownerId: "" }; }
    try {
        return {
            ownerSlice: decodeURIComponent(key.slice(0, sep)),
            ownerId: decodeURIComponent(key.slice(sep + 1)),
        };
    } catch {
        return { ownerSlice: "", ownerId: "" };
    }
}

function bytesToHex(buf) {
    return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, "0")).join("");
}

function bytesToB64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin);
}

function b64ToBytes(s) {
    return Uint8Array.from(atob(s), c => c.charCodeAt(0));
}

/**
 * Compute content-addressed media ID (`sha256:<hex64>`) from a Blob, ArrayBuffer, or Uint8Array.
 */
export async function hashMediaBytes(input) {
    const bytes = input instanceof Uint8Array
        ? input
        : input instanceof ArrayBuffer
            ? new Uint8Array(input)
            : new Uint8Array(await input.arrayBuffer());
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return `sha256:${bytesToHex(digest)}`;
}

/** Register an optional OPFS binary backend ({ put, get, remove }) for large/streaming media. */
export function registerOpfsBackend(backend) {
    opfsBackend = backend && typeof backend.put === "function" && typeof backend.get === "function"
        ? backend
        : null;
}

/** Encrypt a Blob/ArrayBuffer using a Vault AES-GCM-256 CryptoKey (returns { iv, ctBytes }). */
export async function encryptMediaBlob(input, cryptoKey) {
    if (!cryptoKey) { throw new Error("Vault key is required to encrypt private media."); }
    const plain = input instanceof Uint8Array
        ? input
        : input instanceof ArrayBuffer
            ? new Uint8Array(input)
            : new Uint8Array(await input.arrayBuffer());
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cryptoKey, plain);
    return { iv: bytesToB64(iv), bytes: new Uint8Array(ct) };
}

/** Decrypt an AES-GCM-256 encrypted media blob back to a Blob with the original MIME type. */
export async function decryptMediaBlob(encBytes, ivB64, cryptoKey, mime = "application/octet-stream") {
    if (!cryptoKey) { throw new Error("Vault key is required to decrypt private media."); }
    const data = encBytes instanceof Uint8Array
        ? encBytes
        : encBytes instanceof ArrayBuffer
            ? new Uint8Array(encBytes)
            : new Uint8Array(await encBytes.arrayBuffer());
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64ToBytes(ivB64) }, cryptoKey, data);
    return new Blob([plain], { type: mime });
}

function openMediaDB() {
    if (mediaDbPromise) { return mediaDbPromise; }
    mediaDbPromise = new Promise((res, rej) => {
        if (typeof indexedDB === "undefined") {
            return rej(new Error("IndexedDB is not available for media storage."));
        }
        const req = indexedDB.open(MEDIA_DB_NAME, MEDIA_DB_VERSION);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) {
                db.createObjectStore(MEDIA_STORE_NAME);
            }
            let meta;
            if (!db.objectStoreNames.contains(MEDIA_META_STORE)) {
                meta = db.createObjectStore(MEDIA_META_STORE, { keyPath: "id" });
                meta.createIndex("byOwner", ["ownerSlice", "ownerId"], { unique: false });
                meta.createIndex("byKind", "kind", { unique: false });
            } else {
                meta = req.transaction.objectStore(MEDIA_META_STORE);
            }
            if (!meta.indexNames.contains("byOwnerKey")) {
                meta.createIndex("byOwnerKey", "owners", { unique: false, multiEntry: true });
            }
        };
        req.onsuccess = () => res(req.result);
        req.onerror = () => rej(req.error || new Error("Failed to open media database."));
    });
    mediaDbPromise.catch(() => { mediaDbPromise = null; });
    return mediaDbPromise;
}

/** Reset cached DB handle (for isolated tests). */
export function resetMediaDB() {
    if (mediaDbPromise) {
        mediaDbPromise.then(db => { try { db.close(); } catch { /* ignore */ } }).catch(() => {});
        mediaDbPromise = null;
    }
}

/**
 * Store a binary media blob (deduplicated by SHA-256 with owner-set ref-counting)
 * and index its metadata. Never silently downgrades an encrypted blob to plaintext.
 */
export async function putMedia(blobOrBytes, meta = {}, { encrypt = false, cryptoKey = null } = {}) {
    const rawBytes = blobOrBytes instanceof Uint8Array
        ? blobOrBytes
        : blobOrBytes instanceof ArrayBuffer
            ? new Uint8Array(blobOrBytes)
            : new Uint8Array(await blobOrBytes.arrayBuffer());
    const id = meta.id || await hashMediaBytes(rawBytes);
    const mime = String(meta.mime || blobOrBytes?.type || "application/octet-stream");
    const newOwner = makeOwnerKey(meta.ownerSlice, meta.ownerId);

    const existing = await getMediaMeta(id);
    const mergedOwners = normalizeOwners(existing);
    if (newOwner && !mergedOwners.includes(newOwner)) {
        mergedOwners.push(newOwner);
    }

    // Dedupe: reuse existing stored blob when encryption state matches or when refusing downgrade.
    const reuseExisting = Boolean(
        existing && (existing.encrypted === encrypt || (existing.encrypted && !encrypt))
    );
    if (reuseExisting) {
        const updated = {
            ...existing,
            owners: mergedOwners,
            ownerSlice: existing.ownerSlice || String(meta.ownerSlice || ""),
            ownerId: existing.ownerId || String(meta.ownerId || ""),
        };
        const db = await openMediaDB();
        await new Promise((res, rej) => {
            const tx = db.transaction(MEDIA_META_STORE, "readwrite");
            tx.objectStore(MEDIA_META_STORE).put(updated);
            tx.oncomplete = () => res(undefined);
            tx.onerror = () => rej(tx.error);
            tx.onabort = () => rej(tx.error || new Error("Media metadata update aborted"));
        });
        return updated;
    }

    let payloadBytes = rawBytes;
    let iv = null;
    let encrypted = false;

    if (encrypt) {
        const enc = await encryptMediaBlob(rawBytes, cryptoKey);
        payloadBytes = enc.bytes;
        iv = enc.iv;
        encrypted = true;
    }

    const record = {
        id,
        kind: meta.kind || existing?.kind || "image",
        mime,
        bytes: payloadBytes.byteLength,
        encrypted,
        ...(iv ? { iv } : {}),
        ownerSlice: String(meta.ownerSlice || existing?.ownerSlice || ""),
        ownerId: String(meta.ownerId || existing?.ownerId || ""),
        owners: mergedOwners,
        alt: String(meta.alt || existing?.alt || "").slice(0, 200),
        ...(meta.label || existing?.label ? { label: String(meta.label || existing?.label).slice(0, 120) } : {}),
        ...(Number.isFinite(Number(meta.durationSec)) && Number(meta.durationSec) > 0
            ? { durationSec: Math.round(Number(meta.durationSec) * 100) / 100 }
            : {}),
        ...(Number.isFinite(Number(meta.width)) && Number(meta.width) > 0
            ? { width: Math.round(Number(meta.width)) }
            : {}),
        ...(Number.isFinite(Number(meta.height)) && Number(meta.height) > 0
            ? { height: Math.round(Number(meta.height)) }
            : {}),
        createdAt: existing?.createdAt || meta.createdAt || new Date().toISOString(),
        backend: opfsBackend ? "opfs" : "idb",
    };

    const db = await openMediaDB();
    if (opfsBackend) {
        await opfsBackend.put(id, payloadBytes);
    }
    await new Promise((res, rej) => {
        const tx = db.transaction([MEDIA_STORE_NAME, MEDIA_META_STORE], "readwrite");
        if (!opfsBackend) {
            tx.objectStore(MEDIA_STORE_NAME).put(new Blob([payloadBytes], { type: encrypted ? "application/octet-stream" : mime }), id);
        }
        tx.objectStore(MEDIA_META_STORE).put(record);
        tx.oncomplete = () => res(undefined);
        tx.onerror = () => rej(tx.error);
        tx.onabort = () => rej(tx.error || new Error("Media write aborted"));
    });
    return record;
}

/** Retrieve metadata record for a media ID without loading the binary blob. */
export async function getMediaMeta(id) {
    const db = await openMediaDB();
    return new Promise((res, rej) => {
        const tx = db.transaction(MEDIA_META_STORE, "readonly");
        const req = tx.objectStore(MEDIA_META_STORE).get(id);
        req.onsuccess = () => res(req.result || null);
        req.onerror = () => rej(req.error);
    });
}

/** List metadata records by owner using the `byOwnerKey` multiEntry index (with v1 fallback). */
export async function listMediaByOwner(ownerSlice, ownerId) {
    const db = await openMediaDB();
    const key = makeOwnerKey(ownerSlice, ownerId);
    return new Promise((res, rej) => {
        const tx = db.transaction(MEDIA_META_STORE, "readonly");
        const store = tx.objectStore(MEDIA_META_STORE);
        const req = key && store.indexNames.contains("byOwnerKey")
            ? store.index("byOwnerKey").getAll(key)
            : store.index("byOwner").getAll([String(ownerSlice || ""), String(ownerId || "")]);
        req.onsuccess = () => res(req.result || []);
        req.onerror = () => rej(req.error);
    });
}

/**
 * Remove one owner reference from a content-addressed blob.
 * Deletes the underlying blob ONLY when no remaining owners reference it.
 */
export async function releaseMediaOwner(id, ownerSlice, ownerId) {
    const meta = await getMediaMeta(id);
    if (!meta) { return { deleted: false, remainingOwners: 0 }; }
    const targetKey = makeOwnerKey(ownerSlice, ownerId);
    const remaining = normalizeOwners(meta).filter(k => k !== targetKey);
    if (remaining.length > 0) {
        const primary = decodeOwnerKey(remaining[0]);
        const updated = {
            ...meta,
            owners: remaining,
            ownerSlice: primary.ownerSlice,
            ownerId: primary.ownerId,
        };
        const db = await openMediaDB();
        await new Promise((res, rej) => {
            const tx = db.transaction(MEDIA_META_STORE, "readwrite");
            tx.objectStore(MEDIA_META_STORE).put(updated);
            tx.oncomplete = () => res(undefined);
            tx.onerror = () => rej(tx.error);
            tx.onabort = () => rej(tx.error || new Error("Media owner release aborted"));
        });
        return { deleted: false, remainingOwners: remaining.length };
    }
    await deleteMedia(id);
    return { deleted: true, remainingOwners: 0 };
}

/**
 * Crash-safe Vault migration: encrypt every unencrypted private media blob in place.
 * Public/static slices (e.g. packs, sprites, garden defaults) stay unencrypted.
 */
export async function sealAllPrivateMedia(cryptoKey, { privateSlices = PRIVATE_MEDIA_SLICES } = {}) {
    if (!cryptoKey) { throw new Error("Vault key is required to seal private media."); }
    const all = await listAllMediaMeta();
    let sealed = 0;
    let failed = 0;
    const errors = [];

    for (const meta of all) {
        if (!meta || meta.encrypted) { continue; }
        const owners = normalizeOwners(meta).map(decodeOwnerKey);
        const isPrivate = privateSlices.has(meta.ownerSlice)
            || owners.some(o => privateSlices.has(o.ownerSlice));
        if (!isPrivate) { continue; }
        try {
            const loaded = await getMediaBlob(meta.id);
            if (!loaded || !loaded.blob) { continue; }
            const enc = await encryptMediaBlob(loaded.blob, cryptoKey);
            const nextMeta = { ...meta, encrypted: true, iv: enc.iv, bytes: enc.bytes.byteLength };
            if (meta.backend === "opfs" && opfsBackend) {
                await opfsBackend.put(meta.id, enc.bytes);
            }
            const db = await openMediaDB();
            await new Promise((res, rej) => {
                const tx = db.transaction([MEDIA_STORE_NAME, MEDIA_META_STORE], "readwrite");
                if (meta.backend !== "opfs" || !opfsBackend) {
                    tx.objectStore(MEDIA_STORE_NAME).put(new Blob([enc.bytes], { type: "application/octet-stream" }), meta.id);
                }
                tx.objectStore(MEDIA_META_STORE).put(nextMeta);
                tx.oncomplete = () => res(undefined);
                tx.onerror = () => rej(tx.error);
                tx.onabort = () => rej(tx.error || new Error("Media seal aborted"));
            });
            sealed += 1;
        } catch (err) {
            failed += 1;
            errors.push({ id: meta.id, error: err?.message || "seal failed" });
        }
    }
    revokeAllMediaUrls();
    return { sealed, failed, errors };
}

/**
 * Crash-safe Vault disable migration: decrypt every encrypted media blob in place.
 * Leaves any blob that fails decryption untouched so zero data is destroyed.
 */
export async function unsealAllPrivateMedia(cryptoKey) {
    if (!cryptoKey) { throw new Error("Vault key is required to unseal private media."); }
    const all = await listAllMediaMeta();
    let unsealed = 0;
    let failed = 0;
    const errors = [];

    for (const meta of all) {
        if (!meta || !meta.encrypted) { continue; }
        try {
            const loaded = await getMediaBlob(meta.id, { cryptoKey });
            if (!loaded || loaded.locked || !loaded.blob) {
                failed += 1;
                errors.push({ id: meta.id, error: "blob unavailable" });
                continue;
            }
            const plainBytes = new Uint8Array(await loaded.blob.arrayBuffer());
            const nextMeta = { ...meta, encrypted: false, bytes: plainBytes.byteLength };
            delete nextMeta.iv;
            if (meta.backend === "opfs" && opfsBackend) {
                await opfsBackend.put(meta.id, plainBytes);
            }
            const db = await openMediaDB();
            await new Promise((res, rej) => {
                const tx = db.transaction([MEDIA_STORE_NAME, MEDIA_META_STORE], "readwrite");
                if (meta.backend !== "opfs" || !opfsBackend) {
                    tx.objectStore(MEDIA_STORE_NAME).put(new Blob([plainBytes], { type: meta.mime }), meta.id);
                }
                tx.objectStore(MEDIA_META_STORE).put(nextMeta);
                tx.oncomplete = () => res(undefined);
                tx.onerror = () => rej(tx.error);
                tx.onabort = () => rej(tx.error || new Error("Media unseal aborted"));
            });
            unsealed += 1;
        } catch (err) {
            failed += 1;
            errors.push({ id: meta.id, error: err?.message || "unseal failed" });
        }
    }
    revokeAllMediaUrls();
    return { unsealed, failed, errors };
}

/** List all metadata records (lightweight JSON only — never blobs) for quota/GC calculations. */
export async function listAllMediaMeta() {
    const db = await openMediaDB();
    return new Promise((res, rej) => {
        const tx = db.transaction(MEDIA_META_STORE, "readonly");
        const req = tx.objectStore(MEDIA_META_STORE).getAll();
        req.onsuccess = () => res(req.result || []);
        req.onerror = () => rej(req.error);
    });
}

/** Load a media Blob by ID, decrypting automatically if encrypted and `cryptoKey` is provided. */
export async function getMediaBlob(id, { cryptoKey = null } = {}) {
    const meta = await getMediaMeta(id);
    if (!meta) { return null; }

    let rawBlob = null;
    if (meta.backend === "opfs" && opfsBackend) {
        const data = await opfsBackend.get(id);
        if (data) { rawBlob = data instanceof Blob ? data : new Blob([data], { type: meta.mime }); }
    } else {
        const db = await openMediaDB();
        rawBlob = await new Promise((res, rej) => {
            const tx = db.transaction(MEDIA_STORE_NAME, "readonly");
            const req = tx.objectStore(MEDIA_STORE_NAME).get(id);
            req.onsuccess = () => res(req.result || null);
            req.onerror = () => rej(req.error);
        });
    }
    if (!rawBlob) { return null; }
    if (meta.encrypted) {
        if (!cryptoKey) { return { locked: true, meta, blob: null }; }
        const blob = await decryptMediaBlob(rawBlob, meta.iv, cryptoKey, meta.mime);
        return { locked: false, meta, blob };
    }
    return { locked: false, meta, blob: rawBlob };
}

/** Load a raw stored Blob (without decrypting) for lossless encrypted archive export. */
export async function getRawMediaBlob(id) {
    const meta = await getMediaMeta(id);
    if (!meta) { return null; }
    let rawBlob = null;
    if (meta.backend === "opfs" && opfsBackend) {
        const data = await opfsBackend.get(id);
        if (data) { rawBlob = data instanceof Blob ? data : new Blob([data], { type: meta.encrypted ? "application/octet-stream" : meta.mime }); }
    } else {
        const db = await openMediaDB();
        rawBlob = await new Promise((res, rej) => {
            const tx = db.transaction(MEDIA_STORE_NAME, "readonly");
            const req = tx.objectStore(MEDIA_STORE_NAME).get(id);
            req.onsuccess = () => res(req.result || null);
            req.onerror = () => rej(req.error);
        });
    }
    return rawBlob ? { meta, blob: rawBlob } : null;
}

/** Write an already-encrypted media entry directly (used by lossless `LOSM1` archive restore). */
export async function putRawEncryptedMedia(encBytes, meta) {
    if (!meta || !meta.id || !meta.iv) {
        throw new Error("Encrypted media entry requires id and iv.");
    }
    const bytes = encBytes instanceof Uint8Array
        ? encBytes
        : encBytes instanceof ArrayBuffer
            ? new Uint8Array(encBytes)
            : new Uint8Array(await encBytes.arrayBuffer());
    const owners = normalizeOwners(meta);
    const record = {
        ...meta,
        bytes: bytes.byteLength,
        encrypted: true,
        owners,
        backend: opfsBackend ? "opfs" : "idb",
    };
    const db = await openMediaDB();
    if (opfsBackend) {
        await opfsBackend.put(record.id, bytes);
    }
    await new Promise((res, rej) => {
        const tx = db.transaction([MEDIA_STORE_NAME, MEDIA_META_STORE], "readwrite");
        if (!opfsBackend) {
            tx.objectStore(MEDIA_STORE_NAME).put(new Blob([bytes], { type: "application/octet-stream" }), record.id);
        }
        tx.objectStore(MEDIA_META_STORE).put(record);
        tx.oncomplete = () => res(undefined);
        tx.onerror = () => rej(tx.error);
        tx.onabort = () => rej(tx.error || new Error("Raw encrypted media write aborted"));
    });
    return record;
}

/** Delete a media blob + metadata entry and revoke any cached ObjectURL. */
export async function deleteMedia(id) {
    const cached = urlCache.get(id);
    if (cached) {
        try { URL.revokeObjectURL?.(cached.url); } catch { /* ignore */ }
        urlCache.delete(id);
    }
    if (opfsBackend && typeof opfsBackend.remove === "function") {
        try { await opfsBackend.remove(id); } catch { /* ignore */ }
    }
    const db = await openMediaDB();
    await new Promise((res, rej) => {
        const tx = db.transaction([MEDIA_STORE_NAME, MEDIA_META_STORE], "readwrite");
        tx.objectStore(MEDIA_STORE_NAME).delete(id);
        tx.objectStore(MEDIA_META_STORE).delete(id);
        tx.oncomplete = () => res(undefined);
        tx.onerror = () => rej(tx.error);
        tx.onabort = () => rej(tx.error || new Error("Media delete aborted"));
    });
}

/** Acquire a ref-counted ObjectURL for rendering (prevents mobile blob-URL leaks). */
export async function acquireMediaUrl(id, opts = {}) {
    const existing = urlCache.get(id);
    if (existing) {
        existing.refs += 1;
        return existing.url;
    }
    const res = await getMediaBlob(id, opts);
    if (!res || res.locked || !res.blob) { return null; }
    const url = URL.createObjectURL(res.blob);
    urlCache.set(id, { url, refs: 1 });
    return url;
}

/** Decrement ref count and revoke ObjectURL once unused. */
export function releaseMediaUrl(id) {
    const entry = urlCache.get(id);
    if (!entry) { return; }
    entry.refs -= 1;
    if (entry.refs <= 0) {
        try { URL.revokeObjectURL?.(entry.url); } catch { /* ignore */ }
        urlCache.delete(id);
    }
}

/** Revoke all cached ObjectURLs (e.g., on Vault lock so decrypted media leaves memory immediately). */
export function revokeAllMediaUrls() {
    for (const [, entry] of urlCache) {
        try { URL.revokeObjectURL?.(entry.url); } catch { /* ignore */ }
    }
    urlCache.clear();
}

/** Query browser storage quota estimate safely. */
export async function estimateMediaQuota() {
    try {
        if (typeof navigator !== "undefined" && navigator.storage?.estimate) {
            const est = await navigator.storage.estimate();
            return { usage: Number(est.usage) || 0, quota: Number(est.quota) || 0 };
        }
    } catch { /* ignore */ }
    return { usage: 0, quota: 0 };
}
