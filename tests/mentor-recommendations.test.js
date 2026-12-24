import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    RECOMMENDATION_CATALOG,
    RECOMMENDATION_CATEGORIES,
    normalizeRecommendationPrefs,
    recommendForMentor,
} from "../js/domain/mentor-recommendations.js";

describe("mentor-recommendations (MENTOR-009)", () => {
    it("covers all 5 required categories with distinct perspectives for all 5 mentors", () => {
        const cats = new Set(RECOMMENDATION_CATALOG.map(i => i.category));
        for (const c of RECOMMENDATION_CATEGORIES) {
            assert.ok(cats.has(c.id), `Missing category: ${c.id}`);
        }
        assert.ok(RECOMMENDATION_CATALOG.length >= 30);
        for (const item of RECOMMENDATION_CATALOG) {
            for (const m of ["companion", "kael", "aris", "lila", "silas"]) {
                assert.ok(item.mentorNotes[m] && item.mentorNotes[m].length > 0, `Missing ${m} note on ${item.id}`);
            }
        }
    });

    it("ranks suggestions using user-stated interests and explains why each fits", () => {
        const res = recommendForMentor({
            mentorId: "aris",
            lifePhase: "exam prep",
            habitKeywords: ["reading", "focus"],
            prefs: { interestsText: "sleep rest" },
        });
        assert.equal(res.mentorId, "aris");
        assert.equal(res.hasStatedInterests, true);
        assert.ok(res.items.length > 0);
        const top = res.items[0];
        assert.ok(top.whyItFits.includes("Why it fits:"));
        assert.ok(top.whyItFits.includes("No prior knowledge or schedule assumed."));
    });

    it("supports dismissal, saved items, and topic corrections (boost & mute)", () => {
        const res = recommendForMentor({
            mentorId: "lila",
            prefs: {
                dismissedIds: ["film-jiro"],
                savedIds: ["book-four-thousand-weeks"],
                boostedTopics: ["craft"],
                mutedTopics: ["discipline"],
            },
        });
        assert.equal(res.dismissedCount, 1);
        assert.ok(!res.items.some(i => i.id === "film-jiro"));
        assert.ok(!res.items.some(i => i.tags.includes("discipline")));
        assert.equal(res.savedItems.length, 1);
        assert.equal(res.savedItems[0].id, "book-four-thousand-weeks");
    });

    it("filters by single category cleanly and never invents facts when no interests stated", () => {
        const res = recommendForMentor({
            mentorId: "silas",
            category: "books",
            prefs: { interestsText: "" },
        });
        assert.equal(res.hasStatedInterests, false);
        assert.ok(res.items.length > 0);
        assert.ok(res.items.every(i => i.category === "books"));
        assert.ok(res.items[0].whyItFits.includes("Silas's perspective"));
    });

    it("normalizes invalid recommendation IDs and duplicate topics", () => {
        const norm = normalizeRecommendationPrefs({
            interestsText: "  writing   nature  ",
            dismissedIds: ["invalid-id", "film-jiro", "film-jiro"],
            savedIds: ["nope", "hobby-sketching"],
            boostedTopics: ["Focus", "focus", ""],
            mutedTopics: ["Rest", "rest"],
        });
        assert.deepEqual(norm.dismissedIds, ["film-jiro"]);
        assert.deepEqual(norm.savedIds, ["hobby-sketching"]);
        assert.deepEqual(norm.boostedTopics, ["focus"]);
        assert.deepEqual(norm.mutedTopics, ["rest"]);
    });
});
