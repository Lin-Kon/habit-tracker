/* palace-srs.js: SM-2 recall scheduling, queue statistics, review forecasts,
   and safe cloze deletion parsing for Memory Palace (MEM-001).
   Pure, browser-free domain module. */

export const addDaysIso = (isoDate, days) => {
    const d = new Date(isoDate + "T00:00:00Z");
    if (Number.isNaN(d.getTime())) { return isoDate; }
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
};

/**
 * Default per-palace SRS limits and queue ordering options.
 */
export const DEFAULT_SRS_CONFIG = { newPerDay: 20, maxReviewsPerDay: 200, queueOrder: "overdue" };

/**
 * Normalize per-palace SRS limits and queue ordering options.
 */
export function normalizeSrsConfig(cfg) {
    const src = cfg && typeof cfg === "object" ? cfg : {};
    const rawNew = src.newPerDay !== undefined ? Number(src.newPerDay) : DEFAULT_SRS_CONFIG.newPerDay;
    const rawMax = src.maxReviewsPerDay !== undefined ? Number(src.maxReviewsPerDay) : DEFAULT_SRS_CONFIG.maxReviewsPerDay;
    const order = ["overdue", "ease", "route"].includes(src.queueOrder) ? src.queueOrder : DEFAULT_SRS_CONFIG.queueOrder;
    return {
        newPerDay: Number.isFinite(rawNew) && rawNew >= 0 ? Math.round(rawNew) : DEFAULT_SRS_CONFIG.newPerDay,
        maxReviewsPerDay: Number.isFinite(rawMax) && rawMax >= 0 ? Math.round(rawMax) : DEFAULT_SRS_CONFIG.maxReviewsPerDay,
        queueOrder: order,
    };
}

/**
 * Update a locus after a recall attempt.
 * quality: 0 (blanked) .. 5 (instant vivid recall).
 * Effort-first: every attempt increments `attempts` even when recall misses.
 */
export function recordRecall(locus, quality, today = new Date().toISOString().slice(0, 10)) {
    const q = Math.min(5, Math.max(0, Math.round(Number(quality) || 0)));
    const prevInterval = Math.max(1, Number(locus.intervalDays) || 1);
    const prevEase = Math.max(1.3, Number(locus.ease) || 2.5);
    const prevReps = Math.max(0, Number(locus.reps) || 0);
    const prevLapses = Math.max(0, Number(locus.lapses) || 0);

    let reps;
    let intervalDays;
    let lapses = prevLapses;
    let ease = prevEase + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
    ease = Number(Math.max(1.3, ease).toFixed(2));

    if (q < 3) {
        reps = 0;
        intervalDays = 1;
        lapses = prevLapses + 1;
    } else {
        reps = prevReps + 1;
        if (reps === 1) { intervalDays = 1; }
        else if (reps === 2) { intervalDays = 3; }
        else { intervalDays = Math.max(4, Math.round(prevInterval * ease)); }
    }

    return {
        ...locus,
        reps,
        lapses,
        ease,
        intervalDays,
        lastReview: today,
        nextReview: addDaysIso(today, intervalDays),
        attempts: (Number(locus.attempts) || 0) + 1,
    };
}

/**
 * Determine whether a locus is a leech (repeatedly lapsed or persistently low ease).
 */
export function isLeechLocus(locus) {
    if (!locus || locus.suspended) { return false; }
    const lapses = Number(locus.lapses) || 0;
    const attempts = Number(locus.attempts) || 0;
    const ease = Number(locus.ease) || 2.5;
    return lapses >= 3 || (attempts >= 3 && ease < 2.0);
}

/**
 * Classify a locus's current SRS status relative to `today`.
 * @returns {"suspended" | "overdue" | "due" | "new" | "mastered" | "learning"}
 */
export function getLocusStatus(locus, today = new Date().toISOString().slice(0, 10)) {
    if (!locus) { return "new"; }
    if (locus.suspended) { return "suspended"; }
    if (locus.nextReview && locus.nextReview < today) { return "overdue"; }
    if (!locus.nextReview || locus.nextReview === today) { return (Number(locus.attempts) || 0) === 0 ? "new" : "due"; }
    if ((Number(locus.reps) || 0) >= 3) { return "mastered"; }
    return "learning";
}

/**
 * Compute queue breakdown stats across a list of loci.
 */
export function computeQueueStats(loci = [], today = new Date().toISOString().slice(0, 10)) {
    const stats = { total: 0, newCount: 0, learning: 0, due: 0, overdue: 0, mastered: 0, leeches: 0, suspended: 0 };
    for (const l of loci || []) {
        if (!l) { continue; }
        stats.total += 1;
        if (l.suspended) { stats.suspended += 1; continue; }
        if (isLeechLocus(l)) { stats.leeches += 1; }
        const attempts = Number(l.attempts) || 0;
        const reps = Number(l.reps) || 0;
        if (attempts === 0) { stats.newCount += 1; }
        else if (reps >= 3) { stats.mastered += 1; }
        else { stats.learning += 1; }
        if (l.nextReview && l.nextReview < today) { stats.overdue += 1; }
        else if (!l.nextReview || l.nextReview === today) { stats.due += 1; }
    }
    return stats;
}

/**
 * Compute a day-by-day upcoming review load forecast starting from `today`.
 */
export function computeReviewForecast(loci = [], today = new Date().toISOString().slice(0, 10), days = 7) {
    const span = Math.max(1, Math.min(30, Math.round(Number(days) || 7)));
    const buckets = new Map();
    const dates = [];
    for (let i = 0; i < span; i++) {
        const d = addDaysIso(today, i);
        dates.push(d);
        buckets.set(d, 0);
    }
    for (const l of loci || []) {
        if (!l || l.suspended) { continue; }
        const nr = l.nextReview || today;
        const key = nr <= today ? today : nr;
        if (buckets.has(key)) {
            buckets.set(key, buckets.get(key) + 1);
        }
    }
    return dates.map((date, idx) => ({ date, count: buckets.get(date) || 0, isToday: idx === 0 }));
}

/**
 * List all non-suspended loci due for review on or before `today`.
 */
export function getDueLoci(palace, today = new Date().toISOString().slice(0, 10)) {
    if (!palace || !Array.isArray(palace.rooms)) { return []; }
    const due = [];
    for (const room of palace.rooms) {
        for (const locus of room.loci || []) {
            if (locus.suspended) { continue; }
            if (!locus.nextReview || locus.nextReview <= today) {
                due.push({
                    palaceId: palace.id,
                    palaceName: palace.name,
                    roomId: room.id,
                    roomName: room.name,
                    locus,
                });
            }
        }
    }
    return due.sort((a, b) => (a.locus.nextReview || "").localeCompare(b.locus.nextReview || ""));
}

/**
 * Build a prioritized, daily-capped SRS review queue.
 * queueOrder: "overdue" (Overdue -> Due -> New) | "ease" (Lowest ease first) | "route" (1 -> N).
 */
export function buildReviewQueue(items = [], {
    today = new Date().toISOString().slice(0, 10),
    newPerDay = DEFAULT_SRS_CONFIG.newPerDay,
    maxReviewsPerDay = DEFAULT_SRS_CONFIG.maxReviewsPerDay,
    queueOrder = DEFAULT_SRS_CONFIG.queueOrder,
    buriedIds = null,
    reviewedNewToday = 0,
    reviewedReviewsToday = 0,
    ignoreCaps = false,
} = {}) {
    const buried = buriedIds instanceof Set ? buriedIds : new Set(Array.isArray(buriedIds) ? buriedIds : []);
    const eligible = [];
    for (let i = 0; i < (items || []).length; i++) {
        const item = items[i];
        if (!item || !item.locus) { continue; }
        if (item.locus.suspended || buried.has(item.locus.id)) { continue; }
        eligible.push({ ...item, _routeIdx: i });
    }
    const sorted = [...eligible].sort((a, b) => {
        if (queueOrder === "route") { return a._routeIdx - b._routeIdx; }
        if (queueOrder === "ease") {
            const ed = (Number(a.locus.ease) || 2.5) - (Number(b.locus.ease) || 2.5);
            if (ed !== 0) { return ed; }
            return (a.locus.nextReview || "").localeCompare(b.locus.nextReview || "");
        }
        const sa = getLocusStatus(a.locus, today);
        const sb = getLocusStatus(b.locus, today);
        const rank = s => s === "overdue" ? 0 : s === "due" ? 1 : s === "new" ? 2 : 3;
        const rd = rank(sa) - rank(sb);
        if (rd !== 0) { return rd; }
        if (sa === "overdue" || sa === "due") {
            const nd = (a.locus.nextReview || "").localeCompare(b.locus.nextReview || "");
            if (nd !== 0) { return nd; }
        }
        return a._routeIdx - b._routeIdx;
    });
    const capNew = Number(newPerDay) || 0;
    const capRev = Number(maxReviewsPerDay) || 0;
    const remNew = ignoreCaps || capNew <= 0 ? Infinity : Math.max(0, capNew - Math.max(0, Number(reviewedNewToday) || 0));
    const remRev = ignoreCaps || capRev <= 0 ? Infinity : Math.max(0, capRev - Math.max(0, Number(reviewedReviewsToday) || 0));
    const queue = [];
    let usedNew = 0;
    let usedRev = 0;
    let skippedNew = 0;
    let skippedReviews = 0;
    for (const item of sorted) {
        const isNew = (Number(item.locus.attempts) || 0) === 0;
        if (isNew) {
            if (usedNew < remNew) { queue.push(item); usedNew += 1; }
            else { skippedNew += 1; }
        } else {
            if (usedRev < remRev) { queue.push(item); usedRev += 1; }
            else { skippedReviews += 1; }
        }
    }
    return {
        queue,
        totalEligible: eligible.length,
        skippedNew,
        skippedReviews,
        capped: skippedNew > 0 || skippedReviews > 0,
    };
}

const CLOZE_RE = /\{\{(?:c\d+::)?([^{}:]+?)(?:::([^{}]+?))?\}\}/gi;

/**
 * Return true if `text` contains at least one cloze deletion (`{{term}}` or `{{c1::term::hint}}`).
 */
export function hasCloze(text) {
    CLOZE_RE.lastIndex = 0;
    return CLOZE_RE.test(String(text || ""));
}

/**
 * Split text into safe segments for cloze rendering without raw HTML injection.
 * @returns {Array<{ text: string, isCloze: boolean, hint: string }>}
 */
export function parseClozeSegments(text) {
    const src = String(text || "");
    const parts = [];
    let last = 0;
    CLOZE_RE.lastIndex = 0;
    let m;
    while ((m = CLOZE_RE.exec(src)) !== null) {
        if (m.index > last) {
            parts.push({ text: src.slice(last, m.index), isCloze: false, hint: "" });
        }
        parts.push({ text: m[1].trim(), isCloze: true, hint: (m[2] || "").trim() });
        last = CLOZE_RE.lastIndex;
    }
    if (last < src.length) {
        parts.push({ text: src.slice(last), isCloze: false, hint: "" });
    }
    return parts.length ? parts : [{ text: src, isCloze: false, hint: "" }];
}
