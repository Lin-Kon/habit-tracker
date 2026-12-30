import test from "node:test";
import assert from "node:assert/strict";
import {
    computeEcologySnapshot,
    getZoneEvidence,
    marginalDailyYield,
    recordEcologyEvidence,
} from "#domain/garden-ecology.js";
import { dispatch, onEvent, resetDispatcher } from "#application/dispatcher.js";
import { registerAllCommands } from "#application/register-commands.js";
import { state } from "#domain/state.js";
import { reset } from "./helpers.js";

test("toggle-spam deduplication blocks duplicate water awards on the same habit and day", () => {
    const g = {};
    const first = recordEcologyEvidence(g, {
        kind: "water",
        amount: 1,
        reason: "Completed habit: Read",
        sourceKind: "habit",
        sourceId: "hab-1",
        dateKey: "2026-12-30",
        actionKind: "complete",
        now: "2026-12-30T08:00:00Z",
    });
    assert.equal(first.applied, true);
    assert.equal(first.duplicate, false);
    const afterFirst = first.garden.water;

    for (let i = 0; i < 50; i += 1) {
        const dup = recordEcologyEvidence(first.garden, {
            kind: "water",
            amount: 1,
            reason: "Completed habit: Read",
            sourceKind: "habit",
            sourceId: "hab-1",
            dateKey: "2026-12-30",
            actionKind: "complete",
            now: "2026-12-30T09:00:00Z",
        });
        assert.equal(dup.applied, false);
        assert.equal(dup.duplicate, true);
        assert.equal(dup.garden.water, afterFirst);
    }
});

test("Michaelis-Menten saturation keeps excessive single-day actions bounded and prevents fake deep roots", () => {
    let g = {};
    // Log 100 distinct water actions on a single day
    for (let i = 0; i < 100; i += 1) {
        g = recordEcologyEvidence(g, {
            kind: "water",
            amount: 1,
            reason: `Action ${i}`,
            sourceKind: "habit",
            sourceId: `hab-${i}`,
            dateKey: "2026-12-30",
            actionKind: "complete",
            now: "2026-12-30T10:00:00Z",
        }).garden;
    }
    const eco = computeEcologySnapshot(g, { nowMs: Date.parse("2026-12-30T12:00:00Z") });
    assert.ok(eco.water < 6, `Single-day water should saturate below soft cap 6, got ${eco.water}`);
    assert.ok(eco.rootDepth < 0.05, "Water binge alone must not build deep roots");
    assert.ok(eco.stage <= 1, "Dual-gate must block advancing past Sprout with zero root spread");
    assert.ok(marginalDailyYield("water", 0, 1) > marginalDailyYield("water", 20, 1));
});

test("root depth and epoch rings are strictly monotonic across 365 quiet days and compaction preserves history", () => {
    let g = {};
    // Build 75 distinct evidence entries across 3 months (triggers overflow folding into epochRings)
    for (let i = 0; i < 75; i += 1) {
        const month = i < 25 ? "09" : i < 50 ? "10" : "11";
        const day = String((i % 25) + 1).padStart(2, "0");
        const dateKey = `2026-${month}-${day}`;
        g = recordEcologyEvidence(g, {
            kind: i % 3 === 0 ? "roots" : i % 3 === 1 ? "nutrients" : "sunlight",
            amount: 1,
            reason: `Milestone ${i}`,
            sourceKind: "test",
            sourceId: `ev-${i}`,
            dateKey,
            actionKind: "log",
            now: `${dateKey}T12:00:00Z`,
        }).garden;
    }
    assert.ok(g.evidenceLog.length <= 60);
    assert.ok(g.epochRings.length >= 1, "Overflow entries must compact into immutable epochRings");

    const before = computeEcologySnapshot(g, { nowMs: Date.parse("2026-11-26T12:00:00Z") });
    const afterYear = computeEcologySnapshot(g, { nowMs: Date.parse("2027-11-26T12:00:00Z") });

    assert.equal(afterYear.rootDepth, before.rootDepth, "Roots must never shrink during quiet year");
    assert.equal(afterYear.stage, before.stage, "Stage must never regress");
    assert.equal(afterYear.epochRingCount, before.epochRingCount, "Epoch rings must persist");
    assert.ok(afterYear.vigor >= 0.28, "Canopy vigor must never drop below compassionate floor");
    assert.equal(afterYear.season.key, "solstice_rest");

    // Verify zone inspector exposes receipts & epoch rings
    const trunk = getZoneEvidence(g, "trunk");
    assert.ok(trunk.receipts.length > 0);
    assert.ok(trunk.rings.length > 0);
});

test("gentle return after >=3 days increments returnCount and deepens roots, while rest days freeze cooling", () => {
    const d1 = recordEcologyEvidence({}, {
        kind: "water", amount: 1, sourceKind: "habit", sourceId: "h1", dateKey: "2026-12-01", now: "2026-12-01T10:00:00Z",
    }).garden;
    const d5 = recordEcologyEvidence(d1, {
        kind: "water", amount: 1, sourceKind: "habit", sourceId: "h1", dateKey: "2026-12-06", now: "2026-12-06T10:00:00Z",
    }).garden;
    assert.equal(d5.returnCount, 1);
    assert.ok(d5.lastReason.includes("gentle return"));

    const ecoRest = computeEcologySnapshot(d5, { nowMs: Date.parse("2026-12-07T10:00:00Z"), isRestDay: true });
    assert.equal(ecoRest.season.key, "solstice_rest");
    assert.equal(ecoRest.season.transitionReason, "deliberate_rest");
});

test("evidence seam emits garden/grown on unique events and stays silent on duplicates", () => {
    reset({});
    resetDispatcher();
    registerAllCommands();
    const events = [];
    const unsub = onEvent("garden/grown", ev => events.push(ev));
    try {
        const r1 = dispatch("garden/recordCare", { kind: "roots", amount: 1, reason: "Rested", sourceKind: "day", sourceId: "2026-12-30", dateKey: "2026-12-30", actionKind: "rest" });
        const r2 = dispatch("garden/recordCare", { kind: "roots", amount: 1, reason: "Rested", sourceKind: "day", sourceId: "2026-12-30", dateKey: "2026-12-30", actionKind: "rest" });
        assert.equal(r1.applied, true);
        assert.equal(r2.applied, false);
        assert.equal(r2.duplicate, true);
        assert.equal(events.length, 1);
        assert.equal(state.garden.receiptKeys.length, 1);
    } finally {
        unsub();
        resetDispatcher();
    }
});
