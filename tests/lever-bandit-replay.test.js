import test from "node:test";
import assert from "node:assert/strict";
import { state } from "#domain/state.js";
import {
    bucketContext,
    recordBanditOutcome,
    selectContextualLever,
} from "#domain/intelligence/lever-bandit.js";
import { dispatch, resetDispatcher } from "#application/dispatcher.js";
import { registerAllCommands } from "#application/register-commands.js";
import { reset } from "./helpers.js";

test("discounted contextual bandit adapts cleanly to a non-stationary preference shift", () => {
    const ctx = { intensityTier: "balanced", energyBucket: "steady", regime: "steady" };
    const bKey = bucketContext(ctx);
    let bandit = {};

    // Phase 1: ego strongly outperforms curiosity.
    for (let i = 0; i < 40; i += 1) {
        const d = `2026-10-${String((i % 28) + 1).padStart(2, "0")}`;
        bandit = recordBanditOutcome(bandit, { lever: "ego", converted: i % 10 !== 0, context: ctx, dateKey: d, gamma: 0.9 });
        bandit = recordBanditOutcome(bandit, { lever: "curiosity", converted: i % 10 === 0, context: ctx, dateKey: d, gamma: 0.9 });
    }
    const phase1Ego = bandit.buckets[bKey].ego;
    const phase1Cur = bandit.buckets[bKey].curiosity;
    assert.ok(phase1Ego.alpha / (phase1Ego.alpha + phase1Ego.beta) > phase1Cur.alpha / (phase1Cur.alpha + phase1Cur.beta));

    // Phase 2: user preference shifts — curiosity now strongly outperforms ego.
    for (let i = 0; i < 40; i += 1) {
        const d = `2026-12-${String((i % 28) + 1).padStart(2, "0")}`;
        bandit = recordBanditOutcome(bandit, { lever: "ego", converted: i % 10 === 0, context: ctx, dateKey: d, gamma: 0.9 });
        bandit = recordBanditOutcome(bandit, { lever: "curiosity", converted: i % 10 !== 0, context: ctx, dateKey: d, gamma: 0.9 });
    }
    const phase2Ego = bandit.buckets[bKey].ego;
    const phase2Cur = bandit.buckets[bKey].curiosity;
    assert.ok(phase2Cur.alpha / (phase2Cur.alpha + phase2Cur.beta) > phase2Ego.alpha / (phase2Ego.alpha + phase2Ego.beta));
});

test("burnout and rest-day safety masking blocks ego and loss_aversion even when highest-scoring or pinned", () => {
    const burnoutCtx = { intensityTier: "challenging", energyBucket: "low", regime: "burnout_risk" };
    let bandit = { pinnedLever: "ego" };
    for (let i = 0; i < 25; i += 1) {
        bandit = recordBanditOutcome(bandit, { lever: "ego", converted: true, context: burnoutCtx, dateKey: "2026-12-01" });
        bandit = recordBanditOutcome(bandit, { lever: "loss_aversion", converted: true, context: burnoutCtx, dateKey: "2026-12-01" });
    }

    const duringBurnout = selectContextualLever(bandit, { context: burnoutCtx, dateKey: "2026-12-30", isRestDay: false });
    assert.equal(duringBurnout.safetyMaskActive, true);
    assert.notEqual(duringBurnout.chosen.lever, "ego");
    assert.notEqual(duringBurnout.chosen.lever, "loss_aversion");

    const duringRest = selectContextualLever(bandit, {
        context: { intensityTier: "balanced", energyBucket: "steady", regime: "steady" },
        dateKey: "2026-12-30",
        isRestDay: true,
    });
    assert.equal(duringRest.safetyMaskActive, true);
    assert.notEqual(duringRest.chosen.lever, "ego");
    assert.notEqual(duringRest.chosen.lever, "loss_aversion");
});

test("intelligence and bottom-pager settings mutate exclusively through dispatcher commands", () => {
    reset();
    resetDispatcher();
    registerAllCommands();

    try {
        const rec = dispatch("intelligence/recordLeverOutcome", {
            lever: "curiosity",
            converted: true,
            context: { intensityTier: "balanced", energyBucket: "steady", regime: "steady" },
            dateKey: "2026-12-30",
        });
        assert.equal(rec.ok, true);
        assert.equal(state.settings.intelligence.leverBandit.totalObservations, 1);

        const pin = dispatch("intelligence/toggleLeverPin", { lever: "curiosity" });
        assert.equal(pin.ok, true);
        assert.equal(state.settings.intelligence.leverBandit.pinnedLever, "curiosity");

        const mute = dispatch("intelligence/toggleLeverMute", { lever: "curiosity" });
        assert.equal(mute.ok, true);
        assert.equal(state.settings.intelligence.leverBandit.pinnedLever, null);
        assert.deepEqual(state.settings.intelligence.leverBandit.mutedLevers, ["curiosity"]);

        const rst = dispatch("intelligence/resetLeverBandit");
        assert.equal(rst.ok, true);
        assert.equal(state.settings.intelligence.leverBandit.totalObservations, 0);

        const consent = dispatch("intelligence/setSleepAnalysisConsent", { consentGranted: true, pausedUntil: "2027-01-02" });
        assert.equal(consent.ok, true);
        assert.deepEqual(state.settings.intelligence.sleepAnalysis, { consentGranted: true, pausedUntil: "2027-01-02" });

        const pager = dispatch("settings/setBottomPager", { enabled: false });
        assert.equal(pager.ok, true);
        assert.equal(state.settings.showBottomPager, false);
    } finally {
        resetDispatcher();
    }
});
