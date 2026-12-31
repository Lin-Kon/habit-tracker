import test from "node:test";
import assert from "node:assert/strict";
import {
    PLAN_KINDS,
    goalById,
    goalLinkedHabits,
    goalLinkedTasks,
    isoDateOf,
    planAgendaCountsByDate,
    planAgendaForDate,
    unifiedPlanCounts,
    upcomingAgendaItems,
} from "../js/domain/plan-agenda.js";

test("PLAN_KINDS exposes task, habit, goal, and promise metadata", () => {
    const ids = PLAN_KINDS.map(k => k.id);
    assert.deepEqual(ids, ["task", "habit", "goal", "promise"]);
    for (const k of PLAN_KINDS) {
        assert.ok(k.label && k.short && k.icon && k.summary);
    }
});

test("isoDateOf extracts YYYY-MM-DD safely", () => {
    assert.equal(isoDateOf("2026-12-27T23:59:59"), "2026-12-27");
    assert.equal(isoDateOf("2026-12-27"), "2026-12-27");
    assert.equal(isoDateOf("invalid"), "");
    assert.equal(isoDateOf(null), "");
});

test("goal cross-link helpers resolve linked tasks and habits", () => {
    const goals = [{ id: "g1", name: "Pass exam", obj: [{ id: "o1", name: "Read syllabus" }] }];
    const tasks = [
        { id: "t1", title: "Buy workbook", goalId: "g1", status: "open" },
        { id: "t2", title: "Unlinked", goalId: null, status: "open" },
    ];
    const habits = [
        { id: "h1", name: "Study 1h", obj: "o1" },
        { id: "h2", name: "Walk", obj: "" },
    ];

    assert.equal(goalById("g1", goals)?.name, "Pass exam");
    assert.equal(goalById("missing", goals), null);
    assert.deepEqual(goalLinkedTasks("g1", tasks).map(t => t.id), ["t1"]);
    assert.deepEqual(goalLinkedHabits(goals[0], habits).map(h => h.id), ["h1"]);
});

test("planAgendaForDate and planAgendaCountsByDate aggregate open deadlines", () => {
    const sources = {
        tasks: [
            { id: "t1", title: "Submit draft", status: "open", dueAt: "2026-12-28T23:59:59" },
            { id: "t2", title: "Already done", status: "completed", dueAt: "2026-12-28T23:59:59" },
        ],
        goals: [
            { id: "g1", name: "Ship v1", status: "active", due: "2026-12-28" },
            { id: "g2", name: "Old goal", status: "done", due: "2026-12-28" },
        ],
        promises: [
            { id: "p1", title: "Read daily", status: "active", endDate: "2026-12-29", progress: 2, target: 5 },
            { id: "p2", title: "Kept promise", status: "kept", endDate: "2026-12-29", progress: 5, target: 5 },
        ],
    };

    const day28 = planAgendaForDate("2026-12-28", sources);
    assert.equal(day28.total, 2);
    assert.deepEqual(day28.tasks.map(t => t.id), ["t1"]);
    assert.deepEqual(day28.goals.map(g => g.id), ["g1"]);
    assert.equal(day28.promises.length, 0);

    const counts = planAgendaCountsByDate(["2026-12-27", "2026-12-28", "2026-12-29"], sources);
    assert.equal(counts["2026-12-27"], undefined);
    assert.deepEqual(counts["2026-12-28"], { tasks: 1, goals: 1, promises: 0, total: 2 });
    assert.deepEqual(counts["2026-12-29"], { tasks: 0, goals: 0, promises: 1, total: 1 });
});

test("unifiedPlanCounts counts all active plan types and overdue items", () => {
    const counts = unifiedPlanCounts({
        today: "2026-12-27",
        habits: [
            { id: "h1", type: "yes" },
            { id: "h2", type: "group" },
            { id: "h3", type: "num", archived: true },
        ],
        tasks: [
            { id: "t1", status: "open", dueAt: "2026-12-20T23:59:59" },
            { id: "t2", status: "open", dueAt: "2026-12-30T23:59:59" },
            { id: "t3", status: "completed", dueAt: "2026-12-10T23:59:59" },
        ],
        goals: [
            { id: "g1", status: "active", due: "2026-12-25" },
            { id: "g2", status: "paused", due: "2026-12-20" },
        ],
        promises: [
            { id: "p1", status: "active", endDate: "2026-12-26", progress: 1, target: 3 },
            { id: "p2", status: "active", endDate: "2026-12-26", progress: 3, target: 3 },
        ],
    });

    assert.deepEqual(counts, {
        habits: 1,
        tasks: 2,
        goals: 1,
        promises: 2,
        overdue: 3,
    });
});

test("upcomingAgendaItems aggregates and sorts open deadlines across plan types", () => {
    const items = upcomingAgendaItems({
        tasks: [
            { id: "t1", title: "Submit draft", status: "open", dueAt: "2026-12-30T23:59:59" },
            { id: "t2", title: "Done task", status: "completed", dueAt: "2026-12-20T23:59:59" },
            { id: "t3", title: "No due date", status: "open", dueAt: null },
        ],
        goals: [
            { id: "g1", name: "Ship v1", status: "active", due: "2026-12-28" },
            { id: "g2", name: "Paused goal", status: "paused", due: "2026-12-22" },
        ],
        promises: [
            { id: "p1", title: "Read daily", status: "active", endDate: "2026-12-29", progress: 2, target: 5 },
            { id: "p2", title: "Already full", status: "active", endDate: "2026-12-21", progress: 5, target: 5 },
        ],
    });

    assert.deepEqual(
        items.map(it => [it.tab, it.id, it.due]),
        [
            ["goals", "g1", "2026-12-28"],
            ["promises", "p1", "2026-12-29"],
            ["tasks", "t1", "2026-12-30"],
        ]
    );
});

test("planStatusCounts counts items across allowed statuses and all", async () => {
    const { planStatusCounts } = await import("../js/domain/plan-agenda.js");
    const items = [
        { id: "1", status: "open" },
        { id: "2", status: "open" },
        { id: "3", status: "completed" },
        { id: "4", status: "cancelled" },
    ];
    assert.deepEqual(planStatusCounts(items, x => x.status, ["open", "completed", "deferred", "cancelled"]), {
        all: 4,
        open: 2,
        completed: 1,
        deferred: 0,
        cancelled: 1,
    });
});

test("normalizePlanPrefs and checkPlanLimit validate defaults, caps, and unlimited mode", async () => {
    const { normalizePlanPrefs, checkPlanLimit } = await import("../js/domain/plan-agenda.js");
    const def = normalizePlanPrefs();
    assert.equal(def.maxActiveHabits, 25);
    assert.equal(def.maxActiveGoals, 10);
    assert.equal(def.maxOpenTasks, 100);
    assert.equal(def.maxActivePromises, 5);
    assert.equal(def.retentionNoiseDays, 0);
    assert.equal(def.retentionClosedDays, 0);

    const custom = normalizePlanPrefs({ maxActiveGoals: 3, retentionNoiseDays: 90, maxOpenTasks: 999 });
    assert.equal(custom.maxActiveGoals, 3);
    assert.equal(custom.retentionNoiseDays, 90);
    assert.equal(custom.maxOpenTasks, 100);

    assert.equal(checkPlanLimit("goal", 2, { maxActiveGoals: 3 }).ok, true);
    const blocked = checkPlanLimit("goal", 3, { maxActiveGoals: 3 });
    assert.equal(blocked.ok, false);
    assert.match(blocked.error, /3\/3/);

    const unlimited = checkPlanLimit("goal", 50, { maxActiveGoals: 0 });
    assert.equal(unlimited.ok, true);
    assert.equal(unlimited.unlimited, true);
});

test("findExpiredRecords flags only expired noise and closed records", async () => {
    const { findExpiredRecords } = await import("../js/domain/plan-agenda.js");
    const sample = {
        notifications: [
            { id: "n1", createdAt: "2026-08-01T10:00:00Z" },
            { id: "n2", createdAt: "2026-12-20T10:00:00Z" },
        ],
        adjLog: [
            { date: "2026-07-15" },
            { date: "2026-12-25" },
        ],
        tasks: [
            { id: "t1", status: "completed", completedAt: "2026-05-01T10:00:00Z" },
            { id: "t2", status: "open", dueAt: "2026-05-01" },
            { id: "t3", status: "cancelled", updatedAt: "2026-12-01T10:00:00Z" },
        ],
        promises: [
            { id: "p1", status: "kept", endDate: "2026-04-01" },
            { id: "p2", status: "active", endDate: "2026-04-01" },
        ],
    };

    const disabled = findExpiredRecords(sample, { retentionNoiseDays: 0, retentionClosedDays: 0 }, "2026-12-28");
    assert.equal(disabled.total, 0);

    const preview = findExpiredRecords(sample, { retentionNoiseDays: 90, retentionClosedDays: 180 }, "2026-12-28");
    assert.deepEqual(preview.counts, {
        notifications: 1,
        adjLog: 1,
        completedTasks: 1,
        closedPromises: 1,
    });
    assert.equal(preview.total, 4);
    assert.equal(preview.completedTasks[0].id, "t1");
    assert.equal(preview.closedPromises[0].id, "p1");
});

test("goalLinkedCatalog and goalCatalogSummary aggregate reading progress accurately", async () => {
    const { goalLinkedCatalog, goalCatalogSummary } = await import("../js/domain/plan-agenda.js");
    const catalog = [
        { id: "b1", type: "book", title: "Book 1", status: "done", linkedGoalId: "g_read" },
        { id: "b2", type: "book", title: "Book 2", status: "done", linkedGoalId: "g_read" },
        { id: "b3", type: "book", title: "Book 3", status: "ongoing", linkedGoalId: "g_read" },
        { id: "b4", type: "book", title: "Book 4", status: "planned", linkedGoalId: "g_read" },
        { id: "b5", type: "book", title: "Other book", status: "done", linkedGoalId: "g_other" },
    ];
    assert.deepEqual(goalLinkedCatalog("g_read", catalog).map(b => b.id), ["b1", "b2", "b3", "b4"]);
    const s = goalCatalogSummary("g_read", catalog);
    assert.equal(s.total, 4);
    assert.equal(s.done, 2);
    assert.equal(s.ongoing, 1);
    assert.equal(s.planned, 1);
    assert.equal(s.target, 4);
    assert.equal(s.pct, 50);

    const targeted = goalCatalogSummary("g_read", catalog, { target: 50 });
    assert.equal(targeted.target, 50);
    assert.equal(targeted.pct, 4);

    const empty = goalCatalogSummary("missing", catalog);
    assert.deepEqual({ total: empty.total, done: empty.done, pct: empty.pct }, { total: 0, done: 0, pct: 0 });
});
