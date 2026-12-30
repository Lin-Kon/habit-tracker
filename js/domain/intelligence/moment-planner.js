/* moment-planner.js: Routine-aware, feasibility-constrained multi-objective moment planner.
   Computes remaining open minutes from `state.routine.blocks` and `quietHours`, then ranks
   candidate habits, tasks, promises, and Palace recalls into 3 calm effort tiers:
   Micro (<=2 min), Now (fits open window), and Deep (20-45 min), plus Rest/Garden option.
   Pure, browser-free domain module. */

import { isDue, isWeekly, streak } from "../habits.js";
import { habitVitality } from "../contracts/habit-vitality.js";
import { isHabitCompletedOn, isHabitSkippedOn, selectActiveGoals, selectActiveHabits, selectActivePromises, selectDueRecallLoci, selectOpenTasks, taskDueDate } from "../selectors.js";
import { buildMindActionOverview } from "../mind-action-alignment.js";

function parseHM(hhmm) {
    const m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})$/);
    if (!m) { return null; }
    return Math.min(23, Number(m[1])) * 60 + Math.min(59, Number(m[2]));
}

/**
 * Estimate available free minutes before the next busy routine block or quiet hours.
 * Falls back gracefully to a generous open horizon when no routine blocks are defined.
 */
export function estimateOpenWindowMinutes(nowMinutes, routine = {}, quietHours = null) {
    const nowM = Math.max(0, Math.min(1439, Math.floor(Number(nowMinutes) || 720)));
    let horizonEnd = 22 * 60; // default wind-down marker
    let source = "default_evening_horizon";

    if (quietHours?.enabled) {
        const qStart = parseHM(quietHours.start);
        if (qStart !== null && qStart > nowM) {
            horizonEnd = Math.min(horizonEnd, qStart);
            source = "quiet_hours";
        }
    }

    const blocks = Array.isArray(routine?.blocks) ? routine.blocks : [];
    const bufferRatio = Math.min(0.4, Math.max(0, (Number(routine?.bufferPct) || 0) / 100));
    let inBusyBlock = false;
    let nextBusyStart = null;
    for (const b of blocks) {
        if (!b || typeof b !== "object") { continue; }
        const start = parseHM(b.start || b.from);
        const end = parseHM(b.end || b.to);
        if (start === null || end === null || end <= start) { continue; }
        if (nowM >= start && nowM < end && b.kind !== "free" && b.flexible !== true) {
            inBusyBlock = true;
            nextBusyStart = start;
            source = b.label ? `busy:${b.label}` : "routine_block";
            break;
        }
        if (start > nowM && (nextBusyStart === null || start < nextBusyStart)) {
            if (b.kind !== "free" && b.flexible !== true) {
                nextBusyStart = start;
                source = b.label ? `before:${b.label}` : "next_routine_block";
            }
        }
    }

    if (inBusyBlock) {
        return { minutes: 5, rawMinutes: 5, inBusyBlock: true, source };
    }
    const rawEnd = nextBusyStart !== null ? Math.min(horizonEnd, nextBusyStart) : horizonEnd;
    const rawMinutes = Math.max(5, rawEnd - nowM);
    const usable = Math.max(5, Math.round(rawMinutes * (1 - bufferRatio)));
    return { minutes: Math.min(180, usable), rawMinutes: Math.min(240, rawMinutes), inBusyBlock: false, source };
}

function energyFitScore(effortMin, energyLevel) {
    if (energyLevel === "low") {
        return effortMin <= 5 ? 1 : effortMin <= 15 ? 0.4 : -0.6;
    }
    if (energyLevel === "high") {
        return effortMin >= 15 ? 0.95 : effortMin >= 5 ? 0.65 : 0.4;
    }
    return effortMin <= 20 ? 0.8 : 0.55;
}

/**
 * Compute ranked, effort-tiered feasible actions for right now.
 * @param {any} [opts]
 */
export function planMomentActions({
    dateKey = "",
    nowMinutes = 12 * 60,
    energyLevel = "unknown",
    inQuietHours = false,
    isLateNight = false,
    isRestDay = false,
    regime = "steady",
    habits = [],
    tasks = [],
    goals = [],
    promises = [],
    knowledgeBank = [],
    memoryPalaces = [],
    routine = {},
    settings = {},
} = {}) {
    /** @type {any} */
    const safeSettings = settings && typeof settings === "object" ? settings : {};
    const slotInfo = estimateOpenWindowMinutes(nowMinutes, routine, safeSettings.quietHours);
    const activeHabits = selectActiveHabits(habits);
    const openTasks = selectOpenTasks(tasks);
    const activeGoals = selectActiveGoals(goals);
    const activeGoalIds = new Set(activeGoals.map(g => g.id));
    const activePromises = selectActivePromises(promises);
    const dueRecalls = selectDueRecallLoci(memoryPalaces, dateKey);
    const mindAction = buildMindActionOverview({ knowledgeBank, memoryPalaces, goals, habits, tasks, promises, dateKey });

    const isWindDown = inQuietHours || isLateNight || isRestDay || regime === "burnout_risk";
    const candidates = [];

    // Habits (normal + micro-rep candidate)
    for (const h of activeHabits) {
        if (dateKey && (isHabitCompletedOn(h, dateKey) || isHabitSkippedOn(h, dateKey))) { continue; }
        const dueToday = !dateKey || isWeekly(h) || (h.freq && h.created ? isDue(h, dateKey) : true);
        if (!dueToday) { continue; }
        const curStreak = h.done && typeof h.done === "object" ? streak(h) : 0;
        const vit = habitVitality(h, dateKey, { settings: safeSettings, streakDays: curStreak, doneToday: false, skippedToday: false });
        const estMin = Math.max(2, Math.min(60, Number(h.estMinutes || h.targetMins) || (h.tiny ? 12 : 10)));
        const coolingBoost = vit.rawState === "dormant" ? 0.9 : vit.rawState === "cooling" ? 0.65 : 0.2;
        const goalBoost = h.goalId && activeGoalIds.has(h.goalId) ? 0.45 : 0;
        const bridgeBoost = mindAction.balance === "thinking_heavy" ? 0.4 : 0;
        const fit = energyFitScore(estMin, energyLevel);
        const fitsSlot = estMin <= slotInfo.minutes;

        const why = [];
        if (vit.rawState === "cooling" || vit.rawState === "dormant") { why.push(`Momentum is ${vit.rawState}`); }
        if (fitsSlot) { why.push(`Fits your ${slotInfo.minutes}m open slot`); }
        if (goalBoost > 0) { why.push("Linked to an active goal"); }
        if (bridgeBoost > 0) { why.push("Bridges thinking into action"); }

        candidates.push({
            id: `hab:${h.id}`,
            tier: estMin >= 20 ? "deep" : estMin <= 3 ? "micro" : "now",
            domain: "habits",
            actionKind: "log_habit",
            title: h.name,
            estMinutes: estMin,
            fitsWindow: fitsSlot,
            requiresConfirmation: true,
            score: Number((0.45 + coolingBoost + goalBoost + bridgeBoost + fit * 0.6 - (fitsSlot ? 0 : 0.7)).toFixed(3)),
            reason: why.length ? `${why.slice(0, 2).join(" · ")}.` : `Due habit (~${estMin} min).`,
            why: why.slice(0, 3),
        });

        // Dedicated 60s micro-rep option for low-energy/tight windows
        candidates.push({
            id: `micro:${h.id}`,
            tier: "micro",
            domain: "habits",
            actionKind: "log_micro_rep",
            title: `60s version: ${h.name}`,
            estMinutes: 1,
            fitsWindow: true,
            requiresConfirmation: true,
            score: Number((0.4 + coolingBoost * 0.8 + (energyLevel === "low" ? 0.9 : 0.15) + bridgeBoost * 0.5).toFixed(3)),
            reason: energyLevel === "low"
                ? "Tiny 1-minute entry preserves continuity on low energy."
                : `Quick 1-minute fallback${h.tiny ? ` (tiny step: ${h.tiny}${h.unit ? ` ${h.unit}` : ""})` : ""}.`,
            why: [energyLevel === "low" ? "Low-energy friendly" : "Low friction (1 min)", ...(vit.rawState === "cooling" ? ["Stops cooling gently"] : [])],
        });
    }

    // Open Tasks (due/priority weighted)
    for (const t of openTasks) {
        const due = taskDueDate(t);
        const overdue = Boolean(due && dateKey && due < dateKey);
        const dueToday = Boolean(due && dateKey && due === dateKey);
        const estMin = Math.max(5, Math.min(90, Number(t.estMinutes) || 20));
        const prioBoost = t.priority === "high" ? 0.55 : t.priority === "low" ? -0.1 : 0.15;
        const urgBoost = overdue ? 0.95 : dueToday ? 0.65 : 0.1;
        const goalBoost = t.goalId && activeGoalIds.has(t.goalId) ? 0.4 : 0;
        const fit = energyFitScore(estMin, energyLevel);
        const fitsSlot = estMin <= slotInfo.minutes;
        const why = [];
        if (overdue) { why.push("Overdue"); }
        else if (dueToday) { why.push("Due today"); }
        if (t.priority === "high") { why.push("High priority"); }
        if (fitsSlot) { why.push(`Fits ${slotInfo.minutes}m slot`); }
        if (goalBoost > 0) { why.push("Active goal task"); }

        candidates.push({
            id: `task:${t.id}`,
            tier: estMin >= 20 ? "deep" : "now",
            domain: "tasks",
            actionKind: "complete_task",
            title: t.title,
            estMinutes: estMin,
            fitsWindow: fitsSlot,
            requiresConfirmation: true,
            score: Number((0.3 + urgBoost + prioBoost + goalBoost + fit * 0.5 - (fitsSlot ? 0 : 0.8)).toFixed(3)),
            reason: why.length ? `${why.slice(0, 2).join(" · ")}.` : `Open task (~${estMin} min).`,
            why: why.slice(0, 3),
        });
    }

    // Due Memory Palace recalls (keeps Brain <-> Limbs linked!)
    if (dueRecalls.length > 0) {
        const first = dueRecalls[0];
        const estMin = Math.min(15, Math.max(2, dueRecalls.length * 2));
        const actingBoost = mindAction.balance === "acting_heavy" ? 0.55 : 0.15;
        const fitsSlot = estMin <= slotInfo.minutes;
        candidates.push({
            id: `recall:${first.locus.id || first.palaceId}`,
            tier: estMin <= 2 ? "micro" : "now",
            domain: "learning",
            actionKind: "review_note",
            title: `Recall "${first.locus.anchor || "due locus"}" (${dueRecalls.length} due)`,
            estMinutes: estMin,
            fitsWindow: fitsSlot,
            requiresConfirmation: false,
            score: Number((0.45 + actingBoost + energyFitScore(estMin, energyLevel) * 0.45).toFixed(3)),
            reason: mindAction.balance === "acting_heavy"
                ? "Balances execution with active recall (nourishes blossoms)."
                : `${dueRecalls.length} memory pin(s) ready for quick recall.`,
            why: [`${dueRecalls.length} due`, "Feeds garden blossoms"],
        });
    }

    // Active Promises check-in
    if (activePromises.length > 0 && !isWindDown) {
        const p = activePromises[0];
        candidates.push({
            id: `promise:${p.id}`,
            tier: "micro",
            domain: "promises",
            actionKind: "update_promise",
            title: `Check promise: ${p.title || p.text || "Active promise"}`,
            estMinutes: 2,
            fitsWindow: true,
            requiresConfirmation: true,
            score: 1.05,
            reason: "Honoring active promises first keeps commitments clear.",
            why: ["Active promise", "2 min check-in"],
        });
    }

    const byScore = (a, b) => b.score - a.score || a.estMinutes - b.estMinutes;
    const micro = candidates.filter(c => c.tier === "micro").sort(byScore)[0] || null;
    const nowPick = candidates.filter(c => c.tier === "now" && c.fitsWindow).sort(byScore)[0]
        || candidates.filter(c => c.tier === "now").sort(byScore)[0]
        || null;
    const deep = candidates.filter(c => c.tier === "deep" && c.fitsWindow && energyLevel !== "low").sort(byScore)[0] || null;

    const restOption = {
        id: "rest-garden",
        tier: "rest",
        domain: "recovery",
        actionKind: "rest",
        title: "Rest & visit your Living Garden",
        estMinutes: 2,
        fitsWindow: true,
        requiresConfirmation: false,
        score: isWindDown ? 2 : 0.35,
        reason: isWindDown
            ? "Quiet hours, rest day, or recovery signal active — resting protects your roots."
            : "You can always visit the garden without completing a task.",
        why: ["Zero pressure", "Protects roots"],
    };

    const tiers = isWindDown
        ? { rest: restOption, micro: energyLevel === "low" ? micro : null, now: null, deep: null }
        : { micro, now: nowPick, deep, rest: restOption };

    return {
        slot: slotInfo,
        mindAction,
        tiers,
        candidates: candidates.sort(byScore).slice(0, 6),
        isWindDown,
    };
}
