import { test } from "node:test";
import assert from "node:assert/strict";
import { ev, reset, H } from "./helpers.js";
import { state } from "#domain/state.js";
import { onSave } from "#domain/core.js";
import { onCommit } from "#application/commit.js";
import * as S from "#application/settings-commands.js";

let saves = 0, commits = 0;
onSave(() => saves++);
onCommit(() => commits++);
/* Runs a command and says how many times it saved and how many times it asked the screen to redraw. A commit saves too. */
const tally = fn => { saves = 0; commits = 0; const result = fn(); return { result, saves, commits }; };
const cat = id => state.cats.find(c => c.id === id);

test("the preferences keep what was chosen as numbers, and each redraws the screen", () => {
    reset({});
    for (const run of [() => S.setWeekStart("6"), () => S.setWeekend("6,0"), () => S.setRollover("3"), () => S.setGraceMax("7")])
        {assert.equal(tally(run).commits, 1);}
    assert.deepEqual([state.settings.weekStart, state.settings.weekend, state.settings.rollover, state.settings.grace.max], [6, [6, 0], 3, 7]);
});

test("changing how long timer entries keep their start times merges older ones, and says whether the number went down", () => {
    const old = ev(`addDays(TODAY(), -40)`), now = ev("TODAY()");
    reset({ habits: [H({ id: "t", type: "num", unit: "minutes", timer: true, ent: { [old]: [{ t: "09:00", d: 600 }, { t: "10:00", d: 300 }], [now]: [{ t: "09:30", d: 900 }] } })] });
    state.settings.keepDays = undefined;
    assert.deepEqual(S.setKeepDays("90"), { ok: true, shrunk: false });        // 30 was the default
    assert.equal(state.habits[0].ent[old].length, 2);
    assert.deepEqual(S.setKeepDays("7"), { ok: true, shrunk: true });
    assert.deepEqual(S.setKeepDays("7"), { ok: true, shrunk: false });         // the same number again is not "went down"
    assert.deepEqual(state.habits[0].ent[old], [{ t: "", d: 900, c: 1 }]);      // one total for the day
    assert.deepEqual(state.habits[0].ent[now], [{ t: "09:30", d: 900 }]);       // recent entries keep their start time
});

test("the coach: a tone is kept, the switch turns it off first when it was never set, then on and off, and the other switches are kept", () => {
    reset({});
    state.settings.profile = { name: "Sam", tone: "warm" };
    S.setCoachTone("friend"); assert.equal(state.settings.profile.tone, "friend");
    state.settings.coachOn = undefined;
    S.toggleCoach(); assert.equal(state.settings.coachOn, false);
    S.toggleCoach(); assert.equal(state.settings.coachOn, true);
    S.toggleCoach(); assert.equal(state.settings.coachOn, false);
    S.setPrompts(false); S.setNotifications(true);
    assert.deepEqual([state.settings.prompts, state.settings.notify], [false, true]);
});

test("accessibility: switches stay on or off, motion keeps its word, text size is a number; an unknown setting is refused", () => {
    reset({});
    state.settings.a11y = undefined;
    S.setAccessibility("contrast", true); S.setAccessibility("motion", "reduce"); S.setAccessibility("text", "115"); S.setAccessibility("patterns", false); S.setAccessibility("dyslexic", true);
    assert.deepEqual(state.settings.a11y, { contrast: true, motion: "reduce", text: 115, patterns: false, dyslexic: true });
    const before = JSON.stringify(state.settings.a11y);
    assert.deepEqual(tally(() => S.setAccessibility("colour", "x")), { result: { ok: false }, saves: 0, commits: 0 });
    assert.equal(JSON.stringify(state.settings.a11y), before);
});

test("holidays: the two countries, a holiday switched off and on, and a typed date that only counts in its own year", () => {
    reset({});
    state.settings.place = undefined;
    S.setPlace("country", "BD"); S.setPlace("home", "US");
    assert.deepEqual(state.settings.place, { country: "BD", home: "US" });
    S.setHolidayOn("BD|lang", false); assert.equal(state.settings.holOff["BD|lang"], 1);
    S.setHolidayOn("BD|lang", true); assert.equal("BD|lang" in state.settings.holOff, false);
    S.setHolidayDate("BD|eid|2026", "2026-03-20"); assert.equal(state.settings.holOverride["BD|eid|2026"], "2026-03-20");
    S.setHolidayDate("BD|eid|2026", "2025-03-20"); assert.equal("BD|eid|2026" in state.settings.holOverride, false);   // wrong year
    S.setHolidayDate("BD|eid|2026", "2026-03-21"); S.setHolidayDate("BD|eid|2026", ""); assert.equal("BD|eid|2026" in state.settings.holOverride, false);
});

test("times of day: a name must be there and unused, a start must leave each period at least 30 minutes; a refusal says why and what to show again", () => {
    reset({});
    assert.deepEqual(S.setPeriodField(1, "name", "  Early "), { ok: true });
    assert.equal(state.settings.periods[1].name, "Early");
    assert.deepEqual(S.setPeriodField(1, "name", ""), { ok: false, error: "A period needs a name.", restore: "Early" });
    const taken = S.setPeriodField(1, "name", "evening");
    assert.match(taken.error, /already used by another time of day/);
    assert.equal(taken.restore, "Early");
    assert.deepEqual(S.setPeriodField(2, "from", "13:00"), { ok: true });
    assert.equal(state.settings.periods[1].to, "13:00");                    // the period before it now ends where this one starts
    for (const bad of ["05:10", "20:50"]) {
        const r = S.setPeriodField(2, "from", bad);
        assert.deepEqual([r.ok, r.restore], [false, "13:00"], bad);
        assert.match(r.error, /must start between/);
    }
    assert.match(S.setPeriodField(0, "from", "01:00").error, /always starts at 00:00/);
    assert.deepEqual([S.setPeriodField(9, "name", "x"), S.setPeriodField(1, "colour", "x")], [{ ok: false }, { ok: false }]);
});

test("a category's name must be there and unused (its own name is fine); its colour is kept; a refusal puts the old name back; typing saves without a redraw", () => {
    reset({});
    const name = cat("study").name;
    assert.deepEqual(S.setCategoryField("study", "name", "  "), { ok: false, error: "A category needs a name.", restore: name });
    const taken = S.setCategoryField("study", "name", ` ${cat("work").name.toUpperCase()} `);
    assert.equal(taken.ok, false);
    assert.match(taken.error, /already exists/);
    assert.equal(taken.restore, name);
    assert.equal(cat("study").name, name);
    assert.deepEqual(tally(() => S.setCategoryField("study", "name", name.toUpperCase())), { result: { ok: true }, saves: 1, commits: 0 });
    assert.deepEqual(tally(() => S.setCategoryField("study", "color", "#112233")), { result: { ok: true }, saves: 1, commits: 0 });
    assert.equal(cat("study").color, "#112233");
    assert.equal(tally(() => S.setCategoryIcon("study", "🎯")).commits, 1);
    assert.equal(cat("study").icon, "🎯");
    assert.deepEqual([S.setCategoryIcon("nope", "x"), S.setCategoryField("nope", "name", "x")], [{ ok: false }, { ok: false }]);
});

test("a new category needs a name nobody uses; it gets the next colour and a folder icon", () => {
    reset({});
    const n = state.cats.length;
    assert.deepEqual(S.addCategory("  "), { ok: false, error: "Enter a name for the category." });
    assert.match(S.addCategory(cat("work").name.toLowerCase()).error, /A category named “.+” already exists\. Category names must be different\./);
    assert.equal(state.cats.length, n);
    assert.equal(tally(() => S.addCategory("  Reading club ")).commits, 1);
    const c = state.cats.at(-1);
    assert.deepEqual([c.name, c.icon, c.color, c.id.startsWith("c")], ["Reading club", "📁", ev(`PAL[${n} % PAL.length]`), true]);
});

test("deleting a category moves its habits to the first one left, and the last category cannot be deleted", () => {
    reset({ habits: [H({ id: "a", cat: "work" }), H({ id: "b", cat: "work" }), H({ id: "c", cat: "health" })] });
    assert.equal(S.canDeleteCategory(), true);
    assert.equal(tally(() => S.deleteCategory("work")).commits, 1);
    assert.equal(cat("work"), undefined);
    assert.deepEqual(state.habits.map(h => h.cat), ["study", "study", "health"]);
    S.deleteCategory("study");                                              // the first one: its habits go to the next one, not to itself
    assert.deepEqual(state.habits.map(h => h.cat), ["self", "self", "health"]);
    state.cats = [state.cats[0]];
    assert.equal(S.canDeleteCategory(), false);
    assert.deepEqual(tally(() => S.deleteCategory("study")), { result: { ok: false }, saves: 0, commits: 0 });
    assert.equal(state.cats.length, 1);
});

test("a daily limit for a category is kept when above zero and removed otherwise", () => {
    reset({});
    state.settings.budgets = undefined;
    S.setBudget("study", "120"); assert.equal(state.settings.budgets.study, 120);
    S.setBudget("study", "0"); assert.equal("study" in state.settings.budgets, false);
    S.setBudget("work", "45.5"); S.setBudget("work", "-5"); S.setBudget("work", ""); assert.equal("work" in state.settings.budgets, false);
});

test("off days: a date or a range of up to 31 days within the next year; each refusal says why; the days are saved with their kind and name", () => {
    reset({});
    const day = n => ev(`addDays(TODAY(), ${n})`);
    assert.equal(S.addOffDays("", "", "off", "").error, "Pick a date.");
    assert.equal(S.addOffDays(day(3), "", "off", "").error, "Pick an end date.");
    assert.equal(S.addOffDays(day(5), day(4), "off", "").error, "The end date must be after the start date.");
    assert.equal(S.addOffDays(day(367), day(367), "off", "").error, "Pick dates within the next year.");
    assert.equal(S.addOffDays(day(10), day(41), "off", "").error, "A range can be up to 31 days.");
    assert.deepEqual(state.settings.days, {});
    assert.equal(tally(() => S.addOffDays(day(366), day(366), "off", "")).result.count, 1);   // exactly a year ahead is allowed
    const r = tally(() => S.addOffDays(day(10), day(40), "holiday", "Trip"));
    assert.deepEqual([r.result, r.commits], [{ ok: true, count: 31 }, 1]);
    assert.deepEqual(state.settings.days[day(10)], { n: "Trip", k: "holiday" });
});

test("an off day can be removed, and the Log's button makes a day off or a working day again", () => {
    reset({});
    const d = ev(`addDays(TODAY(), 2)`);
    S.addOffDays(d, d, "holiday", "Trip");
    assert.equal(tally(() => S.removeOffDay(d)).commits, 1);
    assert.equal(d in state.settings.days, false);
    S.toggleOffDay(d); assert.equal(state.settings.days[d].k, "off");
    S.toggleOffDay(d); assert.equal(d in state.settings.days, false);
});


test("accessibility theme and accent presets are stored and commit", () => {
    reset({});
    assert.equal(tally(() => S.setAccessibility("theme", "dark")).commits, 1);
    assert.equal(state.settings.a11y.theme, "dark");
    assert.equal(S.setAccessibility("accent", "ocean").ok, true);
    assert.equal(state.settings.a11y.accent, "ocean");
    assert.equal(S.setAccessibility("unknown", "x").ok, false);
});

test("sleep schedule settings update start, end, and visibility", () => {
    reset({});
    assert.equal(tally(() => S.setSleep("start", "23:30")).commits, 1);
    S.setSleep("end", "07:30");
    S.setSleep("on", false);
    assert.deepEqual(
        [state.settings.sleep.start, state.settings.sleep.end, state.settings.sleep.on],
        ["23:30", "07:30", false]
    );
    S.setSleep("invalid", "12:00");
    assert.equal(state.settings.sleep.invalid, undefined);
});

test("category color rejects CSS injection payloads and keeps the existing color", () => {
    reset({});
    S.setCategoryField("study", "color", "#112233");
    S.setCategoryField("study", "color", "#112233;background-image:url(https://evil.example)");
    assert.equal(cat("study").color, "#112233");
});
