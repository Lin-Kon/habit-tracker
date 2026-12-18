import { state } from "./state.js";
import { act, streak } from "./habits.js";
import { periodOf } from "./schedule-rules.js";
import { minsOf } from "./stats.js";
import { TODAY, addDays, hm2m, span, tmin } from "./time-math.js";
import { byName } from "./today-logic.js";

/* habits-logic.js: how the Habits list is organised. Decisions only: which habits are active or archived, which
   belong under each category, which children sit under a group, and the order shown. No HTML here, so the rules
   can be tested by setting a state. view-habits.js draws the list. */

/* The comparison for each sort: A to Z, time of day, most time in the last 30 days, best streak, or newest first. */
export function hvCmp(k) {
    const t = TODAY(), days = span(addDays(t, -29), t), by = byName;
    const tod = h => h.type === "time" && h.target ? tmin(h.target) : (periodOf(h.by) ? hm2m(periodOf(h.by).from) : 99999);
    return k === "az" ? by : k === "time" ? (a, c) => tod(a) - tod(c) || by(a, c) : k === "spent" ? (a, c) => days.reduce((s, d) => s + minsOf(c, d), 0) - days.reduce((s, d) => s + minsOf(a, d), 0) || by(a, c) : k === "streak" ? (a, c) => streak(c) - streak(a) || by(a, c) : (a, c) => (c.created || "").localeCompare(a.created || "") || by(a, c);
}

/* The order the list shows. Manual order is the saved order; any other sort changes only what is shown. */
export const habitsOrder = (all, hv) => hv.sort === "manual" ? all : all.slice().sort(hvCmp(hv.sort));

/* A habit row, with the children it carries when it is a group. Children follow their parent's archived state. */
export function habitBranch(x, pool) {
    return {
        habit: x,
        kids: x.type === "group" ? pool.filter(k => k.parent === x.id && !!k.archived === !!x.archived) : [],
    };
}

/* The sections of the list, in category order, then the archived section. Categories with no active habit are left out. */
export function habitsGroups(all) {
    const active = all.filter(h => !h.archived);
    const archived = all.filter(x => x.archived && !x.parent);
    const sections = state.cats.map(c => {
        const items = active.filter(x => !x.parent && x.cat === c.id);
        return items.length ? { key: c.id, category: c, items: items.map(x => habitBranch(x, all)) } : null;
    }).filter(Boolean);
    if (archived.length) {sections.push({ key: "_arch", category: null, items: archived.map(x => habitBranch(x, all)) });}
    return sections;
}
export const planSummary = () => ({ habitCount: act().filter(h => h.type !== "group").length });
