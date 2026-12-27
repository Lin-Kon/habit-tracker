import test from "node:test";
import assert from "node:assert/strict";
import {
    buildAppContext,
    getContextSignals,
    resolveDayPart,
} from "../js/domain/intelligence-context.js";

test("resolveDayPart maps hours into calm day-part buckets", () => {
    assert.equal(resolveDayPart(6), "morning");
    assert.equal(resolveDayPart(14), "midday");
    assert.equal(resolveDayPart(19), "evening");
    assert.equal(resolveDayPart(23), "night");
    assert.equal(resolveDayPart(2), "night");
    assert.equal(resolveDayPart(-1), "unknown");
});

test("buildAppContext derives live state, weekend rhythm, overdue tasks, and recall counts", () => {
    const ctx = buildAppContext({
        settings: { weekend: [5, 6], sleep: { active: true } },
        focusMode: { active: true },
        reflections: {},
        moodLogs: [{ date: "2026-12-27" }],
        tasks: [
            { id: "t1", status: "open", due: "2026-12-20" },
            { id: "t2", status: "completed", due: "2026-12-20" },
            { id: "t3", status: "open", due: "2026-12-30" },
        ],
        memoryPalaces: [
            { rooms: [{ loci: [{ nextReview: "2026-12-25" }, { nextReview: "2027-01-05" }] }] },
        ],
    }, { today: "2026-12-28", hour: 21, dow: 5, hasActiveTimer: true });

    assert.equal(ctx.dayPart, "evening");
    assert.equal(ctx.isWeekend, true);
    assert.equal(ctx.isSleep, true);
    assert.equal(ctx.focusOn, true);
    assert.equal(ctx.hasActiveTimer, true);
    assert.equal(ctx.hasReflToday, false);
    assert.equal(ctx.hasMoodToday, false);
    assert.equal(ctx.overdueTasks, 1);
    assert.equal(ctx.dueRecall, 1);
});

test("getContextSignals returns prioritized, categorized signals for any app consumer", () => {
    const signals = getContextSignals({
        dayPart: "evening",
        isWeekend: true,
        isSleep: true,
        focusOn: false,
        hasActiveTimer: false,
        hasReflToday: false,
        hasMoodToday: false,
        overdueTasks: 2,
        dueRecall: 3,
    });

    assert.equal(signals[0].id, "sleep-active");
    assert.equal(signals[0].category, "state");
    assert.ok(signals.some(s => s.id === "tasks-overdue" && s.category === "urgency" && s.count === 2));
    assert.ok(signals.some(s => s.id === "recall-due" && s.category === "learning" && s.count === 3));
    assert.ok(signals.some(s => s.id === "reflection-missing" && s.category === "checkin"));
    assert.ok(signals.some(s => s.id === "weekend-rhythm" && s.category === "rhythm"));
});
