import { test } from "node:test";
import assert from "node:assert/strict";
import { selfEchoLine, unannouncedMilestone, weekdayPeakDiscovery } from "#domain/discoveries.js";

test("selfEchoLine echoes user-written purpose or description and skips empty habits", () => {
    assert.equal(selfEchoLine({}), null);
    assert.equal(selfEchoLine({ name: "Read" }), null);
    assert.equal(
        selfEchoLine({ purpose: "Stay sharp and curious" }),
        'Your own reason: "Stay sharp and curious"'
    );
    assert.equal(
        selfEchoLine({ desc: "20 minutes before bed" }),
        'Your own reason: "20 minutes before bed"'
    );
});

test("weekdayPeakDiscovery requires at least 3 completions and identifies the peak day", () => {
    const sparse = [{ type: "yes", done: { "2026-12-21": 1 } }];
    assert.equal(weekdayPeakDiscovery(sparse, ["2026-12-21", "2026-12-22"]), null);

    const habits = [
        { type: "yes", done: { "2026-12-22": 1, "2026-12-23": 1 } },
        { type: "yes", done: { "2026-12-22": 1 } },
    ];
    const peak = weekdayPeakDiscovery(habits, ["2026-12-21", "2026-12-22", "2026-12-23"]);
    assert.ok(peak);
    assert.equal(peak.count, 2);
    assert.equal(peak.total, 3);
    assert.match(peak.text, /2 of 3 check-ins/);
});

test("unannouncedMilestone returns hidden breakthroughs on exact thresholds", () => {
    assert.equal(unannouncedMilestone({ totalCompletions: 5 }), null);
    assert.equal(unannouncedMilestone({ smallSteps: 7 }).key, "small_7");
    assert.equal(unannouncedMilestone({ longestStreak: 11 }).key, "streak_11");
    assert.equal(unannouncedMilestone({ totalCompletions: 13 }).key, "total_13");
    assert.equal(unannouncedMilestone({ totalCompletions: 42 }).key, "total_42");
});
