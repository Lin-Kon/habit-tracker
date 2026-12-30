import test from "node:test";
import assert from "node:assert/strict";
import { benjaminiHochberg, compareProportions, wilsonInterval } from "#domain/intelligence/stat-bounds.js";
import { estimatePersonalState } from "#domain/intelligence/state-estimator.js";
import { recordBanditOutcome, selectContextualLever } from "#domain/intelligence/lever-bandit.js";
import { estimateOpenWindowMinutes, planMomentActions } from "#domain/intelligence/moment-planner.js";
import { queryEvidenceGraph } from "#domain/intelligence/evidence-graph.js";
import { simulateScenario } from "#domain/intelligence/counterfactual.js";
import { addDays } from "#domain/time-math.js";

test("stat-bounds enforces honest Wilson CI, non-overlapping comparison, and BH FDR", () => {
    const small = wilsonInterval(4, 5);
    assert.ok(small.lower < 0.45 && small.upper > 0.9, `Expected wide CI for 4/5, got ${small.lower}-${small.upper}`);

    const cmpSmall = compareProportions({ id: "a", k: 4, n: 5 }, { id: "b", k: 2, n: 5 });
    assert.equal(cmpSmall.verdict, "overlapping");
    assert.equal(cmpSmall.winner, null);

    const cmpLarge = compareProportions({ id: "a", k: 46, n: 50 }, { id: "b", k: 15, n: 50 });
    assert.equal(cmpLarge.verdict, "clear_leader");
    assert.equal(cmpLarge.winner, "a");

    const fdr = benjaminiHochberg([
        { id: "sig", pValue: 0.005 },
        { id: "noise1", pValue: 0.25 },
        { id: "noise2", pValue: 0.6 },
        { id: "noise3", pValue: 0.8 },
    ], 0.15);
    assert.equal(fdr.find(t => t.id === "sig").accepted, true);
    assert.equal(fdr.find(t => t.id === "noise1").accepted, false);
});

test("state-estimator differentiates burnout_risk from selective_avoidance and in_flow", () => {
    const today = "2026-12-30";
    const mkDailyHabit = (id, name, fn) => {
        const done = {};
        for (let i = 0; i < 40; i += 1) {
            const d = addDays(today, -i);
            if (fn(i)) { done[d] = 1; }
        }
        return { id, name, type: "yes", freq: { t: "daily" }, created: addDays(today, -45), done };
    };

    // 1. Selective avoidance: 3 habits steady, 1 habit suddenly dropped for 7 days
    const selective = estimatePersonalState({
        habits: [
            mkDailyHabit("h1", "Walk", () => true),
            mkDailyHabit("h2", "Water", () => true),
            mkDailyHabit("h3", "Sleep", () => true),
            mkDailyHabit("h4", "Deep Study", i => i >= 8),
        ],
    }, { today });
    assert.equal(selective.regime, "selective_avoidance");
    assert.equal(selective.selectiveHabits[0].id, "h4");

    // 2. Burnout risk: all 4 habits dropped across the last week
    const burnout = estimatePersonalState({
        habits: [
            mkDailyHabit("h1", "Walk", i => i >= 7),
            mkDailyHabit("h2", "Water", i => i >= 7),
            mkDailyHabit("h3", "Sleep", i => i >= 7),
            mkDailyHabit("h4", "Read", i => i >= 7),
        ],
    }, { today });
    assert.equal(burnout.regime, "burnout_risk");
    assert.equal(burnout.recommendedTier, "supportive");

    // 3. In flow: high steady pace
    const flow = estimatePersonalState({
        habits: [
            mkDailyHabit("h1", "Walk", () => true),
            mkDailyHabit("h2", "Read", () => true),
        ],
    }, { today });
    assert.equal(flow.regime, "in_flow");
    assert.equal(flow.shouldSilence, true);
    assert.equal(flow.sparkline14d.length, 14);
});

test("contextual Beta-Bernoulli bandit adapts under forgetting and enforces burnout safety mask", () => {
    const ctx = { intensityTier: "balanced", energyBucket: "steady", regime: "steady" };
    let b = {};
    // Train curiosity to win, ego to lose
    for (let i = 0; i < 8; i += 1) {
        const d = addDays("2026-12-01", i);
        b = recordBanditOutcome(b, { lever: "curiosity", converted: true, context: ctx, dateKey: d });
        b = recordBanditOutcome(b, { lever: "ego", converted: false, context: ctx, dateKey: d });
    }
    const pick1 = selectContextualLever(b, { context: ctx, dateKey: "2026-12-12" });
    assert.equal(pick1.chosen.lever, "curiosity");

    // Distribution shift: curiosity stops working, identity starts working
    for (let i = 0; i < 20; i += 1) {
        const d = addDays("2026-12-12", i);
        b = recordBanditOutcome(b, { lever: "curiosity", converted: false, context: ctx, dateKey: d });
        b = recordBanditOutcome(b, { lever: "identity", converted: true, context: ctx, dateKey: d });
    }
    const pick2 = selectContextualLever(b, { context: ctx, dateKey: "2027-01-05" });
    assert.equal(pick2.chosen.lever, "identity", "Forgetting factor must adapt after regime shift");

    // Hard safety mask during burnout_risk / rest day
    const safePick = selectContextualLever(
        { ...b, pinnedLever: "ego" },
        { context: { intensityTier: "challenging", energyBucket: "low", regime: "burnout_risk" }, dateKey: "2027-01-05" },
    );
    assert.equal(safePick.safetyMaskActive, true);
    assert.ok(safePick.chosen.lever !== "ego" && safePick.chosen.lever !== "loss_aversion");
});

test("moment-planner respects routine blocks, bufferPct, and returns effort-tiered picks", () => {
    const win = estimateOpenWindowMinutes(10 * 60, {
        blocks: [{ label: "Standup", start: "10:30", end: "11:00", kind: "busy" }],
        bufferPct: 20,
    });
    assert.equal(win.minutes, 24);

    const plan = planMomentActions({
        dateKey: "2026-12-30",
        nowMinutes: 10 * 60,
        energyLevel: "steady",
        habits: [{ id: "h1", name: "Stretch", freq: { t: "daily" }, estMinutes: 10, done: {} }],
        tasks: [{ id: "t1", title: "Write chapter", status: "open", dueAt: "2026-12-29T09:00:00Z", estMinutes: 20, priority: "high" }],
        routine: { blocks: [{ label: "Call", start: "10:30", end: "11:00", kind: "busy" }], bufferPct: 10 },
    });
    assert.ok(plan.tiers.micro);
    assert.ok(plan.tiers.now);
    assert.ok(plan.tiers.deep);
    assert.ok(plan.tiers.rest);
    assert.ok(plan.tiers.now.why.length >= 1);
});

test("evidence-graph performs 2-hop spread, Banglish alias folding, and strict Vault/external privacy isolation", () => {
    const sample = {
        settings: { goals: [{ id: "g1", title: "Read deeply every morning" }] },
        habits: [{ id: "h1", name: "Morning book habit", goalId: "g1", purpose: "Quiet start", done: {} }],
        knowledgeBank: [{ id: "k1", title: "Active recall cards", summary: "Spaced retrieval practice", goalId: "g1", tags: ["learning"] }],
        moodLogs: [{ id: "m1", date: "2026-12-29", mood: 2, energy: 2, tags: ["tired"] }],
        reflections: { "2026-12-29": "SECRET_VAULT_TEXT_XYZ" },
        account: { shareSlices: { habits: false, goals: true, mood: false, reflections: false } },
    };

    // Banglish query "porashona" finds reading/book goal AND spreads via graph to k1 ("Active recall cards")
    const banglish = queryEvidenceGraph("porashona", sample, { scope: "local", vaultLocked: true, limit: 5, nowMs: Date.parse("2026-12-30T12:00:00Z") });
    assert.ok(banglish.items.some(i => i.id === "g1" || i.id === "h1"));
    assert.ok(banglish.items.some(i => i.id === "k1"), "Graph propagation should pull linked knowledgeBank note");
    assert.ok(!JSON.stringify(banglish).includes("SECRET_VAULT_TEXT_XYZ"), "Locked vault reflection must NEVER leak");

    // External AI privacy membrane respects shareSlices
    const ext = queryEvidenceGraph("Morning book habit tired", sample, { scope: "external_ai", vaultLocked: true, limit: 5 });
    assert.ok(!ext.items.some(i => i.slice === "habits"), "shareSlices.habits=false must block habits externally");
    assert.ok(!ext.items.some(i => i.slice === "mood"), "shareSlices.mood=false must block mood externally");
    assert.ok(!JSON.stringify(ext).includes("SECRET_VAULT_TEXT_XYZ"));
});

test("counterfactual simulator guarantees rest days deepen roots and never erase history", () => {
    const sim = simulateScenario({
        habits: [{ id: "h1", name: "Run", estMinutes: 25 }, { id: "h2", name: "Read", estMinutes: 20 }],
        garden: { water: 5, roots: 1, stage: 1, rootDays: ["2026-12-20"] },
        routine: { blocks: [], bufferPct: 15 },
    }, { kind: "rest_days", days: 3 }, { today: "2026-12-30", nowMs: Date.parse("2026-12-30T10:00:00Z") });

    assert.ok(sim.projected.rootDepth >= sim.baseline.rootDepth);
    assert.ok(sim.projected.dailyMinutes < sim.baseline.dailyMinutes);
    assert.ok(sim.projected.burnoutDelta < 0);
    assert.ok(sim.guarantees.includes("Roots never shrink"));
});
