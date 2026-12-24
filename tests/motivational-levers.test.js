import { test } from "node:test";
import assert from "node:assert/strict";
import {
    MOTIVATIONAL_LEVERS,
    detectIntensityShift,
    interruptForMissedDays,
    normalizeLeverLedger,
    pickBestLever,
    recordLeverOutcome,
} from "#domain/motivational-levers.js";

test("recordLeverOutcome and pickBestLever track local prompt conversion", () => {
    assert.equal(MOTIVATIONAL_LEVERS.length, 4);
    let ledger = normalizeLeverLedger({});
    ledger = recordLeverOutcome(ledger, "ego", false);
    ledger = recordLeverOutcome(ledger, "curiosity", true);
    ledger = recordLeverOutcome(ledger, "curiosity", true);
    ledger = recordLeverOutcome(ledger, "loss_aversion", true);
    ledger = recordLeverOutcome(ledger, "loss_aversion", false);

    assert.equal(ledger.curiosity.shown, 2);
    assert.equal(ledger.curiosity.converted, 2);
    assert.equal(ledger.curiosity.rate, 1);
    assert.equal(ledger.loss_aversion.rate, 0.5);
    assert.equal(pickBestLever(ledger), "curiosity");
});

test("interruptForMissedDays rotates Day 1, Day 2, and Day 3+ interrupts", () => {
    assert.equal(interruptForMissedDays(0), null);
    assert.equal(interruptForMissedDays(1).key, "visual_cooling");
    assert.equal(interruptForMissedDays(2).key, "micro_rep");
    assert.equal(interruptForMissedDays(3).key, "anchor_prompt");
    assert.equal(interruptForMissedDays(6).key, "anchor_prompt");
});

test("detectIntensityShift separates global burnout from selective avoidance", () => {
    const burnout = detectIntensityShift({ dueCount: 5, missedCount: 4 });
    assert.equal(burnout.tier, "supportive");
    assert.equal(burnout.reason, "global_burnout");

    const avoidance = detectIntensityShift({ dueCount: 5, missedCount: 1, selectiveAvoidanceCount: 3 });
    assert.equal(avoidance.tier, "challenging");
    assert.equal(avoidance.reason, "selective_avoidance");

    const steady = detectIntensityShift({ dueCount: 5, missedCount: 1, selectiveAvoidanceCount: 0 });
    assert.equal(steady.tier, null);
    assert.equal(steady.reason, "steady");
});
