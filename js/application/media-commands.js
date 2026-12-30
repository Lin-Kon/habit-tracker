import { state } from "#domain/state.js";
import {
    DEFAULT_GC_GRACE_MS,
    DEFAULT_MEDIA_QUOTA_BYTES,
    collectMediaRefs,
    computeStorageBreakdown,
    planMediaGc,
} from "#domain/media-refs.js";
import { getMedia } from "./ports.js";

/* media-commands.js: Application-layer storage reporting, slice grouping,
 * and grace-window garbage collection for content-addressed media blobs.
 * No DOM, toast, or IndexedDB imports belong here. */

export const STORAGE_BUCKETS = Object.freeze([
    Object.freeze({ key: "palace", label: "Palace" }),
    Object.freeze({ key: "voice", label: "Voice" }),
    Object.freeze({ key: "garden", label: "Garden" }),
    Object.freeze({ key: "other", label: "Other" }),
]);

const SLICE_TO_BUCKET = Object.freeze({
    memoryPalaces: "palace",
    palace: "palace",
    palaces: "palace",
    chatAudio: "voice",
    voice: "voice",
    friendMessages: "voice",
    periodReflections: "voice",
    garden: "garden",
    pet: "garden",
    companions: "garden",
});

/** Map a raw media-store ownerSlice to one of the four Settings storage buckets. */
export function classifyStorageBucket(ownerSlice) {
    const key = String(ownerSlice || "").trim();
    return SLICE_TO_BUCKET[key] || "other";
}

/** Format byte counts concisely for Settings storage meters. */
export function formatStorageBytes(bytes) {
    const n = Math.max(0, Number(bytes) || 0);
    if (n === 0) { return "0 KB"; }
    if (n < 1024) { return `${Math.round(n)} B`; }
    const kb = n / 1024;
    if (kb < 1024) { return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`; }
    const mb = kb / 1024;
    if (mb < 1024) { return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`; }
    return `${(mb / 1024).toFixed(2)} GB`;
}

function isOwnedByChatAudio(rec) {
    if (!rec || typeof rec !== "object") { return false; }
    if (rec.ownerSlice === "chatAudio" && Boolean(rec.ownerId)) {
        return true;
    }
    if (Array.isArray(rec.owners)) {
        return rec.owners.some(o => o && o.ownerSlice === "chatAudio" && Boolean(o.ownerId));
    }
    return false;
}

/**
 * Collect all live content-addressed media IDs for GC safety.
 * Includes state references from collectMediaRefs() plus chatAudio records whose
 * ownership is currently tracked directly inside media-store's owner index.
 */
export function collectEffectiveLiveMediaIds(srcState = state, records = []) {
    const live = collectMediaRefs(srcState);
    for (const rec of (records || [])) {
        if (rec?.id && isOwnedByChatAudio(rec)) {
            live.add(rec.id);
        }
    }
    return live;
}

/**
 * Group computeStorageBreakdown().bySlice into Palace / Voice / Garden / Other.
 */
export function buildStorageBuckets(bySlice = {}, totalBytes = 0) {
    const totals = { palace: 0, voice: 0, garden: 0, other: 0 };
    for (const [slice, bytes] of Object.entries(bySlice || {})) {
        const bucket = classifyStorageBucket(slice);
        totals[bucket] += Math.max(0, Math.round(Number(bytes) || 0));
    }
    const denom = Math.max(0, Number(totalBytes) || 0);
    return STORAGE_BUCKETS.map(({ key, label }) => {
        const bytes = totals[key] || 0;
        const pct = denom > 0 ? Math.min(100, Math.round((bytes / denom) * 1000) / 10) : 0;
        return { key, label, bytes, pct };
    });
}

/**
 * Gather browser storage quota estimate, media breakdown by slice, and GC plan.
 */
export async function getMediaStorageReport({
    srcState = state,
    nowMs = Date.now(),
    graceMs = DEFAULT_GC_GRACE_MS,
} = {}) {
    const media = getMedia();
    const [records, est, cachedPacks] = await Promise.all([
        typeof media?.listAllMediaMeta === "function" ? media.listAllMediaMeta() : [],
        typeof media?.estimateMediaQuota === "function" ? media.estimateMediaQuota() : { usage: 0, quota: 0 },
        typeof media?.listCachedPackUrls === "function" ? media.listCachedPackUrls() : [],
    ]);
    const list = Array.isArray(records) ? records : [];
    const browserEstimate = {
        usage: Math.max(0, Number(est?.usage) || 0),
        quota: Math.max(0, Number(est?.quota) || 0),
        supported: Number(est?.quota) > 0,
    };
    const softQuota = browserEstimate.supported ? browserEstimate.quota : DEFAULT_MEDIA_QUOTA_BYTES;
    const breakdown = computeStorageBreakdown(list, softQuota);
    const buckets = buildStorageBuckets(breakdown.bySlice, breakdown.totalBytes);
    const liveIds = collectEffectiveLiveMediaIds(srcState, list);
    const gcPlan = planMediaGc(list, liveIds, { nowMs, graceMs });
    return {
        breakdown,
        browserEstimate,
        buckets,
        gcPlan,
        cachedPacks: Array.isArray(cachedPacks) ? cachedPacks : [],
    };
}

/**
 * Execute mark-and-sweep GC for unreferenced media blobs past the grace window.
 */
export async function runMediaGc({
    srcState = state,
    nowMs = Date.now(),
    graceMs = DEFAULT_GC_GRACE_MS,
    dryRun = false,
} = {}) {
    const media = getMedia();
    if (!media || typeof media.listAllMediaMeta !== "function") {
        return { deletedCount: 0, keptOrphanCount: 0, reclaimBytes: 0, deletedIds: [], failedIds: [] };
    }
    const list = await media.listAllMediaMeta();
    const safeList = Array.isArray(list) ? list : [];
    const liveIds = collectEffectiveLiveMediaIds(srcState, safeList);
    const plan = planMediaGc(safeList, liveIds, { nowMs, graceMs });

    if (dryRun || plan.deleteIds.length === 0 || typeof media.deleteMedia !== "function") {
        return {
            deletedCount: 0,
            keptOrphanCount: plan.keptOrphanIds.length,
            reclaimBytes: plan.reclaimBytes,
            deletedIds: [],
            failedIds: [],
        };
    }

    const bytesById = new Map();
    for (const rec of safeList) {
        if (rec?.id) {
            bytesById.set(rec.id, Math.max(0, Math.round(Number(rec.bytes) || 0)));
        }
    }

    const deletedIds = [];
    const failedIds = [];
    let reclaimBytes = 0;
    for (const id of plan.deleteIds) {
        try {
            await media.deleteMedia(id);
            deletedIds.push(id);
            reclaimBytes += bytesById.get(id) || 0;
        } catch {
            failedIds.push(id);
        }
    }
    return {
        deletedCount: deletedIds.length,
        keptOrphanCount: plan.keptOrphanIds.length,
        reclaimBytes,
        deletedIds,
        failedIds,
    };
}

/**
 * Schedule a single non-blocking idle media GC pass after startup.
 * Respects DEFAULT_GC_GRACE_MS (24 h) so Undo stays intact.
 * @param {{ idleMs?: number, timeoutMs?: number, onResult?: Function }} [opts]
 */
export function scheduleIdleMediaGc({
    idleMs = 2000,
    timeoutMs = 5000,
    onResult,
} = {}) {
    let cancelled = false;
    let timerId = null;
    let idleId = null;

    const execute = () => {
        if (cancelled) { return; }
        Promise.resolve()
            .then(() => runMediaGc())
            .then(res => { if (!cancelled && typeof onResult === "function") { onResult(res); } })
            .catch(() => { /* ignore background GC errors */ });
    };

    if (typeof globalThis.requestIdleCallback === "function") {
        idleId = globalThis.requestIdleCallback(execute, { timeout: timeoutMs });
    } else if (typeof globalThis.setTimeout === "function") {
        timerId = globalThis.setTimeout(execute, idleMs);
    }

    return () => {
        cancelled = true;
        if (idleId !== null && typeof globalThis.cancelIdleCallback === "function") {
            globalThis.cancelIdleCallback(idleId);
        }
        if (timerId !== null && typeof globalThis.clearTimeout === "function") {
            globalThis.clearTimeout(timerId);
        }
    };
}
