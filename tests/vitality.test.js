import { test } from "node:test";
import assert from "node:assert/strict";
import { VITALITY_STATES, earnedStreakShields, habitVitality, vitalityLabel } from "#domain/vitality.js";

test("earnedStreakShields awards one shield per 7 days of consistency", () => {
    assert.equal(earnedStreakShields(0), 0);
    assert.equal(earnedStreakShields(6), 0);
    assert.equal(earnedStreakShields(7), 1);
    assert.equal(earnedStreakShields(14), 2);
    assert.equal(earnedStreakShields(-3), 0);
});

test("habitVitality maps momentum across radiant, warm, cooling, and dormant", () => {
    assert.deepEqual(VITALITY_STATES, ["radiant", "warm", "cooling", "dormant"]);
    assert.equal(vitalityLabel("radiant"), "Radiant");

    const radiant = habitVitality(null, "2026-12-25", { streakDays: 7, doneToday: true, missedCount: 0 });
    assert.equal(radiant.state, "radiant");
    assert.equal(radiant.shields, 1);
    assert.equal(radiant.coolingSuppressed, false);

    const warm = habitVitality(null, "2026-12-25", { streakDays: 2, doneToday: false, missedCount: 0 });
    assert.equal(warm.state, "warm");
    assert.equal(warm.shields, 0);

    const cooling = habitVitality(null, "2026-12-25", { streakDays: 3, doneToday: false, missedCount: 1 });
    assert.equal(cooling.state, "cooling");
    assert.equal(cooling.rawState, "cooling");

    const dormant = habitVitality(null, "2026-12-25", { streakDays: 0, doneToday: false, missedCount: 2 });
    assert.equal(dormant.state, "dormant");
    assert.equal(dormant.rawState, "dormant");
});

test("supportive guidance intensity suppresses cooling and dormant visuals", () => {
    const supportive = { guidanceIntensity: { tier: "supportive" } };
    const suppressedCooling = habitVitality(null, "2026-12-25", {
        settings: supportive,
        streakDays: 2,
        doneToday: false,
        missedCount: 1,
    });
    assert.equal(suppressedCooling.rawState, "cooling");
    assert.equal(suppressedCooling.state, "warm");
    assert.equal(suppressedCooling.coolingSuppressed, true);

    const challenging = { guidanceIntensity: { tier: "challenging" } };
    const activeDormant = habitVitality(null, "2026-12-25", {
        settings: challenging,
        streakDays: 0,
        doneToday: false,
        missedCount: 2,
    });
    assert.equal(activeDormant.state, "dormant");
    assert.equal(activeDormant.coolingSuppressed, false);
});
