import { state } from "./state.js";
import { runH } from "./stats.js";
import { byName } from "./today-logic.js";
import { bgH, canTime, runLong } from "./timer-logic.js";
import { hm2m, nowMin } from "./time-math.js";
import { selectActiveGoals, selectActivePromises, selectDueRecallLoci, selectOpenTasks, selectOverdueTasks, taskDueDate } from "./selectors.js";

/* home-logic.js: what the Today timer area shows. Decisions only: which card is up, which habits are offered,
   and the times. No HTML here, so the rules can be tested by setting a state. view-home.js draws the result. */

/* The habits that can be timed, most recently timed first, at most six. */
export function recentHabits() {
    const last = h => Object.keys(h.ent || {}).sort().pop() || "";
    return state.habits.filter(canTime).sort((a, c) => last(c).localeCompare(last(a)) || byName(a, c)).slice(0, 6);
}

/* The timer area for now. mode is "running", "break" or "ready". Background choices only apply while a timer or break is on. */
export function homeTimers() {
    const P = state.settings.pomo, run = runH(), bg = bgH(), brk = P.brk, all = state.habits.filter(canTime);
    const mode = run ? "running" : brk ? "break" : "ready";
    const active = mode !== "ready";
    const isRunning = x => run && run.id === x.id;
    return {
        mode,
        pomo: { on: !!P.on, focus: P.focus, short: P.short },
        run: run ? {
            habit: run,
            at: state.settings.run.at,
            focusing: !!(P.on && P.phase === "focus"),
            round: P.n + 1,
            focusUntil: P.at + P.focus * 60000,
            long: runLong(),
        } : null,
        brk: brk ? { habit: state.habits.find(x => x.id === brk.hid), kind: brk.kind, over: !!brk.over, until: brk.until } : null,
        bg: active && bg ? { habit: bg, at: state.settings.bg.at } : null,
        bgChoices: active && !bg ? {
            quick: all.filter(x => x.bg && !isRunning(x)),
            other: all.filter(x => !x.bg && !isRunning(x)),
        } : null,
        active,
        ready: { recent: recentHabits(), all, any: all.length > 0 },
    };
}

/* Compact cross-domain snapshot for the life-centered Home dashboard (TODAY-003). */
export function homeDomainSnapshot(srcState = state, { habitsDone = 0, habitsTotal = 0, today = "" } = {}) {
    const tasks = Array.isArray(srcState?.tasks) ? srcState.tasks.filter(Boolean) : [];
    const openTasks = selectOpenTasks(tasks).length;

    const promises = Array.isArray(srcState?.promises) ? srcState.promises.filter(Boolean) : [];
    const activePromises = selectActivePromises(promises).length;

    const goals = Array.isArray(srcState?.settings?.goals) ? srcState.settings.goals.filter(Boolean) : [];
    const activeGoals = selectActiveGoals(goals).length;

    const learning = Array.isArray(srcState?.knowledgeBank) ? srcState.knowledgeBank.filter(Boolean).length : 0;

    const palaceDue = today ? selectDueRecallLoci(srcState?.memoryPalaces, today).length : 0;
    const reflections = Array.isArray(srcState?.periodReflections) ? srcState.periodReflections.filter(Boolean).length : 0;
    const reviews = Array.isArray(srcState?.reviews) ? srcState.reviews.filter(Boolean) : [];
    const latestReview = reviews.length ? reviews[reviews.length - 1] : null;

    return {
        habits: { done: habitsDone, total: habitsTotal },
        tasks: { open: openTasks, total: tasks.length },
        promises: { active: activePromises, total: promises.length },
        goals: { active: activeGoals, total: goals.length },
        learning: { count: learning },
        palaceDue: { count: palaceDue },
        reflections: { count: reflections },
        latestReview,
    };
}

const TASK_PRIORITY_RANK = { urgent: 0, high: 1, medium: 2, normal: 3, low: 4 };

function pickTopPriorityTask(openTasks = [], today = "") {
    const open = selectOpenTasks(openTasks);
    if (!open.length) { return null; }
    const priorityOf = t => TASK_PRIORITY_RANK[String(t?.priority || "").toLowerCase()] ?? 3;
    const overdue = today ? selectOverdueTasks(open, today) : [];
    if (overdue.length) {
        return overdue.slice().sort((a, b) =>
            taskDueDate(a).localeCompare(taskDueDate(b)) || (priorityOf(a) - priorityOf(b))
        )[0];
    }
    const dueToday = today ? open.filter(t => taskDueDate(t) === today) : [];
    if (dueToday.length) {
        return dueToday.slice().sort((a, b) => priorityOf(a) - priorityOf(b))[0];
    }
    const highPriority = open.filter(t => priorityOf(t) <= 1);
    if (highPriority.length) {
        return highPriority.slice().sort((a, b) => priorityOf(a) - priorityOf(b))[0];
    }
    return null;
}

/**
 * Pure selector returning the single calm next decision for Today's Zone 1 hero.
 * Priority: timer/break → overdue/due/high-priority task → due Memory Palace recall
 * → active promise check-in → scheduled habit → daily reflection/review → done/idle.
 * @param {{ all?: Array<any>, pending?: Array<any>, due?: Array<any> }} [plan]
 * @param {{ openTasks?: Array<any>, dueLoci?: Array<any>, activePromises?: Array<any>, today?: string, activeShock?: string, needsReflection?: boolean, pendingReview?: boolean, latestReview?: any }} [los]
 * @param {{ mode?: string, run?: { habit?: any }, brk?: { kind?: string, over?: boolean } }} [timers]
 */
export function pickNextAction(plan = {}, los = {}, timers = {}) {
    if (timers?.mode === "running" && timers.run?.habit) {
        return {
            kind: "timer-running",
            id: timers.run.habit.id,
            title: timers.run.habit.name,
            subtitle: "Timer running",
            actionLabel: "Open timer",
            habit: timers.run.habit,
        };
    }
    if (timers?.mode === "break") {
        return {
            kind: "break",
            id: "",
            title: timers.brk?.over ? "Break is over" : "Taking a break",
            subtitle: timers.brk?.kind === "long" ? "Long break" : "Short break",
            actionLabel: "End session",
        };
    }
    const today = los?.today || "";
    const topTask = pickTopPriorityTask(los?.openTasks, today);
    if (topTask) {
        const due = taskDueDate(topTask);
        const isOverdue = Boolean(today && due && due < today);
        return {
            kind: "task",
            id: topTask.id || "",
            title: topTask.title || topTask.name || "Open task",
            subtitle: isOverdue ? "Overdue task" : (due === today ? "Due today" : "High priority task"),
            actionLabel: "Done",
            task: topTask,
        };
    }
    const dueLoci = Array.isArray(los?.dueLoci) ? los.dueLoci.filter(Boolean) : [];
    if (dueLoci.length > 0) {
        const first = dueLoci[0];
        return {
            kind: "palace",
            id: first.palaceId || first.locus?.id || "",
            palaceId: first.palaceId || "",
            title: first.locus?.label || first.locus?.title || first.locus?.name || first.palaceName || "Memory recall",
            subtitle: `${dueLoci.length} due recall${dueLoci.length === 1 ? "" : "s"}${first.palaceName ? ` · ${first.palaceName}` : ""}`,
            actionLabel: "Review",
        };
    }
    const activePromises = Array.isArray(los?.activePromises) ? los.activePromises.filter(Boolean) : [];
    if (activePromises.length > 0) {
        const first = activePromises[0];
        return {
            kind: "promise",
            id: first.id || "",
            title: first.title || first.name || "Promise check-in",
            subtitle: "Active promise",
            actionLabel: "Check in",
        };
    }
    const nextHabit = (Array.isArray(plan?.due) && plan.due[0])
        || (Array.isArray(plan?.pending) && plan.pending[0])
        || null;
    if (nextHabit) {
        return {
            kind: "habit",
            id: nextHabit.id,
            title: nextHabit.name,
            subtitle: canTime(nextHabit) ? "Timed habit" : "Ready to log",
            actionLabel: canTime(nextHabit) ? "Start" : (nextHabit.type === "yes" ? "Done" : "Log"),
            habit: nextHabit,
        };
    }
    if (los?.pendingReview || los?.needsReflection) {
        return {
            kind: "reflection",
            id: los?.latestReview?.id || "",
            title: los?.pendingReview ? "Review your recent period" : "Daily reflection",
            subtitle: los?.pendingReview ? "Review ready" : "Take a quiet minute to check in",
            actionLabel: "Reflect",
        };
    }
    const allCount = Array.isArray(plan?.all) ? plan.all.length : 0;
    if (allCount > 0) {
        return {
            kind: "done",
            id: "",
            title: "All done for today",
            subtitle: "Rest well or review your day.",
            actionLabel: "",
        };
    }
    const hasShock = los?.activeShock && los.activeShock !== "none";
    return {
        kind: "idle",
        id: "",
        title: hasShock ? "Keep today light" : "A clear day",
        subtitle: "Nothing scheduled right now.",
        actionLabel: "",
    };
}

function parseClockMinutes(hhmm, fallback) {
    if (typeof hhmm !== "string" || !/^\d{1,2}:\d{2}$/.test(hhmm.trim())) { return fallback; }
    const mins = hm2m(hhmm.trim());
    return Number.isFinite(mins) && mins >= 0 && mins < 1440 ? mins : fallback;
}

function minutesUntil(fromMin, targetMin) {
    return ((targetMin - fromMin) % 1440 + 1440) % 1440;
}

function minutesSince(fromMin, pastMin) {
    return ((fromMin - pastMin) % 1440 + 1440) % 1440;
}

/**
 * Pure priority ranking for Today's home utility bar.
 * Active states always surface first; near bedtime promotes Sleep, morning
 * promotes Mood check-in, and daytime promotes Focus / Pomo.
 *
 * @param {{
 *   nowMinutes?: number,
 *   sleepStart?: string,
 *   sleepEnd?: string,
 *   sleepActive?: boolean,
 *   focusActive?: boolean,
 *   notificationsCount?: number,
 *   pomoOn?: boolean,
 *   timerActive?: boolean,
 *   moodOpen?: boolean,
 *   hasMoodToday?: boolean,
 *   hasActiveShock?: boolean,
 *   voiceSupported?: boolean,
 * }} [ctx]
 * @returns {Array<"mood" | "sleep" | "focus" | "pomo" | "voice" | "explore">}
 */
export function rankHomeUtilities(ctx = {}) {
    const now = Number.isFinite(ctx.nowMinutes) ? ((Math.floor(ctx.nowMinutes) % 1440) + 1440) % 1440 : nowMin();
    const bedMin = parseClockMinutes(ctx.sleepStart, 60); // default 01:00
    const wakeMin = parseClockMinutes(ctx.sleepEnd, 540); // default 09:00
    const toBed = minutesUntil(now, bedMin);
    const pastBed = minutesSince(now, bedMin);
    const sinceWake = minutesSince(now, wakeMin);

    const nearBedtime = toBed <= 120 || pastBed <= 180;
    const preBedtime = toBed <= 240;
    const morningWindow = !nearBedtime && sinceWake <= 240;

    const sleepScore = ctx.sleepActive
        ? 1000
        : nearBedtime
            ? 95
            : preBedtime
                ? 65
                : 25;

    const moodScore = ctx.moodOpen
        ? 950
        : ctx.hasActiveShock
            ? 120
            : !ctx.hasMoodToday
                ? (morningWindow ? 85 : 70)
                : 45;

    const focusScore = ctx.focusActive
        ? 900
        : (Number(ctx.notificationsCount) || 0) > 0
            ? 88
            : nearBedtime || preBedtime
                ? 35
                : 60;

    const pomoScore = (ctx.pomoOn || ctx.timerActive)
        ? 890
        : nearBedtime || preBedtime
            ? 30
            : 55;

    /** @type {Array<{ id: "mood" | "sleep" | "focus" | "pomo" | "voice" | "explore", score: number }>} */
    const entries = [
        { id: "sleep", score: sleepScore },
        { id: "mood", score: moodScore },
        { id: "focus", score: focusScore },
        { id: "pomo", score: pomoScore },
    ];
    if (ctx.voiceSupported) {
        entries.push({ id: "voice", score: 20 });
    }
    entries.push({ id: "explore", score: 10 });

    return entries
        .sort((a, b) => b.score - a.score)
        .map(item => item.id);
}
