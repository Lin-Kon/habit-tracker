// Shared setup for the rule tests. Loads the app's rule modules directly (no browser needed).
import "./clock.js";
import * as core from "../js/core.js";
import * as holidays from "../js/holidays.js";
import * as coach from "../js/coach.js";
import * as todayLogic from "../js/today-logic.js";
import * as logLogic from "../js/log-logic.js";
import * as reportsLogic from "../js/reports-logic.js";
import * as habitsLogic from "../js/habits-logic.js";
import * as calendarLogic from "../js/calendar-logic.js";
import * as template from "../js/template.js";
import * as goalsLogic from "../js/goals-logic.js";
import * as habitFormLogic from "../js/habit-form-logic.js";
import * as timerLogic from "../js/timer-logic.js";
import * as store from "../js/state.js";

const { state } = store;
const scope = { ...core, ...holidays, ...coach, ...todayLogic, ...logLogic, ...reportsLogic, ...habitsLogic, ...calendarLogic, ...template, ...goalsLogic, ...habitFormLogic, ...timerLogic, ...store };
const names = Object.keys(scope);
const values = Object.values(scope);
const run = new Function(...names, "__code", "return eval(__code)");

/* Evaluate a snippet inside the app's scope. Refer to shared data as state.habits, state.settings and so on. */
export const ev = code => run(...values, code);

/* Put the app in a known state. Pass only what a test needs. */
export function reset(o = {}) {
    state.habits = o.habits || [];
    state.cats = core.DEFAULT_CATS.map(c => ({ ...c }));
    Object.assign(state.settings, {
        weekStart: 1, weekend: [5, 6], rollover: 4, goals: [],
        place: o.place || {}, days: {}, holOff: o.holOff || {}, holOverride: o.holOverride || {},
        grace: { max: o.graceMax === undefined ? 6 : o.graceMax, days: o.grace || {} },
        budgets: o.budgets || {}, dismissed: o.dismissed || {}, prompts: o.prompts,
    });
    ev("fixPeriods(); holReset();");
}

let seq = 0;
export const H = o => ({ id: "t" + (++seq), name: "Habit " + seq, type: "yes", cat: "study", color: "#2f9e6e", created: "2026-11-01", cycles: 1, done: {}, notes: {}, ...o });
export const doneOn = (from, to) => Object.fromEntries(ev(`span(${JSON.stringify(from)},${JSON.stringify(to)})`).map(d => [d, 1]));
