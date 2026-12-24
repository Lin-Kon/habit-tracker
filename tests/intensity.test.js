import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { state } from "#domain/state.js";
import {
    INTENSITY_TIERS,
    DEFAULT_INTENSITY,
    normalizeIntensity,
    getIntensityMeta,
    getIntensityAttributes,
    adjustToneForIntensity,
} from "#domain/intensity.js";
import { say } from "#domain/coach.js";
import {
    setGuidanceIntensity,
    setGuidanceIntensityLocked,
    resetGuidanceIntensity,
} from "#application/settings-commands.js";

beforeEach(() => {
    state.habits = [{ id: "h1", name: "Read", done: { "2026-12-20": 1 } }];
    state.profile = { name: "Alex", tone: "warm" };
    state.settings.guidanceIntensity = { tier: DEFAULT_INTENSITY, locked: false, updatedAt: null };
});

test("domain helpers normalize invalid state and expose tier metadata", () => {
    assert.deepEqual(INTENSITY_TIERS, ["supportive", "balanced", "challenging"]);
    assert.deepEqual(normalizeIntensity({}), { tier: "balanced", locked: false, updatedAt: null });
    assert.deepEqual(normalizeIntensity({ guidanceIntensity: { tier: "unknown", locked: 1 } }), {
        tier: "balanced",
        locked: true,
        updatedAt: null,
    });

    assert.deepEqual(getIntensityAttributes({ guidanceIntensity: { tier: "supportive" } }), {
        intensity: "supportive",
        visualPressure: "low",
        suppressCooling: true,
    });
    assert.deepEqual(getIntensityAttributes({ guidanceIntensity: { tier: "balanced" } }), {
        intensity: "balanced",
        visualPressure: "medium",
        suppressCooling: false,
    });
    assert.deepEqual(getIntensityAttributes({ guidanceIntensity: { tier: "challenging" } }), {
        intensity: "challenging",
        visualPressure: "high",
        suppressCooling: false,
    });
    assert.equal(getIntensityMeta("challenging").label, "Challenging");
});

test("tone adjusts per intensity tier without changing balanced default", () => {
    const base = "Base message";
    assert.equal(adjustToneForIntensity("rough", base, { guidanceIntensity: { tier: "balanced" } }), base);

    const supportive = adjustToneForIntensity("rough", base, { guidanceIntensity: { tier: "supportive" } });
    const challenging = adjustToneForIntensity("rough", base, { guidanceIntensity: { tier: "challenging" } });
    assert.notEqual(supportive, base);
    assert.notEqual(challenging, base);
    assert.notEqual(supportive, challenging);

    state.settings.guidanceIntensity = { tier: "supportive", locked: false, updatedAt: null };
    const s1 = say("back");
    state.settings.guidanceIntensity = { tier: "challenging", locked: false, updatedAt: null };
    const s2 = say("back");
    assert.notEqual(s1, s2);
});

test("settings commands select, lock, block when locked, and reset without erasing history", () => {
    const bad = setGuidanceIntensity("extreme");
    assert.equal(bad.ok, false);

    const sel = setGuidanceIntensity("challenging");
    assert.equal(sel.ok, true);
    assert.equal(state.settings.guidanceIntensity.tier, "challenging");
    assert.ok(state.settings.guidanceIntensity.updatedAt);

    const lock = setGuidanceIntensityLocked(true);
    assert.equal(lock.ok, true);
    assert.equal(lock.locked, true);

    const blocked = setGuidanceIntensity("supportive");
    assert.equal(blocked.ok, false);
    assert.equal(state.settings.guidanceIntensity.tier, "challenging");

    const forced = setGuidanceIntensity("supportive", { force: true });
    assert.equal(forced.ok, true);
    assert.equal(state.settings.guidanceIntensity.tier, "supportive");
    assert.equal(state.settings.guidanceIntensity.locked, true);

    const reset = resetGuidanceIntensity();
    assert.equal(reset.ok, true);
    assert.equal(state.settings.guidanceIntensity.tier, "balanced");
    assert.equal(state.settings.guidanceIntensity.locked, false);
    assert.equal(state.habits.length, 1);
    assert.equal(state.habits[0].done["2026-12-20"], 1);
});
