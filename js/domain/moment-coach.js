/* moment-coach.js: Moment-aware Coach guidance across Life OS domains (COACH-002).
   Combines current time of day, quiet hours, mood/energy, user-stated situation, life phase,
   active habits, open tasks, goals, promises, and Knowledge Bank items. Filters out stale or
   infeasible suggestions, surfaces clarifying questions when uncertainty matters, and flags
   every domain-write suggestion as requiring explicit user confirmation. Pure domain module. */

import { buildMindActionOverview } from "./mind-action-alignment.js";

export function classifyTimeBucket(hour = 12) {
    const h = Math.max(0, Math.min(23, Math.floor(Number(hour) || 0)));
    if (h >= 5 && h < 11) { return "morning"; }
    if (h >= 11 && h < 14) { return "midday"; }
    if (h >= 14 && h < 18) { return "afternoon"; }
    if (h >= 18 && h < 22) { return "evening"; }
    return "late_night";
}

function parseMinutes(hhmm) {
    const m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})$/);
    if (!m) { return null; }
    return (Number(m[1]) * 60) + Number(m[2]);
}

export function isInQuietHours(hour, minute = 0, quietHours = null) {
    if (!quietHours || !quietHours.enabled) { return false; }
    const start = parseMinutes(quietHours.start);
    const end = parseMinutes(quietHours.end);
    if (start == null || end == null) { return false; }
    const now = (Math.max(0, Math.min(23, Number(hour) || 0)) * 60) + Math.max(0, Math.min(59, Number(minute) || 0));
    if (start === end) { return false; }
    return start < end ? (now >= start && now < end) : (now >= start || now < end);
}

function extractLatestMood(moods) {
    if (!moods || typeof moods !== "object") { return null; }
    const keys = Object.keys(moods).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort();
    if (!keys.length) { return null; }
    const latestKey = keys[keys.length - 1];
    const raw = moods[latestKey];
    const score = typeof raw === "object" && raw !== null ? Number(raw.mood ?? raw.score ?? raw.v) : Number(raw);
    if (!Number.isFinite(score) || score <= 0) { return null; }
    return { date: latestKey, score };
}

function detectPromptEnergy(prompt) {
    const q = String(prompt || "").toLowerCase();
    if (/(tired|exhaust|burnout|low energy|rough|drain|overwhelm|sleepy|stressed|anxious)/.test(q)) {
        return "low";
    }
    if (/(energized|pumped|fresh|focused|ready|great energy|sharp)/.test(q)) {
        return "high";
    }
    return null;
}

function isHabitDoneOn(habit, dateKey) {
    if (!habit || !habit.log || !dateKey) { return false; }
    const v = habit.log[dateKey];
    if (v === false || v === "miss" || v === "missed" || v === "skip" || v === "skipped") { return false; }
    if (v && typeof v === "object" && v.skipped) { return false; }
    return Boolean(v);
}

/** @param {any} [opts] */
export function buildMomentGuidance({
    prompt = "",
    now = new Date(),
    dateKey = "",
    habits = [],
    tasks = [],
    goals = [],
    promises = [],
    moods = {},
    knowledgeBank = [],
    memoryPalaces = [],
    settings = {},
} = {}) {
    const d = now instanceof Date ? now : new Date(now);
    const hour = Number.isFinite(d.getHours()) ? d.getHours() : 12;
    const minute = Number.isFinite(d.getMinutes()) ? d.getMinutes() : 0;
    const timeBucket = classifyTimeBucket(hour);
    const inQuietHours = isInQuietHours(hour, minute, settings?.quietHours);

    const latestMood = extractLatestMood(moods);
    const promptEnergy = detectPromptEnergy(prompt);
    const energyLevel = promptEnergy
        || (latestMood ? (latestMood.score <= 2 ? "low" : latestMood.score >= 4 ? "high" : "steady") : "unknown");

    const activeHabits = (Array.isArray(habits) ? habits : []).filter(h => h && h.type !== "group" && !h.archived && !h.arch);
    const pendingHabits = dateKey ? activeHabits.filter(h => !isHabitDoneOn(h, dateKey)) : activeHabits;
    const openTasks = (Array.isArray(tasks) ? tasks : []).filter(t => t && t.status === "open");
    const activeGoals = (Array.isArray(goals) ? goals : []).filter(g => g && g.status !== "archived" && g.status !== "done");
    const activePromises = (Array.isArray(promises) ? promises : []).filter(p => p && p.status === "active");
    const knowledge = Array.isArray(knowledgeBank) ? knowledgeBank : [];
    const lifePhase = String(settings?.lifePhase || "").trim();

    const signalsUsed = [`time:${timeBucket.replace("_", " ")}`];
    if (inQuietHours) { signalsUsed.push("quiet hours active"); }
    if (latestMood) { signalsUsed.push(`mood:${latestMood.score}/5`); }
    if (energyLevel !== "unknown") { signalsUsed.push(`energy:${energyLevel}`); }
    if (lifePhase) { signalsUsed.push(`phase:${lifePhase}`); }
    if (pendingHabits.length) { signalsUsed.push(`habits:${pendingHabits.length} pending`); }
    if (openTasks.length) { signalsUsed.push(`tasks:${openTasks.length} open`); }
    if (activeGoals.length) { signalsUsed.push(`goals:${activeGoals.length} active`); }
    if (activePromises.length) { signalsUsed.push(`promises:${activePromises.length} active`); }
    if (knowledge.length) { signalsUsed.push(`notes:${knowledge.length}`); }

    const suggestions = [];
    const isWindDown = inQuietHours || timeBucket === "late_night";

    if (isWindDown) {
        suggestions.push({
            id: "moment-wind-down",
            domain: "schedule",
            title: "Protect your wind-down hours",
            reason: inQuietHours
                ? "Quiet hours are active, so heavy tasks and new commitments are held back."
                : "It is late night — deferring high-effort work avoids stale, infeasible pushes.",
            requiresConfirmation: false,
            actionKind: "rest",
        });
    } else if (energyLevel === "low") {
        if (pendingHabits.length) {
            suggestions.push({
                id: "moment-micro-rep",
                domain: "habits",
                title: `Try a 60-second version of "${pendingHabits[0].name}"`,
                reason: "Energy looks low right now, so a tiny entry step keeps continuity without strain.",
                requiresConfirmation: true,
                actionKind: "log_micro_rep",
            });
        }
        suggestions.push({
            id: "moment-rest-permission",
            domain: "recovery",
            title: "Take a deliberate rest block",
            reason: "Rest counts as maintenance when mood or energy dips.",
            requiresConfirmation: false,
            actionKind: "rest",
        });
    } else {
        if (activePromises.length) {
            const p = activePromises[0];
            suggestions.push({
                id: "moment-promise",
                domain: "promises",
                title: `Check in on promise: "${p.title || p.text || "Active promise"}"`,
                reason: "Honoring an active promise keeps momentum clear before taking on extras.",
                requiresConfirmation: true,
                actionKind: "update_promise",
            });
        }
        if (pendingHabits.length) {
            const h = pendingHabits[0];
            suggestions.push({
                id: "moment-next-habit",
                domain: "habits",
                title: `Next habit: "${h.name}"`,
                reason: `Matches your ${timeBucket.replace("_", " ")} period with ${pendingHabits.length} habit(s) still open.`,
                requiresConfirmation: true,
                actionKind: "log_habit",
            });
        }
        if (openTasks.length) {
            suggestions.push({
                id: "moment-next-task",
                domain: "tasks",
                title: `Focus on task: "${openTasks[0].title}"`,
                reason: `Top open task out of ${openTasks.length} currently queued.`,
                requiresConfirmation: true,
                actionKind: "complete_task",
            });
        }
    }

    if (activeGoals.length && !isWindDown && energyLevel !== "low") {
        suggestions.push({
            id: "moment-goal-link",
            domain: "goals",
            title: `Tie today's step to "${activeGoals[0].title || activeGoals[0].name || "Active goal"}"`,
            reason: "Keeping one action connected to an active goal avoids scattered busywork.",
            requiresConfirmation: false,
            actionKind: "reflect",
        });
    }

    if (!suggestions.length && knowledge.length) {
        suggestions.push({
            id: "moment-knowledge",
            domain: "learning",
            title: `Revisit saved idea: "${knowledge[0].title}"`,
            reason: "Everything urgent is clear — light review fits well right now.",
            requiresConfirmation: false,
            actionKind: "review_note",
        });
    }

    const uncertainties = [];
    if (energyLevel === "unknown") {
        uncertainties.push("How is your energy right now — low, steady, or high?");
    }
    if (!String(prompt || "").trim() && pendingHabits.length >= 3 && !isWindDown) {
        uncertainties.push("Do you have time for a full session or just a 2-minute step?");
    }
    if (!activeGoals.length && !activePromises.length && !activeHabits.length) {
        uncertainties.push("What feels most worth focusing on today?");
    }

    const confirmationRequired = suggestions.some(s => s.requiresConfirmation);
    const summaryLine = isWindDown
        ? `Quiet ${timeBucket.replace("_", " ")} hours — holding back heavy suggestions.`
        : energyLevel === "low"
            ? "Low-energy moment detected — favoring tiny steps or deliberate rest."
            : suggestions.length
                ? `Grounded in ${signalsUsed.slice(0, 3).join(", ")}.`
                : "Clear moment — no urgent actions detected.";

    const mindAction = buildMindActionOverview({
        knowledgeBank,
        memoryPalaces,
        goals,
        habits,
        tasks,
        promises,
        dateKey,
    });
    signalsUsed.push(`balance:${mindAction.balance}`);

    const promptHint = [
        `Moment context (${signalsUsed.join(", ")}).`,
        `Brain vs Limbs: ${mindAction.summary}`,
        isWindDown ? "Avoid pushing strenuous tasks during quiet hours or late night." : "",
        uncertainties.length ? `Ask briefly if helpful: ${uncertainties[0]}` : "",
        "Always ask for explicit user confirmation before making or changing habits, tasks, goals, or promises.",
    ].filter(Boolean).join(" ");

    return {
        timeBucket,
        hour,
        inQuietHours,
        moodScore: latestMood?.score ?? null,
        energyLevel,
        lifePhase,
        signalsUsed,
        mindAction,
        suggestions: suggestions.slice(0, 4),
        uncertainties,
        confirmationRequired,
        summaryLine,
        promptHint,
    };
}
