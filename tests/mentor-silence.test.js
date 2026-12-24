import { test } from "node:test";
import assert from "node:assert/strict";
import {
    DEFAULT_MENTOR_BOUNDARIES,
    familiarityStage,
    normalizeMentorBoundaries,
    resetMentorBoundaries,
    shouldMentorStaySilent,
} from "#domain/mentor-silence.js";

test("normalizeMentorBoundaries clamps values and resetMentorBoundaries returns defaults", () => {
    const b = normalizeMentorBoundaries({ deliberateSilence: false, silenceThreshold: 1.5, maxPromptsPerDay: 99 });
    assert.equal(b.deliberateSilence, false);
    assert.equal(b.quietWhenInFlow, true);
    assert.equal(b.silenceThreshold, 1);
    assert.equal(b.maxPromptsPerDay, 6);

    const reset = resetMentorBoundaries();
    assert.deepEqual(reset, DEFAULT_MENTOR_BOUNDARIES);
    assert.notEqual(reset, DEFAULT_MENTOR_BOUNDARIES);
});

test("familiarityStage maps closeness 1..10 cleanly", () => {
    assert.equal(familiarityStage(1).label, "New companion");
    assert.equal(familiarityStage(3).label, "Getting acquainted");
    assert.equal(familiarityStage(6).label, "Steady ally");
    assert.equal(familiarityStage(9).label, "Trusted confidant");
});

test("shouldMentorStaySilent respects Focus Mode, flow threshold, and user opt-out", () => {
    const focus = shouldMentorStaySilent({ focusActive: true, completionRate: 0.2 });
    assert.equal(focus.silent, true);
    assert.equal(focus.reason, "focus_mode");

    const inFlow = shouldMentorStaySilent({ completionRate: 0.9, streakDays: 2 });
    assert.equal(inFlow.silent, true);
    assert.equal(inFlow.reason, "in_flow");

    const streakFlow = shouldMentorStaySilent({ completionRate: 0.4, streakDays: 7 });
    assert.equal(streakFlow.silent, true);

    const off = shouldMentorStaySilent({
        focusActive: true,
        completionRate: 1,
        boundaries: { deliberateSilence: false },
    });
    assert.equal(off.silent, false);
    assert.equal(off.reason, "disabled");

    const avail = shouldMentorStaySilent({ completionRate: 0.3, streakDays: 2 });
    assert.equal(avail.silent, false);
    assert.equal(avail.reason, "available");
});
