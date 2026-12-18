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
