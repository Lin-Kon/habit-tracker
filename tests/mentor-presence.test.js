import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    PRESENCE_STAGES,
    evaluateMentorPresence,
    normalizePresenceState,
    stageForCloseness,
} from "../js/domain/mentor-presence.js";

describe("mentor-presence (MENTOR-008)", () => {
    it("maps closeness 1..10 smoothly across 5 gentle stages", () => {
        assert.equal(PRESENCE_STAGES.length, 5);
        assert.equal(stageForCloseness(1).id, "seed");
        assert.equal(stageForCloseness(3).id, "sprout");
        assert.equal(stageForCloseness(5).id, "rooted");
        assert.equal(stageForCloseness(7).id, "blooming");
        assert.equal(stageForCloseness(10).id, "canopy");
    });

    it("provides mentor-specific visual motifs with accessible labels", () => {
        const lila = evaluateMentorPresence("lila", 7);
        const kael = evaluateMentorPresence("kael", 7);
        assert.notEqual(lila.glyph, kael.glyph);
        assert.ok(lila.detail.length > 0);
        assert.ok(lila.ariaLabel.includes("Blooming"));
    });

    it("pauses expression without altering true bond stage or closeness", () => {
        const res = evaluateMentorPresence("aris", 8, {
            paused: true,
            pausedAtStage: "sprout",
        });
        assert.equal(res.paused, true);
        assert.equal(res.bondCloseness, 8);
        assert.equal(res.bondStage.id, "blooming");
        assert.equal(res.displayStage.id, "sprout");
    });

    it("resets expression to seed visually while preserving bond closeness", () => {
        const res = evaluateMentorPresence("silas", 9, {
            resetOffset: 8,
        });
        assert.equal(res.hasReset, true);
        assert.equal(res.bondCloseness, 9);
        assert.equal(res.bondStage.id, "canopy");
        assert.equal(res.displayStage.id, "seed");
    });

    it("normalizes invalid pause stage and out-of-range offsets safely", () => {
        const norm = normalizePresenceState({
            paused: 1,
            pausedAtStage: "invalid",
            resetOffset: 99,
        });
        assert.equal(norm.paused, true);
        assert.equal(norm.pausedAtStage, null);
        assert.equal(norm.resetOffset, 9);
    });
});
