import { state } from "./state.js";
import { runH } from "./stats.js";
import { byName } from "./today-logic.js";
import { bgH, canTime, runLong } from "./timer-logic.js";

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
export function homeDomainSnapshot(srcState = state, { habitsDone = 0, habitsTotal = 0 } = {}) {
    const tasks = Array.isArray(srcState?.tasks) ? srcState.tasks.filter(Boolean) : [];
    const openTasks = tasks.filter(t => !t.done && t.status !== "done").length;

    const promises = Array.isArray(srcState?.promises) ? srcState.promises.filter(Boolean) : [];
    const activePromises = promises.filter(p => p.status !== "kept" && p.status !== "broken" && p.status !== "archived").length;

    const goals = Array.isArray(srcState?.settings?.goals) ? srcState.settings.goals.filter(Boolean) : [];
    const activeGoals = goals.filter(g => g.status !== "done" && g.status !== "paused").length;

    const learning = Array.isArray(srcState?.knowledgeBank) ? srcState.knowledgeBank.filter(Boolean).length : 0;

    return {
        habits: { done: habitsDone, total: habitsTotal },
        tasks: { open: openTasks, total: tasks.length },
        promises: { active: activePromises, total: promises.length },
        goals: { active: activeGoals, total: goals.length },
        learning: { count: learning },
    };
}

/**
 * Pure selector returning the single calm next decision for Today's Zone 1 hero.
 * @param {{ all?: Array<any>, pending?: Array<any>, due?: Array<any> }} [plan]
 * @param {{ openTasks?: Array<any>, activeShock?: string }} [los]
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
