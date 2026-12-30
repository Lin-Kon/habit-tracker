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

test("local species mango, banana, and banyan normalize and render species-specific roots and features", async () => {
    const { normalizeGarden } = await import("#domain/garden-ecology.js");
    const { livingMemoryTreeSvg } = await import("#ui/views/garden-tree-svg.js");

    for (const sp of ["mango", "banana", "banyan"]) {
        const g = normalizeGarden({ species: sp, stage: 4, water: 40, sunlight: 40, nutrients: 40, roots: 40, legacyStageFloor: 4 });
        assert.equal(g.species, sp);
        const eco = computeEcologySnapshot(g, { nowMs: Date.parse("2026-12-30T12:00:00Z") });
        const svg = String(livingMemoryTreeSvg(eco, { now: new Date(2026, 11, 30, 12, 0) }));
        assert.ok(svg.includes(`viewBox="0 0 320 264"`));
        if (sp === "mango") {
            const springSvg = String(livingMemoryTreeSvg({ ...eco, season: { ...eco.season, key: "spring", label: "Spring" } }, { now: new Date(2026, 3, 15, 12, 0) }));
            assert.ok(springSvg.includes("ltree-mango-blossom"));
            assert.ok(!springSvg.includes("ltree-fruit-mango"));
            const summerSvg = String(livingMemoryTreeSvg({ ...eco, season: { ...eco.season, key: "summer", label: "Summer" } }, { now: new Date(2026, 6, 15, 12, 0) }));
            assert.ok(summerSvg.includes("ltree-fruit-mango"));
            assert.ok(!summerSvg.includes("ltree-mango-blossom"));
            assert.ok(!svg.includes("ltree-fruit-mango"));
            assert.ok(!svg.includes("ltree-mango-blossom"));
        }
        if (sp === "banana") {
            assert.ok(svg.includes("ltree-root-corm"));
            assert.ok(svg.includes("ltree-fruit-banana"));
        }
        if (sp === "banyan") { assert.ok(svg.includes("ltree-aerial-root")); }
    }
});

test("Living Memory Tree switches from sun during daytime to moon and stars at night", async () => {
    const { livingMemoryTreeSvg, resolveDayPhase } = await import("#ui/views/garden-tree-svg.js");
    const eco = computeEcologySnapshot({ species: "mango", stage: 3, water: 20, sunlight: 20, nutrients: 20, roots: 20, legacyStageFloor: 3 });

    const noon = new Date(2026, 11, 30, 12, 0);
    assert.equal(resolveDayPhase(noon).phase, "day");
    const daySvg = String(livingMemoryTreeSvg(eco, { now: noon }));
    assert.ok(daySvg.includes("ltree-sun-disc"));
    assert.ok(!daySvg.includes("ltree-moon"));

    const night = new Date(2026, 11, 30, 22, 30);
    assert.equal(resolveDayPhase(night).phase, "night");
    const nightSvg = String(livingMemoryTreeSvg(eco, { now: night }));
    assert.ok(!nightSvg.includes("ltree-sun-disc"));
    assert.ok(nightSvg.includes("ltree-moon"));
    assert.ok(nightSvg.includes("ltree-stars"));
});

test("Living Memory Tree renders pet, winter dawn mist, fuller cherry spring drift, clickable nodes/rings, and rain weather layer", async () => {
    const { livingMemoryTreeSvg, resolveWeatherState } = await import("#ui/views/garden-tree-svg.js");
    const baseEco = computeEcologySnapshot({
        species: "cherry",
        stage: 4,
        water: 40,
        sunlight: 40,
        nutrients: 40,
        roots: 40,
        rootDays: ["2026-12-01", "2026-12-05", "2026-12-10", "2026-12-15"],
        legacyStageFloor: 4,
    });

    const springCherry = String(livingMemoryTreeSvg(
        { ...baseEco, season: { ...baseEco.season, key: "spring", label: "Spring" } },
        {
            now: new Date(2026, 3, 10, 12, 0),
            pet: { type: "cat", name: "Miso", emoji: "😾", mood: "resting" },
            equipped: { lighting: "light_lantern" },
            rootReceipts: [{ id: "r-1", kind: "roots", reason: "Evening reflection", dateKey: "2026-12-15" }],
            trunkRings: [{ id: "ring-2026-11", period: "2026-11", dayCount: 14 }],
            activeReceiptId: "r-1",
            activeRingId: "ring-2026-11",
        },
    ));
    assert.ok(springCherry.includes("ltree-pet"));
    assert.ok(springCherry.includes("Miso"));
    assert.ok(springCherry.includes("🐈"));
    assert.ok(!springCherry.includes("😾"));
    assert.ok(springCherry.includes(`data-pet-care="pet"`));
    assert.ok(springCherry.includes(`data-ltree-node-receipt="r-1"`));
    assert.ok(springCherry.includes(`data-ltree-ring-id="ring-2026-11"`));
    assert.ok(springCherry.includes("ltree-node-hit is-active"));
    assert.ok(springCherry.includes("ltree-ring-hit is-active"));
    assert.ok(springCherry.includes("ltree-drift-4"));
    const petalCount = (springCherry.match(/class="ltree-drift /g) || []).length;
    assert.equal(petalCount, 14);

    const dogSvg = String(livingMemoryTreeSvg(baseEco, {
        pet: { type: "dog", name: "Pipo", emoji: "🐶", mood: "content" },
    }));
    assert.ok(dogSvg.includes("🐕"));
    assert.ok(!dogSvg.includes("🐶"));

    const winterDawn = String(livingMemoryTreeSvg(
        { ...baseEco, season: { ...baseEco.season, key: "winter", label: "Winter" } },
        { dayPhase: "dawn", weatherMode: "rain" },
    ));
    assert.ok(winterDawn.includes("ltree-mist"));
    assert.ok(winterDawn.includes("weather-rain"));
    assert.ok(winterDawn.includes("ltree-raindrop"));
    assert.ok(winterDawn.includes("ltree-puddle-ripple"));

    const snowSvg = String(livingMemoryTreeSvg(
        { ...baseEco, season: { ...baseEco.season, key: "winter", label: "Winter" } },
        { dayPhase: "day", weatherMode: "snow" },
    ));
    assert.ok(snowSvg.includes("weather-snow"));
    assert.ok(snowSvg.includes("ltree-snowflake"));
    assert.ok(snowSvg.includes("ltree-snow-drift"));

    assert.equal(resolveWeatherState({ override: "rain" }).isRain, true);
    assert.equal(resolveWeatherState({ override: "snow" }).isSnow, true);
    assert.equal(resolveWeatherState({ override: "snow" }).isRain, false);
    assert.equal(resolveWeatherState({ override: "clear" }).isRain, false);
    assert.equal(resolveWeatherState({ override: "clear" }).isSnow, false);
});
