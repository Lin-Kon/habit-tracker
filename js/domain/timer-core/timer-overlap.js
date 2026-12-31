/**
 * Target-keyed overlap interval math for the zero-dependency @lin-kon/timer core.
 *
 * Interval row shape:
 *   { k?: string, h?: string, a: number, b: number, s: "p" | "b" }
 * Falls back to legacy `v.h` when `v.k` is absent so existing Life OS rows stay compatible.
 */

export const DEFAULT_IV_RETENTION_DAYS = 180;
const MS_PER_DAY = 864e5;
const MS_PER_MIN = 60000;

/**
 * Resolve the aggregation key for an interval row.
 * @param {any} iv
 * @returns {string}
 */
export function intervalKey(iv) {
    if (!iv || typeof iv !== "object") { return ""; }
    if (typeof iv.k === "string" && iv.k.trim()) { return iv.k.trim(); }
    if (typeof iv.h === "string" && iv.h.trim()) { return iv.h.trim(); }
    return "";
}

/**
 * Create a new live interval record.
 * @param {string} key - opaque target key (e.g. "habit:abc", "task:t1", "custom:errand")
 * @param {number} a - start timestamp ms
 * @param {number} b - end timestamp ms
 * @param {"p" | "b"} side - "p" for main/primary, "b" for background
 * @param {string} [legacyHabitId] - optional legacy `h` field for backward compatibility
 */
export function createInterval(key, a, b, side, legacyHabitId) {
    /** @type {any} */
    const row = { k: String(key), a, b, s: side === "b" ? "b" : "p" };
    if (typeof legacyHabitId === "string" && legacyHabitId.trim()) {
        row.h = legacyHabitId.trim();
    }
    return row;
}

/**
 * Prune intervals older than `retentionDays` from `now`.
 * @param {any[]} intervals
 * @param {number} now
 * @param {number} [retentionDays]
 */
export function pruneIntervals(intervals, now, retentionDays = DEFAULT_IV_RETENTION_DAYS) {
    if (!Array.isArray(intervals)) { return []; }
    const lim = now - retentionDays * MS_PER_DAY;
    return intervals.filter(v => v && Number.isFinite(v.b) && v.b >= lim);
}

/**
 * Compute main ("p") and background ("b") totals and overlap pairs.
 * Merges overlapping background spans per main interval so `pWith[k]` never double-counts.
 *
 * @param {any[]} intervals
 * @param {number} days - non-positive or non-finite means all-time
 * @param {number} now - current clock timestamp ms
 */
export function computeOverlap(intervals, days, now) {
    const source = Array.isArray(intervals) ? intervals : [];
    const d = Number(days);
    const lim = Number.isFinite(d) && d > 0 ? now - d * MS_PER_DAY : 0;

    const clean = source
        .filter(v => v && (v.s === "p" || v.s === "b") && Number.isFinite(v.a) && Number.isFinite(v.b) && !!intervalKey(v))
        .map(v => ({ k: intervalKey(v), s: v.s, a: Math.max(v.a, lim), b: Math.min(v.b, now) }))
        .filter(v => v.b > v.a);

    const primary = clean.filter(v => v.s === "p");
    const background = clean.filter(v => v.s === "b");

    /** @type {Record<string, number>} */
    const pair = {};
    /** @type {Record<string, number>} */
    const pTot = {};
    /** @type {Record<string, number>} */
    const bTot = {};
    /** @type {Record<string, number>} */
    const pWith = {};

    for (const v of clean) {
        const totals = v.s === "p" ? pTot : bTot;
        totals[v.k] = (totals[v.k] || 0) + (v.b - v.a) / MS_PER_MIN;
    }

    for (const p of primary) {
        /** @type {Array<[number, number]>} */
        const spans = [];
        for (const b of background) {
            const a = Math.max(p.a, b.a);
            const z = Math.min(p.b, b.b);
            if (z > a) {
                const pairKey = `${p.k}|${b.k}`;
                pair[pairKey] = (pair[pairKey] || 0) + (z - a) / MS_PER_MIN;
                spans.push([a, z]);
            }
        }
        if (spans.length) {
            spans.sort((x, y) => x[0] - y[0]);
            let [cs, ce] = spans[0];
            let covered = 0;
            for (let i = 1; i < spans.length; i++) {
                if (spans[i][0] <= ce) {
                    ce = Math.max(ce, spans[i][1]);
                } else {
                    covered += ce - cs;
                    [cs, ce] = spans[i];
                }
            }
            covered += ce - cs;
            pWith[p.k] = (pWith[p.k] || 0) + covered / MS_PER_MIN;
        }
    }

    return { pair, pTot, bTot, pWith };
}
