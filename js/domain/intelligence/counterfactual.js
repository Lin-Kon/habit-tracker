/* counterfactual.js: Pure deterministic 14-day "What If?" simulator.
   Projects how rest days, micro-rep mode, pausing a habit, or extra task load affect
   garden roots, canopy vigor, season, promises, routine load, and burnout risk —
   100% offline with zero AI required. */

import { computeEcologySnapshot, recordEcologyEvidence } from "../contracts/ecology-kernel.js";
import { selectActiveHabits, selectActivePromises } from "../selectors.js";
import { estimatePersonalState } from "./state-estimator.js";

function round2(n) {
    return Number((Number.isFinite(n) ? n : 0).toFixed(2));
}

function dailyCapacityMinutes(routine = {}) {
    const blocks = Array.isArray(routine?.blocks) ? routine.blocks : [];
    const busyMins = blocks.reduce((sum, b) => {
        if (!b || b.kind === "free" || b.flexible) { return sum; }
        const sm = String(b.start || b.from || "").match(/^(\d{1,2}):(\d{2})$/);
        const em = String(b.end || b.to || "").match(/^(\d{1,2}):(\d{2})$/);
        if (!sm || !em) { return sum; }
        const diff = (Number(em[1]) * 60 + Number(em[2])) - (Number(sm[1]) * 60 + Number(sm[2]));
        return sum + (diff > 0 ? diff : 0);
    }, 0);
    const bufferPct = Math.min(40, Math.max(0, Number(routine?.bufferPct) || 15));
    const awakeFree = Math.max(90, (16 * 60) - busyMins);
    return Math.round(awakeFree * (1 - bufferPct / 100));
}

/**
 * Simulate a 14-day scenario purely on-device without mutating live state.
 * Scenarios:
 *   - { kind: "baseline" }
 *   - { kind: "rest_days", days: 3 }
 *   - { kind: "micro_rep_mode", days: 5 }
 *   - { kind: "pause_habit", habitId, days: 14 }
 *   - { kind: "add_task_minutes", minutes: 30 }
 */
export function simulateScenario(srcState = {}, scenario = { kind: "baseline" }, {
    today = new Date().toISOString().slice(0, 10),
    nowMs = Date.now(),
} = {}) {
    /** @type {any} */
    const s = srcState && typeof srcState === "object" ? srcState : {};
    const habits = selectActiveHabits(s.habits);
    const promises = selectActivePromises(s.promises);
    const baseEco = computeEcologySnapshot(s.garden, { nowMs });
    const baseEst = estimatePersonalState(s, { today });
    const capMin = dailyCapacityMinutes(s.routine);

    const kind = scenario?.kind || "baseline";
    const days = Math.min(14, Math.max(1, Math.round(Number(scenario?.days) || 3)));
    const extraMins = Math.max(0, Number(scenario?.minutes) || 0);

    const baseHabitMins = habits.reduce((sum, h) => sum + Math.max(2, Number(h.estMinutes) || 10), 0);
    let simGarden = s.garden;
    let avgDailyMins = baseHabitMins;
    let summary;
    let promisesAtRisk = 0;

    if (kind === "rest_days") {
        // Deliberate rest adds roots, clamps vigor loss, and pauses heavy daily load
        for (let i = 0; i < days; i += 1) {
            const dKey = new Date(nowMs + i * 86400000).toISOString().slice(0, 10);
            simGarden = recordEcologyEvidence(simGarden, {
                kind: "roots",
                amount: 1,
                reason: "Planned rest day",
                sourceKind: "sim",
                sourceId: `rest-${dKey}`,
                dateKey: dKey,
                actionKind: "rest",
                now: `${dKey}T12:00:00.000Z`,
            }).garden;
        }
        avgDailyMins = Math.round(((14 - days) * baseHabitMins) / 14);
        promisesAtRisk = promises.filter(p => p.strict && days >= 5).length;
        summary = `${days} rest day(s) deepen roots with zero history loss and drop weekly load by ${Math.round((days / 14) * 100)}%.`;
    } else if (kind === "micro_rep_mode") {
        avgDailyMins = Math.round(((days * habits.length * 1.5) + ((14 - days) * baseHabitMins)) / 14);
        for (let i = 0; i < days; i += 1) {
            const dKey = new Date(nowMs + i * 86400000).toISOString().slice(0, 10);
            simGarden = recordEcologyEvidence(simGarden, {
                kind: "water",
                amount: Math.min(2, Math.max(0.5, habits.length * 0.4)),
                reason: "Micro-rep continuity",
                sourceKind: "sim",
                sourceId: `micro-${dKey}`,
                dateKey: dKey,
                actionKind: "micro_rep",
                now: `${dKey}T12:00:00.000Z`,
            }).garden;
        }
        summary = `${days} day(s) of 60s micro-reps save ~${Math.max(0, baseHabitMins - habits.length * 2)} min/day while keeping canopy warm.`;
    } else if (kind === "pause_habit") {
        const target = habits.find(h => h.id === scenario?.habitId);
        const freed = target ? Math.max(2, Number(target.estMinutes) || 10) : 10;
        avgDailyMins = Math.max(0, baseHabitMins - freed);
        promisesAtRisk = target ? promises.filter(p => p.habitId === target.id).length : 0;
        summary = target
            ? `Pausing "${target.name}" frees ~${freed} min/day without erasing past check-ins or roots.`
            : "Pausing one habit lowers daily friction while preserving lifetime history.";
    } else if (kind === "add_task_minutes") {
        avgDailyMins = baseHabitMins + extraMins;
        summary = `Adding ${extraMins} min/day brings estimated load to ${avgDailyMins}/${capMin} available min/day.`;
    } else {
        summary = `Current rhythm averages ~${baseHabitMins} min/day across ${habits.length} active habit(s).`;
    }

    const simNowMs = nowMs + (kind === "rest_days" ? days : 3) * 86400000;
    const simEco = computeEcologySnapshot(simGarden, {
        nowMs: simNowMs,
        isRestDay: kind === "rest_days",
        suppressCooling: kind === "rest_days" || baseEst.regime === "burnout_risk",
    });

    const loadRatio = capMin > 0 ? round2(avgDailyMins / capMin) : 0;
    const overloaded = loadRatio > 0.85;
    const burnoutDelta = kind === "rest_days"
        ? -0.35
        : kind === "micro_rep_mode"
            ? -0.22
            : kind === "pause_habit"
                ? -0.1
                : kind === "add_task_minutes" && overloaded
                    ? 0.3
                    : 0;

    return {
        scenario: { kind, days, minutes: extraMins },
        summary,
        baseline: {
            rootDepth: baseEco.rootDepth,
            vigor: baseEco.vigor,
            stage: baseEco.stage,
            season: baseEco.season.label,
            dailyMinutes: baseHabitMins,
        },
        projected: {
            rootDepth: Math.max(baseEco.rootDepth, simEco.rootDepth),
            vigor: simEco.vigor,
            stage: Math.max(baseEco.stage, simEco.stage),
            season: simEco.season.label,
            dailyMinutes: avgDailyMins,
            capacityMinutes: capMin,
            loadRatio,
            overloaded,
            promisesAtRisk,
            burnoutDelta: round2(burnoutDelta),
        },
        deltas: {
            rootDepth: round2(Math.max(0, simEco.rootDepth - baseEco.rootDepth)),
            vigor: round2(simEco.vigor - baseEco.vigor),
            dailyMinutes: avgDailyMins - baseHabitMins,
        },
        guarantees: [
            "Roots never shrink",
            "Lifetime history untouched",
            kind === "rest_days" ? "Cooling paused during deliberate rest" : "No penalty for scaling down",
        ],
    };
}
