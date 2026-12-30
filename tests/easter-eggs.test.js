import assert from "node:assert/strict";
import { test } from "node:test";
import {
    EASTER_EGGS,
    createEmptyEasterEggState,
    evaluateComboEgg,
    normalizeEasterEggState,
} from "../js/domain/easter-eggs.js";

test("combo easter egg unlocks once at 5x and 10x and tracks new best after 5x", () => {
    assert.ok(EASTER_EGGS.length >= 2);
    let s = createEmptyEasterEggState();

    let r = evaluateComboEgg(s, 3, "2026-12-30T00:00:00.000Z");
    assert.equal(r.unlockedEgg, null);
    assert.equal(r.isRecord, false);
    assert.equal(r.nextState.comboBest, 3);
    s = r.nextState;

    r = evaluateComboEgg(s, 5, "2026-12-30T00:01:00.000Z");
    assert.equal(r.unlockedEgg?.id, "toast-combo-5");
    assert.equal(r.isRecord, false);
    assert.equal(r.nextState.comboBest, 5);
    s = r.nextState;

    // Beating 5x triggers record break without re-unlocking 5x
    r = evaluateComboEgg(s, 6, "2026-12-30T00:02:00.000Z");
    assert.equal(r.unlockedEgg, null);
    assert.equal(r.isRecord, true);
    assert.equal(r.nextState.comboBest, 6);
    s = r.nextState;

    // Reaching 10x unlocks the second egg and flags a new best
    r = evaluateComboEgg(s, 10, "2026-12-30T00:03:00.000Z");
    assert.equal(r.unlockedEgg?.id, "toast-combo-10");
    assert.equal(r.isRecord, true);
    assert.equal(r.nextState.comboBest, 10);
    s = r.nextState;

    // Repeating 10x does not re-unlock or break record
    r = evaluateComboEgg(s, 10, "2026-12-30T00:04:00.000Z");
    assert.equal(r.unlockedEgg, null);
    assert.equal(r.isRecord, false);
});

test("normalizeEasterEggState drops unknown ids and invalid counts", () => {
    const clean = normalizeEasterEggState({
        comboBest: -5,
        unlocked: {
            "toast-combo-5": { at: "2026-12-30" },
            "fake-egg": { at: "2026-12-30" },
        },
    });
    assert.equal(clean.comboBest, 0);
    assert.ok(clean.unlocked["toast-combo-5"]);
    assert.equal(clean.unlocked["fake-egg"], undefined);
});
