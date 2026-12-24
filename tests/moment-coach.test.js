import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildMomentGuidance, classifyTimeBucket, isInQuietHours } from "../js/domain/moment-coach.js";

describe("moment-coach (COACH-002)", () => {
    it("classifies time buckets and evaluates quiet hours including overnight spans", () => {
        assert.equal(classifyTimeBucket(7), "morning");
        assert.equal(classifyTimeBucket(12), "midday");
        assert.equal(classifyTimeBucket(15), "afternoon");
        assert.equal(classifyTimeBucket(20), "evening");
        assert.equal(classifyTimeBucket(23), "late_night");
        assert.equal(classifyTimeBucket(2), "late_night");

        assert.equal(isInQuietHours(23, 0, { enabled: true, start: "22:00", end: "07:00" }), true);
        assert.equal(isInQuietHours(6, 30, { enabled: true, start: "22:00", end: "07:00" }), true);
        assert.equal(isInQuietHours(14, 0, { enabled: true, start: "22:00", end: "07:00" }), false);
        assert.equal(isInQuietHours(23, 0, { enabled: false, start: "22:00", end: "07:00" }), false);
    });

    it("suppresses strenuous suggestions during quiet hours and late night", () => {
        const res = buildMomentGuidance({
            now: new Date(2026, 11, 25, 23, 15),
            dateKey: "2026-12-25",
            habits: [{ id: "h1", name: "Run 5km", log: {} }],
            tasks: [{ id: "t1", title: "Deep report", status: "open" }],
            settings: { quietHours: { enabled: true, start: "22:00", end: "07:00" } },
        });
        assert.equal(res.inQuietHours, true);
        assert.equal(res.suggestions[0].id, "moment-wind-down");
        assert.equal(res.confirmationRequired, false);
    });

    it("downshifts suggestions when mood or prompt signals low energy", () => {
        const res = buildMomentGuidance({
            prompt: "feeling tired and stressed today",
            now: new Date(2026, 11, 25, 15, 0),
            dateKey: "2026-12-25",
            habits: [{ id: "h1", name: "Read 20 pages", log: {} }],
        });
        assert.equal(res.energyLevel, "low");
        assert.equal(res.suggestions[0].id, "moment-micro-rep");
        assert.equal(res.suggestions[0].requiresConfirmation, true);
        assert.ok(res.suggestions.some(s => s.actionKind === "rest"));
    });

    it("uses active promises, pending habits, tasks, and goals and flags domain writes for confirmation", () => {
        const res = buildMomentGuidance({
            now: new Date(2026, 11, 25, 9, 0),
            dateKey: "2026-12-25",
            habits: [
                { id: "h1", name: "Stretch", log: { "2026-12-25": true } },
                { id: "h2", name: "Journal", log: {} },
                { id: "h3", name: "Old habit", archived: true, log: {} },
            ],
            tasks: [{ id: "t1", title: "Send invoice", status: "open" }],
            goals: [{ id: "g1", title: "Write book", status: "active" }],
            promises: [{ id: "p1", title: "No phone before 9am", status: "active" }],
            moods: { "2026-12-25": 4 },
            settings: { lifePhase: "Deep work sprint" },
        });
        assert.equal(res.energyLevel, "high");
        assert.equal(res.confirmationRequired, true);
        assert.ok(res.signalsUsed.some(s => s.includes("habits:1 pending")));
        assert.ok(res.signalsUsed.some(s => s.includes("promises:1 active")));
        assert.ok(res.signalsUsed.some(s => s.includes("phase:Deep work sprint")));
        assert.ok(!res.suggestions.some(s => s.title.includes("Old habit")));
    });

    it("surfaces clarifying questions when energy or context is uncertain", () => {
        const res = buildMomentGuidance({
            now: new Date(2026, 11, 25, 10, 0),
            dateKey: "2026-12-25",
            habits: [
                { id: "h1", name: "A", log: {} },
                { id: "h2", name: "B", log: {} },
                { id: "h3", name: "C", log: {} },
            ],
        });
        assert.equal(res.energyLevel, "unknown");
        assert.ok(res.uncertainties.length >= 2);
        assert.ok(res.promptHint.includes("confirmation"));
    });
});
