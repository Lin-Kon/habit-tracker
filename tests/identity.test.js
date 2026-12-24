import { test } from "node:test";
import assert from "node:assert/strict";
import { profileTitleForTotal, roleBadgesForHabits, yearInReviewNarrative } from "#domain/identity.js";

test("profileTitleForTotal evolves titles and reports next milestone", () => {
    const start = profileTitleForTotal(0);
    assert.equal(start.title, "Beginner");
    assert.equal(start.nextTitle, "Builder");
    assert.equal(start.nextAt, 10);

    const mid = profileTitleForTotal(60);
    assert.equal(mid.title, "Steady Hand");
    assert.equal(mid.level, 3);
    assert.equal(mid.nextAt, 150);

    const max = profileTitleForTotal(400);
    assert.equal(max.title, "Architect");
    assert.equal(max.nextTitle, null);
});

test("roleBadgesForHabits awards role badges after threshold check-ins", () => {
    const done12 = {};
    for (let i = 1; i <= 12; i += 1) {
        done12[`2026-12-${String(i).padStart(2, "0")}`] = 1;
    }
    const habits = [
        { type: "yes", name: "Read book", created: "2026-12-01", done: done12 },
        { type: "yes", name: "Morning walk", created: "2026-12-01", done: { "2026-12-01": 1, "2026-12-02": 1 } },
    ];
    const badges = roleBadgesForHabits(habits);
    const reader = badges.find(b => b.id === "role_reader");
    const mover = badges.find(b => b.id === "role_mover");
    assert.equal(reader.earned, true);
    assert.equal(reader.count, 12);
    assert.equal(mover.earned, false);
    assert.equal(mover.count, 2);
});

test("yearInReviewNarrative synthesizes turning points and handles empty years", () => {
    const empty = yearInReviewNarrative([], "2026");
    assert.equal(empty.totalCheckIns, 0);
    assert.equal(empty.turningPoint, null);
    assert.match(empty.paragraphs[0], /No check-ins/);

    const habits = [
        { type: "yes", name: "Read", done: { "2026-01-05": 1, "2026-03-01": 1, "2026-03-02": 1, "2026-03-03": 1 } },
        { type: "yes", name: "Walk", done: { "2026-03-02": 1 } },
    ];
    const review = yearInReviewNarrative(habits, "2026");
    assert.equal(review.totalCheckIns, 5);
    assert.equal(review.activeMonths, 2);
    assert.equal(review.topHabit.name, "Read");
    assert.equal(review.turningPoint.month, "2026-03");
    assert.equal(review.turningPoint.count, 4);
    assert.equal(review.paragraphs.length, 2);
});
