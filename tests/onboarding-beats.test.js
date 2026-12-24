import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    ONBOARDING_BEATS,
    evaluateOnboardingBeats,
    normalizeOnboardingNarrativeState,
    observeFirstWeekBehavior,
} from "../js/domain/onboarding-beats.js";

describe("onboarding-beats (MENTOR-005)", () => {
    it("defines 7 onboarding narrative beats with optional voice previews", () => {
        assert.equal(ONBOARDING_BEATS.length, 7);
        for (const beat of ONBOARDING_BEATS) {
            assert.ok(beat.id.startsWith("onboard:day"));
            assert.ok(beat.title.length > 0);
            assert.ok(beat.prompt.length > 0);
            assert.equal(beat.cooperativeDefault, true);
            assert.ok(beat.voicePreview.kael && beat.voicePreview.aris && beat.voicePreview.lila && beat.voicePreview.silas);
        }
    });

    it("triggers beats from observed behavior regardless of calendar dates", () => {
        const empty = evaluateOnboardingBeats({});
        assert.equal(empty.activeBeat, null);
        assert.equal(empty.unlockedCount, 0);

        const day1 = evaluateOnboardingBeats({ firstHabitSet: true });
        assert.equal(day1.activeBeat?.id, "onboard:day1");

        const day2 = evaluateOnboardingBeats({ firstHabitSet: true, missedLogs: 1 });
        assert.equal(day2.activeBeat?.id, "onboard:day2");

        const day3 = evaluateOnboardingBeats({ firstHabitSet: true, loggedDays: 3, totalLogs: 3 });
        assert.equal(day3.activeBeat?.id, "onboard:day3");

        const day4 = evaluateOnboardingBeats({ firstHabitSet: true, loggedDays: 2, highStressDays: 1 });
        assert.equal(day4.activeBeat?.id, "onboard:day4");

        const day5 = evaluateOnboardingBeats({ firstHabitSet: true, loggedDays: 5 });
        assert.equal(day5.activeBeat?.id, "onboard:day5");

        const day6 = evaluateOnboardingBeats({ firstHabitSet: true, loggedDays: 5, maxStreak: 3, skippedLogs: 1 });
        assert.equal(day6.activeBeat?.id, "onboard:day6");

        const day7 = evaluateOnboardingBeats({ firstHabitSet: true, loggedDays: 7 });
        assert.equal(day7.activeBeat?.id, "onboard:day7");
    });

    it("allows skipping individual beats without clearing unlocked progress", () => {
        const res = evaluateOnboardingBeats(
            { firstHabitSet: true, loggedDays: 3, missedLogs: 1 },
            { skippedBeatIds: ["onboard:day3"] }
        );
        assert.equal(res.activeBeat?.id, "onboard:day2");
        assert.equal(res.skippedCount, 1);
        assert.equal(res.unlockedCount, 3);
    });

    it("allows muting beats without erasing observed progress", () => {
        const res = evaluateOnboardingBeats(
            { firstHabitSet: true, loggedDays: 5 },
            { muted: true }
        );
        assert.equal(res.muted, true);
        assert.equal(res.activeBeat, null);
        assert.ok(res.unlockedCount >= 3);
    });

    it("normalizes invalid IDs and duplicates cleanly", () => {
        const nav = normalizeOnboardingNarrativeState({
            muted: 1,
            skippedBeatIds: ["onboard:day1", "onboard:day1", "invalid"],
            seenBeatIds: ["onboard:day2", "nope"],
        });
        assert.equal(nav.muted, true);
        assert.deepEqual(nav.skippedBeatIds, ["onboard:day1"]);
        assert.deepEqual(nav.seenBeatIds, ["onboard:day2"]);
    });

    it("observes first-week behavior from habit logs and moods", () => {
        const obs = observeFirstWeekBehavior({
            habits: [
                {
                    id: "h1",
                    log: {
                        "2026-01-01": true,
                        "2026-01-02": true,
                        "2026-01-03": "skip",
                        "2026-01-10": false,
                    },
                },
            ],
            moods: { "2026-01-03": 2 },
        });
        assert.equal(obs.firstHabitSet, true);
        assert.equal(obs.loggedDays, 2);
        assert.equal(obs.totalLogs, 2);
        assert.equal(obs.skippedLogs, 1);
        assert.equal(obs.missedLogs, 1);
        assert.equal(obs.maxStreak, 2);
        assert.equal(obs.hasStreak, true);
        assert.equal(obs.highStressDays, 1);
    });

    it("handles empty state in observeFirstWeekBehavior", () => {
        const obs = observeFirstWeekBehavior(null);
        assert.deepEqual(obs, {
            firstHabitSet: false,
            loggedDays: 0,
            totalLogs: 0,
            missedLogs: 0,
            skippedLogs: 0,
            highStressDays: 0,
            maxStreak: 0,
            hasStreak: false,
        });
    });
});
