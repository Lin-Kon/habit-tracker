// What the Reports screen shows, tested by setting a state: the scope, the range, the summary cards ([value, label] pairs), the charts, the time split, the roll-ups.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ev, reset, H } from "./helpers.js";

const DAY = "2026-11-16", FROM = "2026-11-01";
/* Cards for the combined scope, or for one habit when pick is given, over the same range stats the screen uses. */
const cards = (pick = "") => JSON.parse(ev(`(() => {
    const L = ${pick ? `[state.habits.find(x => x.id === ${JSON.stringify(pick)})]` : "act()"};
    const one = ${pick ? `L[0]` : "null"};
    const { per, el, dn } = rangeStats(L, ${JSON.stringify(FROM)}, TODAY());
    return JSON.stringify(reportCards({ L, c: null, g: null, one }, L, one, per, dn, el));
})()`));
const value = (list, label) => (list.find(([, l]) => l === label) || [])[0];

test("the combined summary gives completion over every due day", () => {
    reset({ habits: [H({ id: "a", name: "A", done: { [DAY]: 1 } }), H({ id: "b", name: "B" })] });
    const c = cards();
    assert.equal(c[0][1], "Completion");
    assert.equal(c[1][0], c[1][0]); // present
    assert.equal(value(c, "Habit-days done").length > 0, true);
    const [done, total] = c[1][0].split(" of ").map(Number);
    assert.equal(done, 1);
    assert.equal(c[0][0], Math.round(100 * done / total) + "%");
});

test("a single numeric habit shows its total, average and best day", () => {
    reset({ habits: [H({ id: "p", name: "Pages", type: "num", unit: "pages", done: { [DAY]: 20, "2026-11-15": 10 } })] });
    const c = cards("p");
    assert.equal(value(c, "Total pages"), 30);
    assert.equal(value(c, "Average per logged day"), 15);
    assert.equal(value(c, "Best single day"), 20);
    assert.equal(value(c, "Days logged"), 2);
});

test("a single timed habit shows its average, earliest and latest times", () => {
    reset({ habits: [H({ id: "t", name: "Wake", type: "time", target: "06:30", done: { "2026-11-15": "06:00", [DAY]: "07:00" } })] });
    const c = cards("t");
    assert.equal(value(c, "Earliest"), "6:00 AM");
    assert.equal(value(c, "Latest"), "7:00 AM");
    assert.equal(value(c, "Average time"), "6:30 AM");
});

const TODAY_ = "2026-11-16";
const days = (a, b) => Object.fromEntries(ev(`span(${JSON.stringify(a)}, ${JSON.stringify(b)})`).map(d => [d, 1]));

test("a scope holds its habits: all, a category, a group or one habit; an id that matches nothing means all, and says so", () => {
    reset({ habits: [H({ id: "g", type: "group" }), H({ id: "k1", parent: "g" }), H({ id: "k2", parent: "g" }), H({ id: "x", cat: "health" }), H({ id: "old", archived: true })] });
    const ids = S => S.L.map(h => h.id);
    assert.deepEqual(ids(ev(`resolveScope("all")`)), ["k1", "k2", "x"]);
    const c = ev(`resolveScope("c:health")`);
    assert.deepEqual([ids(c), c.c.id, c.id], [["x"], "health", "c:health"]);
    const g = ev(`resolveScope("g")`);
    assert.deepEqual([ids(g), g.g.id], [["k1", "k2"], "g"]);
    const one = ev(`resolveScope("x")`);
    assert.deepEqual([ids(one), one.one.id], [["x"], "x"]);
    for (const bad of ["c:nothing", "nothing", "old"])
        {assert.deepEqual([ev(`resolveScope(${JSON.stringify(bad)})`).id, ids(ev(`resolveScope(${JSON.stringify(bad)})`))], ["all", ["k1", "k2", "x"]]);}
});

test("the range is the last days up to today, or from the earliest start; the stats add up scheduled and done days", () => {
    assert.equal(ev(`rangeStart(7, [], "2026-11-16")`), "2026-11-10");
    assert.equal(ev(`rangeStart(0, [{ created: "2026-11-05" }, { created: "2026-11-01" }], "2026-11-16")`), "2026-11-01");
    reset({ habits: [H({ id: "a", done: days("2026-11-14", "2026-11-16") })] });
    const r = ev(`rangeStats(act(), "2026-11-10", "2026-11-16")`);
    assert.deepEqual([r.el, r.dn, r.per.length, r.per[0].h.id], [7, 3, 1, "a"]);
});

test("the weekly bars cover the last 12 weeks, oldest first, from the first day of the week; a week not over yet counts only the days gone", () => {
    reset({ habits: [H({ id: "a", done: days("2026-11-09", "2026-11-12") }), H({ id: "b", done: { [TODAY_]: 1 } })] });
    ev("state.habits[0].done['2026-11-16'] = 1");
    const w = ev(`weeklyCompletion(act(), ${JSON.stringify(TODAY_)}, 1)`);
    assert.equal(w.length, 12);
    assert.deepEqual([w[0].ws, w[11].ws], ["2026-08-31", "2026-11-16"]);
    assert.equal(w[11].p, 100);                       // Monday only so far, both habits done
    assert.equal(w[10].p, Math.round(100 * 4 / 14));  // last week: 4 of 14 habit-days
    assert.equal(ev(`weeklyCompletion(act(), ${JSON.stringify(TODAY_)}, 6)`)[11].ws, "2026-11-14");
});

test("the weekday bars follow the first day of the week, and leave out days-per-week habits", () => {
    reset({ habits: [H({ id: "a", done: Object.fromEntries(["2026-11-02", "2026-11-09", "2026-11-16"].map(d => [d, 1])) }), H({ id: "w", freq: { t: "weekly", n: 2 }, done: days("2026-11-01", "2026-11-16") })] });
    const mon = ev(`weekdayCompletion(act(), "2026-11-01", ${JSON.stringify(TODAY_)})`);
    assert.deepEqual(mon.map(x => x.w), [1, 2, 3, 4, 5, 6, 0]);
    assert.equal(mon[0].p, 100);   // Mondays: 3 due, 3 done
    assert.equal(mon[1].p, 0);     // Tuesdays: 2 due, none done
    ev("state.settings.weekStart = 6");
    assert.deepEqual(ev(`weekdayCompletion(act(), "2026-11-01", ${JSON.stringify(TODAY_)})`).map(x => x.w), [6, 0, 1, 2, 3, 4, 5]);
});

test("time spent: parts by category for the combined scope, by habit inside a scope, biggest first; habits without minutes are named", () => {
    const num = (id, cat, v, o = {}) => H({ id, name: id, cat, type: "num", unit: "minutes", done: v, ...o });
    reset({ habits: [num("A", "study", { "2026-11-15": 30, [TODAY_]: 20 }), num("B", "health", { [TODAY_]: 90 }), H({ id: "Plain", name: "Plain" }), H({ id: "Clock", name: "Clock", type: "time" }), H({ id: "E", name: "E", type: "num", unit: "pages", done: { [TODAY_]: 5 } })] });
    const all = ev(`(() => { const L = act(); const { per } = rangeStats(L, "2026-11-01", ${JSON.stringify(TODAY_)}); return timeSpent(per, null, { L }); })()`);
    assert.equal(all.total, 140);
    assert.deepEqual(all.parts.map(p => [p.c.id, p.m]), [["health", 90], ["study", 50]]);
    assert.deepEqual(all.missing, ["Plain", "E"]);       // a time-of-day habit is never "missing"
    const inCat = ev(`(() => { const L = [state.habits[0]]; const { per } = rangeStats(L, "2026-11-01", ${JSON.stringify(TODAY_)}); return timeSpent(per, null, { L, c: { id: "study" } }); })()`);
    assert.deepEqual(inCat.parts.map(p => [p.h.id, p.m]), [["A", 50]]);
    const one = ev(`(() => { const L = [state.habits[0]]; const { per } = rangeStats(L, "2026-11-01", ${JSON.stringify(TODAY_)}); return timeSpent(per, L[0], { L, one: L[0] }); })()`);
    assert.deepEqual([one.total, one.parts], [50, []]);
    reset({ habits: [H({ id: "Q", name: "Q" })] });
    assert.deepEqual(ev(`(() => { const L = act(); const { per } = rangeStats(L, "2026-11-01", ${JSON.stringify(TODAY_)}); return timeSpent(per, null, { L }); })()`), { total: 0, missing: ["Q"], parts: [] });
});

test("timed minutes are placed in the period each entry started in; entries without a start time are counted apart; no timer entries gives nothing", () => {
    assert.deepEqual([ev(`periodIdx("04:59")`), ev(`periodIdx("05:00")`), ev(`periodIdx("12:00")`), ev(`periodIdx("23:30")`)], [0, 1, 2, 4]);
    const ent = { [TODAY_]: [{ t: "05:30", d: 1800 }, { t: "13:15", d: 2700 }, { t: "", d: 600, c: 1 }], "2026-10-01": [{ t: "09:00", d: 3600 }] };
    reset({ habits: [H({ id: "T", timer: true, type: "num", unit: "minutes", ent }), H({ id: "N", type: "num", unit: "minutes", ent: { [TODAY_]: [{ t: "09:00", d: 6000 }] } })] });
    const W = ev(`(() => { const { per } = rangeStats(act(), "2026-11-01", ${JSON.stringify(TODAY_)}); return timedByPeriod(per); })()`);
    assert.deepEqual([W.all, W.n, W.placed, W.unplaced], [85, 3, 75, 10]);   // the old day and the habit with no timer are not counted
    assert.deepEqual(W.parts.map(p => [p.period.id, p.index, p.m]), [["morning", 1, 30], ["afternoon", 2, 45]]);
    reset({ habits: [H({ id: "N", type: "num", unit: "minutes" })] });
    assert.equal(ev(`timedByPeriod(rangeStats(act(), "2026-11-01", ${JSON.stringify(TODAY_)}).per)`), null);
});

test("the roll-ups: a line for each category that has habits, the groups a scope lists, a group's streaks, a habit's numbers, the latest notes", () => {
    reset({ habits: [H({ id: "g", type: "group", name: "G" }), H({ id: "k1", parent: "g", done: days("2026-11-15", TODAY_) }), H({ id: "k2", parent: "g", done: days("2026-11-15", TODAY_) }), H({ id: "x", cat: "health", done: { [TODAY_]: 1 } })] });
    const per = ev(`rangeStats(act().filter(h => h.type !== "group"), "2026-11-01", ${JSON.stringify(TODAY_)}).per`);
    const R = ev(`categoryRollup(rangeStats(act().filter(h => h.type !== "group"), "2026-11-01", ${JSON.stringify(TODAY_)}).per)`);
    assert.deepEqual(R.map(r => [r.c.id, r.count, r.dn]), [["study", 2, 4], ["health", 1, 1]]);
    assert.equal(per.length, 3);
    const groups = ev("act().filter(h => h.type === 'group')");
    assert.deepEqual([ev(`groupsInScope({ g: {} }, ${JSON.stringify(groups)})`).length, ev(`groupsInScope({ c: { id: "health" } }, ${JSON.stringify(groups)})`).length, ev(`groupsInScope({}, ${JSON.stringify(groups)})`).length], [0, 0, 1]);
    const g = ev(`groupRollup(state.habits[0], "2026-11-01", ${JSON.stringify(TODAY_)})`);
    assert.deepEqual([g.count, g.streak, g.best], [2, 2, 2]);
    reset({ habits: [H({ id: "n", type: "num", unit: "minutes", done: { "2026-11-13": 30, "2026-11-14": 20, "2026-11-15": 40 }, notes: { "2026-11-01": "a", "2026-11-14": "b", "2026-11-15": "c" } }), H({ id: "w", freq: { t: "weekly", n: 3 } }), H({ id: "t", type: "time", target: "07:00", done: { [TODAY_]: "06:30" } }), H({ id: "t0", type: "time" })] });
    const line = id => ev(`habitStatLine(state.habits.find(h => h.id === ${JSON.stringify(id)}), stats(state.habits.find(h => h.id === ${JSON.stringify(id)}), "2026-11-01", ${JSON.stringify(TODAY_)}))`);
    assert.deepEqual(line("n").num, { total: 90, average: 30 });   // 3 logged days of 16: the average is per logged day
    assert.equal(line("w").weekly, true);
    assert.equal(line("w").freq, "3 days per week");
    assert.equal(line("t").time.n, 1);
    assert.equal("time" in line("t0"), false);
    assert.deepEqual(ev(`recentNoteDates(state.habits[0], 2)`), ["2026-11-15", "2026-11-14"]);
});

test("condition-weighted contextual stats qualify comparisons, weight low days, and stay non-diagnostic", () => {
    reset({
        habits: [H({
            id: "r",
            done: { "2026-11-10": 1, "2026-11-12": 1, "2026-11-13": 1, "2026-11-14": 1 },
        })],
    });
    const empty = ev(`conditionWeightedStats(rangeStats(act(), "2026-11-10", "2026-11-14").per, [])`);
    assert.equal(empty.evidence.loggedDays, 0);
    assert.equal(empty.confidence, "insufficient");
    assert.equal(empty.comparison, null);
    assert.equal(empty.nonDiagnostic, true);

    const moods = [
        { date: "2026-11-10", mood: 2, energy: 2 },
        { date: "2026-11-11", mood: 2, energy: 3 },
        { date: "2026-11-12", mood: 4, energy: 4 },
        { date: "2026-11-13", mood: 5, energy: 4 },
        { date: "2026-11-14", mood: 4, energy: 3 },
    ];
    const ctx = ev(`conditionWeightedStats(rangeStats(act(), "2026-11-10", "2026-11-14").per, ${JSON.stringify(moods)})`);
    assert.equal(ctx.evidence.loggedDays, 5);
    assert.equal(ctx.evidence.lowDays, 2);
    assert.equal(ctx.evidence.normalDays, 3);
    assert.equal(ctx.confidence, "tentative");
    assert.equal(ctx.comparison.lowPct, 50);
    assert.equal(ctx.comparison.normalPct, 100);
    assert.equal(ctx.rawPct, 80);
    assert.equal(ctx.weightedPct, 75);
    assert.match(ctx.summary, /not a diagnosis/i);
});
