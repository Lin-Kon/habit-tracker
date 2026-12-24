import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    recordMentorOutcomeEvent,
    resetMentorOutcomes,
    summarizeMentorOutcomes,
} from "../js/domain/mentor-outcomes.js";

describe("mentor-outcomes (COACH-004)", () => {
    it("reports high uncertainty with disclaimer on small samples", () => {
        let ledger = recordMentorOutcomeEvent({}, { mentorId: "companion", helpful: true, acted: true });
        ledger = recordMentorOutcomeEvent(ledger, { mentorId: "companion", goalReturn: true });
        const summary = summarizeMentorOutcomes(ledger);
        assert.equal(summary.totalSamples, 2);
        assert.equal(summary.uncertainty, "high");
        assert.ok(summary.note.includes("too weak"));
        assert.ok(summary.privacyNote.includes("never app opens or time-in-app"));
        assert.equal(summary.byMentor[0].helpfulnessPct, 100);
        assert.equal(summary.byMentor[0].actedCount, 1);
        assert.equal(summary.byMentor[0].goalReturnCount, 1);
    });

    it("attributes metrics separately per mentor and shifts uncertainty at thresholds", () => {
        let ledger = { entries: [] };
        for (let i = 0; i < 6; i++) {
            ledger = recordMentorOutcomeEvent(ledger, {
                mentorId: "aris",
                helpful: i < 4,
                acted: i % 2 === 0,
            });
        }
        ledger = recordMentorOutcomeEvent(ledger, { mentorId: "lila", goalReturn: true });
        const s = summarizeMentorOutcomes(ledger);
        const aris = s.byMentor.find(m => m.mentorId === "aris");
        const lila = s.byMentor.find(m => m.mentorId === "lila");
        assert.equal(aris.uncertainty, "moderate");
        assert.equal(aris.helpfulnessPct, 67);
        assert.equal(lila.uncertainty, "high");
        assert.equal(lila.helpfulnessPct, null);
        assert.equal(lila.goalReturnCount, 1);
    });

    it("resets cleanly and never stores app-open or time-in-app fields", () => {
        const ledger = recordMentorOutcomeEvent({}, { mentorId: "kael", helpful: true, appOpens: 99, timeInApp: 500 });
        assert.equal("appOpens" in ledger.entries[0], false);
        assert.equal("timeInApp" in ledger.entries[0], false);

        const cleared = resetMentorOutcomes();
        const s = summarizeMentorOutcomes(cleared);
        assert.equal(s.totalSamples, 0);
        assert.deepEqual(s.byMentor, []);
    });
});
