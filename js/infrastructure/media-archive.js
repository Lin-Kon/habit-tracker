/* media-archive.js: Zero-dependency, SHA-256-verified binary archive format (`LOSM1`)
   for full local backup/restore of Life OS multimedia blobs alongside metadata.
   Uses raw Blob slicing (no base64 inflation, no full-archive RAM copy on export/import).

   Wire layout:
     [0..7]     8 bytes  ASCII magic "LOSM1\0\0\0"
     [8..11]    4 bytes  uint32 BE manifest byte length
     [12..12+L) L bytes  UTF-8 JSON manifest { v: 1, createdAt, entries: [...] }
     [12+L..]            concatenated raw blob payloads (entry.offset relative to payload start) */

import { hashMediaBytes } from "./media-store.js";

const MAGIC = new Uint8Array([0x4c, 0x4f, 0x53, 0x4d, 0x31, 0x00, 0x00, 0x00]); // "LOSM1\0\0\0"
const HEADER_BYTES = 12;
const MAX_MANIFEST_BYTES = 16 * 1024 * 1024;
const ARCHIVE_VERSION = 1;
const MEDIA_ID_RE = /^sha256:[0-9a-f]{64}$/;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function hasMagic(bytes) {
    if (!bytes || bytes.byteLength < HEADER_BYTES) { return false; }
    for (let i = 0; i < MAGIC.length; i += 1) {
        if (bytes[i] !== MAGIC[i]) { return false; }
    }
    return true;
}

/**
 * Export stored multimedia blobs from `media` into a single `LOSM1` binary Blob.
 * Never loads plaintext copies of encrypted blobs — keeps `{ encrypted: true, iv }` verbatim
 * when `includeEncrypted: true`, or skips them when `includeEncrypted: false`.
 */
export async function exportMediaArchive(media, {
    includeEncrypted = true,
    filter = null,
    now = new Date().toISOString(),
} = {}) {
    if (!media || typeof media.listAllMediaMeta !== "function" || typeof media.getMediaBlob !== "function") {
        throw new Error("Valid media adapter is required to export a media archive.");
    }
    const allMeta = await media.listAllMediaMeta();
    const entries = [];
    const parts = [];
    let offset = 0;
    let skippedEncrypted = 0;
    let skippedMissing = 0;

    for (const meta of (allMeta || [])) {
        if (!meta || !MEDIA_ID_RE.test(meta.id || "")) { continue; }
        if (typeof filter === "function" && !filter(meta)) { continue; }
        if (meta.encrypted && !includeEncrypted) {
            skippedEncrypted += 1;
            continue;
        }
        const loaded = typeof media.getRawMediaBlob === "function"
            ? await media.getRawMediaBlob(meta.id)
            : (meta.encrypted ? null : await media.getMediaBlob(meta.id));
        const rawBlob = loaded?.blob || (loaded instanceof Blob ? loaded : null);
        if (!rawBlob) {
            skippedMissing += 1;
            continue;
        }
        const size = rawBlob.size;
        entries.push({
            id: meta.id,
            kind: meta.kind || "image",
            mime: meta.mime || "application/octet-stream",
            bytes: size,
            offset,
            encrypted: Boolean(meta.encrypted),
            ...(meta.encrypted && meta.iv ? { iv: meta.iv } : {}),
            ownerSlice: String(meta.ownerSlice || ""),
            ownerId: String(meta.ownerId || ""),
            owners: Array.isArray(meta.owners) ? meta.owners.filter(x => typeof x === "string") : [],
            alt: String(meta.alt || "").slice(0, 200),
            ...(meta.label ? { label: String(meta.label).slice(0, 120) } : {}),
            ...(Number.isFinite(Number(meta.durationSec)) ? { durationSec: Number(meta.durationSec) } : {}),
            ...(Number.isFinite(Number(meta.width)) ? { width: Math.round(Number(meta.width)) } : {}),
            ...(Number.isFinite(Number(meta.height)) ? { height: Math.round(Number(meta.height)) } : {}),
            createdAt: meta.createdAt || now,
        });
        parts.push(rawBlob);
        offset += size;
    }

    const manifestBytes = encoder.encode(JSON.stringify({ v: ARCHIVE_VERSION, createdAt: now, entries }));
    if (manifestBytes.byteLength > MAX_MANIFEST_BYTES) {
        throw new Error("Media archive manifest exceeds maximum supported size.");
    }
    const header = new Uint8Array(HEADER_BYTES);
    header.set(MAGIC, 0);
    new DataView(header.buffer).setUint32(8, manifestBytes.byteLength, false);

    const blob = new Blob([header, manifestBytes, ...parts], { type: "application/octet-stream" });
    return {
        ok: true,
        blob,
        entryCount: entries.length,
        totalBytes: blob.size,
        skippedEncrypted,
        skippedMissing,
    };
}

/**
 * Parse and validate the header + manifest of a `LOSM1` archive Blob without loading payloads.
 */
export async function readMediaArchiveManifest(archiveBlob) {
    if (!archiveBlob || typeof archiveBlob.slice !== "function" || archiveBlob.size < HEADER_BYTES) {
        return { ok: false, error: "Invalid or truncated media archive." };
    }
    const header = new Uint8Array(await archiveBlob.slice(0, HEADER_BYTES).arrayBuffer());
    if (!hasMagic(header)) {
        return { ok: false, error: "Not a Life OS media archive (bad magic header)." };
    }
    const manifestLen = new DataView(header.buffer, header.byteOffset, header.byteLength).getUint32(8, false);
    if (!manifestLen || manifestLen > MAX_MANIFEST_BYTES) {
        return { ok: false, error: "Corrupt or oversized media archive manifest." };
    }
    const payloadStart = HEADER_BYTES + manifestLen;
    if (payloadStart > archiveBlob.size) {
        return { ok: false, error: "Truncated media archive manifest." };
    }

    let manifest;
    try {
        const text = decoder.decode(await archiveBlob.slice(HEADER_BYTES, payloadStart).arrayBuffer());
        manifest = JSON.parse(text);
    } catch {
        return { ok: false, error: "Media archive manifest is not valid JSON." };
    }
    if (!manifest || manifest.v !== ARCHIVE_VERSION || !Array.isArray(manifest.entries)) {
        return { ok: false, error: "Unsupported media archive version or format." };
    }
    const payloadSize = archiveBlob.size - payloadStart;
    for (const entry of manifest.entries) {
        if (!entry || typeof entry !== "object" || !MEDIA_ID_RE.test(entry.id || "")) {
            return { ok: false, error: "Media archive contains an invalid entry ID." };
        }
        const off = Number(entry.offset);
        const len = Number(entry.bytes);
        if (!Number.isInteger(off) || !Number.isInteger(len) || off < 0 || len < 0 || off + len > payloadSize) {
            return { ok: false, error: `Media archive entry bounds out of range: ${entry.id}` };
        }
        if (entry.encrypted && typeof entry.iv !== "string") {
            return { ok: false, error: `Encrypted archive entry missing IV: ${entry.id}` };
        }
    }
    return { ok: true, manifest, payloadStart };
}

/**
 * Import entries from a `LOSM1` archive Blob into `media`.
 * Verifies SHA-256 hash integrity for every unencrypted entry before storing.
 */
export async function importMediaArchive(archiveBlob, media, { verifyHash = true } = {}) {
    if (!media || typeof media.putMedia !== "function") {
        throw new Error("Valid media adapter is required to import a media archive.");
    }
    const parsed = await readMediaArchiveManifest(archiveBlob);
    if (!parsed.ok) { return parsed; }
    const { manifest, payloadStart } = parsed;

    let imported = 0;
    let failed = 0;
    const errors = [];

    for (const entry of manifest.entries) {
        try {
            const sliceBlob = archiveBlob.slice(payloadStart + entry.offset, payloadStart + entry.offset + entry.bytes, entry.mime || "application/octet-stream");
            const bytes = new Uint8Array(await sliceBlob.arrayBuffer());
            if (!entry.encrypted && verifyHash) {
                const actualHash = await hashMediaBytes(bytes);
                if (actualHash !== entry.id) {
                    failed += 1;
                    errors.push({ id: entry.id, error: "SHA-256 integrity mismatch" });
                    continue;
                }
            }
            if (entry.encrypted && typeof media.putRawEncryptedMedia === "function") {
                await media.putRawEncryptedMedia(bytes, entry);
            } else {
                await media.putMedia(bytes, entry, { encrypt: false });
            }
            imported += 1;
        } catch (err) {
            failed += 1;
            errors.push({ id: entry.id, error: err?.message || "import failed" });
        }
    }

    return { ok: failed === 0, imported, failed, total: manifest.entries.length, errors };
}
