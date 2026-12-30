/* state-estimator.js: Dual-horizon personal state estimator (7d fast vs. 30d slow EMA).
   Pure, browser-free domain module. Distinguishes acute burnout/shock, selective habit
   avoidance (per-habit residual vs. global baseline), chronic drift, plateau, and flow.
   Emits a 14-day sparkline series for calm visual inspection. */

import { isDue, isWeekly, skipped } from "../habits.js";
import { addDays } from "../time-math.js";
import { isHabitCompletedOn, selectActiveHabits, selectMoodEntries } from "../selectors.js";

const FAST_ALPHA = 2 / (7 + 1);   // 0.25 (7-day EMA)
const SLOW_ALPHA = 2 / (30 + 1);  // ~0.0645 (30-day EMA)
const WINDOW_DAYS = 45;

function round3(n) {
    return Number((Number.isFinite(n) ? n : 0).toFixed(3));
}

function isHabitDueOn(habit, dKey) {
    if (!habit || isWeekly(habit)) { return false; }
    if (habit.created && dKey < String(habit.created).slice(0, 10)) { return false; }
    if (typeof habit.freq === "object" && habit.freq !== null) {
        return Boolean(isDue(habit, dKey)) && !skipped(habit, dKey);
    }
    // Fixtures without `freq` assume daily scheduling after creation
    return true;
}

/**
 * Estimate the user's current behavioral regime from canonical Life OS state.
 * Clock-injectable via `today` (YYYY-MM-DD) for deterministic replay and testing.
 * @param {any} [srcState]
 * @param {{ today?: string }} [opts]
 */
export function estimatePersonalState(srcState = {}, { today = new Date().toISOString().slice(0, 10) } = {}) {
    /** @type {any} */
    const s = srcState && typeof srcState === "object" ? srcState : {};
    const habits = selectActiveHabits(s.habits);
    const roughMap = s.rough && typeof s.rough === "object" ? s.rough : {};
    const moods = selectMoodEntries(s);
    const moodByDate = new Map(moods.map(m => [m.date, m]));

    const dailyRates = [];
    const dailyRough = [];
    let observedActiveDays = 0;

    let fastAdh = null;
    let slowAdh = null;
    let slowVar = 0;
    let fastMood = null;
    let slowMood = null;
    let fastEnergy = null;
    let recentLowDays = 0;
    let restProtectedDays = 0;
    let earliestSlowSnapshot = null;

    // Build chronological 45-day series
    const series = [];
    for (let i = WINDOW_DAYS - 1; i >= 0; i -= 1) {
        const dKey = addDays(today, -i);
        const roughVal = roughMap[dKey];
        const isRest = roughVal === 2;
        const isRough = Boolean(roughVal && roughVal !== 2);
        if (isRest) { restProtectedDays += 1; }

        let due = 0;
        let done = 0;
        if (!isRest) {
            for (const h of habits) {
                if (isHabitDueOn(h, dKey)) {
                    due += 1;
                    if (isHabitCompletedOn(h, dKey)) { done += 1; }
                } else if (isHabitCompletedOn(h, dKey)) {
                    // Bonus/weekly completion still counts positively
                    due += 1;
                    done += 1;
                }
            }
        }

        const rate = due > 0 ? done / due : null;
        if (rate !== null) {
            observedActiveDays += 1;
            if (fastAdh === null) {
                fastAdh = rate;
                slowAdh = rate;
                slowVar = 0.04;
            } else {
                const diff = rate - slowAdh;
                fastAdh = fastAdh + FAST_ALPHA * (rate - fastAdh);
                slowAdh = slowAdh + SLOW_ALPHA * diff;
                slowVar = (1 - SLOW_ALPHA) * (slowVar + SLOW_ALPHA * diff * diff);
            }
        }
        if (i === 21 && slowAdh !== null) {
            earliestSlowSnapshot = slowAdh;
        }

        const mEntry = moodByDate.get(dKey);
        if (mEntry) {
            fastMood = fastMood === null ? mEntry.mood : fastMood + FAST_ALPHA * (mEntry.mood - fastMood);
            slowMood = slowMood === null ? mEntry.mood : slowMood + SLOW_ALPHA * (mEntry.mood - slowMood);
            if (mEntry.energy !== null) {
                fastEnergy = fastEnergy === null ? mEntry.energy : fastEnergy + FAST_ALPHA * (mEntry.energy - fastEnergy);
            }
        }

        if (i < 5 && (isRough || (mEntry && (mEntry.mood <= 2 || (mEntry.energy !== null && mEntry.energy <= 2))))) {
            recentLowDays += 1;
        }

        dailyRates.push(rate);
        dailyRough.push(roughVal || 0);
        if (i < 14) {
            series.push({
                date: dKey,
                rate: rate === null ? null : round3(rate),
                fast: fastAdh === null ? null : round3(fastAdh),
                slow: slowAdh === null ? null : round3(slowAdh),
                mood: mEntry?.mood ?? null,
                energy: mEntry?.energy ?? null,
                isRest,
                isRough,
            });
        }
    }

    const sd = Math.sqrt(Math.max(0.015, slowVar));
    const divergence = fastAdh !== null && slowAdh !== null ? (fastAdh - slowAdh) / sd : 0;

    // Per-habit residual scan (last 7d vs. prior 30d baseline) for acute selective avoidance
    const selectiveHabits = [];
    for (const h of habits) {
        let rDue = 0, rDone = 0, bDue = 0, bDone = 0;
        for (let i = 0; i < 7; i += 1) {
            const dKey = addDays(today, -i);
            if (roughMap[dKey] === 2) { continue; }
            if (isHabitDueOn(h, dKey)) {
                rDue += 1;
                if (isHabitCompletedOn(h, dKey)) { rDone += 1; }
            }
        }
        for (let i = 7; i < 37; i += 1) {
            const dKey = addDays(today, -i);
            if (roughMap[dKey] === 2) { continue; }
            if (isHabitDueOn(h, dKey)) {
                bDue += 1;
                if (isHabitCompletedOn(h, dKey)) { bDone += 1; }
            }
        }
        const rMisses = rDue - rDone;
        const recentRate = rDue > 0 ? rDone / rDue : 1;
        const baseRate = bDue >= 5 ? bDone / bDue : (slowAdh ?? 0.7);
        const hSd = Math.sqrt(Math.max(0.04, (baseRate * (1 - baseRate)) / Math.max(1, rDue)));
        const z = rDue >= 4 ? (recentRate - baseRate) / hSd : 0;
        if (rMisses >= 4 && recentRate <= 0.35 && (z <= -1.8 || (baseRate >= 0.55 && recentRate <= 0.25))) {
            selectiveHabits.push({
                id: h.id,
                name: h.name,
                recentRate: round3(recentRate),
                baseRate: round3(baseRate),
                misses7d: rMisses,
                zScore: round3(z),
            });
        }
    }

    // Regime classification (safety-first ordering)
    const fast = fastAdh ?? 0;
    const slow = slowAdh ?? 0;
    const slowDelta = earliestSlowSnapshot !== null && slowAdh !== null ? slowAdh - earliestSlowSnapshot : 0;
    const globalLowCount = habits.filter(h => {
        let d = 0, dn = 0;
        for (let i = 0; i < 7; i += 1) {
            const dKey = addDays(today, -i);
            if (roughMap[dKey] === 2 || !isHabitDueOn(h, dKey)) { continue; }
            d += 1;
            if (isHabitCompletedOn(h, dKey)) { dn += 1; }
        }
        return d >= 2 && (dn / d) <= 0.3;
    }).length;

    let regime = "steady";
    let label = "Steady rhythm";
    let recommendedTier = null;
    const evidence = [];

    if (observedActiveDays < 7 && recentLowDays < 3) {
        regime = "baseline_forming";
        label = "Building baseline";
        evidence.push(`Only ${observedActiveDays} active day(s) recorded — collecting signal before shifting tone.`);
    } else if (recentLowDays >= 3 || (globalLowCount >= 3 && divergence <= -1.35) || (fastAdh !== null && slow >= 0.5 && fast <= 0.28 && habits.length >= 3)) {
        regime = "burnout_risk";
        label = "Recovery signal";
        recommendedTier = "supportive";
        if (recentLowDays >= 3) { evidence.push(`${recentLowDays} low-energy or rough days in the last 5 days.`); }
        if (globalLowCount >= 3) { evidence.push(`${globalLowCount} habits dropped together in the last 7 days.`); }
        if (divergence <= -1.35) { evidence.push(`7d pace (${Math.round(fast * 100)}%) is ${Math.abs(divergence).toFixed(1)}σ below your 30d baseline (${Math.round(slow * 100)}%).`); }
    } else if (selectiveHabits.length > 0 && fast >= Math.max(0.45, slow * 0.72)) {
        regime = "selective_avoidance";
        label = "Specific habit friction";
        recommendedTier = "challenging";
        evidence.push(`Overall pace is intact (${Math.round(fast * 100)}%), while ${selectiveHabits.map(h => `"${h.name}"`).join(", ")} slipped recently.`);
    } else if (slowDelta <= -0.14 && fast <= slow + 0.05 && observedActiveDays >= 21) {
        regime = "chronic_drift";
        label = "Gradual drift";
        evidence.push(`30d baseline eased down by ${Math.round(Math.abs(slowDelta) * 100)}% over 3 weeks — a schedule review beats harder reminders.`);
    } else if (fast >= 0.85 && (fastEnergy === null || fastEnergy >= 3)) {
        regime = "in_flow";
        label = "In flow";
        evidence.push(`7d adherence at ${Math.round(fast * 100)}% — deliberate silence protects momentum.`);
    } else if (observedActiveDays >= 14 && Math.abs(divergence) < 0.35 && sd < 0.16 && fast >= 0.5 && fast < 0.85) {
        regime = "plateau";
        label = "Steady plateau";
        evidence.push(`Consistent ${Math.round(fast * 100)}% band with very low variance — consider a small experiment or gentle stretch.`);
    } else {
        evidence.push(`7d pace ${Math.round(fast * 100)}% vs. 30d baseline ${Math.round(slow * 100)}%.`);
    }

    const energyBucket = fastEnergy === null
        ? (fastMood === null ? "unknown" : fastMood <= 2.3 ? "low" : fastMood >= 3.8 ? "high" : "steady")
        : (fastEnergy <= 2.3 ? "low" : fastEnergy >= 3.8 ? "high" : "steady");

    return {
        regime,
        label,
        recommendedTier,
        observedActiveDays,
        fastAdherence: fastAdh === null ? null : round3(fastAdh),
        slowAdherence: slowAdh === null ? null : round3(slowAdh),
        volatility: round3(sd),
        divergenceZ: round3(divergence),
        slowTrendDelta: round3(slowDelta),
        fastMood: fastMood === null ? null : round3(fastMood),
        slowMood: slowMood === null ? null : round3(slowMood),
        fastEnergy: fastEnergy === null ? null : round3(fastEnergy),
        energyBucket,
        recentLowDays,
        restProtectedDays,
        selectiveHabits,
        evidence,
        sparkline14d: series,
        shouldSilence: regime === "in_flow",
        confidence: observedActiveDays >= 21 ? "moderate" : observedActiveDays >= 7 ? "tentative" : "low",
    };
}
