import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    CALIBRATION_QUESTIONS,
    SUPPORT_AXES,
    applySupportFeedback,
    overrideSupportAxis,
    resetSupportModel,
    summarizeSupportHypotheses,
} from "../js/domain/support-preferences.js";

describe("support-preferences (COACH-003)", () => {
    it("starts neutral with no fixed personality types", () => {
        const summary = summarizeSupportHypotheses({});
        assert.equal(summary.hypotheses.length, SUPPORT_AXES.length);
        assert.equal(CALIBRATION_QUESTIONS.length, 4);
        assert.ok(summary.hypotheses.every(h => h.score === 0 && h.confidence === "Neutral default"));
        assert.ok(!summary.promptHint.toLowerCase().includes("type:"));
    });

    it("updates tentative hypotheses gradually from response feedback", () => {
        let model = applySupportFeedback({}, { axis: "directness", delta: 0.8, source: "feedback", note: "too gentle" });
        model = applySupportFeedback(model, { axis: "directness", delta: 0.8, source: "feedback" });
        let s = summarizeSupportHypotheses(model);
        let dir = s.hypotheses.find(h => h.id === "directness");
        assert.equal(dir.choice, "direct");
        assert.equal(dir.confidence, "Tentative");

        model = applySupportFeedback(model, { axis: "directness", delta: 0.8, source: "feedback" });
        s = summarizeSupportHypotheses(model);
        dir = s.hypotheses.find(h => h.id === "directness");
        assert.equal(dir.confidence, "Emerging");
    });

    it("lets explicit user corrections override prior feedback and marks them confirmed", () => {
        let model = applySupportFeedback({}, { axis: "directness", delta: 1, source: "feedback" });
        model = overrideSupportAxis(model, "directness", "gentle");
        const s = summarizeSupportHypotheses(model);
        const dir = s.hypotheses.find(h => h.id === "directness");
        assert.equal(dir.choice, "gentle");
        assert.equal(dir.confirmedByUser, true);
        assert.equal(dir.confidence, "Confirmed by you");
        assert.ok(s.promptHint.includes("never personality types"));
    });

    it("resets all hypotheses cleanly back to neutral defaults", () => {
        const model = resetSupportModel();
        const s = summarizeSupportHypotheses(model);
        assert.ok(s.hypotheses.every(h => h.score === 0 && h.evidenceCount === 0 && !h.confirmedByUser));
    });
});
