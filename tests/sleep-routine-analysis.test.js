import test from "node:test";
import assert from "node:assert/strict";
import {
    analyzeSleepRoutineLag,
    defaultSleepAnalysisPrefs,
    isSleepAnalysisPaused,
    normalizeSleepAnalysisPrefs,
} from "#domain/intelligence/sleep-routine-analysis.js";

function datePlus(base, offset) {
    const ms = Date.parse(`${base}T00:00:00Z`);
    return new Date(ms + offset * 86400000).toISOString().slice(0, 10);
}

function buildSleepFixture({ days = 24, strongSignal = true, allDone = false } = {}) {
    const base = "2026-12-01";
    const sleepLog = {};
    const done = {};
    const moodLogs = [];
    for (let i = 0; i < days; i += 1) {
        const d = datePlus(base, i);
        const rested = i % 2 === 0;
        sleepLog[d] = { start: rested ? "23:00" : "02:30", end: rested ? "07:00" : "07:30", mins: rested ? 480 : 300 };
        const nextDay = datePlus(base, i + 1);
        if (allDone) {
            done[d] = true;
            done[nextDay] = true;
        } else if (strongSignal) {
            // Strong lagged (t-1 -> t) association: well-rested night t-1 predicts done + high mood on day t.
            if (rested) { done[nextDay] = true; }
            moodLogs.push({ date: nextDay, mood: rested ? 5 : 2, energy: rested ? 5 : 2 });
        } else {
            // Noisy alternating outcome decoupled from sleep duration.
            if (Math.floor(i / 2) % 2 === 0) { done[nextDay] = true; }
            moodLogs.push({ date: nextDay, mood: Math.floor(i / 2) % 2 === 0 ? 5 : 2, energy: 3 });
        }
    }
    return {
        settings: { sleep: { log: sleepLog } },
        habits: [{ id: "h1", name: "Read", type: "yes", done }],
        moodLogs,
    };
}

test("sleep-routine analysis enforces explicit opt-in consent and temporary pause", () => {
    const st = buildSleepFixture({ strongSignal: true });
    assert.deepEqual(defaultSleepAnalysisPrefs(), { consentGranted: false, pausedUntil: null });
    assert.equal(isSleepAnalysisPaused({ consentGranted: true, pausedUntil: "2026-12-30" }, "2026-12-30"), true);
    assert.equal(isSleepAnalysisPaused({ consentGranted: true, pausedUntil: "2026-12-30" }, "2026-12-31"), false);

    const blocked = analyzeSleepRoutineLag(st, { today: "2026-12-30" });
    assert.equal(blocked.status, "consent_required");
    assert.equal(blocked.findings.length, 0);

    const paused = analyzeSleepRoutineLag(st, {
        today: "2026-12-30",
        prefs: normalizeSleepAnalysisPrefs({ consentGranted: true, pausedUntil: "2027-01-05" }),
    });
    assert.equal(paused.status, "paused");
    assert.equal(paused.findings.length, 0);

    const resumed = analyzeSleepRoutineLag(st, {
        today: "2027-01-06",
        prefs: { consentGranted: true, pausedUntil: "2027-01-05" },
    });
    assert.equal(resumed.status, "patterns_found");
    assert.equal(resumed.paused, false);
});

test("sleep-routine analysis guards small samples and zero-variance baselines", () => {
    const tiny = buildSleepFixture({ days: 5 });
    const tinyRes = analyzeSleepRoutineLag(tiny, { prefs: { consentGranted: true }, today: "2026-12-30" });
    assert.equal(tinyRes.status, "insufficient_data");
    assert.equal(tinyRes.findings.length, 0);

    const flat = buildSleepFixture({ days: 20, allDone: true });
    const flatRes = analyzeSleepRoutineLag(flat, { prefs: { consentGranted: true }, today: "2026-12-30" });
    assert.equal(flatRes.findings.some(f => f.outcomeKey === "habit_follow_through"), false);
});

test("sleep-routine analysis detects strong lagged t-1 -> t signal with Wilson CIs, BH FDR, and dismiss support", () => {
    const strong = analyzeSleepRoutineLag(buildSleepFixture({ days: 28, strongSignal: true }), {
        prefs: { consentGranted: true },
        today: "2026-12-30",
    });
    assert.equal(strong.status, "patterns_found");
    const lagHabit = strong.findings.find(f => f.id === "sleep_lag_1_habit_follow_through");
    assert.ok(lagHabit);
    assert.equal(lagHabit.direction, "higher");
    assert.ok(lagHabit.evidenceDates.length > 0 && lagHabit.evidenceDates.length <= 6);
    assert.match(lagHabit.hypothesis, /Tentative next-day \(t-1 → t\) pattern/);
    assert.ok(lagHabit.highGroup.ci.lower <= lagHabit.highGroup.ci.upper);

    const dismissed = analyzeSleepRoutineLag(buildSleepFixture({ days: 28, strongSignal: true }), {
        prefs: { consentGranted: true },
        observationPrefs: { dismissedIds: ["sleep_lag_1_habit_follow_through"], corrections: {} },
        today: "2026-12-30",
    });
    assert.equal(dismissed.findings.some(f => f.id === "sleep_lag_1_habit_follow_through"), false);

    const noisy = analyzeSleepRoutineLag(buildSleepFixture({ days: 24, strongSignal: false }), {
        prefs: { consentGranted: true },
        today: "2026-12-30",
    });
    assert.equal(noisy.findings.length, 0);
});
