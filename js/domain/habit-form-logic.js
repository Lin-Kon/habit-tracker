import { PAL, TODAY, WINDOW, addDays, dayDiff, guessIcon, habitNameTaken, hasSlots, isWeekly, kids, nameMsg } from "./core.js";
import { state } from "./state.js";

/* habit-form-logic.js: which fields a habit's edit panel offers, and why. Decisions only: no HTML here, so the rules
   can be tested by setting a state. view-habits.js draws the panel from the plan. */

/* The fields a habit's edit panel offers. */
export function habitFieldPlan(x) {
    const group = x.type === "group", slots = hasSlots(x), timed = x.type === "time";
    const parentChoices = state.habits.filter(h => h.type === "group" && h.id !== x.id && !h.archived);
    const parent = x.parent && state.habits.find(h => h.id === x.parent);
    return {
        group,
        slots,
        timed,
        numeric: x.type === "num",
        sessions: !group && !timed,                                   // several sessions a day
        timer: !group && !timed && !slots,                            // a timer, not with sessions
        finishBy: !group && !slots && !timed && !isWeekly(x),         // a deadline, not for days-per-week goals
        minutesPerUnit: !group && !timed,
        holidayPause: !group && !!(state.settings.place && state.settings.place.country),
        weeklyPause: !group && isWeekly(x),
        parentChoices,
        parent: parent || null,
        showGroupPicker: !group && !!(parentChoices.length || parent),
        background: !timed && !slots,                                  // a background task: not for timed or sessioned habits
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

/* Turn the form's values into a new habit. Returns { habit }, or { error } when the form cannot be used.
   onName marks the errors that belong under the name field; the others are shown as a notice. */
export function buildNewHabit(v, now = TODAY(), count = state.habits.length) {
    if (!v.name) {return { error: "Enter a name for the habit.", onName: true };}
    const dup = habitNameTaken(v.name);
    if (dup) {return { error: nameMsg(v.name, dup), onName: true };}
    const fields = newHabitFields(v.type);
    let start = now;
    if (fields.startDate && v.start) {
        const w = startWindow(now);
        if (v.start < w.min || v.start > w.max)
            {return { error: "Start date can only be 7 days before or after today. It can’t be changed after the habit is added." };}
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
    if (icon) {habit.icon = icon;}
    if (fields.numeric) {
        habit.unit = v.unit.trim();
        if (v.goal > 0) {habit.target = v.goal;}
    }
    if (fields.timed && v.time) {habit.target = v.time;}
    return { habit };
}
