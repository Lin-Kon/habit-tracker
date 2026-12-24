import { state } from "./state.js";
import { PAL, doneKeys } from "./habits.js";
import { minsOf } from "./stats.js";
import { TODAY, dayDiff, pct, r1, span } from "./time-math.js";

/* goals-logic.js: how goals and their objectives are measured, and the order they show in. Decisions only: no HTML.
   view-goals.js draws the goals. */

export const gl = () => state.settings.goals || (state.settings.goals = []);
export const gid = () => Date.now().toString(36) + Math.floor(Math.random() * 999);
export const objLinked = o => state.habits.filter(h => h.obj === o.id);
export const findObj = id => { for (const g of gl()) {
    const o = g.obj.find(x => x.id === id);
    if (o)
        {return { g, o };}
} return null; };
export const dueText = d => { if (!d)
    {return "";} const n = dayDiff(TODAY(), d); return n < 0 ? "overdue by " + (-n) + (n === -1 ? " day" : " days") : n === 0 ? "due today" : "due in " + n + (n === 1 ? " day" : " days"); };
export function objProg(o) {
    const L = objLinked(o), t0 = o.created || TODAY(), today = TODAY();
    let v = 0;
    if (o.mode === "time") {
        if (t0 <= today)
            {L.forEach(h => span(t0, today).forEach(d => { v += minsOf(h, d); }));}
        const u = (o.unit || "").trim().toLowerCase();
        if (u === "min" || u === "mins" || u === "minute" || u === "minutes" || u === "m")
            {v = r1(v);}
        else if (u === "day" || u === "days" || u === "d")
            {v = r1(v / 1440);}
        else
            {v = r1(v / 60);}
    }
    else if (o.mode === "days")
        {L.forEach(h => { v += doneKeys(h).filter(d => d >= t0).length; });}
    else if (o.mode === "num")
        {v = o.cur || 0;}
    else
        {v = o.done ? 1 : 0;}
    const t = o.mode === "check" ? 1 : (o.target || 0);
    return { v, t, p: t ? Math.min(100, pct(v, t)) : 0 };
}
export const goalProg = g => g.status === "done" ? 100 : g.obj.length ? Math.round(g.obj.reduce((a, o) => a + objProg(o).p, 0) / g.obj.length) : 0;
/* The goals in the order they show: active first, then paused, then done. Each keeps its saved position. */
export function goalsOrder() {
    const rank = { active: 0, paused: 1, done: 2 };
    return gl().map((g, i) => ({ g, i })).sort((a, c) => rank[a.g.status] - rank[c.g.status]);
}
export const goalColor = i => PAL[i % PAL.length];

/* ---- goal change continuity (CONT-002) */
/* Capture prior goal and progress context before a goal changes so users can see
   what carried forward (objectives and prior progress) and what was replaced. */
export function snapshotGoalChange(goal, next = {}, today = TODAY()) {
    if (!goal || typeof goal !== "object") { return null; }
    const fields = ["name", "desc", "due", "status"];
    const replaced = fields.filter(f => Object.hasOwn(next, f) && String(next[f] ?? "") !== String(goal[f] ?? ""));
    if (!replaced.length) { return null; }
    const objectives = Array.isArray(goal.obj) ? goal.obj : [];
    const progress = goalProg(goal);
    return {
        at: today,
        previous: {
            name: goal.name || "",
            desc: goal.desc || "",
            due: goal.due || "",
            status: goal.status || "active",
            progress,
            objectiveCount: objectives.length,
        },
        replaced,
        carriesForward: {
            objectiveIds: objectives.map(o => o.id),
            progress,
        },
    };
}

export function goalHistorySummary(goal) {
    const history = Array.isArray(goal?.history) ? goal.history : [];
    if (!history.length) {
        return { count: 0, latest: null, carriesForwardCount: 0, replacedFields: [] };
    }
    const latest = history[history.length - 1];
    return {
        count: history.length,
        latest,
        carriesForwardCount: Array.isArray(latest?.carriesForward?.objectiveIds) ? latest.carriesForward.objectiveIds.length : 0,
        replacedFields: Array.isArray(latest?.replaced) ? [...latest.replaced] : [],
    };
}
