/* sleep-routine-analysis.js: Exploratory lagged (t-1 -> t) Sleep x Routine x Mood analysis (DISC-003).
   Pure, browser-free, clock-injectable domain module. Enforces explicit opt-in consent and
   temporary pause controls before inferring any sleep associations. Reuses stat-bounds.js for
   Wilson Score 95% CIs, zero-variance guards, and single-pool Benjamini-Hochberg FDR control.
   Never makes medical claims or infers sleep patterns without user consent. */

import { selectActiveHabits, selectHabitCompletedDates, selectMoodEntries } from "../selectors.js";
import { normalizeObservationPrefs } from "../self-discovery.js";
import {
    benjaminiHochberg,
    binomialZScore,
    compareProportions,
    formatWilsonRange,
    wilsonInterval,
} from "./stat-bounds.js";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_MIN_SLEEP_DAYS = 7;
const DEFAULT_MIN_BUCKET_N = 4;
const DEFAULT_GOOD_SLEEP_MINS = 420; // 7 hours
const DEFAULT_FDR_Q = 0.15;
const MIN_EFFECT_DIFF = 0.12;
const MAX_EVIDENCE = 6;

export function defaultSleepAnalysisPrefs() {
    return {
        consentGranted: false,
        pausedUntil: null,
    };
}

export function normalizeSleepAnalysisPrefs(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const pausedRaw = typeof src.pausedUntil === "string" ? src.pausedUntil.trim().slice(0, 10) : "";
    return {
        consentGranted: Boolean(src.consentGranted),
        pausedUntil: ISO_DATE_RE.test(pausedRaw) ? pausedRaw : null,
    };
}

export function isSleepAnalysisPaused(prefs, today = "") {
    const norm = normalizeSleepAnalysisPrefs(prefs);
    if (!norm.pausedUntil || !ISO_DATE_RE.test(today)) { return false; }
    return norm.pausedUntil >= today;
}

function addDays(dateKey, delta) {
    const ms = Date.parse(`${dateKey}T00:00:00Z`);
    if (!Number.isFinite(ms)) { return ""; }
    return new Date(ms + delta * 86400000).toISOString().slice(0, 10);
}

function hasBaseVariance(k, n, minTotal = DEFAULT_MIN_SLEEP_DAYS) {
    if (n < minTotal || k <= 0 || k >= n) { return false; }
    const p = k / n;
    return p >= 0.02 && p <= 0.98;
}

function normalizeSleepLog(appState) {
    const raw = appState?.settings?.sleep?.log;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) { return new Map(); }
    const map = new Map();
    for (const [dateKey, entry] of Object.entries(raw)) {
        if (!ISO_DATE_RE.test(dateKey) || !entry || typeof entry !== "object") { continue; }
        const mins = Number(entry.mins);
        if (!Number.isFinite(mins) || mins <= 0 || mins > 1440) { continue; }
        map.set(dateKey, {
            date: dateKey,
            mins: Math.round(mins),
            start: typeof entry.start === "string" ? entry.start : "",
            end: typeof entry.end === "string" ? entry.end : "",
        });
    }
    return map;
}

function buildHabitCompletionIndex(appState) {
    const active = selectActiveHabits(appState?.habits);
    const byDate = new Map();
    for (const h of active) {
        for (const d of selectHabitCompletedDates(h)) {
            byDate.set(d, (byDate.get(d) || 0) + 1);
        }
    }
    return { activeCount: active.length, byDate };
}

function evaluateSplitCandidate(pool, {
    id,
    lagDays,
    outcomeKey,
    outcomeLabel,
    highRows,
    lowRows,
    thresholdLabel,
    minBucketN,
}) {
    const allRows = [...highRows, ...lowRows];
    const baseN = allRows.length;
    const baseK = allRows.filter(r => r.hit).length;
    if (highRows.length < minBucketN || lowRows.length < minBucketN) { return; }
    if (!hasBaseVariance(baseK, baseN)) { return; }

    const highK = highRows.filter(r => r.hit).length;
    const lowK = lowRows.filter(r => r.hit).length;
    const highRate = highK / highRows.length;
    const lowRate = lowK / lowRows.length;
    const diff = highRate - lowRate;
    if (Math.abs(diff) < MIN_EFFECT_DIFF) { return; }

    const baseRate = baseK / baseN;
    const zRes = binomialZScore(highK, highRows.length, baseRate);
    const ciHigh = wilsonInterval(highK, highRows.length);
    const ciLow = wilsonInterval(lowK, lowRows.length);
    const cmp = compareProportions(
        { id: "well_rested", k: highK, n: highRows.length },
        { id: "short_sleep", k: lowK, n: lowRows.length }
    );

    const direction = diff > 0 ? "higher" : "lower";
    const windowLabel = lagDays === 0 ? "same-day" : "next-day (t-1 → t)";
    const evidenceRows = (diff > 0 ? highRows : lowRows).filter(r => r.hit);

    pool.push({
        id,
        lagDays,
        outcomeKey,
        outcomeLabel,
        direction,
        pValue: zRes.pValue,
        z: zRes.z,
        effectDiff: Number(diff.toFixed(3)),
        lift: zRes.lift,
        sampleSize: baseN,
        highGroup: { label: `≥ ${thresholdLabel}`, k: highK, n: highRows.length, rate: Number(highRate.toFixed(3)), ci: ciHigh, rangeLabel: formatWilsonRange(ciHigh) },
        lowGroup: { label: `< ${thresholdLabel}`, k: lowK, n: lowRows.length, rate: Number(lowRate.toFixed(3)), ci: ciLow, rangeLabel: formatWilsonRange(ciLow) },
        overlapVerdict: cmp.verdict,
        confidenceNote: cmp.note,
        hypothesis: `Tentative ${windowLabel} pattern: after nights with ${thresholdLabel} or more sleep, ${outcomeLabel} appeared ${direction} (${Math.round(highRate * 100)}% vs ${Math.round(lowRate * 100)}%; 95% CI ${formatWilsonRange(ciHigh)} vs ${formatWilsonRange(ciLow)}).`,
        evidenceDates: evidenceRows.map(r => r.outcomeDate).slice(-MAX_EVIDENCE),
    });
}

function collectOutcomeRows(sleepLog, dates, lagDays, isRested, predicate) {
    const highRows = [];
    const lowRows = [];
    for (const sleepDate of dates) {
        const sleepEntry = sleepLog.get(sleepDate);
        if (!sleepEntry) { continue; }
        const outcomeDate = lagDays === 0 ? sleepDate : addDays(sleepDate, lagDays);
        if (!outcomeDate) { continue; }
        const hit = predicate(outcomeDate);
        if (hit === null) { continue; }
        const row = { sleepDate, outcomeDate, mins: sleepEntry.mins, hit: Boolean(hit) };
        if (isRested(sleepEntry)) { highRows.push(row); }
        else { lowRows.push(row); }
    }
    return { highRows, lowRows };
}

/**
 * Run opt-in lagged Sleep x Routine x Mood exploration with BH FDR control.
 * @param {any} [appState={}]
 * @param {{
 *   prefs?: any,
 *   observationPrefs?: any,
 *   today?: string,
 *   goodSleepMins?: number,
 *   minSleepDays?: number,
 *   minBucketN?: number,
 *   fdrQ?: number,
 * }} [opts={}]
 */
export function analyzeSleepRoutineLag(appState = {}, opts = {}) {
    const today = ISO_DATE_RE.test(String(opts.today || "").slice(0, 10))
        ? String(opts.today).slice(0, 10)
        : new Date().toISOString().slice(0, 10);
    const prefs = normalizeSleepAnalysisPrefs(opts.prefs ?? appState?.settings?.intelligence?.sleepAnalysis);
    const obsPrefs = normalizeObservationPrefs(opts.observationPrefs ?? appState?.settings?.observationPrefs);

    if (!prefs.consentGranted) {
        return {
            status: "consent_required",
            consentGranted: false,
            paused: false,
            pausedUntil: prefs.pausedUntil,
            sampleDays: 0,
            testedCount: 0,
            findings: [],
            note: "Sleep pattern exploration is off until you explicitly opt in.",
        };
    }

    if (isSleepAnalysisPaused(prefs, today)) {
        return {
            status: "paused",
            consentGranted: true,
            paused: true,
            pausedUntil: prefs.pausedUntil,
            sampleDays: 0,
            testedCount: 0,
            findings: [],
            note: `Sleep pattern exploration is paused until ${prefs.pausedUntil}.`,
        };
    }

    const sleepLog = normalizeSleepLog(appState);
    const dates = [...sleepLog.keys()].sort();
    const minSleepDays = Math.max(4, Number(opts.minSleepDays) || DEFAULT_MIN_SLEEP_DAYS);
    const minBucketN = Math.max(3, Number(opts.minBucketN) || DEFAULT_MIN_BUCKET_N);
    const goodSleepMins = Math.max(180, Number(opts.goodSleepMins) || DEFAULT_GOOD_SLEEP_MINS);
    const fdrQ = Number.isFinite(Number(opts.fdrQ)) ? Math.max(0.01, Math.min(0.3, Number(opts.fdrQ))) : DEFAULT_FDR_Q;

    if (dates.length < minSleepDays) {
        return {
            status: "insufficient_data",
            consentGranted: true,
            paused: false,
            pausedUntil: null,
            sampleDays: dates.length,
            testedCount: 0,
            findings: [],
            note: `Need at least ${minSleepDays} logged sleep nights before looking for tentative patterns (${dates.length} logged so far).`,
        };
    }

    const moodByDate = new Map(selectMoodEntries(appState).map(m => [m.date, m]));
    const { activeCount, byDate: habitDoneByDate } = buildHabitCompletionIndex(appState);
    const thresholdLabel = `${Math.round((goodSleepMins / 60) * 10) / 10}h`;
    const isRested = entry => entry.mins >= goodSleepMins;

    const outcomes = [
        {
            key: "habit_follow_through",
            label: "habit follow-through (≥50% active habits)",
            predicate: d => activeCount > 0 ? (habitDoneByDate.get(d) || 0) >= Math.max(1, Math.ceil(activeCount * 0.5)) : null,
        },
        {
            key: "high_mood",
            label: "positive mood days (≥4/5)",
            predicate: d => moodByDate.has(d) ? moodByDate.get(d).mood >= 4 : null,
        },
        {
            key: "steady_energy",
            label: "good energy days (≥4/5)",
            predicate: d => {
                const m = moodByDate.get(d);
                return m && m.energy !== null ? m.energy >= 4 : null;
            },
        },
    ];

    const pool = [];
    for (const lagDays of [0, 1]) {
        for (const outcome of outcomes) {
            const { highRows, lowRows } = collectOutcomeRows(sleepLog, dates, lagDays, isRested, outcome.predicate);
            evaluateSplitCandidate(pool, {
                id: `sleep_lag_${lagDays}_${outcome.key}`,
                lagDays,
                outcomeKey: outcome.key,
                outcomeLabel: outcome.label,
                highRows,
                lowRows,
                thresholdLabel,
                minBucketN,
            });
        }
    }

    const adjusted = benjaminiHochberg(pool, fdrQ);
    const dismissed = new Set(obsPrefs.dismissedIds);
    const findings = adjusted
        .filter(item => item.accepted && !dismissed.has(item.id))
        .map(item => ({
            ...item,
            correction: obsPrefs.corrections[item.id] || "",
        }));

    return {
        status: findings.length ? "patterns_found" : "no_clear_pattern",
        consentGranted: true,
        paused: false,
        pausedUntil: null,
        sampleDays: dates.length,
        testedCount: pool.length,
        fdrQ,
        findings,
        note: findings.length
            ? "Observational correlations only — not medical advice or proof of causation."
            : "No sleep-routine correlation passed false-discovery filtering yet.",
    };
}
