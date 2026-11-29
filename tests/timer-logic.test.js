import { test } from "node:test";
import assert from "node:assert/strict";
import { ev, reset, H } from "./helpers.js";

const NOW = Date.now();
const MIN = 60000;
/* A clean timer state with the given habits. Pomodoro is off unless asked for. */
function fresh(habits = [], pomo = {}) {
    reset({ habits });
    ev(`state.settings.run = null; state.settings.bg = null; state.settings.orph = 0; state.settings.ivs = []; state.settings.pomo = ${JSON.stringify(pomo)}; tNorm();`);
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

test("stopping the main timer logs the minutes and an interval, and arms the grace timer when a background is running", () => {
    fresh([timed({ id: "a" }), H({ id: "b", bg: true })]);
    ev(`state.settings.run = { id: "a", at: ${NOW - 10 * MIN} }; state.settings.bg = { id: "b", at: ${NOW - 5 * MIN} };`);
    const r = ev(`runStop()`);
    assert.equal(r.secs, 600);
    assert.equal(r.h.id, "a");
    assert.equal(ev(`state.settings.run`), null);
    assert.equal(ev(`state.habits[0].ent[TODAY()][0].d`), 600);
    assert.deepEqual(ev(`state.settings.ivs.map(v => [v.h, v.s, v.b - v.a])`), [["a", "p", 10 * MIN]]);
    assert.equal(ev(`state.settings.orph`), NOW);
    assert.equal(ev(`runStop()`), null);
});

test("a background timer needs a main timer (or a break), and cannot be the same habit", () => {
    fresh([timed({ id: "a" }), timed({ id: "b" })]);
    assert.equal(ev(`startBg(state.habits[1])`), false);
    ev(`state.settings.run = { id: "a", at: ${NOW} };`);
    assert.equal(ev(`startBg(state.habits[0])`), false);
    assert.equal(ev(`startBg(state.habits[1])`), true);
    assert.equal(ev(`state.settings.bg.id`), "b");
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

test("the question about a stopped main task appears only after the grace period, with a background running and no main timer or break", () => {
    fresh([timed({ id: "b" })]);
    ev(`state.settings.bg = { id: "b", at: ${NOW - 9 * MIN} };`);
    ev(`state.settings.orph = ${NOW - GRACE_MS + 1000};`);
    assert.equal(ev(`orphDue()`), false);
    ev(`state.settings.orph = ${NOW - GRACE_MS};`);
    assert.equal(ev(`orphDue()`), true);
    ev(`state.settings.run = { id: "x", at: ${NOW} };`);
    assert.equal(ev(`orphDue()`), false);
    ev(`state.settings.run = null; state.settings.pomo.brk = { kind: "short", until: ${NOW + MIN}, hid: "b", over: false };`);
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
    assert.deepEqual(ev(`endFocus()`), { minutes: 5 });
    assert.equal(ev(`state.settings.run`), null);
    assert.equal(ev(`state.settings.pomo.n`), 1);
    assert.equal(ev(`state.settings.pomo.brk.kind`), "short");
    assert.equal(ev(`state.habits[0].ent[TODAY()][0].d`), 1500);
    fresh([timed({ id: "a" })], { ...pomo, n: 3 });
    ev(`state.settings.run = { id: "a", at: ${NOW - 25 * MIN} };`);
    assert.deepEqual(ev(`endFocus()`), { minutes: 15 });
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
        assert.equal(ev(`canTime(${JSON.stringify(H(o))})`), false, JSON.stringify(o));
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

test("tidying the timer state drops old intervals and a background habit that no longer exists, and notices an unattended background", () => {
    fresh([timed({ id: "b" })]);
    ev(`state.settings.ivs = [{ h: "b", a: 0, b: ${NOW - 200 * 864e5}, s: "p" }, { h: "b", a: 0, b: ${NOW - 1000}, s: "p" }];`);
    ev(`state.settings.bg = { id: "gone", at: 1 }; tNorm();`);
    assert.equal(ev(`state.settings.ivs.length`), 1);
    assert.equal(ev(`state.settings.bg`), null);
    ev(`state.settings.bg = { id: "b", at: ${NOW} }; state.settings.orph = 0; tNorm();`);
    assert.equal(ev(`state.settings.orph`), NOW);
});
