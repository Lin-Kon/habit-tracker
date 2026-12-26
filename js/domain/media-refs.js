/* media-refs.js: Pure, browser-free MediaRef metadata contracts, reference collection,
   storage-usage breakdowns, and mark-and-sweep GC planning for Life OS multimedia.
   Binary blobs NEVER live in state.* — only lightweight MediaRef IDs/hashes do. */

export const MEDIA_KINDS = Object.freeze(["image", "audio", "sprite", "pack"]);
export const DEFAULT_GC_GRACE_MS = 24 * 60 * 60 * 1000; // 24 h so Undo can restore deleted items.
export const DEFAULT_MEDIA_QUOTA_BYTES = 250 * 1024 * 1024; // 250 MB soft app warning cap.

const MEDIA_ID_RE = /^sha256:[0-9a-f]{64}$/;

export function isValidMediaId(id) {
    return typeof id === "string" && MEDIA_ID_RE.test(id);
}

/**
 * Create a normalized MediaRef descriptor stored in domain records (never raw base64/Blob).
 */
export function createMediaRef(input = {}) {
    const id = String(input.id || "").trim();
    if (!isValidMediaId(id)) {
        return { ok: false, error: "Media ID must be a valid sha256:<hex64> content hash." };
    }
    const kind = MEDIA_KINDS.includes(input.kind) ? input.kind : null;
    if (!kind) {
        return { ok: false, error: `Unsupported media kind: ${input.kind}` };
    }
    const bytes = Math.max(0, Math.round(Number(input.bytes) || 0));
    const ref = {
        id,
        kind,
        mime: String(input.mime || "application/octet-stream").trim().slice(0, 80),
        bytes,
        encrypted: Boolean(input.encrypted),
        ownerSlice: String(input.ownerSlice || "").trim().slice(0, 40),
        ownerId: String(input.ownerId || "").trim().slice(0, 80),
        alt: String(input.alt || "").trim().slice(0, 200),
        createdAt: typeof input.createdAt === "string" && input.createdAt
            ? input.createdAt
            : new Date().toISOString(),
    };
    if (Number.isFinite(Number(input.width)) && Number(input.width) > 0) {
        ref.width = Math.round(Number(input.width));
    }
    if (Number.isFinite(Number(input.height)) && Number(input.height) > 0) {
        ref.height = Math.round(Number(input.height));
    }
    if (Number.isFinite(Number(input.durationSec)) && Number(input.durationSec) > 0) {
        ref.durationSec = Math.round(Number(input.durationSec) * 100) / 100;
    }
    if (isValidMediaId(input.thumbId)) {
        ref.thumbId = input.thumbId;
    }
    return { ok: true, ref };
}

/**
 * Collect every live content-addressed media ID referenced anywhere in `state`.
 * Used by mark-and-sweep GC and offline archive exporters.
 */
export function collectMediaRefs(srcState) {
    const ids = new Set();
    const add = value => {
        if (!value) { return; }
        if (typeof value === "string" && isValidMediaId(value)) {
            ids.add(value);
        } else if (typeof value === "object") {
            if (isValidMediaId(value.id)) { ids.add(value.id); }
            if (isValidMediaId(value.thumbId)) { ids.add(value.thumbId); }
        }
    };
    if (!srcState || typeof srcState !== "object") { return ids; }

    for (const p of (srcState.memoryPalaces || [])) {
        if (!p || typeof p !== "object") { continue; }
        add(p.coverMediaId);
        add(p.bgMediaId);
        for (const r of (p.rooms || [])) {
            if (!r || typeof r !== "object") { continue; }
            add(r.bgMediaId);
            for (const pr of (r.props || [])) { add(pr?.mediaId); }
            for (const l of (r.loci || [])) {
                add(l?.photoId);
                add(l?.audioId);
                add(l?.media);
            }
        }
    }
    for (const msg of (srcState.friendMessages || [])) {
        add(msg?.audioId);
        add(msg?.mediaId);
    }
    for (const item of (srcState.knowledgeBank || [])) {
        add(item?.mediaId);
        add(item?.thumbId);
    }
    for (const refl of (srcState.periodReflections || [])) {
        add(refl?.audioId);
        add(refl?.mediaId);
    }
    if (srcState.garden && typeof srcState.garden === "object") {
        add(srcState.garden.bgMediaId);
        add(srcState.garden.ambientAudioId);
        add(srcState.garden.pet?.spriteMediaId);
    }
    if (Array.isArray(srcState.mediaRefs)) {
        for (const ref of srcState.mediaRefs) { add(ref); }
    }
    return ids;
}

/**
 * Summarize stored media usage by kind and ownerSlice for Settings storage meters.
 */
export function computeStorageBreakdown(records = [], quotaBytes = DEFAULT_MEDIA_QUOTA_BYTES) {
    const byKind = { image: 0, audio: 0, sprite: 0, pack: 0 };
    const bySlice = {};
    let totalBytes = 0;
    let encryptedBytes = 0;
    let count = 0;

    for (const rec of (records || [])) {
        if (!rec || typeof rec !== "object") { continue; }
        const bytes = Math.max(0, Math.round(Number(rec.bytes) || 0));
        totalBytes += bytes;
        count += 1;
        if (rec.encrypted) { encryptedBytes += bytes; }
        const k = MEDIA_KINDS.includes(rec.kind) ? rec.kind : "image";
        byKind[k] = (byKind[k] || 0) + bytes;
        const slice = String(rec.ownerSlice || "other");
        bySlice[slice] = (bySlice[slice] || 0) + bytes;
    }

    const safeQuota = Math.max(1, Number(quotaBytes) || DEFAULT_MEDIA_QUOTA_BYTES);
    return {
        count,
        totalBytes,
        encryptedBytes,
        quotaBytes: safeQuota,
        pctUsed: Math.min(100, Math.round((totalBytes / safeQuota) * 1000) / 10),
        byKind,
        bySlice,
    };
}

/**
 * Plan mark-and-sweep garbage collection for unreferenced media blobs.
 * Preserves records newer than `graceMs` so Undo and in-flight drafts stay intact.
 */
export function planMediaGc(records = [], liveIds = new Set(), {
    nowMs = Date.now(),
    graceMs = DEFAULT_GC_GRACE_MS,
} = {}) {
    const live = liveIds instanceof Set ? liveIds : new Set(liveIds || []);
    const deleteIds = [];
    const keptOrphanIds = [];
    let reclaimBytes = 0;

    for (const rec of (records || [])) {
        if (!rec || typeof rec !== "object" || !rec.id) { continue; }
        if (live.has(rec.id)) { continue; }
        const createdMs = Date.parse(rec.createdAt || "") || 0;
        if (graceMs > 0 && createdMs > 0 && (nowMs - createdMs) < graceMs) {
            keptOrphanIds.push(rec.id);
            continue;
        }
        deleteIds.push(rec.id);
        reclaimBytes += Math.max(0, Math.round(Number(rec.bytes) || 0));
    }

    return {
        deleteIds,
        keptOrphanIds,
        reclaimBytes,
    };
}
