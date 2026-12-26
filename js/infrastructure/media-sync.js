/* media-sync.js: Content-addressed lazy media blob sync helpers for both
   LAN/WebRTC peer transfers and opt-in cloud backup (`PUT/GET /blobs/{hash}`).
   Zero external dependencies; verifies SHA-256 integrity on unencrypted fetches. */

import { collectMediaRefs, isValidMediaId } from "#domain/media-refs.js";
import { hashMediaBytes } from "./media-store.js";

/**
 * Compare live media references inside a remote/incoming state snapshot against
 * local media-store metadata to compute which content hashes must be fetched lazily.
 */
export async function planMissingMediaSync(remoteState, media) {
    const remoteIds = collectMediaRefs(remoteState);
    if (!media || typeof media.listAllMediaMeta !== "function") {
        return { missingIds: [...remoteIds], presentIds: [] };
    }
    const localList = await media.listAllMediaMeta();
    const localSet = new Set();
    for (const rec of (localList || [])) {
        if (rec?.id && isValidMediaId(rec.id)) {
            localSet.add(rec.id);
        }
    }
    const missingIds = [];
    const presentIds = [];
    for (const id of remoteIds) {
        if (localSet.has(id)) { presentIds.push(id); }
        else { missingIds.push(id); }
    }
    return { missingIds, presentIds };
}

/**
 * Lazily fetch missing media blobs by content hash from a peer or cloud fetcher.
 * Verifies SHA-256 digest for unencrypted blobs before storing.
 *
 * `fetcher(id)` should return `{ ok, blob, bytes, meta }` (or `null` when missing).
 */
export async function fetchMissingMediaBlobs(ids, fetcher, media, { verifyHash = true } = {}) {
    if (!media || typeof media.putMedia !== "function" || typeof fetcher !== "function") {
        return { ok: false, fetched: 0, skipped: 0, failed: 0, errors: [] };
    }
    let fetched = 0;
    let skipped = 0;
    let failed = 0;
    const errors = [];

    for (const id of (ids || [])) {
        if (!isValidMediaId(id)) {
            skipped += 1;
            continue;
        }
        try {
            const res = await fetcher(id);
            if (!res || res.ok === false) {
                failed += 1;
                errors.push({ id, error: res?.error || "Blob not found on source." });
                continue;
            }
            const meta = { ...(res.meta || {}), id };
            let bytes = null;
            if (res.bytes instanceof Uint8Array) {
                bytes = res.bytes;
            } else if (res.blob && typeof res.blob.arrayBuffer === "function") {
                bytes = new Uint8Array(await res.blob.arrayBuffer());
            } else {
                failed += 1;
                errors.push({ id, error: "Fetcher returned no binary payload." });
                continue;
            }
            if (!meta.encrypted && verifyHash) {
                const actual = await hashMediaBytes(bytes);
                if (actual !== id) {
                    failed += 1;
                    errors.push({ id, error: "SHA-256 integrity mismatch" });
                    continue;
                }
            }
            if (meta.encrypted && typeof media.putRawEncryptedMedia === "function") {
                await media.putRawEncryptedMedia(bytes, meta);
            } else {
                await media.putMedia(bytes, meta, { encrypt: false });
            }
            fetched += 1;
        } catch (err) {
            failed += 1;
            errors.push({ id, error: err?.message || "Fetch failed." });
        }
    }

    return { ok: failed === 0, fetched, skipped, failed, errors };
}

/**
 * Push content-addressed blobs to an opt-in cloud endpoint or peer (`PUT /blobs/{hash}`).
 * Deduplicates automatically when `uploader.hasBlob(id)` reports the hash already exists.
 */
export async function pushMediaBlobs(media, uploader, {
    onlyIds = null,
    includeEncrypted = true,
} = {}) {
    if (!media || typeof media.listAllMediaMeta !== "function" || typeof uploader?.uploadBlob !== "function") {
        return { ok: false, uploaded: 0, deduplicated: 0, skippedEncrypted: 0, failed: 0, errors: [] };
    }
    const allow = onlyIds ? new Set(onlyIds) : null;
    const allMeta = await media.listAllMediaMeta();
    let uploaded = 0;
    let deduplicated = 0;
    let skippedEncrypted = 0;
    let failed = 0;
    const errors = [];

    for (const meta of (allMeta || [])) {
        if (!meta || !isValidMediaId(meta.id)) { continue; }
        if (allow && !allow.has(meta.id)) { continue; }
        if (meta.encrypted && !includeEncrypted) {
            skippedEncrypted += 1;
            continue;
        }
        try {
            if (typeof uploader.hasBlob === "function") {
                const exists = await uploader.hasBlob(meta.id);
                if (exists) {
                    deduplicated += 1;
                    continue;
                }
            }
            const loaded = typeof media.getRawMediaBlob === "function"
                ? await media.getRawMediaBlob(meta.id)
                : (meta.encrypted ? null : await media.getMediaBlob(meta.id));
            const blob = loaded?.blob || (loaded instanceof Blob ? loaded : null);
            if (!blob) {
                failed += 1;
                errors.push({ id: meta.id, error: "Local blob payload missing." });
                continue;
            }
            const res = await uploader.uploadBlob(meta.id, blob, meta);
            if (res && res.ok === false) {
                failed += 1;
                errors.push({ id: meta.id, error: res.error || "Upload failed." });
            } else {
                uploaded += 1;
            }
        } catch (err) {
            failed += 1;
            errors.push({ id: meta.id, error: err?.message || "Upload error." });
        }
    }

    return { ok: failed === 0, uploaded, deduplicated, skippedEncrypted, failed, errors };
}
