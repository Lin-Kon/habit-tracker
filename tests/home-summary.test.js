import { test } from "node:test";
import assert from "node:assert/strict";
import { homeDomainSnapshot } from "#domain/home-logic.js";

test("homeDomainSnapshot summarizes open tasks, active promises, goals, habits, learning, palace due recalls, and reflections", () => {
    const snap = homeDomainSnapshot({
        tasks: [
            { id: "t1", done: false },
            { id: "t2", done: true },
            { id: "t3", status: "done" },
        ],
        promises: [
            { id: "p1", status: "active" },
            { id: "p2", status: "kept" },
        ],
        settings: {
            goals: [
                { id: "g1", status: "active" },
                { id: "g2", status: "paused" },
                { id: "g3", status: "done" },
            ],
        },
        knowledgeBank: [{ id: "k1" }, { id: "k2" }],
        memoryPalaces: [
            {
                id: "pal1",
                rooms: [
                    {
                        id: "r1",
                        loci: [
                            { id: "l1", nextReview: "2026-12-30" },
                            { id: "l2", nextReview: "2027-01-05" },
                        ],
                    },
                ],
            },
        ],
        periodReflections: [{ id: "ref1", period: "daily" }],
        reviews: [{ id: "rev1", period: "weekly", date: "2026-12-28" }],
    }, { habitsDone: 2, habitsTotal: 5, today: "2026-12-31" });

    assert.deepEqual(snap, {
        habits: { done: 2, total: 5 },
        tasks: { open: 1, total: 3 },
        promises: { active: 1, total: 2 },
        goals: { active: 1, total: 3 },
        learning: { count: 2 },
        palaceDue: { count: 1 },
        reflections: { count: 1 },
        latestReview: { id: "rev1", period: "weekly", date: "2026-12-28" },
    });
});

test("homeDomainSnapshot handles empty state safely", () => {
    const snap = homeDomainSnapshot({});
    assert.deepEqual(snap, {
        habits: { done: 0, total: 0 },
        tasks: { open: 0, total: 0 },
        promises: { active: 0, total: 0 },
        goals: { active: 0, total: 0 },
        learning: { count: 0 },
        palaceDue: { count: 0 },
        reflections: { count: 0 },
        latestReview: null,
    });
});
