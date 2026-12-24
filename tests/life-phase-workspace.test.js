import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    PHASE_PRESETS,
    SHARED_CAPABILITIES,
    buildPhaseWorkspaceSummary,
} from "../js/domain/life-phase-workspace.js";

describe("life-phase-workspace (PHASE-002)", () => {
    it("reuses all shared capabilities without duplicate trackers", () => {
        const res = buildPhaseWorkspaceSummary({
            settings: { lifePhase: "Exam prep" },
            goals: [{ id: "g1", title: "Pass finals study plan" }],
            habits: [{ id: "h1", name: "Focus reading block" }, { id: "h2", name: "Water plants" }],
            tasks: [{ id: "t1", title: "Review chapter 4 notes", status: "open" }],
            knowledgeBank: [{ id: "k1", title: "Spaced repetition", summary: "Study aid" }],
            periodReflections: [{ id: "r1" }],
            experiments: [{ id: "e1" }],
        });
        assert.equal(res.hasPhase, true);
        assert.equal(res.usesDuplicateTrackers, false);
        assert.equal(res.reusedCapabilities.length, SHARED_CAPABILITIES.length);
        assert.equal(res.totalSharedItems, 7);
        assert.ok(res.phaseMatchedCount >= 4);
    });

    it("works cleanly when no life phase is selected", () => {
        const res = buildPhaseWorkspaceSummary({
            settings: {},
            habits: [{ id: "h1", name: "Walk" }],
        });
        assert.equal(res.hasPhase, false);
        assert.equal(res.phaseMatchedCount, 0);
        assert.equal(res.totalSharedItems, 1);
        assert.ok(PHASE_PRESETS.length >= 4);
    });
});
