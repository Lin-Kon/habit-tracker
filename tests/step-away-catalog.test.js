import assert from "node:assert/strict";
import { test } from "node:test";
import {
    STEP_AWAY_CATEGORIES,
    STEP_AWAY_PROMPTS,
    pickStepAwayPrompt,
} from "../js/domain/step-away-catalog.js";

test("step-away catalog covers all four categories with valid unique prompts", () => {
    const catIds = new Set(STEP_AWAY_CATEGORIES.map(c => c.id));
    assert.equal(catIds.size, 4);
    assert.ok(STEP_AWAY_PROMPTS.length >= 12);

    const seen = new Set();
    for (const p of STEP_AWAY_PROMPTS) {
        assert.ok(p.id && !seen.has(p.id), `duplicate or empty id: ${p.id}`);
        seen.add(p.id);
        assert.ok(catIds.has(p.category), `unknown category: ${p.category}`);
        assert.ok(p.title.trim().length > 0);
        assert.ok(p.prompt.trim().length > 0);
    }
});

test("pickStepAwayPrompt respects excludeId, category, and deterministic rng", () => {
    const first = pickStepAwayPrompt({ rng: () => 0 });
    assert.equal(first.id, STEP_AWAY_PROMPTS[0].id);

    const next = pickStepAwayPrompt({ excludeId: first.id, rng: () => 0 });
    assert.notEqual(next.id, first.id);

    const inner = pickStepAwayPrompt({ category: "inner", rng: () => 0.5 });
    assert.equal(inner.category, "inner");

    const low = pickStepAwayPrompt({ settingHint: "low_energy", rng: () => 0.99 });
    assert.ok(low.settingHint === "low_energy" || low.settingHint === "anywhere");
});
