/* benchmarks.js: Pure, browser-free personal trend stats and privacy-safe cohort percentile guard.
   Follows ADR 0009: never fabricate peer percentiles offline or below MIN_COHORT_SIZE. */

export const MIN_COHORT_SIZE = 30;

function toUtcMs(isoDate) {
    if (typeof isoDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) { return NaN; }
    return Date.parse(isoDate + "T00:00:00Z");
}

/**
 * Format an opt-in anonymized cohort percentile when backed by a real sample meeting MIN_COHORT_SIZE.
 * Returns null whenever offline, unverified, or sampleSize < MIN_COHORT_SIZE.
 * @param {{ percentile?: number, sampleSize?: number, scope?: string, locale?: string | null }} [opts]
 */
export function formatCohortPercentile({ percentile, sampleSize, scope = "global", locale = null } = {}) {
    const n = Math.floor(Number(sampleSize) || 0);
    const pct = Number(percentile);
    if (n < MIN_COHORT_SIZE || !Number.isFinite(pct)) { return null; }
    const clamped = Math.min(99, Math.max(1, Math.round(pct)));
    const isLocal = scope === "local" && Boolean(locale);
    const scopeLabel = isLocal ? `Local cohort (${locale})` : "Global cohort";
    return {
        percentile: clamped,
        sampleSize: n,
        scope: isLocal ? "local" : "global",
        scopeLabel,
        label: `Top ${clamped}% · ${scopeLabel} (n=${n})`,
    };
}

/**
 * Summarize a user's own recent completion pace against their previous equal-length window.
 * Works 100% offline with zero external cohort data.
 * @param {{ completedDates?: string[], todayIso?: string, windowDays?: number }} [opts]
 */
export function summarizePersonalPace({ completedDates = [], todayIso, windowDays = 30 } = {}) {
    const todayMs = toUtcMs(todayIso);
    const win = Math.max(1, Math.round(Number(windowDays) || 30));
    if (!Number.isFinite(todayMs) || !Array.isArray(completedDates)) {
        return { currentCount: 0, previousCount: 0, delta: 0, activeDays: 0, trend: "steady", windowDays: win };
    }
    const dayMs = 86_400_000;
    const curStart = todayMs - (win - 1) * dayMs;
    const prevStart = curStart - win * dayMs;

    let currentCount = 0;
    let previousCount = 0;
    const activeSet = new Set();

    for (const raw of completedDates) {
        const ms = toUtcMs(typeof raw === "string" ? raw.slice(0, 10) : "");
        if (!Number.isFinite(ms) || ms > todayMs) { continue; }
        if (ms >= curStart) {
            currentCount += 1;
            activeSet.add(ms);
        } else if (ms >= prevStart) {
            previousCount += 1;
        }
    }

    const delta = currentCount - previousCount;
    const trend = delta > 0 ? "up" : delta < 0 ? "down" : "steady";
    return {
        currentCount,
        previousCount,
        delta,
        activeDays: activeSet.size,
        trend,
        windowDays: win,
    };
}
