import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    DEFAULT_FRIEND_ID,
    DEFAULT_MENTOR_ID,
    POINTS_PER_HABIT_LOG,
    POINTS_PER_KEPT_PROMISE,
    computeCompanionPoints,
    evaluateCompanionUnlocks,
    normalizeCompanionUnlockState,
    recordCompanionBond,
} from "../js/domain/companion-unlocks.js";

describe("companion-unlocks (MENTOR-006)", () => {
    it("computes points from completed habits and kept promises only", () => {
        const res = computeCompanionPoints({
            habits: [
                {
                    id: "h1",
                    log: {
                        "2026-12-01": true,
                        "2026-12-02": true,
                        "2026-12-03": "skip",
                        "2026-12-04": false,
                    },
                },
            ],
            promises: [
                { id: "p1", status: "kept" },
                { id: "p2", status: "active" },
            ],
        });
        assert.equal(res.completedHabits, 2);
        assert.equal(res.keptPromises, 1);
        assert.equal(res.totalPoints, 2 * POINTS_PER_HABIT_LOG + 1 * POINTS_PER_KEPT_PROMISE);
    });

    it("always keeps defaults unlocked and unlocks additional companions at thresholds", () => {
        const low = evaluateCompanionUnlocks(0);
        assert.deepEqual(low.unlockedMentorIds, [DEFAULT_MENTOR_ID]);
        assert.deepEqual(low.unlockedFriendIds, [DEFAULT_FRIEND_ID]);
        assert.equal(low.nextUnlock?.id, "orin");

        const mid = evaluateCompanionUnlocks(80);
        assert.ok(mid.unlockedMentorIds.includes("lila"));
        assert.ok(mid.unlockedMentorIds.includes("aris"));
        assert.ok(!mid.unlockedMentorIds.includes("kael"));
        assert.ok(mid.unlockedFriendIds.includes("orin"));
        assert.ok(mid.unlockedFriendIds.includes("sana"));
    });

    it("preserves previously unlocked access and per-companion bond", () => {
        const withBond = recordCompanionBond(
            { unlockedIds: ["lila"], selectedMentorId: "lila" },
            "lila",
            0.5
        );
        const evalRes = evaluateCompanionUnlocks(0, withBond);
        assert.ok(evalRes.unlockedMentorIds.includes("lila"));
        const lila = evalRes.mentors.find(m => m.id === "lila");
        assert.equal(lila.bond.closeness, 1.5);
        assert.equal(lila.bond.interactions, 1);
    });

    it("falls back to defaults when invalid IDs are supplied", () => {
        const norm = normalizeCompanionUnlockState({
            unlockedIds: ["nope"],
            selectedMentorId: "kael",
            selectedFriendId: "unknown",
        });
        assert.equal(norm.selectedMentorId, DEFAULT_MENTOR_ID);
        assert.equal(norm.selectedFriendId, DEFAULT_FRIEND_ID);
        assert.ok(norm.unlockedIds.includes(DEFAULT_MENTOR_ID));
        assert.ok(norm.unlockedIds.includes(DEFAULT_FRIEND_ID));
    });
});
