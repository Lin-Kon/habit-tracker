import { test } from "node:test";
import assert from "node:assert/strict";
import { ev, reset, H } from "./helpers.js";
import { state } from "#domain/state.js";
import { onSave } from "#domain/core.js";
import { addEntry, minsOf } from "#domain/stats.js";
import { dayVal, isDone } from "#domain/habits.js";
import { TODAY } from "#domain/time-math.js";
import { onCommit } from "#application/commit.js";
import * as T from "#application/timer-commands.js";
import { setHabitField, setHabitFlag } from "#application/habit-commands.js";

let saves = 0, commits = 0;
onSave(() => saves++);
onCommit(() => commits++);
const tally = fn => { saves = 0; commits = 0; const result = fn(); return { result, saves, commits }; };

test("startMain, switch main, and stopMain", () => {
    const a = H({ id: "a", name: "Read", type: "num", unit: "minutes", timer: true });
    const b = H({ id: "b", name: "Code", type: "num", unit: "minutes", timer: true });
    reset({ habits: [a, b] });

    const r1 = tally(() => T.startMain("a"));
    assert.equal(r1.commits, 1);
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.action, "started");
    assert.equal(r1.result.habit.id, "a");
    assert.equal(state.settings.run.id, "a");

    // Advance 2 minutes by backdating startedAt
    state.settings.run.at -= 120000;
    const r2 = tally(() => T.startMain("b"));
    assert.equal(r2.commits, 1);
    assert.equal(r2.result.ok, true);
    assert.equal(r2.result.action, "switched");
    assert.equal(r2.result.stopped.h.id, "a");
    assert.equal(r2.result.habit.id, "b");
    assert.equal(state.settings.run.id, "b");

    // Toggling the same habit stops it
    state.settings.run.at -= 60000;
    const r3 = tally(() => T.startMain("b"));
    assert.equal(r3.commits, 1);
    assert.equal(r3.result.ok, true);
    assert.equal(r3.result.action, "stopped");
    assert.equal(r3.result.stopped.h.id, "b");
    assert.equal(state.settings.run, null);

    // stopMain when already stopped
    const r4 = tally(() => T.stopMain());
    assert.equal(r4.result.ok, false);

    // startMain then stopMain
    T.startMain("a");
    state.settings.run.at -= 60000;
    const r5 = tally(() => T.stopMain());
    assert.equal(r5.commits, 1);
    assert.equal(r5.result.ok, true);
    assert.equal(r5.result.stopped.h.id, "a");
    assert.equal(state.settings.run, null);
});

test("background start, stop, and swap to main", () => {
    const a = H({ id: "a", name: "Read", type: "num", unit: "minutes", timer: true });
    const b = H({ id: "b", name: "Walk", type: "num", unit: "minutes", timer: true });
    reset({ habits: [a, b] });

    // Cannot start background without a main timer
    const noMain = tally(() => T.startBackground("b"));
    assert.equal(noMain.result.ok, false);
    assert.equal(state.settings.bg, undefined);

    T.startMain("a");
    const bgStart = tally(() => T.startBackground("b"));
    assert.equal(bgStart.commits, 1);
    assert.equal(bgStart.result.ok, true);
    assert.equal(state.settings.bg.id, "b");

    state.settings.bg.at -= 120000;
    const bgStop = tally(() => T.stopBackground());
    assert.equal(bgStop.commits, 1);
    assert.equal(bgStop.result.ok, true);
    assert.equal(bgStop.result.stopped.h.id, "b");
    assert.equal(state.settings.bg, null);

    // Start bg again and swap to main
    T.startBackground("b");
    state.settings.run.at -= 60000;
    const swapped = tally(() => T.swapBackground());
    assert.equal(swapped.commits, 1);
    assert.equal(swapped.result.ok, true);
    assert.equal(swapped.result.promoted.id, "b");
    assert.equal(swapped.result.stopped.h.id, "a");
    assert.equal(state.settings.run.id, "b");
    assert.equal(state.settings.bg, null);
});

test("keepTiming acknowledges still-timing prompt", () => {
    const a = H({ id: "a", name: "Read", type: "num", unit: "minutes", timer: true });
    reset({ habits: [a] });
    state.settings.run = null;
    state.settings.adjLog = [];
    T.startMain("a");
    state.settings.run.at -= 4 * 60 * 60 * 1000;
    const res = tally(() => T.keepTiming());
    assert.equal(res.commits, 1);
    assert.equal(res.result.ok, true);
});

test("adjust: add, subtract, over 30-minute budget, and undo", () => {
    const a = H({ id: "a", name: "Read", type: "num", unit: "minutes", timer: true });
    reset({ habits: [a] });
    state.settings.run = null;
    state.settings.adjLog = [];
    T.startMain("a");

    // Add 15m
    const add15 = tally(() => T.adjust("run", 15));
    assert.equal(add15.commits, 1);
    assert.equal(add15.result.ok, true);
    assert.equal(add15.result.delta, 15);
    assert.ok(add15.result.entryId);

    // Subtract 5m
    const sub5 = tally(() => T.adjust("run", -5));
    assert.equal(sub5.commits, 1);
    assert.equal(sub5.result.ok, true);
    assert.equal(sub5.result.delta, -5);

    // Remaining budget is 10m (15 + 5 = 20 used); adding 15m exceeds 30m budget
    const over = tally(() => T.adjust("run", 15));
    assert.equal(over.commits, 0);
    assert.equal(over.result.ok, false);

    // Undo the -5m adjustment
    const undone = tally(() => T.undoAdjust("run", sub5.result.entryId, -5));
    assert.equal(undone.commits, 1);
    assert.equal(undone.result.ok, true);
    assert.equal(undone.result.delta, -5);
});

test("answerOrphan: yes promotes background, no stops background", () => {
    const b = H({ id: "b", name: "Walk", type: "num", unit: "minutes", timer: true });
    reset({ habits: [b] });

    // Orphaned background timer (run is null, bg is set)
    state.settings.bg = { id: "b", at: Date.now() - 120000 };
    const yes = tally(() => T.answerOrphan(true));
    assert.equal(yes.commits, 1);
    assert.equal(yes.result.ok, true);
    assert.equal(yes.result.promoted.id, "b");
    assert.equal(state.settings.run.id, "b");
    assert.equal(state.settings.bg, null);

    // Orphaned again, answer no
    state.settings.run = null;
    state.settings.bg = { id: "b", at: Date.now() - 120000 };
    const no = tally(() => T.answerOrphan(false));
    assert.equal(no.commits, 1);
    assert.equal(no.result.ok, true);
    assert.equal(no.result.stopped.h.id, "b");
    assert.equal(state.settings.bg, null);
});

test("togglePomodoro on and off mid-run, and nextRound", () => {
    const a = H({ id: "a", name: "Read", type: "num", unit: "minutes", timer: true });
    reset({ habits: [a] });
    state.settings.run = null;
    state.settings.adjLog = [];
    T.startMain("a");
    assert.equal(state.settings.pomo.on, false);

    const onRes = tally(() => T.togglePomodoro());
    assert.equal(onRes.commits, 1);
    assert.equal(state.settings.pomo.on, true);
    assert.equal(state.settings.pomo.phase, "focus");
    assert.equal(state.settings.run.id, "a");

    const offRes = tally(() => T.togglePomodoro());
    assert.equal(offRes.commits, 1);
    assert.equal(state.settings.pomo.on, false);
    assert.equal(state.settings.pomo.phase, null);
    assert.equal(state.settings.pomo.brk, null);

    // nextRound starts the habit from brk
    state.settings.run = null;
    state.settings.pomo.brk = { hid: "a", over: true };
    const nextRes = tally(() => T.nextRound());
    assert.equal(nextRes.commits, 1);
    assert.equal(nextRes.result.ok, true);
    assert.equal(state.settings.pomo.brk, null);
    assert.equal(state.settings.run.id, "a");
});

test("setPomodoroField clamps below, inside, and above limits using save() not commit()", () => {
    reset({});
    const cases = [
        ["focus", 5, 120, 25],
        ["short", 1, 60, 10],
        ["long", 5, 60, 20],
        ["every", 2, 10, 4],
    ];
    for (const [key, lo, hi, mid] of cases) {
        const below = tally(() => T.setPomodoroField(key, lo - 10));
        assert.equal(below.saves, 1);
        assert.equal(below.commits, 0);
        assert.equal(below.result.value, lo);
        assert.equal(state.settings.pomo[key], lo);

        const inside = tally(() => T.setPomodoroField(key, mid));
        assert.equal(inside.saves, 1);
        assert.equal(inside.commits, 0);
        assert.equal(inside.result.value, mid);
        assert.equal(state.settings.pomo[key], mid);

        const above = tally(() => T.setPomodoroField(key, hi + 100));
        assert.equal(above.saves, 1);
        assert.equal(above.commits, 0);
        assert.equal(above.result.value, hi);
        assert.equal(state.settings.pomo[key], hi);
    }

    const bgKeep = tally(() => T.setPomodoroField("bgKeep", true));
    assert.equal(bgKeep.saves, 1);
    assert.equal(bgKeep.commits, 0);
    assert.equal(state.settings.pomo.bgKeep, true);
});

test("setAutoPause uses save() not commit()", () => {
    reset({});
    const res = tally(() => T.setAutoPause("15"));
    assert.equal(res.saves, 1);
    assert.equal(res.commits, 0);
    assert.equal(state.settings.pomo.autoPause, 15);
});

test("time-log: addTimeEntry, editTimeEntry (including out of range), and deleteTimeEntry", () => {
    const d = ev("TODAY()");
    const a = H({ id: "a", name: "Read", type: "num", unit: "minutes", timer: true });
    reset({ habits: [a] });

    // Bad minutes
    const bad0 = tally(() => T.addTimeEntry("a", d, "09:00", 0));
    assert.equal(bad0.commits, 0);
    assert.equal(bad0.result.ok, false);

    const badOver = tally(() => T.addTimeEntry("a", d, "09:00", 1441));
    assert.equal(badOver.commits, 0);
    assert.equal(badOver.result.ok, false);

    // Valid add
    const added = tally(() => T.addTimeEntry("a", d, "10:00", 30));
    assert.equal(added.commits, 1);
    assert.equal(added.result.ok, true);
    assert.equal(state.habits[0].ent[d].length, 1);
    assert.equal(state.habits[0].ent[d][0].d, 1800);

    // Edit length out of range
    const badEditLow = tally(() => T.editTimeEntry("a", d, 0, "d", 0.1));
    assert.equal(badEditLow.commits, 0);
    assert.equal(badEditLow.result.ok, false);
    assert.equal(badEditLow.result.fallback, 30);

    const badEditHigh = tally(() => T.editTimeEntry("a", d, 0, "d", 1500));
    assert.equal(badEditHigh.commits, 0);
    assert.equal(badEditHigh.result.ok, false);

    // Edit length valid and start time
    const editLen = tally(() => T.editTimeEntry("a", d, 0, "d", 45));
    assert.equal(editLen.commits, 1);
    assert.equal(editLen.result.ok, true);
    assert.equal(state.habits[0].ent[d][0].d, 2700);

    const editStart = tally(() => T.editTimeEntry("a", d, 0, "t", "08:30"));
    assert.equal(editStart.commits, 1);
    assert.equal(editStart.result.ok, true);
    assert.equal(state.habits[0].ent[d][0].t, "08:30");

    // Delete entry
    const del = tally(() => T.deleteTimeEntry("a", d, 0));
    assert.equal(del.commits, 1);
    assert.equal(del.result.ok, true);
    assert.equal(state.habits[0].ent[d], undefined);
});

test("disabling timer preserves historical values and minutes for timed numeric habits", () => {
    const today = TODAY();
    const h = H({
        id: "h1",
        name: "Deep Work",
        type: "num",
        unit: "min",
        target: 30,
        timer: true,
        created: today,
    });
    reset({ habits: [h] });

    addEntry(h, today, { t: "09:00", d: 2700 });
    assert.deepEqual(setHabitFlag("h1", "timer", false), { ok: true });
    assert.equal(h.timer, undefined);
    assert.equal(dayVal(h, today), 45);
    assert.equal(minsOf(h, today), 45);
    assert.equal(isDone(h, today), true);
});

test("converting a timed numeric habit to slots keeps historical entry totals", () => {
    const today = TODAY();
    const h = H({
        id: "h2",
        name: "Reading",
        type: "num",
        unit: "min",
        target: 30,
        timer: true,
        created: today,
    });
    reset({ habits: [h] });

    addEntry(h, today, { t: "08:00", d: 1800 });
    const res = setHabitField("h2", "slots", "Morning, Evening");
    assert.equal(res.ok, true);
    assert.equal(dayVal(h, today), 30);
});
