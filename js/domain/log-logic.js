import { state, ui } from "./state.js";
import { act, isDone, isDue, isWeekly, kids, skipped, vis } from "./habits.js";

/* log-logic.js: what the Log shows for a day. These are decisions, not markup: which habits are scheduled,
   how they group under categories and groups, what counts as done, and what is hidden. No HTML here, so the
   rules can be tested by setting a state. view-day.js draws the result. */

/* A habit or group is scheduled for a day when it is due, already done or skipped that day. Groups are scheduled when any child is. */
export const logScheduled = (x, day) => x.type === "group"
    ? kids(x).some(c => logScheduled(c, day))
    : vis(x, day) && (isWeekly(x) || isDue(x, day) || x.done[day] || skipped(x, day));

/* The plan for one day. showOff (the "show them" switch) lists every habit that exists that day, not only the scheduled ones. */
export function logPlan(day = ui.sel) {
    const active = act();
    const want = x => ui.showOff ? vis(x, day) : logScheduled(x, day);
    const sections = state.cats.map(c => {
        const top = active.filter(x => !x.parent && x.cat === c.id && want(x));
        if (!top.length) {return null;}
        const leaves = top.flatMap(x => x.type === "group" ? kids(x).filter(want) : [x]);
        const items = top.map(x => {
            if (x.type === "group") {
                const all = kids(x).filter(want), shown = state.settings.hideDone ? all.filter(k => !isDone(k, day)) : all;
                return { group: x, all, shown, showGroup: shown.length > 0 || !state.settings.hideDone };
            }
            return { habit: x, shown: !(state.settings.hideDone && isDone(x, day)) };
        });
        return {
            category: c, items,
            collapsed: !!state.settings.collapsed[c.id],
            done: leaves.filter(x => isDone(x, day)).length,
            total: leaves.length,
        };
    }).filter(Boolean);
    const offCount = active.filter(x => x.type !== "group" && vis(x, day) && !logScheduled(x, day)).length;
    return { sections, offCount, anyHabits: active.length > 0 };
}
