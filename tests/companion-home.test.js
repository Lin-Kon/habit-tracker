import { test } from "node:test";
import assert from "node:assert/strict";
import { recordGardenCare } from "#domain/garden.js";
import { createTask } from "#domain/tasks.js";
import { createKnowledgeItem } from "#domain/knowledge-bank.js";
import { findRelevantKnowledge } from "#domain/knowledge-retrieval.js";
import { createPeriodReflection } from "#domain/period-reflections.js";
import { createPeriodPlan } from "#domain/period-plans.js";

test("companion home domains preserve evidence and period links", () => {
    const task = createTask({ title: "Read chapter", goalId: "goal-1" }, "2026-01-01T10:00:00Z");
    assert.equal(task.ok, true);
    assert.equal(task.task.goalId, "goal-1");

    const knowledge = createKnowledgeItem({ title: "Active recall", tags: ["learning"] }, "2026-01-01T10:00:00Z");
    assert.equal(knowledge.ok, true);
    assert.equal(findRelevantKnowledge([knowledge.item], "learning")[0].item.id, knowledge.item.id);

    const reflection = createPeriodReflection({ period: "weekly", text: "I returned to reading", next: "Keep it small" }, "2026-01-01T10:00:00Z");
    const plan = createPeriodPlan({ period: reflection.reflection.period, notes: reflection.reflection.next }, "2026-01-01T10:00:00Z");
    assert.equal(plan.plan.status, "draft");
    assert.equal(plan.plan.period, "weekly");

    const garden = recordGardenCare(undefined, "roots", 1, "Rested deliberately");
    assert.equal(garden.roots, 1);
    assert.equal(garden.history[0].reason, "Rested deliberately");
});
