/* hlc.js: Pure, browser-free Hybrid Logical Clock (HLC) & per-entity tombstone-safe LWW helpers.
   Foundation for per-entity offline/multi-device sync (e.g. task|<id>, kb|<id>, locus|<id>)
   that resists wall-clock skew without altering existing whole-slice sync wire formats. */

/**
 * @typedef {{ ts: number, lc: number, node: string }} HlcTimestamp
 * @typedef {{ id: string, hlc: string, deleted?: boolean, data?: any }} SyncEntityRecord
 */

const MAX_LC = 0xffff;
const DEFAULT_MAX_DRIFT_MS = 24 * 60 * 60 * 1000;

/**
 * Create an initial HLC timestamp.
 * @param {string} [node="local"]
 * @param {number} [nowMs=Date.now()]
 * @returns {HlcTimestamp}
 */
export function createHlc(node = "local", nowMs = Date.now()) {
    const ts = Number.isFinite(nowMs) ? Math.max(0, Math.floor(nowMs)) : 0;
    return { ts, lc: 0, node: String(node || "local").replaceAll(":", "_") };
}

/**
 * Serialize an HLC timestamp to a lexicographically sortable string:
 * `<15-digit-ts-ms>:<5-digit-lc>:<node>`
 * @param {HlcTimestamp} hlc
 * @returns {string}
 */
export function packHlc(hlc) {
    const ts = String(Math.max(0, Math.floor(Number(hlc?.ts) || 0))).padStart(15, "0");
    const lc = String(Math.max(0, Math.min(MAX_LC, Math.floor(Number(hlc?.lc) || 0)))).padStart(5, "0");
    const node = String(hlc?.node || "local").replaceAll(":", "_");
    return `${ts}:${lc}:${node}`;
}

/**
 * Parse a packed HLC string back into `{ ts, lc, node }`, or null if invalid.
 * @param {string} raw
 * @returns {HlcTimestamp | null}
 */
export function unpackHlc(raw) {
    if (typeof raw !== "string") { return null; }
    const parts = raw.split(":");
    if (parts.length < 3) { return null; }
    const ts = Number.parseInt(parts[0], 10);
    const lc = Number.parseInt(parts[1], 10);
    const node = parts.slice(2).join(":");
    if (!Number.isFinite(ts) || ts < 0 || !Number.isFinite(lc) || lc < 0 || !node) { return null; }
    return { ts, lc, node };
}

/**
 * Total-order comparison of two HLC timestamps (object or packed string).
 * Returns -1 if a < b, 0 if equal, 1 if a > b.
 * @param {HlcTimestamp | string} a
 * @param {HlcTimestamp | string} b
 * @returns {-1 | 0 | 1}
 */
export function compareHlc(a, b) {
    const ha = typeof a === "string" ? unpackHlc(a) : a;
    const hb = typeof b === "string" ? unpackHlc(b) : b;
    if (!ha && !hb) { return 0; }
    if (!ha) { return -1; }
    if (!hb) { return 1; }
    if (ha.ts !== hb.ts) { return ha.ts < hb.ts ? -1 : 1; }
    if (ha.lc !== hb.lc) { return ha.lc < hb.lc ? -1 : 1; }
    if (ha.node !== hb.node) { return ha.node < hb.node ? -1 : 1; }
    return 0;
}

/**
 * Advance the local HLC on a local write event.
 * @param {HlcTimestamp | string} local
 * @param {number} [nowMs=Date.now()]
 * @returns {HlcTimestamp}
 */
export function tickHlc(local, nowMs = Date.now()) {
    const prev = (typeof local === "string" ? unpackHlc(local) : local) || createHlc("local", 0);
    const wall = Number.isFinite(nowMs) ? Math.max(0, Math.floor(nowMs)) : 0;
    const nextTs = Math.max(prev.ts, wall);
    const nextLc = nextTs === prev.ts ? Math.min(MAX_LC, prev.lc + 1) : 0;
    return { ts: nextTs, lc: nextLc, node: prev.node };
}

/**
 * Merge an incoming remote HLC timestamp into the local clock on receive.
 * Guards against extreme future clock drift when `maxDriftMs` is provided.
 * @param {HlcTimestamp | string} local
 * @param {HlcTimestamp | string} remote
 * @param {number} [nowMs=Date.now()]
 * @param {{ maxDriftMs?: number }} [opts]
 * @returns {HlcTimestamp}
 */
export function receiveHlc(local, remote, nowMs = Date.now(), opts = {}) {
    const prev = (typeof local === "string" ? unpackHlc(local) : local) || createHlc("local", 0);
    const inc = typeof remote === "string" ? unpackHlc(remote) : remote;
    if (!inc) { return tickHlc(prev, nowMs); }

    const wall = Number.isFinite(nowMs) ? Math.max(0, Math.floor(nowMs)) : 0;
    const maxDriftMs = Number.isFinite(opts.maxDriftMs) ? opts.maxDriftMs : DEFAULT_MAX_DRIFT_MS;
    if (maxDriftMs > 0 && inc.ts - wall > maxDriftMs) {
        // Ignore implausible far-future remote timestamps; advance monotonically from local/wall.
        return tickHlc(prev, wall);
    }

    const nextTs = Math.max(prev.ts, inc.ts, wall);
    let nextLc = 0;
    if (nextTs === prev.ts && nextTs === inc.ts) {
        nextLc = Math.min(MAX_LC, Math.max(prev.lc, inc.lc) + 1);
    } else if (nextTs === prev.ts) {
        nextLc = Math.min(MAX_LC, prev.lc + 1);
    } else if (nextTs === inc.ts) {
        nextLc = Math.min(MAX_LC, inc.lc + 1);
    }
    return { ts: nextTs, lc: nextLc, node: prev.node };
}

/**
 * Deterministic per-entity LWW merge with tombstone support.
 * Higher HLC wins; equal HLC prefers tombstone (`deleted: true`) so deletions are not silently resurrected.
 * @param {SyncEntityRecord | null | undefined} localRec
 * @param {SyncEntityRecord | null | undefined} remoteRec
 * @returns {SyncEntityRecord | null}
 */
export function mergeEntityLww(localRec, remoteRec) {
    if (!localRec && !remoteRec) { return null; }
    if (!localRec) { return remoteRec; }
    if (!remoteRec) { return localRec; }
    const cmp = compareHlc(localRec.hlc, remoteRec.hlc);
    if (cmp > 0) { return localRec; }
    if (cmp < 0) { return remoteRec; }
    if (Boolean(localRec.deleted) !== Boolean(remoteRec.deleted)) {
        return localRec.deleted ? localRec : remoteRec;
    }
    return localRec;
}

/**
 * Merge two maps/arrays of per-entity records keyed by `id`, returning merged records.
 * @param {Array<SyncEntityRecord>} localList
 * @param {Array<SyncEntityRecord>} remoteList
 * @returns {Array<SyncEntityRecord>}
 */
export function mergeEntityCollections(localList = [], remoteList = []) {
    const byId = new Map();
    for (const item of Array.isArray(localList) ? localList : []) {
        if (!item || !item.id) { continue; }
        byId.set(item.id, mergeEntityLww(byId.get(item.id), item));
    }
    for (const item of Array.isArray(remoteList) ? remoteList : []) {
        if (!item || !item.id) { continue; }
        byId.set(item.id, mergeEntityLww(byId.get(item.id), item));
    }
    return [...byId.values()];
}
