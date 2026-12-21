import { state } from "./state.js";
import { act, hasSlots, isDone, isDue, isWeekly, needOf, skipped, streak, vis, weekDone } from "./habits.js";
import { normName, periodOf } from "./schedule-rules.js";
import { TODAY, hm2m, nowMin } from "./time-math.js";

/* today-logic.js: the rules behind the Today screen. Pure functions, no DOM.
   The clock and the date are parameters, so the rules can be tested at any time of day.
   Output: planToday() returns the habits to show, already filtered and sorted. view-today.js only draws them. */
export const TODAY_SORTS = {
    smart: "Smart",
    deadline: "Deadline",
    streak: "Streak",
    name: "A to Z",
};
export const cmp = (x, y) => (x === y ? 0 : x < y ? -1 : 1);
export const byName = (a, b) => cmp(normName(a.name), normName(b.name));
/* Habits scheduled today: due, done or skipped today, or a days-per-week habit still short of its goal. */
export function todayHabits(t = TODAY()) {
    return act().filter(x => x.type !== "group" && vis(x, t) && (isWeekly(x) ? (isDone(x, t) || weekDone(x, t) < needOf(x, t))
        : (isDue(x, t) || isDone(x, t) || skipped(x, t))));
}

export const isPending = (h, t = TODAY()) => !isDone(h, t) && !skipped(h, t);
/* The time a habit is due today ("HH:MM"), or "" when it has none. A session habit uses its earliest unfinished session. */
export function deadlineOf(h, t = TODAY()) {
    if (h.type === "time")
        {return h.target || "";}
    if (hasSlots(h)) {
        const v = h.done[t] || {};
        const p = h.slots.filter(s => !v[s.id]).map(s => periodOf(s.by)).filter(Boolean).sort((a, c) => hm2m(a.to) - hm2m(c.to))[0];
        return p ? p.to : "";
    }
    const p = h.by && periodOf(h.by);
    return p ? p.to : "";
}
/* Minutes left until the deadline, negative when it has passed, Infinity when there is none. */
export function minutesLeft(h, now = nowMin(), t = TODAY()) {
    const dl = deadlineOf(h, t);
    return dl ? hm2m(dl) - now : Infinity;
}
/* Smart order: overdue first, then due within the hour, then any other deadline, then streaks at risk, then the rest. */
export function smartRank(h, now, t) {
    const left = minutesLeft(h, now, t);
    if (left < 0)
        {return 0;}
    if (left <= 60)
        {return 1;}
    if (left !== Infinity)
        {return 2;}
    return streak(h) >= 2 ? 3 : 4;
}
export function compareBy(sort, now = nowMin(), t = TODAY()) {
    switch (sort) {
        case "deadline": return (a, b) => cmp(minutesLeft(a, now, t), minutesLeft(b, now, t)) || byName(a, b);
        case "streak": return (a, b) => cmp(streak(b), streak(a)) || byName(a, b);
        case "name": return byName;
        default: return (a, b) => cmp(smartRank(a, now, t), smartRank(b, now, t))
            || cmp(minutesLeft(a, now, t), minutesLeft(b, now, t)) || byName(a, b);
    }
}

/* Everything the Today screen shows.
   opts.sort: a key of TODAY_SORTS. opts.cat: a category id, or "" for all categories. */
export function planToday({ sort = "smart", cat = "", now = nowMin(), t = TODAY() } = {}) {
    const all = todayHabits(t);
    const inCat = h => !cat || h.cat === cat;
    const order = compareBy(sort, now, t);
    const scoped = all.filter(inCat);
    const pending = scoped.filter(h => isPending(h, t)).sort(order);
    const finished = scoped.filter(h => !isPending(h, t)).sort(byName);
    const goals = (state.settings.goals || []).filter(g => g.status === "active");
    const liveObjectives = new Set(goals.flatMap(g => g.obj.map(o => o.id)));

    const isDueItem = h => Boolean(deadlineOf(h, t));
    const isStandaloneItem = h => !isDueItem(h) && !(h.obj && liveObjectives.has(h.obj));

    const due = pending.filter(isDueItem);
    const dueTotal = scoped.filter(isDueItem).length;
    const standalone = pending.filter(isStandaloneItem);
    const standaloneTotal = scoped.filter(isStandaloneItem).length;

    return {
        all,
        pending,
        finished,
        due,
        dueTotal,
        goals: goals
        .map(g => {
            const objIds = new Set(g.obj.map(o => o.id));
            const totalCount = scoped.filter(h => h.obj && objIds.has(h.obj)).length;
            const objectives = g.obj
            .map(o => ({ obj: o, habits: pending.filter(h => h.obj === o.id) }))
            .filter(x => x.habits.length);
            return { goal: g, objectives, totalCount };
        })
        .filter(x => x.totalCount > 0),
        standalone,
        standaloneTotal,
    };
}

/* The categories that have habits today, in the order they appear in the app. */
export const todayCategories = all => {
    const ids = new Set(all.map(h => h.cat));
    return state.cats.filter(c => ids.has(c.id));
};

export function pickNextHabit(t = TODAY(), now = nowMin()) {
    const candidates = act().filter(h => h.type !== "group" && vis(h, t) && (isWeekly(h) || isDue(h, t)) && !isDone(h, t) && !skipped(h, t));
    if (!candidates.length) {
        return null;
    }
    const isFarTime = h => h.type === "time" && minutesLeft(h, now, t) > 90;
    const actionable = candidates.filter(h => !isFarTime(h));
    const pool = actionable.length ? actionable : candidates;
    return pool.slice().sort(compareBy("smart", now, t))[0] || null;
}
