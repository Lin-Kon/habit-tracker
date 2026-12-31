import { test } from "node:test";
import assert from "node:assert/strict";
import { ev, reset, H } from "./helpers.js";

const NOW = Date.now();
const MIN = 60000;
/* A clean timer state with the given habits. Pomodoro is off unless asked for. */
function fresh(habits = [], pomo = {}) {
    reset({ habits });
    ev(`state.settings.run = null; state.settings.bg = null; state.settings.bgs = []; state.settings.orph = 0; state.settings.ivs = []; state.adjLog = []; state.timeLogs = []; state.settings.pomo = ${JSON.stringify(pomo)}; tNorm();`);
}
const timed = o => H({ type: "num", unit: "minutes", timer: true, ...o });

test("starting a main timer clears the grace timer and the break, and starts a focus round only when pomodoro is on", () => {
    fresh([timed({ id: "a" })]);
    ev(`state.settings.orph = 5; state.settings.pomo.brk = { kind: "short", until: 1, hid: "a", over: false }; runStart(state.habits[0]);`);
    assert.equal(ev(`state.settings.run.id`), "a");
    assert.equal(ev(`state.settings.orph`), 0);
    assert.equal(ev(`state.settings.pomo.brk`), null);
    assert.equal(ev(`state.settings.pomo.phase`), null);
    fresh([timed({ id: "a" })], { on: true });
    ev(`runStart(state.habits[0]);`);
    assert.equal(ev(`state.settings.pomo.phase`), "focus");
});

test("stopping the main timer logs the minutes and an interval without arming the retired orphan prompt", () => {
    fresh([timed({ id: "a" }), H({ id: "b", bg: true })]);
    ev(`state.settings.run = { id: "a", at: ${NOW - 10 * MIN} }; state.settings.bg = { id: "b", at: ${NOW - 5 * MIN} };`);
    const r = ev(`runStop()`);
    assert.equal(r.secs, 600);
    assert.equal(r.h.id, "a");
    assert.equal(ev(`state.settings.run`), null);
    assert.equal(ev(`state.habits[0].ent[TODAY()][0].d`), 600);
    assert.deepEqual(ev(`state.settings.ivs.map(v => [v.h, v.s, v.b - v.a])`), [["a", "p", 10 * MIN]]);
    assert.equal(ev(`state.settings.orph`), 0);
    assert.equal(ev(`runStop()`), null);
});

test("a background timer can start independently without a main timer, and rejects duplicate targets", () => {
    fresh([timed({ id: "a" }), timed({ id: "b" })]);
    assert.equal(ev(`startBg(state.habits[1])`), true);
    assert.equal(ev(`state.settings.bgs.length`), 1);
    assert.equal(ev(`startBg(state.habits[1])`), false);
    ev(`state.settings.run = { id: "a", at: ${NOW} };`);
    assert.equal(ev(`startBg(state.habits[0])`), false);
    fresh([timed({ id: "a" }), timed({ id: "b" })]);
    ev(`state.settings.pomo.brk = { kind: "short", until: ${NOW + MIN}, hid: "a", over: false };`);
    assert.equal(ev(`startBg(state.habits[1])`), true);
});

test("stopping a background timer logs an entry marked as background and an interval", () => {
    fresh([timed({ id: "b" })]);
    ev(`state.settings.bg = { id: "b", at: ${NOW - 3 * MIN} }; state.settings.orph = 9;`);
    const r = ev(`stopBg()`);
    assert.equal(r.secs, 180);
    assert.equal(ev(`state.settings.bg`), null);
    assert.equal(ev(`state.settings.bgs.length`), 0);
    assert.equal(ev(`state.settings.orph`), 0);
    assert.deepEqual(ev(`state.habits[0].ent[TODAY()].map(e => [e.d, e.s])`), [[180, "b"]]);
    assert.deepEqual(ev(`state.settings.ivs.map(v => v.s)`), ["b"]);
    assert.equal(ev(`stopBg()`), null);
});

test("promoting the background makes it the main timer", () => {
    fresh([timed({ id: "b" })]);
    ev(`state.settings.bg = { id: "b", at: ${NOW - MIN} };`);
    assert.equal(ev(`promoteBg().id`), "b");
    assert.equal(ev(`state.settings.run.id`), "b");
    assert.equal(ev(`state.settings.bg`), null);
});

test("the forced orphan prompt is retired and orphDue always returns false", () => {
    fresh([timed({ id: "b" })]);
    ev(`state.settings.bg = { id: "b", at: ${NOW - 9 * MIN} }; state.settings.orph = ${NOW - GRACE_MS};`);
    assert.equal(ev(`orphDue()`), false);
    ev(`state.settings.run = { id: "x", at: ${NOW} };`);
    assert.equal(ev(`orphDue()`), false);
});
const GRACE_MS = 120000;

test("overlap counts the minutes two timers ran together, per pair, and honours the range", () => {
    fresh([timed({ id: "a" }), timed({ id: "b" })]);
    ev(`state.settings.ivs = [
        { h: "a", a: ${NOW - 60 * MIN}, b: ${NOW - 30 * MIN}, s: "p" },
        { h: "b", a: ${NOW - 45 * MIN}, b: ${NOW - 20 * MIN}, s: "b" },
        { h: "a", a: ${NOW - 20 * 864e5}, b: ${NOW - 20 * 864e5 + 10 * MIN}, s: "p" },
        { h: "b", a: ${NOW - 20 * 864e5}, b: ${NOW - 20 * 864e5 + 10 * MIN}, s: "b" }];`);
    const d = ev(`overlapData(0)`);
    assert.equal(d.pair["a|b"], 25);
    assert.equal(d.pWith.a, 25);
    assert.equal(d.pTot.a, 40);
    assert.equal(d.bTot.b, 35);
    assert.equal(ev(`overlapData(7)`).pair["a|b"], 15);
    assert.deepEqual(ev(`(state.settings.ivs = [], overlapData(0))`), { pair: {}, pTot: {}, bTot: {}, pWith: {} });
});

test("a finished focus round logs its minutes, counts the round, and starts a short or a long break", () => {
    const pomo = { on: true, phase: "focus", focus: 25, short: 5, long: 15, every: 4, n: 0, at: NOW - 25 * MIN };
    fresh([timed({ id: "a" })], pomo);
    ev(`state.settings.run = { id: "a", at: ${NOW - 25 * MIN} };`);
    assert.deepEqual(ev(`endFocus()`), { minutes: 5, kind: "short" });
    assert.equal(ev(`state.settings.run`), null);
    assert.equal(ev(`state.settings.pomo.n`), 1);
    assert.equal(ev(`state.settings.pomo.brk.kind`), "short");
    assert.equal(ev(`state.habits[0].ent[TODAY()][0].d`), 1500);
    fresh([timed({ id: "a" })], { ...pomo, n: 3 });
    ev(`state.settings.run = { id: "a", at: ${NOW - 25 * MIN} };`);
    assert.deepEqual(ev(`endFocus()`), { minutes: 15, kind: "long" });
    assert.equal(ev(`state.settings.pomo.brk.kind`), "long");
    assert.equal(ev(`endFocus()`), null);
});

test("a focus round can pause the background timer, and gives it back later", () => {
    const pomo = { on: true, phase: "focus", focus: 25, short: 5, long: 15, every: 4, n: 0, at: NOW - 25 * MIN, bgKeep: false };
    fresh([timed({ id: "a" }), timed({ id: "b" })], pomo);
    ev(`state.settings.run = { id: "a", at: ${NOW - 25 * MIN} }; state.settings.bg = { id: "b", at: ${NOW - 10 * MIN} };`);
    ev(`endFocus()`);
    assert.equal(ev(`state.settings.bg`), null);
    assert.equal(ev(`state.settings.pomo.bgPaused`), "b");
    ev(`runStart(state.habits[0])`);
    assert.equal(ev(`state.settings.bg.id`), "b");
    assert.equal(ev(`state.settings.pomo.bgPaused`), null);
});

test("only an ordinary, visible, once-a-day habit can be timed", () => {
    fresh([]);
    assert.equal(ev(`canTime(${JSON.stringify(H({ type: "num" }))})`), true);
    for (const o of [{ type: "group" }, { type: "time" }, { archived: true }, { slots: [{ id: "a", name: "Am" }, { id: "b", name: "Pm" }] }, { created: "2027-01-01" }])
        {assert.equal(ev(`canTime(${JSON.stringify(H(o))})`), false, JSON.stringify(o));}
});

test("the clock text, and when a running timer counts as forgotten", () => {
    assert.equal(ev(`mmss(0)`), "00:00");
    assert.equal(ev(`mmss(61000)`), "01:01");
    assert.equal(ev(`mmss(-5000)`), "00:00");
    fresh();
    assert.equal(ev(`runLong()`), false);
    ev(`state.settings.run = { id: "a", at: ${NOW - 7 * 3600000} };`);
    assert.equal(ev(`runLong()`), true);
    ev(`state.settings.run.at = ${NOW - 5 * 3600000};`);
    assert.equal(ev(`runLong()`), false);
});

test("tidying the timer state drops old intervals and deleted habit timers, migrates legacy bg and preserves custom/non-habit targets", () => {
    fresh([timed({ id: "b" })]);
    ev(`state.settings.ivs = [{ h: "b", a: 0, b: ${NOW - 200 * 864e5}, s: "p" }, { h: "b", a: 0, b: ${NOW - 1000}, s: "p" }];`);
    ev(`state.settings.bg = { id: "gone", at: 1 }; tNorm();`);
    assert.equal(ev(`state.settings.ivs.length`), 1);
    assert.equal(ev(`state.settings.bg`), null);
    assert.equal(ev(`state.settings.bgs.length`), 0);
    ev(`state.settings.bg = { id: "b", at: ${NOW} }; state.settings.orph = 99; tNorm();`);
    assert.equal(ev(`state.settings.bgs.length`), 1);
    assert.equal(ev(`state.settings.bgs[0].target.kind`), "habit");
    assert.equal(ev(`state.settings.bgs[0].target.id`), "b");
    assert.equal(ev(`state.settings.orph`), 0);
});

test("adjustTimer adds or deducts minutes on primary or background and clamps to now", () => {
    fresh([timed({ id: "a" }), timed({ id: "b" })], { on: true });
    ev(`runStart(state.habits[0]); state.settings.run.at = ${NOW}; state.settings.pomo.at = ${NOW};`);
    assert.equal(ev(`adjustTimer("run", 10, ${NOW})`), true);
    assert.equal(ev(`state.settings.run.at`), NOW - 10 * MIN);
    assert.equal(ev(`state.settings.pomo.at`), NOW - 10 * MIN);
    assert.equal(ev(`adjustTimer("run", -5, ${NOW})`), true);
    assert.equal(ev(`state.settings.run.at`), NOW - 5 * MIN);
    assert.equal(ev(`adjustTimer("run", -15, ${NOW})`), true);
    assert.equal(ev(`state.settings.run.at`), NOW);
    assert.equal(ev(`adjustTimer("bg", 5, ${NOW})`), false);
});

test("switchBgToMain stops the running primary and promotes background in one step", () => {
    fresh([timed({ id: "a" }), timed({ id: "b" })]);
    ev(`state.settings.run = { id: "a", at: ${NOW - 10 * MIN} }; state.settings.bg = { id: "b", at: ${NOW - 5 * MIN} };`);
    const res = ev(`switchBgToMain()`);
    assert.equal(res.stopped.h.id, "a");
    assert.equal(res.stopped.secs, 600);
    assert.equal(res.promoted.id, "b");
    assert.equal(ev(`state.settings.run.id`), "b");
    assert.equal(ev(`state.settings.bg`), null);
});

test("checkAutoPause warns at the threshold and pauses after the grace window unless acknowledged", () => {
    fresh([timed({ id: "a" })], { autoPause: 2 });
    ev(`state.settings.run = { id: "a", at: ${NOW - 2 * 3600000} };`);
    assert.equal(ev(`stillTimingDue(${NOW})`), true);
    assert.equal(ev(`checkAutoPause(${NOW}).action`), "warn");
    assert.equal(ev(`checkAutoPause(${NOW + 5 * MIN})`), null);
    ev(`ackTiming(${NOW + 5 * MIN});`);
    assert.equal(ev(`stillTimingDue(${NOW + 6 * MIN})`), false);
    ev(`state.settings.run.at = ${NOW - 3 * 3600000}; state.settings.run.warned = ${NOW - 16 * MIN}; state.settings.run.ackAt = ${NOW - 2 * 3600000 - 16 * MIN};`);
    const paused = ev(`checkAutoPause(${NOW})`);
    assert.equal(paused.action, "paused");
    assert.equal(paused.secs, 3 * 3600 - 16 * 60);
    assert.equal(ev(`state.settings.run`), null);
});


const HOUR = 60 * MIN;

test("auto-pause check-in warns at threshold, repeats after ackTiming, and caps logged time after 15m grace", () => {
    fresh([timed({ id: "a" })], { autoPause: 4 });
    ev(`state.settings.run = { id: "a", at: ${NOW} };`);

    // 1. Before 4h -> quiet
    assert.equal(ev(`checkAutoPause(${NOW + 3.9 * HOUR})`), null);
    assert.equal(ev(`stillTimingDue(${NOW + 3.9 * HOUR})`), false);

    // 2. At 4h -> 1st warning fires
    const at4h = NOW + 4 * HOUR;
    assert.equal(ev(`checkAutoPause(${at4h}).action`), "warn");
    assert.equal(ev(`stillTimingDue(${at4h})`), true);
    assert.equal(ev(`checkAutoPause(${at4h + 10 * MIN})`), null); // silent during 15m grace

    // 3. User clicks "Yes, keep going" -> banner clears & 2nd cycle starts
    const ack1 = at4h + 2 * MIN;
    assert.equal(ev(`ackTiming(${ack1})`), true);
    assert.equal(ev(`stillTimingDue(${ack1})`), false);
    assert.equal(ev(`checkAutoPause(${ack1 + 3.9 * HOUR})`), null);

    // 4. At 4h after ack1 -> 2nd warning fires
    const secondDue = ack1 + 4 * HOUR;
    assert.equal(ev(`checkAutoPause(${secondDue}).action`), "warn");
    assert.equal(ev(`stillTimingDue(${secondDue})`), true);

    // 5. User acknowledges 2nd warning -> 3rd warning fires 4h later -> ignored for 15m -> auto-pauses & caps
    const ack2 = secondDue + MIN;
    assert.equal(ev(`ackTiming(${ack2})`), true);
    const thirdDue = ack2 + 4 * HOUR;
    assert.equal(ev(`checkAutoPause(${thirdDue}).action`), "warn");

    const paused = ev(`checkAutoPause(${thirdDue + 15 * MIN})`);
    assert.equal(paused.action, "paused");
    assert.equal(ev(`state.settings.run`), null);
    assert.equal(ev(`state.habits[0].ent[TODAY()][0].d`), Math.round((thirdDue - NOW) / 1000));
});

test("quick timer adjustment enforces a 30m rolling budget per 2h and refunds on undo", () => {
    fresh([timed({ id: "a" })]);
    ev(`state.settings.run = { id: "a", at: ${NOW - 20 * MIN} }; state.adjLog = [];`);

    // Add 15m and remove 10m -> 25m used, 5m remaining
    assert.equal(ev(`adjustTimer("run", 15, ${NOW})`), true);
    const id1 = ev(`lastAdjId()`);
    assert.equal(ev(`adjustTimer("run", -10, ${NOW + MIN})`), true);
    const id2 = ev(`lastAdjId()`);
    assert.ok(id1);
    assert.ok(id2);
    assert.equal(ev(`getRemainingAdjBudget(${NOW + MIN})`), 5);

    // Adding 10m exceeds remaining 5m budget -> blocked
    assert.equal(ev(`adjustTimer("run", 10, ${NOW + MIN})`), false);

    // Undo the -10m adjustment -> refunds 10m back to 15m remaining
    assert.equal(ev(`undoTimerAdjust("run", ${JSON.stringify(id2)}, -10, ${NOW + 2 * MIN})`), true);
    assert.equal(ev(`getRemainingAdjBudget(${NOW + 2 * MIN})`), 15);

    // Once the 2-hour window passes from id1, full 30m budget replenishes
    assert.equal(ev(`getRemainingAdjBudget(${NOW + 2 * HOUR + 1})`), 30);
});


test("undoTimerAdjust prevents double-undo and safely fails if timer already stopped", () => {
    fresh([timed({ id: "a" })]);
    ev(`state.settings.run = { id: "a", at: ${NOW - 10 * MIN} }; state.adjLog = [];`);

    assert.equal(ev(`adjustTimer("run", 15, ${NOW})`), true);
    const id = ev(`lastAdjId()`);
    assert.equal(ev(`getRemainingAdjBudget(${NOW})`), 15);

    // First undo succeeds and refunds budget
    assert.equal(ev(`undoTimerAdjust("run", ${JSON.stringify(id)}, 15, ${NOW + MIN})`), true);
    assert.equal(ev(`getRemainingAdjBudget(${NOW + MIN})`), 30);
    assert.equal(ev(`state.settings.run.at`), NOW - 10 * MIN);

    // Second undo of the same ID is rejected (no double-refund or double-shift)
    assert.equal(ev(`undoTimerAdjust("run", ${JSON.stringify(id)}, 15, ${NOW + MIN})`), false);
    assert.equal(ev(`getRemainingAdjBudget(${NOW + MIN})`), 30);

    // Undo after timer was stopped returns false cleanly
    assert.equal(ev(`adjustTimer("run", 5, ${NOW + 2 * MIN})`), true);
    const id2 = ev(`lastAdjId()`);
    ev(`runStop(${NOW + 3 * MIN})`);
    assert.equal(ev(`undoTimerAdjust("run", ${JSON.stringify(id2)}, 5, ${NOW + 4 * MIN})`), false);
});

test("auto-pause respects Off (0) setting and caps logged time even if checked hours late", () => {
    // 1. When autoPause is 0 (Off), never warn or pause even after 12 hours
    fresh([timed({ id: "a" })], { autoPause: 0 });
    ev(`state.settings.run = { id: "a", at: ${NOW} };`);
    assert.equal(ev(`checkAutoPause(${NOW + 12 * HOUR})`), null);
    assert.equal(ev(`stillTimingDue(${NOW + 12 * HOUR})`), false);

    // 2. When laptop wakes 10 hours past a 4h threshold, still warns first then caps at 4h
    fresh([timed({ id: "a" })], { autoPause: 4 });
    ev(`state.settings.run = { id: "a", at: ${NOW} };`);
    const wakeAt = NOW + 10 * HOUR;
    assert.equal(ev(`checkAutoPause(${wakeAt}).action`), "warn");
    const paused = ev(`checkAutoPause(${wakeAt + 15 * MIN})`);
    assert.equal(paused.action, "paused");
    assert.equal(ev(`state.habits[0].ent[TODAY()][0].d`), 4 * 3600);
});

test("background timer shares the 30m adjustment budget, supports undo, and leaves pomodoro untouched", () => {
    fresh([timed({ id: "a" }), timed({ id: "b" })], { on: true });
    ev(`state.settings.run = { id: "a", at: ${NOW - 10 * MIN} }; state.settings.bg = { id: "b", at: ${NOW - 10 * MIN} }; state.settings.pomo.phase = "focus"; state.settings.pomo.at = ${NOW - 10 * MIN}; state.adjLog = [];`);

    // 20m on primary + 10m on background = 30m shared budget used
    assert.equal(ev(`adjustTimer("run", 20, ${NOW})`), true);
    assert.equal(ev(`adjustTimer("bg", 10, ${NOW})`), true);
    const bgId = ev(`lastAdjId()`);
    assert.equal(ev(`getRemainingAdjBudget(${NOW})`), 0);

    // Pomodoro focus timestamp stayed synced to "run" (-20m), not "bg" (-10m)
    assert.equal(ev(`state.settings.pomo.at`), NOW - 30 * MIN);

    // Undoing background adjustment restores 10m to the shared budget
    assert.equal(ev(`undoTimerAdjust("bg", ${JSON.stringify(bgId)}, 10, ${NOW})`), true);
    assert.equal(ev(`getRemainingAdjBudget(${NOW})`), 10);
    assert.equal(ev(`state.settings.bg.at`), NOW - 10 * MIN);
});

test("adjustTimer ignores zero-minute deltas and prunes expired log entries", () => {
    fresh([timed({ id: "a" })]);
    ev(`state.settings.run = { id: "a", at: ${NOW - 10 * MIN} }; state.adjLog = [];`);

    // Zero delta should be a no-op and not pollute adjLog
    assert.equal(ev(`adjustTimer("run", 0, ${NOW})`), false);
    assert.equal(ev(`state.adjLog.length`), 0);

    // Add valid entry, then verify pruning once past the 2-hour window
    assert.equal(ev(`adjustTimer("run", 15, ${NOW})`), true);
    assert.equal(ev(`state.adjLog.length`), 1);
    assert.equal(ev(`getRemainingAdjBudget(${NOW + 2 * HOUR + 1})`), 30);
    assert.equal(ev(`state.adjLog.length`), 0);
});

test("Phase 2: migrates legacy bg/bgPaused, preserves custom/non-habit timers, routes to timeLogs, and compacts old logs", () => {
    fresh([timed({ id: "a", name: "Read" }), timed({ id: "b", name: "Music" })]);
    // Legacy bg + pomo.bgPaused string migration
    ev(`state.settings.run = { id: "a", at: ${NOW - 60_000} }; state.settings.bg = { id: "b", at: ${NOW - 30_000} }; state.settings.pomo.bgPaused = "b"; tNorm();`);
    assert.equal(ev(`state.settings.run.target.kind`), "habit");
    assert.equal(ev(`state.settings.run.target.label`), "Read");
    assert.equal(ev(`state.settings.bgs.length`), 1);
    assert.equal(ev(`state.settings.bgs[0].target.id`), "b");
    assert.ok(ev(`state.settings.pomo.bgPausedKeys.length >= 1`));

    // Non-habit/custom active timer survives norm() and routes completed session to state.timeLogs
    fresh([timed({ id: "a" })]);
    ev(`runStart({ kind: "custom", label: "Deep Focus" }, { at: ${NOW - 10 * MIN} }); norm();`);
    assert.equal(ev(`state.settings.run.target.kind`), "custom");
    assert.equal(ev(`state.settings.run.target.label`), "Deep Focus");
    ev(`runStop(${NOW});`);
    assert.equal(ev(`state.timeLogs.length`), 1);
    assert.equal(ev(`state.timeLogs[0].target.label`), "Deep Focus");
    assert.equal(ev(`state.timeLogs[0].secs`), 600);

    // Compaction merges old timeLogs by (date, targetKey, side) and drops laps/notes
    ev(`state.settings.keepDays = 30; state.timeLogs = [
        { id: "old1", date: "2020-01-01", start: "09:00", secs: 300, side: "p", target: { kind: "custom", id: null, label: "Tea" }, laps: [{ at: 1, elapsedSecs: 60, label: "L1" }], notes: [{ at: 1, text: "N1" }] },
        { id: "old2", date: "2020-01-01", start: "11:00", secs: 600, side: "p", target: { kind: "custom", id: null, label: "Tea" } },
    ]; compactTimeLogs();`);
    assert.equal(ev(`state.timeLogs.length`), 1);
    assert.equal(ev(`state.timeLogs[0].secs`), 900);
    assert.equal(ev(`state.timeLogs[0].c`), 1);
    assert.equal(ev(`state.timeLogs[0].laps`), undefined);
});

test("Phase 4: overnight custom session attributes to previous logical day when before dayStart", () => {
    fresh([]);
    ev(`state.settings.dayStart = 4;`);
    const lateNight = new Date(2026, 5, 10, 2, 30, 0).getTime();
    const lateStart = lateNight - 15 * MIN;
    ev(`runStart({ kind: "custom", label: "Late reading" }, { at: ${lateStart} });`);
    ev(`runStop(${lateNight});`);
    assert.equal(ev(`state.timeLogs.length`), 1);
    assert.equal(ev(`state.timeLogs[0].date`), "2026-06-09");
    assert.equal(ev(`state.timeLogs[0].secs`), 900);
});
