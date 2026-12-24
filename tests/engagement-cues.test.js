import { test } from "node:test";
import assert from "node:assert/strict";
import { ENDOWED_START_PCT, dailyClosureLabel, normalizeCue, onboardingProgressPct } from "#domain/engagement-cues.js";

test("onboardingProgressPct starts at 15% endowed progress and finishes at 100%", () => {
    assert.equal(ENDOWED_START_PCT, 15);
    assert.equal(onboardingProgressPct(0, 6), 15);
    assert.ok(onboardingProgressPct(0, 6) >= 10 && onboardingProgressPct(0, 6) <= 20);
    assert.ok(onboardingProgressPct(3, 6) > 50 && onboardingProgressPct(3, 6) < 70);
    assert.equal(onboardingProgressPct(6, 6), 100);
    assert.equal(onboardingProgressPct(9, 6), 100);
    assert.equal(onboardingProgressPct(-2, 6), 15);
});

test("dailyClosureLabel reports remaining habits or completion", () => {
    assert.equal(dailyClosureLabel(0, 0), "");
    assert.equal(dailyClosureLabel(2, 5), "3 left today");
    assert.equal(dailyClosureLabel(4, 5), "1 left today");
    assert.equal(dailyClosureLabel(5, 5), "All done today");
});

test("normalizeCue trims whitespace and caps length", () => {
    assert.equal(normalizeCue("  After coffee, meditate  "), "After coffee, meditate");
    assert.equal(normalizeCue(""), "");
    assert.equal(normalizeCue("x".repeat(200)).length, 140);
});
