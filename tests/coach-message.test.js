import { test } from "node:test";
import assert from "node:assert/strict";
import { ev, reset, H } from "./helpers.js";
import { logMessage } from "#domain/coach.js";
import { state } from "#domain/state.js";

const today = () => ev("TODAY()");
function setup(habits, coach = true) {
    reset({ habits });
    state.settings.profile = coach ? { name: "Sam", tone: "warm", focus: [] } : null;
    state.settings.coachOn = true;
}
const msg = (id, was = false, d = today()) => logMessage(state.habits.find(h => h.id === id), d, was);

test("the first habit done today earns the 'first one' line, and finishing the last one earns the 'all done' line", () => {
    setup([H({ id: "a" }), H({ id: "b" })]);
    state.habits[0].done[today()] = 1;
    assert.match(msg("a"), /first one today, Sam/);
    state.habits[1].done[today()] = 1;
    assert.match(msg("b"), /Everything done, Sam/);
});

test("a small step gets its own line, ahead of the 'first one' line", () => {
    setup([H({ id: "a", type: "num", unit: "minutes", target: 20, tiny: 5 }), H({ id: "b" })]);
    state.habits[0].done[today()] = 5;
    assert.match(msg("a"), /small step/i);
});

test("no line when the habit was already done, is not done, is for another day, the second of three, or the coach is off", () => {
    setup([H({ id: "a" }), H({ id: "b" }), H({ id: "c" })]);
    state.habits[0].done[today()] = 1;
    assert.equal(msg("a", true), "");                       // it was done before this change
    assert.equal(msg("b"), "");                              // not done
    assert.equal(msg("a", false, "2026-11-10"), "");         // not today
    state.habits[1].done[today()] = 1;
    assert.equal(msg("b"), "");                              // two of three: nothing to say
    setup([H({ id: "a" })], false);
    state.habits[0].done[today()] = 1;
    assert.equal(msg("a"), "");                              // no profile means the coach is off
    setup([H({ id: "a" })]);
    state.settings.coachOn = false;
    state.habits[0].done[today()] = 1;
    assert.equal(msg("a"), "");
});
