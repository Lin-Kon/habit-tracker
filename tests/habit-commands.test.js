import { test } from "node:test";
import assert from "node:assert/strict";
import { ev, reset, H } from "./helpers.js";
import { state } from "#domain/state.js";
import { onSave } from "#domain/core.js";
import { onCommit } from "#application/commit.js";
import * as C from "#application/habit-commands.js";

const NOW = Date.now(), MIN = 60000;
let saves = 0, commits = 0;
onSave(() => saves++);
onCommit(() => commits++);
/* Runs a command and says how many times it saved and how many times it asked the screen to redraw. A commit saves too. */
const tally = fn => { saves = 0; commits = 0; const result = fn(); return { result, saves, commits }; };
const habit = id => state.habits.find(h => h.id === id);
function fresh(habits) {
    reset({ habits });
    ev(`state.settings.run = null; state.settings.bg = null; state.settings.orph = 0; state.settings.ivs = []; state.settings.pomo = {}; tNorm();`);
}

test("typing in a text field saves without a redraw; a choice or a box saves and redraws", () => {
    fresh([H({ id: "a", type: "num", unit: "min", slots: [{ id: "s0", name: "Am" }, { id: "s1", name: "Pm" }] })]);
    for (const [field, text] of [["name", "Reading"], ["desc", "x"], ["unit", "u"], ["by", "morning"], ["mpu", "5"], ["target", "9"], ["fn", "3"], ["need", "2"]])
        {assert.deepEqual([tally(() => C.setHabitField("a", field, text)).saves, commits], [1, 0], field);}
    for (const [field, text] of [["cat", "health"], ["parent", ""], ["freq", "weekdays"], ["obj", "o1"], ["tiny", "2"], ["slots", "Am, Pm, Eve"]])
        {assert.deepEqual([tally(() => C.setHabitField("a", field, text)).saves, commits], [1, 1], field);}
    for (const flag of ["bg", "timer", "holPause", "weekPause"])
        {assert.deepEqual([tally(() => C.setHabitFlag("a", flag, true)).saves, commits], [1, 1], flag);}
});

test("a name must be there and unused (archived habits count); it is trimmed; its own name is fine; a refusal puts the old name back", () => {
    fresh([H({ id: "a", name: "Read" }), H({ id: "b", name: "Walk" }), H({ id: "c", name: "Old", archived: true })]);
    assert.deepEqual(C.setHabitField("a", "name", "   "), { ok: false, error: "A habit needs a name.", restore: "Read" });
    const taken = C.setHabitField("a", "name", " walk ");
    assert.equal(taken.ok, false);
    assert.match(taken.error, /“walk” is already used by another habit/);
    assert.equal(taken.restore, "Read");
    assert.match(C.setHabitField("a", "name", "Old").error, /\(archived\)/);
    assert.equal(habit("a").name, "Read");
    assert.deepEqual(C.setHabitField("a", "name", "  Reading  "), { ok: true });
    assert.equal(habit("a").name, "Reading");
    assert.equal(C.setHabitField("a", "name", "reading").ok, true);
});

test("details, unit, finish-by, minutes per unit, goal and objective: set when given, removed when empty or not a positive number", () => {
    fresh([H({ id: "a", type: "num" }), H({ id: "t", type: "time" })]);
    const set = (id, f, v) => C.setHabitField(id, f, v);
    set("a", "desc", "  hello "); assert.equal(habit("a").desc, "hello");
    set("a", "desc", "  "); assert.equal("desc" in habit("a"), false);
    set("a", "unit", ""); assert.equal(habit("a").unit, "");          // an empty unit is kept as empty text
    set("a", "by", "morning"); assert.equal(habit("a").by, "morning");
    set("a", "by", ""); assert.equal("by" in habit("a"), false);
    set("a", "mpu", "5"); assert.equal(habit("a").mpu, 5);
    set("a", "mpu", "0"); assert.equal("mpu" in habit("a"), false);
    set("a", "target", "30"); assert.equal(habit("a").target, 30);
    set("a", "target", "-5"); assert.equal("target" in habit("a"), false);
    set("t", "target", "07:15"); assert.equal(habit("t").target, "07:15");
    set("t", "target", ""); assert.equal("target" in habit("t"), false);
    set("a", "obj", "o1"); assert.equal(habit("a").obj, "o1");
    set("a", "obj", ""); assert.equal("obj" in habit("a"), false);
});

test("the category of a group follows to its sub-habits; choosing a group gives a habit its category; no group frees it", () => {
    fresh([H({ id: "g", type: "group" }), H({ id: "k", parent: "g" }), H({ id: "x", cat: "health" })]);
    C.setHabitField("g", "cat", "fun");
    assert.deepEqual([habit("g").cat, habit("k").cat, habit("x").cat], ["fun", "fun", "health"]);
    C.setHabitField("x", "parent", "g");
    assert.deepEqual([habit("x").parent, habit("x").cat], ["g", "fun"]);
    C.setHabitField("x", "parent", "");
    assert.equal("parent" in habit("x"), false);
    C.setHabitField("x", "parent", "nothing");
    assert.equal("parent" in habit("x"), false);
});

test("changing how often keeps the chosen days, remembers days per week, and drops the finish-by of a days-per-week habit", () => {
    fresh([H({ id: "a", freq: { t: "days", days: [1, 3] }, by: "morning" })]);
    C.setHabitField("a", "freq", "days");
    assert.deepEqual(habit("a").freq, { t: "days", days: [1, 3] });
    C.setHabitField("a", "freq", "weekly");
    assert.deepEqual(habit("a").freq, { t: "weekly", n: 3 });
    assert.equal("by" in habit("a"), false);
    habit("a").freq.n = 5;
    C.setHabitField("a", "freq", "days"); C.setHabitField("a", "freq", "weekly");
    assert.deepEqual(habit("a").freq, { t: "weekly", n: 3 });          // days: it was a days habit in between
    C.setHabitField("a", "freq", "weekends");
    assert.deepEqual(habit("a").freq, { t: "weekends" });
});

test("days per week and sessions needed are kept inside their range, and the kept value is returned", () => {
    fresh([H({ id: "a", slots: [{ id: "s0", name: "Am" }, { id: "s1", name: "Pm" }, { id: "s2", name: "Ev" }] })]);
    for (const [text, kept] of [["0", 1], ["9", 7], ["-3", 1], ["abc", 1], ["4", 4]])
        {assert.deepEqual([C.setHabitField("a", "fn", text).value, habit("a").freq], [kept, { t: "weekly", n: kept }], text);}
    for (const [text, kept] of [["0", 1], ["9", 3], ["2", 2]])
        {assert.deepEqual([C.setHabitField("a", "need", text).value, habit("a").need], [kept, kept], text);}
});

test("sessions: refused names are explained and the old names come back; several sessions turn the timer off and stop it if it runs", () => {
    fresh([H({ id: "a", type: "num", unit: "minutes", timer: true, slots: undefined })]);
    const none = C.setHabitField("a", "slots", "Solo");
    assert.deepEqual([none.ok, none.restore], [false, ""]);
    assert.match(none.error, /at least two session names/);
    assert.match(C.setHabitField("a", "slots", "Am, am").error, /Session names must be different/);
    ev(`state.settings.run = { id: "a", at: ${NOW - 10 * MIN} };`);
    const r = C.setHabitField("a", "slots", "Am, Pm");
    assert.deepEqual(r, { ok: true, notice: "Timer turned off: it is not available with several times a day." });
    assert.equal(ev(`state.settings.run`), null);
    assert.equal(habit("a").timer, undefined);
    assert.deepEqual(habit("a").slots.map(s => s.name), ["Am", "Pm"]);
    assert.equal(C.setHabitField("a", "slots", "Am, Pm, Eve").notice, undefined);
    assert.equal(C.setHabitField("a", "slots", "Solo").restore, "Am, Pm, Eve");
    C.setHabitField("a", "slots", "");
    assert.equal(habit("a").slots, undefined);
});

test("a small step: empty removes it, a positive number below the goal is kept, anything else is refused and the screen redraws", () => {
    fresh([H({ id: "a", type: "num", target: 20, tiny: 5 }), H({ id: "n", type: "num" })]);
    assert.deepEqual(C.setHabitField("a", "tiny", ""), { ok: true });
    assert.equal("tiny" in habit("a"), false);
    assert.deepEqual(C.setHabitField("a", "tiny", "3"), { ok: true });
    for (const bad of ["20", "99", "-5", "0"]) {
        const r = C.setHabitField("a", "tiny", bad);
        assert.deepEqual([r.ok, r.redraw, habit("a").tiny], [false, true, 3], bad);
        assert.equal(r.error, "The small step must be smaller than your goal (20). Your earlier value was kept.");
    }
    assert.equal(C.setHabitField("n", "tiny", "50").ok, true);          // no goal: any positive number is fine
});

test("the boxes: a background box turned off stops a running background timer, a timer box turned off stops a running timer, the holiday boxes keep false", () => {
    fresh([H({ id: "a", type: "num", unit: "minutes", timer: true, bg: true }), H({ id: "b", type: "num", unit: "minutes", timer: true, bg: true })]);
    ev(`state.settings.run = { id: "a", at: ${NOW - 5 * MIN} }; state.settings.bg = { id: "b", at: ${NOW - 3 * MIN} };`);
    C.setHabitFlag("b", "bg", false);
    assert.deepEqual([ev(`state.settings.bg`), "bg" in habit("b")], [null, false]);
    assert.equal(habit("b").ent[ev("TODAY()")][0].d, 180);               // the minutes it ran are logged
    C.setHabitFlag("a", "timer", false);
    assert.deepEqual([ev(`state.settings.run`), "timer" in habit("a")], [null, false]);
    C.setHabitFlag("a", "timer", true);
    assert.equal(habit("a").timer, true);
    C.setHabitFlag("a", "holPause", true); C.setHabitFlag("a", "holPause", false);
    assert.equal(habit("a").holPause, false);
    assert.deepEqual(C.setHabitFlag("a", "nothing", true), { ok: false });
});

test("a session's finish-by is set on that session only", () => {
    fresh([H({ id: "a", slots: [{ id: "s0", name: "Am", by: "morning" }, { id: "s1", name: "Pm" }] })]);
    assert.equal(C.setSlotDeadline("a", "s1", "evening").ok, true);
    assert.deepEqual(habit("a").slots.map(s => s.by), ["morning", "evening"]);
    assert.deepEqual(C.setSlotDeadline("a", "nope", "x"), { ok: false });
});

test("colour and icon are set; an empty icon removes it", () => {
    fresh([H({ id: "a", icon: "📖" })]);
    C.setHabitColor("a", "#123456"); assert.equal(habit("a").color, "#123456");
    C.setHabitIcon("a", "🎯"); assert.equal(habit("a").icon, "🎯");
    C.setHabitIcon("a", ""); assert.equal("icon" in habit("a"), false);
});

test("archiving a group archives its sub-habits and restoring brings them back; deleting a group frees them instead of deleting them", () => {
    fresh([H({ id: "g", type: "group" }), H({ id: "k1", parent: "g" }), H({ id: "k2", parent: "g" }), H({ id: "x" })]);
    C.toggleArchived("g");
    assert.deepEqual(["g", "k1", "k2", "x"].map(id => !!habit(id).archived), [true, true, true, false]);
    C.toggleArchived("g");
    assert.deepEqual(["g", "k1", "k2"].map(id => !!habit(id).archived), [false, false, false]);
    assert.equal(tally(() => C.deleteHabit("g")).commits, 1);
    assert.deepEqual(state.habits.map(h => [h.id, h.parent]), [["k1", undefined], ["k2", undefined], ["x", undefined]]);
});

test("a weekday tapped on a days habit goes on or off and the others stay; another 66 days gives the new last day", () => {
    fresh([H({ id: "a", freq: { t: "days", days: [0, 2] } }), H({ id: "d" })]);
    C.toggleWeekday("a", 4); assert.deepEqual(habit("a").freq, { t: "days", days: [0, 2, 4] });
    C.toggleWeekday("a", 2); assert.deepEqual(habit("a").freq, { t: "days", days: [0, 4] });
    C.toggleWeekday("d", 3); assert.deepEqual(habit("d").freq, { t: "days", days: [3] });   // a daily habit becomes "specific days"
    const r = C.extendCycle("a");
    assert.equal(habit("a").cycles, 2);
    assert.equal(r.until, ev(`addDays("2026-11-01", 131)`));
    assert.equal(r.habit.id, "a");
});

test("the list: collapsing one category or all of them (the archive too), the view and the sort, and a new habit opens its category", () => {
    fresh([]);
    C.toggleCategoryCollapsed("study"); assert.equal(state.settings.hcollapsed.study, true);
    C.toggleCategoryCollapsed("study"); assert.equal(state.settings.hcollapsed.study, false);
    C.setAllCollapsed(true);
    assert.deepEqual([...state.cats.map(c => state.settings.hcollapsed[c.id]), state.settings.hcollapsed._arch].every(Boolean), true);
    C.setHabitsViewMode("cards"); C.setHabitsSort("az");
    assert.deepEqual([state.settings.hv.mode, state.settings.hv.sort], ["cards", "az"]);
    const made = { id: "z", name: "Z", cat: "health", done: {}, notes: {}, created: "2026-11-16", cycles: 1, freq: { t: "daily" }, type: "yes", color: "#000" };
    assert.equal(tally(() => C.addHabit(made)).commits, 1);
    assert.deepEqual([state.habits.at(-1).id, state.settings.hcollapsed.health], ["z", false]);
});

test("a habit that does not exist is left alone: nothing changes, nothing is saved, nothing is redrawn", () => {
    fresh([H({ id: "a" })]);
    const before = JSON.stringify(state.habits);
    for (const run of [() => C.setHabitField("zz", "name", "x"), () => C.setHabitField("zz", "obj", "o1"), () => C.setHabitFlag("zz", "bg", true), () => C.setSlotDeadline("zz", "s", "x"),
        () => C.setHabitColor("zz", "#fff"), () => C.setHabitIcon("zz", "x"), () => C.toggleArchived("zz"), () => C.toggleWeekday("zz", 1), () => C.extendCycle("zz")]) {
        const t = tally(run);
        assert.deepEqual([t.result, t.saves, t.commits], [{ ok: false }, 0, 0]);
    }
    assert.equal(JSON.stringify(state.habits), before);
});


test("reorder reorders habits or categories, keeps unlisted items, and commits", () => {
    fresh([H({ id: "a" }), H({ id: "b" }), H({ id: "c" })]);
    state.cats = [{ id: "c1", name: "One" }, { id: "c2", name: "Two" }, { id: "c3", name: "Three" }];
    const t1 = tally(() => C.reorder("habits", ["c", "a"]));
    assert.deepEqual([t1.saves, t1.commits], [1, 1]);
    assert.deepEqual(state.habits.map(h => h.id), ["c", "b", "a"]);

    const t2 = tally(() => C.reorder("cats", ["c3", "c1"]));
    assert.deepEqual([t2.saves, t2.commits], [1, 1]);
    assert.deepEqual(state.cats.map(c => c.id), ["c3", "c1", "c2"]);
});
