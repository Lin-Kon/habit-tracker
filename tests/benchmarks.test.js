import test from "node:test";
import assert from "node:assert/strict";
import { MIN_COHORT_SIZE, formatCohortPercentile, summarizePersonalPace } from "../js/domain/benchmarks.js";

test("formatCohortPercentile refuses samples below MIN_COHORT_SIZE and invalid values", () => {
    assert.equal(formatCohortPercentile({ percentile: 5, sampleSize: 0 }), null);
    assert.equal(formatCohortPercentile({ percentile: 5, sampleSize: MIN_COHORT_SIZE - 1 }), null);
    assert.equal(formatCohortPercentile({ percentile: NaN, sampleSize: 100 }), null);
});

test("formatCohortPercentile clamps percentile and distinguishes local vs global scope", () => {
    const globalRes = formatCohortPercentile({ percentile: 12.4, sampleSize: 50 });
    assert.equal(globalRes.scope, "global");
    assert.equal(globalRes.percentile, 12);
    assert.equal(globalRes.label, "Top 12% · Global cohort (n=50)");

    const localRes = formatCohortPercentile({ percentile: 0, sampleSize: 40, scope: "local", locale: "bn-BD" });
    assert.equal(localRes.scope, "local");
    assert.equal(localRes.percentile, 1);
    assert.equal(localRes.label, "Top 1% · Local cohort (bn-BD) (n=40)");

    // Falls back to global if locale is missing even when scope === "local".
    const missingLocale = formatCohortPercentile({ percentile: 20, sampleSize: 40, scope: "local" });
    assert.equal(missingLocale.scope, "global");
});

test("summarizePersonalPace compares current vs previous window offline", () => {
    const pace = summarizePersonalPace({
        todayIso: "2026-12-26",
        windowDays: 7,
        completedDates: [
            "2026-12-26",
            "2026-12-26", // two completions same day
            "2026-12-25",
            "2026-12-20", // inside current 7-day window (20..26)
            "2026-12-19", // inside previous 7-day window (13..19)
            "2026-12-15",
            "2026-12-01", // older than both windows
            "2026-12-30", // future date ignored
        ],
    });
    assert.equal(pace.currentCount, 4);
    assert.equal(pace.previousCount, 2);
    assert.equal(pace.delta, 2);
    assert.equal(pace.activeDays, 3);
    assert.equal(pace.trend, "up");
});
