import { test } from "node:test";
import assert from "node:assert/strict";
import { reset, H } from "./helpers.js";
import { state } from "#domain/state.js";
import { onSave } from "#domain/core.js";
import { onCommit } from "#application/commit.js";
import { buildPlan } from "#domain/coach.js";
import * as G from "#application/guide-commands.js";

let saves = 0, commits = 0;
onSave(() => saves++);
onCommit(() => commits++);
/* Runs a command and says how many times it saved and how many times it asked the screen to redraw. A commit saves too. */
const tally = fn => { saves = 0; commits = 0; const result = fn(); return { result, saves, commits }; };
const answers = o => ({ name: "Sam", age: "23-29", role: "work", focus: ["move"], rel: "", kids: "", money: "", tone: "steady", ...o });

test("finishing the questionnaire keeps the answers as the profile, dates it, turns the coach on and redraws once", () => {
    reset({});
    state.settings.coachOn = false; state.settings.promptSeen = false;
    const t = tally(() => G.saveProfile(answers()));
    assert.deepEqual([t.result, t.commits], [{ ok: true }, 1]);
    assert.deepEqual(state.settings.profile, { ...answers(), at: "2026-11-16" });
    assert.deepEqual([state.settings.coachOn, !!state.settings.promptSeen], [true, true]);
});

test("no focus chosen means movement, sleep and calm; no tone means warm", () => {
    reset({});
    G.saveProfile(answers({ focus: [], tone: "" }));
    assert.deepEqual(state.settings.profile.focus, ["move", "sleep", "mind"]);
    assert.equal(state.settings.profile.tone, "warm");
});

test("stopping the questionnaire hides the first-run prompt and redraws once", () => {
    reset({});
    state.settings.promptSeen = false;
    assert.equal(tally(() => G.dismissQuestionnaire()).commits, 1);
    assert.equal(state.settings.promptSeen, true);
});

test("a suggestion becomes a habit that remembers it; a used name gives no habit but still redraws; an unknown suggestion changes nothing", () => {
    reset({});
    const t = tally(() => G.addPlanStep("m_walk"));
    assert.deepEqual([t.result.ok, t.result.habit.step, t.commits], [true, "m_walk", 1]);
    assert.equal(state.settings.plan.m_walk, t.result.habit.id);
    const again = tally(() => G.addPlanStep("m_walk"));
    assert.deepEqual([again.result.ok, again.result.habit, again.commits], [true, null, 1]);   // kept: the page redrew before too
    assert.equal(state.habits.filter(h => h.step === "m_walk").length, 1);
    reset({ habits: [H({ id: "a" })] });
    const none = tally(() => G.addPlanStep("nope"));
    assert.deepEqual([none.result, none.saves, none.commits, state.habits.length], [{ ok: false }, 0, 0, 1]);
});

test("add everything adds each visible suggestion once, leaves hidden ones and existing ones, counts them, and redraws once", () => {
    reset({});
    state.settings.profile = answers({ focus: ["move", "food"] });
    const plan = buildPlan(state.settings.profile);
    assert.ok(plan.length >= 3);
    state.settings.plan = { [plan[0].id]: "skip" };
    G.addPlanStep(plan[1].id);
    const t = tally(() => G.addAllPlanSteps());
    assert.deepEqual([t.result, t.commits], [{ ok: true, added: plan.length - 2 }, 1]);
    assert.equal(state.habits.some(h => h.step === plan[0].id), false);
    assert.equal(state.habits.filter(h => h.step === plan[1].id).length, 1);
    assert.equal(G.addAllPlanSteps().added, 0);
});

test("hiding a suggestion and showing it again", () => {
    reset({});
    assert.equal(tally(() => G.skipPlanStep("m_walk")).commits, 1);
    assert.equal(state.settings.plan.m_walk, "skip");
    assert.equal(tally(() => G.unskipPlanStep("m_walk")).commits, 1);
    assert.equal("m_walk" in state.settings.plan, false);
});

test("removing the profile clears the guidance data and nothing else, and leaves saving to destroy()", () => {
    reset({ habits: [H({ id: "a" })] });
    Object.assign(state.settings, { profile: answers(), plan: { x: 1 }, reflections: { d: "r" }, rough: { d: 1 }, rest: { d: ["a"] }, goals: [{ id: "g" }], coachOn: true });
    const t = tally(() => G.removeProfile());
    assert.deepEqual([t.saves, t.commits], [0, 0]);
    assert.deepEqual([state.settings.profile, state.settings.plan, state.settings.reflections, state.settings.rough, state.settings.rest], [null, {}, {}, {}, {}]);
    assert.deepEqual([state.habits.length, state.settings.goals.length, state.settings.coachOn], [1, 1, true]);
});

test("add everything does not add a suggestion again after its habit was renamed, and does not count a suggestion whose name an unrelated habit already uses", () => {
    reset({ habits: [H({ id: "x", name: "Drink water" })] });                 // not made from the suggestion, but it takes the name
    state.settings.profile = answers({ focus: ["move", "food"] });
    G.addPlanStep("m_walk");
    state.habits.find(h => h.step === "m_walk").name = "My own walk";         // renamed: only its step id still says where it came from
    const plan = buildPlan(state.settings.profile);
    assert.ok(plan.some(s => s.id === "f_water") && plan.some(s => s.id === "m_walk"));
    const r = G.addAllPlanSteps();
    assert.equal(state.habits.filter(h => h.step === "m_walk").length, 1);
    assert.equal(state.habits.filter(h => h.name === "Drink water").length, 1);
    assert.equal(r.added, plan.length - 2);
});
