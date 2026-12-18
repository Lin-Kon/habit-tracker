// Shared setup for the rule tests. Loads the app's rule modules directly (no browser needed).
import "./clock.js";
import * as store from "#domain/state.js";
import * as core from "#domain/core.js";
import * as calendarLogic from "#domain/calendar-logic.js";
import * as coach from "#domain/coach.js";
import * as goalsLogic from "#domain/goals-logic.js";
import * as habits from "#domain/habits.js";
import * as habitsLogic from "#domain/habits-logic.js";
import * as holidays from "#domain/holidays.js";
import * as logLogic from "#domain/log-logic.js";
import * as reportsLogic from "#domain/reports-logic.js";
import * as scheduleRules from "#domain/schedule-rules.js";
import * as stats from "#domain/stats.js";
import * as timeMath from "#domain/time-math.js";
import * as timerLogic from "#domain/timer-logic.js";
import * as todayLogic from "#domain/today-logic.js";

import * as template from "#ui/kit/template.js";

const { state } = store;
const scope = {
    ...store, ...core, ...calendarLogic, ...coach, ...goalsLogic, ...habits, ...habitsLogic, ...holidays, ...logLogic, ...reportsLogic,
    ...scheduleRules, ...stats, ...template, ...timerLogic, ...timeMath, ...todayLogic
};
const names = Object.keys(scope);
const values = Object.values(scope);
const run = new Function(...names, "__code", "return eval(__code)");

/* Evaluate a snippet inside the app's scope. Refer to shared data as state.habits, state.settings and so on. */
export const ev = code => run(...values, code);

/* Put the app in a known state. Pass only what a test needs. */
export function reset(o = {}) {
    state.habits = o.habits || [];
    state.cats = habits.DEFAULT_CATS.map(c => ({ ...c }));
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
