import { state } from "./state.js";
import { offFor } from "./holidays.js";
import { guessPeriod, normName } from "./schedule-rules.js";
import { TODAY, WD, addDays, dayDiff, parse, r2, span, tmin, wdOrder, weekOf, weekStartOf } from "./time-math.js";

export const GOAL = 66, WINDOW = 66;
export const PAL = ["#2f9e6e", "#3b82c4", "#8b5cf6", "#e0568a", "#e8833a", "#b7860b", "#14a3b8", "#7a8a99"];
export const CAT_ICON = { "Study": "📚", "Work": "💼", "Self care": "🧘", "Health": "💪", "Entertainment": "🎬", "Other": "📌" };
export const DEFAULT_CATS = [
    { id: "study", name: "Study", color: "#3b82c4", icon: "📚" },
    { id: "work", name: "Work", color: "#e8833a", icon: "💼" },
    { id: "self", name: "Self care", color: "#8b5cf6", icon: "🧘" },
    { id: "health", name: "Health", color: "#2f9e6e", icon: "💪" },
    { id: "fun", name: "Entertainment", color: "#e0568a", icon: "🎬" },
    { id: "other", name: "Other", color: "#7a8a99", icon: "📌" },
];
export const ICONS = ["📚", "✏️", "🧠", "💻", "💼", "🎯", "📝", "🧘", "🛏️", "⏰", "🍳", "🍽️", "💧", "🏃", "🏋️", "🚴", "🧹", "🎬", "📺", "🎮", "🎧", "📖", "🎨", "🛒", "🙏", "🌿", "💊", "🗓️", "🤝", "📨"];
export const ICON_HINTS = [
    ["english", "🔤"], ["bangla", "📖"], ["math", "➗"], ["science", "🔬"], ["affairs", "🌍"],
    ["question", "❓"], ["revision", "🔁"], ["wake", "⏰"], ["bed", "🛏️"], ["breakfast", "🍳"],
    ["lunch", "🍛"], ["dinner", "🍽️"], ["water", "💧"], ["exercise", "🏃"], ["run", "🏃"],
    ["tv", "📺"], ["movie", "🎬"], ["gaming", "🎮"], ["attend", "🏫"], ["homework", "📝"],
    ["journal", "📝"], ["practice", "✏️"], ["application", "📨"], ["network", "🤝"], ["skill", "🛠️"],
    ["cv", "📄"], ["interview", "🎤"], ["read", "📖"], ["meditat", "🧘"], ["deep work", "💻"], ["study", "📚"],
];

export const guessIcon = n => { n = n.toLowerCase(); const k = ICON_HINTS.find(([w]) => n.includes(w)); return k ? k[1] : ""; };

export const habitNameTaken = (n, exceptId) => state.habits.find(h => h.id !== exceptId && normName(h.name) === normName(n));
export const catNameTaken = (n, exceptId) => state.cats.find(c => c.id !== exceptId && normName(c.name) === normName(n));
export const nameMsg = (n, dup) => "“" + n.trim() + "” is already used by another " + (dup.type === "group" ? "group" : "habit") + (dup.archived ? " (archived)" : "") + ". Habit and group names must be different, otherwise reports and the calendar would be confusing.";

// Allow only hex color literals so imported values cannot inject CSS declarations like url(...).
const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
export const safeColor = (v, fallback = PAL[0]) =>
    typeof v === "string" && HEX_COLOR.test(v.trim()) ? v.trim() : fallback;

export function slotNamesError(names) {
    if (names.length === 1) {
        return "Add at least two session names, or leave the box empty for a habit done once a day.";
    }
    const seen = {};
    for (const n of names) {
        const k = normName(n);
        if (seen[k]) {
            return "Session names must be different: “" + n + "” is used twice.";
        }
        seen[k] = 1;
    }
    return "";
}

export const act = () => state.habits.filter(h => !h.archived);
export const catOf = id => state.cats.find(c => c.id === id) || state.cats[state.cats.length - 1];

/* Each habit gets one of four patterns, from its palette colour, so done states do not rely on colour alone. */
export const patOf = h => Math.max(0, PAL.indexOf(h.color)) % 4;

/* ---- groups, windows (66-day cycles), skips, sessions */
export const kids = g => state.habits.filter(c => c.parent === g.id && !c.archived);
export const winStart = h => h.type === "group" ? (kids(h).map(k => k.created).sort()[0] || h.created) : h.created;
export const cycleEnd = h => h.type === "group" ? (kids(h).map(k => cycleEnd(k)).sort().pop() || addDays(h.created, WINDOW - 1)) : addDays(h.created, WINDOW * (h.cycles || 1) - 1);
export const inWin = (h, d) => d >= winStart(h) && d <= cycleEnd(h);
export const dayNo = (h, d) => dayDiff(h.created, d) + 1;
export const vis = (h, d) => h.type === "group" ? kids(h).some(k => vis(k, d)) : !h.archived && inWin(h, d);
export const daysLeft = h => dayDiff(TODAY(), cycleEnd(h));
export const nearEnd = h => h.type !== "group" && !h.archived && h.created <= TODAY() && daysLeft(h) <= 14;
export const hasSlots = h => (h.type === "yes" || h.type === "num") && Array.isArray(h.slots) && h.slots.length > 1;
export const skipped = (h, d) => !!(h.skip && h.skip[d]);

export const unitMins = h => { const u = (h.unit || "").toLowerCase(); return /^min/.test(u) ? 1 : /^(h$|hr|hour)/.test(u) ? 60 : 0; };
export const entMins = (h, d) => ((h.ent && h.ent[d]) || []).reduce((a, e) => a + e.d, 0) / 60;

// True when a habit stores time entries that back its numeric value (even after timer is disabled).
export const entBacked = h => h.type === "num" && !hasSlots(h) && unitMins(h) > 0;

/* Value for a day: raw value, or for session habits the number of sessions done (yes) or the total (num). */
export function dayVal(h, d) {
    if (entBacked(h) && h.ent && h.ent[d] && h.ent[d].length) {
        return r2(entMins(h, d) / unitMins(h));
    }
    const v = h.done[d];
    if (!hasSlots(h)) { return v; }
    if (!v || typeof v !== "object") { return 0; }
    let t = 0;
    h.slots.forEach(s => {
        const x = v[s.id];
        if (x) { t += h.type === "num" ? x : 1; }
    });
    return t;
}

export function setVal(h, d, slot, v) {
    if (slot) {
        let o = h.done[d];
        if (!o || typeof o !== "object") { o = {}; }
        if (v) { o[slot] = v; }
        else { delete o[slot]; }
        if (Object.keys(o).length) { h.done[d] = o; }
        else { delete h.done[d]; }
    } else {
        if (v) { h.done[d] = v; }
        else { delete h.done[d]; }
    }
    if (v && h.skip) { delete h.skip[d]; }
}

/* Turn a once-a-day habit into a several-times-a-day habit (or back) without losing data. */
export function setSlots(h, names) {
    const old = h.slots || [];
    if (names.length < 2) {
        if (old.length) {
            Object.keys(h.done).forEach(d => {
                const v = h.done[d];
                if (v && typeof v === "object") {
                    const t = h.type === "num" ? Object.values(v).reduce((a, b) => a + b, 0) : (Object.keys(v).length ? 1 : 0);
                    if (t) { h.done[d] = t; }
                    else { delete h.done[d]; }
                }
            });
            delete h.slots;
            delete h.need;
        }
        return;
    }
    const mk = (n, i) => old[i] ? { id: old[i].id, name: n, by: old[i].by } : { id: "s" + i + Date.now().toString(36), name: n, by: guessPeriod(n) };
    const next = names.map(mk);
    if (!old.length) {
        Object.keys(h.done).forEach(d => {
            const v = h.done[d];
            if (v && typeof v !== "object") { h.done[d] = { [next[0].id]: v }; }
        });
    }
    h.slots = next;
    if (h.need > next.length) { h.need = next.length; }
}

/* ---- frequency */
export const freq = h => h.freq || { t: "daily" };
/* Off days in a week for one habit. A weekly goal drops by one for each off day when the habit has "lower goal on off days" on. */
export const offsIn = (h, ws) => h.weekPause ? weekOf(ws).filter(d => offFor(h, d)).length : 0;
export const needOf = (h, ws) => Math.max(0, (freq(h).n || 1) - offsIn(h, ws));
export const isWeekly = h => freq(h).t === "weekly";

export function isDue(h, d) {
    if (h.type === "group") { return kids(h).some(c => !isWeekly(c) && isDue(c, d)); }
    if (!isWeekly(h) && skipped(h, d)) { return false; }
    if (!inWin(h, d)) { return false; }
    if (!isWeekly(h) && offFor(h, d)) { return false; }
    const f = freq(h), w = parse(d).getDay();
    if (f.t === "weekdays") { return !state.settings.weekend.includes(w); }
    if (f.t === "weekends") { return state.settings.weekend.includes(w); }
    if (f.t === "days") { return (f.days || []).includes(w); }
    return true;
}

/* Counts toward a day's totals when scheduled that day (days-per-week habits only when done). Groups never count (their sub-habits do). */
export const dueOn = (h, d) => h.type === "group" ? false : inWin(h, d) && (isWeekly(h) ? isDone(h, d) : isDue(h, d));

export const freqLabel = h => {
    const f = freq(h);
    return f.t === "weekdays" ? "Weekdays"
        : f.t === "weekends" ? "Weekends"
            : f.t === "weekly" ? (f.n || 1) + ((f.n || 1) === 1 ? " day" : " days") + " per week"
                : f.t === "days" ? (wdOrder().filter(w => (f.days || []).includes(w)).map(w => WD[w]).join(", ") || "No days")
                    : "Every day";
};

/* ---- done rules */
export function isDone(h, d) {
    if (h.type === "group") {
        const L = kids(h).filter(c => !isWeekly(c) && isDue(c, d));
        return L.length > 0 && L.every(c => isDone(c, d));
    }
    const v = dayVal(h, d);
    if (h.type === "num") {
        return v > 0 && (!h.target || v >= (h.tiny > 0 && h.tiny < h.target ? h.tiny : h.target));
    }
    if (h.type === "time") {
        if (typeof v !== "string" || !v.includes(":")) { return false; }
        return !h.target || (typeof h.target === "string" && h.target.includes(":") ? tmin(v) <= tmin(h.target) : true);
    }
    return hasSlots(h) ? v >= (h.need || h.slots.length) : !!v;
}

export const logged = (h, d) => h.type === "group" ? isDone(h, d) : h.type === "time" ? !!h.done[d] : dayVal(h, d) > 0;

export function doneKeys(h) {
    if (h.type === "group") {
        const e = cycleEnd(h), t = TODAY();
        return span(winStart(h), e < t ? e : t).filter(d => isDone(h, d));
    }
    return [...new Set(Object.keys(h.done).concat(Object.keys(h.ent || {})))].filter(d => inWin(h, d) && isDone(h, d));
}

export const totalDone = h => doneKeys(h).length;
export const weekDone = (h, d) => weekOf(d).filter(x => isDone(h, x)).length;
export const earliest = h => Object.keys(h.done).concat(Object.keys(h.ent || {})).concat(winStart(h)).sort()[0];

export function nextDue(h, d) {
    for (let i = 1; i <= 7; i++) {
        const x = addDays(d, i);
        if (isDue(h, x)) { return x; }
    }
    return null;
}
/* Streak: consecutive scheduled days done (unscheduled and skipped days are skipped over); for days-per-week habits, consecutive weeks meeting the goal. */
export function streak(h) {
    const t = TODAY(), lim = earliest(h);
    let n = 0;
    if (isWeekly(h)) {
        if (weekDone(h, t) >= needOf(h, t)) { n++; }
        let ws = addDays(weekStartOf(t), -7);
        while (ws >= weekStartOf(lim) && weekDone(h, ws) >= needOf(h, ws)) {
            n++;
            ws = addDays(ws, -7);
        }
        return n;
    }
    let d = t;
    if (isDue(h, t) && !isDone(h, t)) { d = addDays(t, -1); }
    while (d >= lim) {
        if (isDue(h, d)) {
            if (isDone(h, d)) { n++; }
            else { break; }
        }
        d = addDays(d, -1);
    }
    return n;
}
export function longest(h) {
    const keys = doneKeys(h).sort();
    if (!keys.length) { return 0; }
    let best = 0, run = 0, prev = null;
    if (isWeekly(h)) {
        const wk = {};
        keys.forEach(d => { const k = weekStartOf(d); wk[k] = (wk[k] || 0) + 1; });
        let run2 = 0, best2 = 0, prev2 = null;
        Object.keys(wk).filter(k => wk[k] >= needOf(h, k)).sort().forEach(k => {
            run2 = prev2 && addDays(prev2, 7) === k ? run2 + 1 : 1;
            best2 = Math.max(best2, run2);
            prev2 = k;
        });
        return best2;
    }
    keys.forEach(d => {
        run = prev && nextDue(h, prev) === d ? run + 1 : 1;
        best = Math.max(best, run);
        prev = d;
    });
    return best;
}
/* Put a subset of habits (by id) in a new relative order, leaving all other habits where they are. */
export function reorderSubset(ids) {
    const pos = [];
    state.habits.forEach((h, i) => { if (ids.includes(h.id)) { pos.push(i); } });
    const ord = ids.map(id => state.habits.find(h => h.id === id)).filter(Boolean);
    pos.forEach((p, k) => { state.habits[p] = ord[k]; });
}
/* ---- small steps: a number habit can have a small step (h.tiny). Reaching it counts as done and keeps the streak; reaching the full goal is tracked separately. */
export function isFull(h, d) {
    if (h.type !== "num" || !(h.tiny > 0)) { return isDone(h, d); }
    const v = dayVal(h, d);
    return v > 0 && (!h.target || v >= h.target);
}
export function isSmall(h, d) {
    return h.type === "num" && h.tiny > 0 && isDone(h, d) && !isFull(h, d);
}
/* ---- rest day: leave every scheduled habit out of today's totals (streaks are protected) */
export function restDay() {
    const t = TODAY(), ids = [];
    act().forEach(h => {
        if (h.type === "group" || isWeekly(h) || !vis(h, t) || !isDue(h, t) || isDone(h, t)) { return; }
        h.skip = h.skip || {};
        h.skip[t] = 1;
        ids.push(h.id);
    });
    state.rest[t] = ids;
    return ids.length;
}
export function undoRest() {
    const t = TODAY();
    (state.rest[t] || []).forEach(id => {
        const h = state.habits.find(x => x.id === id);
        if (h && h.skip) { delete h.skip[t]; }
    });
    delete state.rest[t];
}
/* ---- grace days: settings.grace.max per 66 days, for medical, personal or work reasons. A grace day skips every daily-type habit due that day, so streaks are kept. Weekly habits are not changed. Stored on this device only. */
export const GRACE_REASONS = [["medical", "Medical"], ["personal", "Personal"], ["work", "Work"]];
export const graceFrom = () => addDays(TODAY(), -(WINDOW - 1));
export const graceUsed = () => Object.keys(state.settings.grace.days).filter(d => d >= graceFrom()).length;
export const graceLeft = () => Math.max(0, state.settings.grace.max - graceUsed());
/**
• Apply a grace day to d, skipping currently due non-weekly habits and
• recording only those habit IDs so undo never removes prior manual skips.
• @param {string} d Log date in YYYY-MM-DD format.
• @param {string} reason Grace reason key ("medical", "personal", or "work").
• @returns {"ok" | "already" | "none"}
*/
export function useGrace(d, reason) {
    const g = state.settings.grace;
    if (g.days[d]) { return "already"; }
    if (graceLeft() <= 0) { return "none"; }
    const ids = [];
    act().forEach(h => {
        if (h.type !== "group" && !isWeekly(h) && isDue(h, d) && !isDone(h, d)) {
            h.skip = h.skip || {};
            h.skip[d] = 1;
            ids.push(h.id);
        }
    });
    g.days[d] = reason;
    g.skipped = g.skipped || {};
    g.skipped[d] = ids;
    return "ok";
}
/**
• Revert a grace day on d, removing only skips added by useGrace while
• preserving pre-existing manual skips.
• @param {string} d Log date in YYYY-MM-DD format.
*/
export function undoGrace(d) {
    const g = state.settings.grace;
    if (!g.days[d]) { return; }
    delete g.days[d];
    const ids = g.skipped && g.skipped[d];
    if (g.skipped) { delete g.skipped[d]; }
    if (Array.isArray(ids)) {
        ids.forEach(id => {
            const h = state.habits.find(x => x.id === id);
            if (h && h.skip && h.skip[d] && !isDone(h, d)) { delete h.skip[d]; }
        });
        return;
    }
    act().forEach(h => {
        if (h.skip && h.skip[d] && !isDone(h, d)) { delete h.skip[d]; }
    });
}
/* ---- habit creation & edit-panel field rules (merged from habit-form-logic.js) */
export function habitFieldPlan(x) {
    const group = x.type === "group", slots = hasSlots(x), timed = x.type === "time";
    const parentChoices = state.habits.filter(h => h.type === "group" && h.id !== x.id && !h.archived);
    const parent = x.parent && state.habits.find(h => h.id === x.parent);
    return {
        group,
        slots,
        timed,
        numeric: x.type === "num",
        sessions: !group && !timed,
        timer: !group && !timed && !slots,
        finishBy: !group && !slots && !timed && !isWeekly(x),
        minutesPerUnit: !group && !timed,
        holidayPause: !group && !!(state.settings.place && state.settings.place.country),
        weeklyPause: !group && isWeekly(x),
        parentChoices,
        parent: parent || null,
        showGroupPicker: !group && !!(parentChoices.length || parent),
        background: !timed && !slots,
        subHabitCount: group ? kids(x).length : 0,
    };
}
/* The start date a new habit may take: up to a week either side of the given day. */
export function startWindow(now = TODAY()) {
    return { min: addDays(now, -7), max: addDays(now, 7) };
}
/* Which fields the new-habit form shows for a type. */
export function newHabitFields(type) {
    return { numeric: type === "num", timed: type === "time", startDate: type !== "group" };
}
/* Turn the form's values into a new habit. Returns { habit }, or { error } when the form cannot be used. */
export function buildNewHabit(v, now = TODAY(), count = state.habits.length) {
    if (!v.name) { return { error: "Enter a name for the habit.", onName: true }; }
    const dup = habitNameTaken(v.name);
    if (dup) { return { error: nameMsg(v.name, dup), onName: true }; }
    const fields = newHabitFields(v.type);
    let start = now;
    if (fields.startDate && v.start) {
        const w = startWindow(now);
        if (v.start < w.min || v.start > w.max) {
            return { error: "Start date can only be 7 days before or after today. It can’t be changed after the habit is added." };
        }
        start = v.start;
    }
    const habit = {
        id: Date.now().toString(36), name: v.name, type: v.type, cat: v.cat,
        color: PAL[count % PAL.length],
        created: start,
        cycles: Math.max(1, start <= now ? Math.ceil((dayDiff(start, now) + 1) / WINDOW) : 1),
        done: {}, notes: {}, freq: { t: "daily" },
    };
    const icon = v.type === "group" ? "📁" : guessIcon(v.name);
    if (icon) { habit.icon = icon; }
    if (fields.numeric) {
        habit.unit = v.unit.trim();
        if (v.goal > 0) { habit.target = v.goal; }
    }
    if (fields.timed && v.time) { habit.target = v.time; }
    return { habit };
}
