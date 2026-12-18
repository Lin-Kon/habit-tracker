import { test } from "node:test";
import assert from "node:assert/strict";
import { ev, reset, H } from "./helpers.js";
import { state } from "#domain/state.js";
import { onSave } from "#domain/core.js";
import { onCommit } from "#application/commit.js";
import { dismissKey } from "#domain/coach.js";
import * as L from "#application/log-commands.js";

let saves = 0, commits = 0;
onSave(() => saves++);
onCommit(() => commits++);
/* Runs a command and says how many times it saved and how many times it asked the screen to redraw. A commit saves too. */
const tally = fn => { saves = 0; commits = 0; const result = fn(); return { result, saves, commits }; };
const today = () => ev("TODAY()");
const habit = id => state.habits.find(h => h.id === id);
const SLOTS = [{ id: "a", name: "Am" }, { id: "b", name: "Pm" }];

test("checking a habit sets it for the day and checking again clears it; the result says whether it was done before, and the screen redraws once", () => {
    reset({ habits: [H({ id: "a" })] });
    const first = tally(() => L.toggleDone("a", today()));
    assert.deepEqual([first.result.ok, first.result.was, first.result.habit.id, first.commits], [true, false, "a", 1]);
    assert.equal(habit("a").done[today()], 1);
    assert.equal(L.toggleDone("a", today()).was, true);
    assert.equal(today() in habit("a").done, false);
});

test("a habit with sessions is checked one session at a time, and is done when as many sessions as it needs are", () => {
    reset({ habits: [H({ id: "a", slots: SLOTS, need: 2 })] });
    const done = () => ev(`isDone(state.habits[0], TODAY())`);
    assert.equal(L.toggleDone("a", today(), "a").was, false);
    assert.equal(done(), false);
    assert.equal(L.toggleDone("a", today(), "b").was, false);          // it became done on this one
    assert.equal(done(), true);
    assert.equal(L.toggleDone("a", today(), "a").was, true);           // and was done before this one
    assert.deepEqual(habit("a").done[today()], { b: 1 });
    assert.equal(done(), false);
});

test("a typed amount for one value a day is kept when above zero and otherwise removes the value", () => {
    reset({ habits: [H({ id: "n", type: "num", unit: "pages", target: 20 })] });
    for (const [text, kept] of [["12", 12], ["7.5", 7.5], ["0", undefined], ["-3", undefined], ["", undefined], ["abc", undefined], ["25", 25]]) {
        L.setAmount("n", today(), text);
        assert.equal(habit("n").done[today()], kept, JSON.stringify(text));
    }
    L.setAmount("n", today(), "");
    assert.equal(L.setAmount("n", today(), "5").was, false);     // nothing logged before
    assert.equal(L.setAmount("n", today(), "20").was, false);    // 5 is below the goal of 20: not done before
    assert.equal(L.setAmount("n", today(), "1").was, true);      // 20 reached the goal: done before
});

test("a typed amount for a session keeps the number typed, even below zero, and anything that is not a number removes that session", () => {
    reset({ habits: [H({ id: "s", type: "num", unit: "glasses", target: 8, slots: SLOTS })] });
    L.setAmount("s", today(), "3", "a"); assert.deepEqual(habit("s").done[today()], { a: 3 });
    L.setAmount("s", today(), "-2", "b"); assert.deepEqual(habit("s").done[today()], { a: 3, b: -2 });
    L.setAmount("s", today(), "abc", "a"); assert.deepEqual(habit("s").done[today()], { b: -2 });
    L.setAmount("s", today(), "", "b"); assert.equal(today() in habit("s").done, false);
});

test("a time of day is kept as typed and an empty time clears it; being on time is what makes it done", () => {
    reset({ habits: [H({ id: "t", type: "time", target: "06:30" })] });
    assert.equal(L.setTimeOfDay("t", today(), "06:10").was, false);
    assert.equal(habit("t").done[today()], "06:10");
    assert.equal(L.setTimeOfDay("t", today(), "07:30").was, true);     // on time before this change
    assert.equal(habit("t").done[today()], "07:30");
    L.setTimeOfDay("t", today(), ""); assert.equal(today() in habit("t").done, false);
});

test("the small step counts as done; for a habit measured by its timer it adds a timer entry of that many minutes; a habit without one is left alone", () => {
    reset({ habits: [H({ id: "n", type: "num", unit: "pages", target: 20, tiny: 5 }), H({ id: "t", type: "num", unit: "minutes", target: 60, tiny: 10, timer: true }), H({ id: "x", type: "num", target: 20 })] });
    const a = L.takeSmallStep("n", today());
    assert.deepEqual([a.ok, a.was, habit("n").done[today()]], [true, false, 5]);
    assert.equal(ev(`isDone(state.habits[0], TODAY())`), true);
    L.takeSmallStep("t", today());
    assert.deepEqual(habit("t").ent[today()], [{ t: "", d: 600, man: 1 }]);
    assert.equal(habit("t").done[today()], undefined);
    assert.deepEqual(tally(() => L.takeSmallStep("x", today())), { result: { ok: false }, saves: 0, commits: 0 });
});

test("skipping a day removes the value logged for it, and skipping again brings the habit back without the value", () => {
    reset({ habits: [H({ id: "a", done: { [ev("TODAY()")]: 1 } })] });
    L.toggleSkip("a", today());
    assert.deepEqual([habit("a").skip[today()], today() in habit("a").done], [1, false]);
    assert.equal(tally(() => L.toggleSkip("a", today())).commits, 1);
    assert.deepEqual([today() in habit("a").skip, today() in habit("a").done], [false, false]);
});

test("every change to a habit's value saves and redraws the screen once", () => {
    reset({ habits: [H({ id: "a" }), H({ id: "n", type: "num", unit: "pages", target: 20, tiny: 5 }), H({ id: "t", type: "time", target: "06:30" })] });
    for (const run of [() => L.toggleDone("a", today()), () => L.setAmount("n", today(), "9"), () => L.setTimeOfDay("t", today(), "06:00"), () => L.takeSmallStep("n", today()), () => L.toggleSkip("a", today())])
        {assert.deepEqual([tally(run).saves, commits], [1, 1]);}
});

test("the grace-day commands pass the answer on and redraw (the rules themselves are tested with the grace days)", () => {
    reset({ habits: [H({ id: "a" })] });
    state.settings.grace = { max: 1, days: {} };
    const d = ev(`addDays(TODAY(), -1)`), e = ev(`addDays(TODAY(), -2)`);
    assert.deepEqual([tally(() => L.useGraceDay(d, "medical")).result, commits], [{ ok: true, status: "ok" }, 1]);
    assert.equal(state.settings.grace.days[d], "medical");
    assert.equal(L.useGraceDay(d, "work").status, "already");
    assert.equal(L.useGraceDay(e, "work").status, "none");
    assert.equal(tally(() => L.undoGraceDay(d)).commits, 1);
    assert.equal(d in state.settings.grace.days, false);
});

test("the Log's own switches: a category or group folded and shown again, done habits hidden, a prompt dismissed for the day; each redraws once", () => {
    reset({});
    assert.equal(tally(() => L.toggleSectionCollapsed("study")).commits, 1);
    assert.equal(state.settings.collapsed.study, true);
    L.toggleSectionCollapsed("study"); assert.equal(state.settings.collapsed.study, false);
    L.toggleSectionCollapsed("gabc"); assert.equal(state.settings.collapsed.gabc, true);
    state.settings.hideDone = false;
    assert.equal(tally(() => L.toggleHideDone()).commits, 1);
    assert.equal(state.settings.hideDone, true);
    L.toggleHideDone(); assert.equal(state.settings.hideDone, false);
    state.settings.dismissed = undefined;
    assert.equal(tally(() => L.dismissPrompt("budget:study")).commits, 1);
    assert.equal(state.settings.dismissed[dismissKey("budget:study")], 1);
});

test("a habit that does not exist is left alone: nothing changes, nothing is saved, nothing is redrawn", () => {
    reset({ habits: [H({ id: "a" })] });
    const before = JSON.stringify(state.habits);
    for (const run of [() => L.toggleDone("zz", today()), () => L.setAmount("zz", today(), "5"), () => L.setTimeOfDay("zz", today(), "06:00"), () => L.takeSmallStep("zz", today()), () => L.toggleSkip("zz", today())]) {
        const t = tally(run);
        assert.deepEqual([t.result, t.saves, t.commits], [{ ok: false }, 0, 0]);
    }
    assert.equal(JSON.stringify(state.habits), before);
});


test("takeSmallStep accepts a custom step amount and adds to existing non-timed value", () => {
    const d = ev("TODAY()");
    reset({ habits: [H({ id: "n1", type: "num", unit: "pages", target: 30, tiny: 5, done: {} })] });
    assert.equal(L.takeSmallStep("n1", d, 10).ok, true);
    assert.equal(state.habits[0].done[d], 10);
    L.takeSmallStep("n1", d, 10);
    assert.equal(state.habits[0].done[d], 20);
});
