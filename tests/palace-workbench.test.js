import test from "node:test";
import assert from "node:assert/strict";
import { state } from "../js/domain/state.js";
import {
    addLocus,
    addRoom,
    bulkAddLoci,
    buildReviewQueue,
    computeQueueStats,
    computeReviewForecast,
    createPalace,
    deleteLociBulk,
    exportLociDelimited,
    getDueLoci,
    getLocusStatus,
    hasCloze,
    isLeechLocus,
    moveLoci,
    normalizeSrsConfig,
    parseBulkLociInput,
    parseClozeSegments,
    recordRecall,
    resetLociProgress,
    restoreLocus,
    setLociSuspended,
    updatePalaceMeta,
} from "../js/domain/memory-palace.js";
import { dispatch } from "../js/application/dispatcher.js";
import { registerKnowledgeCommands } from "../js/application/knowledge-commands.js";

registerKnowledgeCommands();

const TODAY = "2026-12-27";

test("parseBulkLociInput handles pipe, tab, CSV, headers, separators, and invalid rows", () => {
    const raw = [
        "Anchor | Fact | Cue",
        "--- | --- | ---",
        "Front Gate | Vagus nerve (CN X) | Rest and digest",
        "Stairs\tAccessory nerve (CN XI)\tShrug shoulders",
        "Desk,\"Hypoglossal, CN XII\",\"Tongue motor\"",
        "BrokenLineWithoutDelimiter",
        "OnlyAnchor | ",
    ].join("\n");

    const parsed = parseBulkLociInput(raw);
    assert.equal(parsed.rows.length, 3);
    assert.deepEqual(parsed.rows[0], { anchor: "Front Gate", fact: "Vagus nerve (CN X)", cue: "Rest and digest" });
    assert.deepEqual(parsed.rows[1], { anchor: "Stairs", fact: "Accessory nerve (CN XI)", cue: "Shrug shoulders" });
    assert.deepEqual(parsed.rows[2], { anchor: "Desk", fact: "Hypoglossal, CN XII", cue: "Tongue motor" });
    assert.equal(parsed.skipped.length, 2);
});

test("bulkAddLoci, moveLoci, setLociSuspended, resetLociProgress, and deleteLociBulk operate cleanly", () => {
    let { palace } = createPalace({ name: "Anatomy" });
    const r1 = addRoom(palace, { name: "Zone A" });
    const r2 = addRoom(r1.palace, { name: "Zone B" });
    palace = r2.palace;

    const bulk = bulkAddLoci(palace, r1.room.id, [
        { anchor: "A1", fact: "F1", cue: "C1" },
        { anchor: "A2", fact: "F2", cue: "" },
        { anchor: "A3", fact: "F3", cue: "C3" },
    ], { today: TODAY });
    assert.equal(bulk.ok, true);
    assert.equal(bulk.count, 3);
    palace = bulk.palace;

    const [l1, l2, l3] = bulk.loci;
    const moved = moveLoci(palace, [l1.id, l2.id], r2.room.id);
    assert.equal(moved.ok, true);
    assert.equal(moved.count, 2);
    assert.equal(moved.palace.rooms.find(r => r.id === r1.room.id).loci.length, 1);
    assert.equal(moved.palace.rooms.find(r => r.id === r2.room.id).loci.length, 2);

    const susp = setLociSuspended(moved.palace, [l1.id], true);
    assert.equal(susp.ok, true);
    assert.equal(susp.count, 1);
    assert.equal(getDueLoci(susp.palace, TODAY).length, 2);

    const progressed = {
        ...susp.palace,
        rooms: susp.palace.rooms.map(r => ({
            ...r,
            loci: r.loci.map(l => l.id === l2.id ? { ...l, reps: 4, lapses: 2, ease: 1.8, intervalDays: 14, attempts: 6 } : l),
        })),
    };
    const reset = resetLociProgress(progressed, [l2.id], TODAY);
    assert.equal(reset.ok, true);
    const resetL2 = reset.palace.rooms.find(r => r.id === r2.room.id).loci.find(l => l.id === l2.id);
    assert.equal(resetL2.reps, 0);
    assert.equal(resetL2.lapses, 0);
    assert.equal(resetL2.ease, 2.5);
    assert.equal(resetL2.intervalDays, 1);
    assert.equal(resetL2.attempts, 0);

    const del = deleteLociBulk(reset.palace, [l1.id, l3.id]);
    assert.equal(del.ok, true);
    assert.equal(del.count, 2);
    assert.equal(del.palace.rooms.flatMap(r => r.loci).length, 1);
});

test("recordRecall tracks lapses, leech detection, queue stats, and forecast buckets", () => {
    let { palace } = createPalace({ name: "Law" });
    const rm = addRoom(palace, { name: "Cases" });
    palace = addLocus(rm.palace, rm.room.id, { anchor: "Door", fact: "Holding", today: TODAY }).palace;
    let loc = palace.rooms[0].loci[0];

    assert.equal(getLocusStatus(loc, TODAY), "new");
    loc = recordRecall(loc, 1, TODAY);
    loc = recordRecall(loc, 1, TODAY);
    loc = recordRecall(loc, 1, TODAY);
    assert.equal(loc.lapses, 3);
    assert.equal(isLeechLocus(loc), true);

    const loci = [
        loc,
        { id: "n1", anchor: "N1", fact: "FN1", attempts: 0, reps: 0, nextReview: TODAY },
        { id: "o1", anchor: "O1", fact: "FO1", attempts: 2, reps: 1, nextReview: "2026-12-20" },
        { id: "d1", anchor: "D1", fact: "FD1", attempts: 2, reps: 1, nextReview: TODAY },
        { id: "m1", anchor: "M1", fact: "FM1", attempts: 4, reps: 4, nextReview: "2026-12-30" },
        { id: "s1", anchor: "S1", fact: "FS1", attempts: 1, reps: 0, suspended: true, nextReview: TODAY },
    ];

    const stats = computeQueueStats(loci, TODAY);
    assert.equal(stats.total, 6);
    assert.equal(stats.newCount, 1);
    assert.equal(stats.overdue, 1);
    assert.equal(stats.due, 2);
    assert.equal(stats.mastered, 1);
    assert.equal(stats.leeches, 1);
    assert.equal(stats.suspended, 1);

    const forecast = computeReviewForecast(loci, TODAY, 7);
    assert.equal(forecast.length, 7);
    assert.equal(forecast[0].date, TODAY);
    assert.equal(forecast[0].count, 3); // overdue + new + due (suspended excluded)
    assert.equal(forecast[1].count, 1); // loc nextReview = 2026-12-28
    assert.equal(forecast[3].count, 1); // m1 nextReview = 2026-12-30
});

test("restoreLocus and dispatcher undo snapshot work end-to-end", () => {
    const prevCount = state.memoryPalaces.length;
    const p = dispatch("palace/create", { name: "Workbench Test" }).palace;
    const r = dispatch("palace/addRoom", { palaceId: p.id, name: "Shelf" }).room;
    const b = dispatch("palace/bulkAddLoci", {
        palaceId: p.id,
        roomId: r.id,
        entries: [{ anchor: "Book", fact: "Date 1945" }],
        today: TODAY,
    });
    assert.equal(b.ok, true);
    const locusId = b.loci[0].id;

    const recalled = dispatch("palace/recall", {
        palaceId: p.id,
        roomId: r.id,
        locusId,
        quality: 5,
        today: TODAY,
    });
    assert.equal(recalled.ok, true);
    assert.equal(recalled.previousLocus.reps, 0);
    assert.equal(recalled.locus.reps, 1);

    const undone = dispatch("palace/restoreLocus", {
        palaceId: p.id,
        roomId: r.id,
        snapshot: recalled.previousLocus,
    });
    assert.equal(undone.ok, true);
    assert.equal(undone.locus.reps, 0);

    const directRestore = restoreLocus(state.memoryPalaces.find(x => x.id === p.id), r.id, recalled.previousLocus);
    assert.equal(directRestore.ok, true);

    // Clean up test palace from shared state
    dispatch("palace/deletePalace", { palaceId: p.id });
    assert.equal(state.memoryPalaces.length, prevCount);
});

test("hasCloze and parseClozeSegments split cloze deletions safely", () => {
    assert.equal(hasCloze("Plain fact"), false);
    assert.equal(hasCloze("CN X is the {{vagus}} nerve"), true);
    assert.equal(hasCloze("{{c1::Mitochondria::organelle}} makes ATP"), true);

    const parts = parseClozeSegments("{{c1::Mitochondria::organelle}} makes {{ATP}}.");
    assert.deepEqual(parts, [
        { text: "Mitochondria", isCloze: true, hint: "organelle" },
        { text: " makes ", isCloze: false, hint: "" },
        { text: "ATP", isCloze: true, hint: "" },
        { text: ".", isCloze: false, hint: "" },
    ]);
});

test("parseBulkLociInput and bulkAddLoci handle duplicate detection, skip, and update modes", () => {
    let { palace } = createPalace({ name: "Pharma" });
    const rm = addRoom(palace, { name: "Beta Blockers" });
    palace = addLocus(rm.palace, rm.room.id, { anchor: "Door", fact: "Propranolol", cue: "Old cue", today: TODAY }).palace;
    const existingLoci = palace.rooms[0].loci;

    const raw = [
        "Door | Propranolol | Updated cue",
        "Desk | Atenolol | Beta-1 selective",
        "Desk | Atenolol | Dup in batch",
        "Window | Metoprolol | Extended release",
    ].join("\n");

    const parsed = parseBulkLociInput(raw, { existingLoci });
    assert.equal(parsed.rows.length, 4);
    assert.equal(parsed.duplicateCount, 2);
    assert.equal(parsed.newCount, 2);
    assert.equal(parsed.duplicates[0].existingId, existingLoci[0].id);
    assert.equal(parsed.duplicates[1].inBatch, true);

    const skipped = bulkAddLoci(palace, rm.room.id, parsed.rows, { today: TODAY, duplicateMode: "skip" });
    assert.equal(skipped.ok, true);
    assert.equal(skipped.count, 2);
    assert.equal(skipped.skippedCount, 2);
    assert.equal(skipped.palace.rooms[0].loci[0].cue, "Old cue");

    const updated = bulkAddLoci(palace, rm.room.id, parsed.rows, { today: TODAY, duplicateMode: "update" });
    assert.equal(updated.ok, true);
    assert.equal(updated.count, 2);
    assert.equal(updated.updatedCount, 1);
    assert.equal(updated.palace.rooms[0].loci[0].cue, "Updated cue");
});

test("exportLociDelimited escapes CSV and TSV cleanly", () => {
    const rows = [
        { anchor: "Desk", fact: 'Alpha, "Beta"', cue: "Note\tLine", roomName: "Z1", palaceName: "P1", status: "due", intervalDays: 3, ease: 2.35, reps: 2, lapses: 1, nextReview: TODAY, suspended: false },
    ];
    const csv = exportLociDelimited(rows, "csv");
    assert.match(csv, /^Anchor,Fact,Cue,/);
    assert.match(csv, /"Alpha, ""Beta"""/);

    const tsv = exportLociDelimited(rows, "tsv");
    assert.match(tsv, /^Anchor\tFact\tCue\t/);
    assert.match(tsv, /Note Line/);
});

test("buildReviewQueue enforces daily caps, priority ordering, bury list, and srsConfig persistence", () => {
    const cfg = normalizeSrsConfig({ newPerDay: 1, maxReviewsPerDay: 2, queueOrder: "overdue" });
    assert.deepEqual(cfg, { newPerDay: 1, maxReviewsPerDay: 2, queueOrder: "overdue" });

    const { palace } = createPalace({ name: "Cardio", srsConfig: cfg });
    assert.deepEqual(palace.srsConfig, cfg);
    const meta = updatePalaceMeta(palace, { srsConfig: { queueOrder: "ease" } });
    assert.equal(meta.palace.srsConfig.queueOrder, "ease");
    assert.equal(meta.palace.srsConfig.newPerDay, 1);

    const items = [
        { locus: { id: "n1", attempts: 0, ease: 2.5, nextReview: TODAY } },
        { locus: { id: "n2", attempts: 0, ease: 2.5, nextReview: TODAY } },
        { locus: { id: "d1", attempts: 2, ease: 2.4, nextReview: TODAY } },
        { locus: { id: "o1", attempts: 3, ease: 1.7, nextReview: "2026-12-20" } },
        { locus: { id: "o2", attempts: 2, ease: 2.1, nextReview: "2026-12-22" } },
        { locus: { id: "b1", attempts: 2, ease: 1.5, nextReview: "2026-12-10" } },
    ];

    const res = buildReviewQueue(items, {
        today: TODAY,
        newPerDay: 1,
        maxReviewsPerDay: 2,
        queueOrder: "overdue",
        buriedIds: new Set(["b1"]),
    });
    assert.deepEqual(res.queue.map(i => i.locus.id), ["o1", "o2", "n1"]);
    assert.equal(res.capped, true);
    assert.equal(res.skippedNew, 1);
    assert.equal(res.skippedReviews, 1);

    const easeRes = buildReviewQueue(items, { today: TODAY, queueOrder: "ease", ignoreCaps: true });
    assert.equal(easeRes.queue[0].locus.id, "b1");
    assert.equal(easeRes.queue[1].locus.id, "o1");
});

test("generateLargeSamplePalace produces deterministic hundreds-scale decks with mixed SRS buckets", async () => {
    const { generateLargeSamplePalace } = await import("../js/domain/sample/palace-generator.js");
    const p1 = generateLargeSamplePalace({ preset: "anatomy", zoneCount: 15, totalStops: 500, today: TODAY, seed: 42 });
    const p2 = generateLargeSamplePalace({ preset: "anatomy", zoneCount: 15, totalStops: 500, today: TODAY, seed: 42 });
    assert.equal(p1.rooms.length, 15);
    const loci1 = p1.rooms.flatMap(r => r.loci);
    const loci2 = p2.rooms.flatMap(r => r.loci);
    assert.equal(loci1.length, 500);
    assert.equal(loci1[0].anchor, loci2[0].anchor);
    assert.equal(loci1[0].fact, loci2[0].fact);
    assert.equal(new Set(loci1.map(l => l.id)).size, 500);

    const stats = computeQueueStats(loci1, TODAY);
    assert.ok(stats.newCount > 50);
    assert.ok(stats.overdue > 50);
    assert.ok(stats.due > 50);
    assert.ok(stats.learning > 40);
    assert.ok(stats.mastered > 50);
    assert.ok(stats.leeches > 15);
    assert.ok(stats.suspended > 10);

    const q = buildReviewQueue(
        getDueLoci(p1, TODAY),
        { today: TODAY, ...p1.srsConfig },
    );
    assert.equal(q.capped, true);
    assert.ok(q.queue.length <= p1.srsConfig.newPerDay + p1.srsConfig.maxReviewsPerDay);
});

test("palace-templates exposes scenarios, zone layouts, and bookshelf variants", async () => {
    const {
        SCENARIO_TEMPLATES,
        ZONE_TEMPLATES,
        PROP_VARIANTS,
        getPropVariants,
        getZoneTemplate,
    } = await import("../js/domain/palace-templates.js");
    assert.ok(SCENARIO_TEMPLATES.length >= 6);
    assert.ok(ZONE_TEMPLATES.length >= 5);
    assert.deepEqual(
        PROP_VARIANTS.bookshelf.map(v => v.id),
        ["classic", "floating", "corner", "cabinet"],
    );
    assert.equal(getPropVariants("bookshelf").length, 4);
    assert.equal(getPropVariants("chair").length, 2);
    assert.deepEqual(getPropVariants("unknown"), []);
    const nook = getZoneTemplate("study-nook");
    assert.ok(nook);
    assert.ok(nook.props.some(p => p.kind === "bookshelf" && p.variant === "classic"));
});

test("addRoomProp, updateRoomProp, and palace packs preserve prop.variant", async () => {
    const { addRoomProp, updateRoomProp } = await import("../js/domain/memory-palace.js");
    const { buildPalacePack, importPalacePack } = await import("../js/domain/palace-share.js");
    const base = createPalace({
        name: "Variant Palace",
        theme: "library",
        rooms: [{ id: "r1", name: "Reading Room", color: "indigo", props: [], loci: [] }],
    }).palace;

    const added = addRoomProp(base, "r1", {
        id: "p1",
        kind: "bookshelf",
        label: "Corner Shelf",
        variant: "corner",
        x: 120,
        y: 140,
    });
    assert.equal(added.ok, true);
    assert.equal(added.prop.variant, "corner");

    const updated = updateRoomProp(added.palace, "r1", "p1", { variant: "cabinet" });
    assert.equal(updated.ok, true);
    assert.equal(updated.prop.variant, "cabinet");

    const packed = buildPalacePack(updated.palace, { creatorName: "Tester" });
    assert.equal(packed.ok, true);
    assert.equal(packed.pack.palace.rooms[0].props[0].variant, "cabinet");

    const imported = importPalacePack(packed.pack, { today: TODAY });
    assert.equal(imported.ok, true);
    assert.equal(imported.palace.rooms[0].props[0].variant, "cabinet");
});

test("setPalacePref persists homePalaceId and defaults useIllustratedBackdrop to true", async () => {
    const { setPalacePref } = await import("../js/application/settings-commands.js");
    const { state } = await import("../js/domain/state.js");
    state.settings.palacePrefs = undefined;
    const res1 = setPalacePref("homePalaceId", "pal_home_1");
    assert.equal(res1.ok, true);
    assert.equal(state.settings.palacePrefs.homePalaceId, "pal_home_1");
    assert.equal(state.settings.palacePrefs.useIllustratedBackdrop, true);
    const res2 = setPalacePref("homePalaceId", null);
    assert.equal(res2.ok, true);
    assert.equal(state.settings.palacePrefs.homePalaceId, null);
});

test("palace-template-catalog generates 150+ templates across 12 categories with search and custom creation", async () => {
    const {
        BUILTIN_SVG_TEMPLATES,
        TEMPLATE_CATEGORIES,
        buildCustomSvgTemplate,
        getSvgTemplateById,
        searchSvgTemplates,
    } = await import("../js/domain/palace-template-catalog.js");
    assert.equal(TEMPLATE_CATEGORIES.length, 12);
    assert.ok(BUILTIN_SVG_TEMPLATES.length >= 150, `expected >=150, got ${BUILTIN_SVG_TEMPLATES.length}`);
    assert.equal(new Set(BUILTIN_SVG_TEMPLATES.map(t => t.id)).size, BUILTIN_SVG_TEMPLATES.length);

    const p1 = searchSvgTemplates({ category: "all", page: 1, pageSize: 12 });
    assert.equal(p1.items.length, 12);
    assert.equal(p1.total, BUILTIN_SVG_TEMPLATES.length);
    assert.ok(p1.totalPages >= 13);

    const desks = searchSvgTemplates({ category: "desk", page: 1, pageSize: 50 });
    assert.ok(desks.total >= 12);
    assert.ok(desks.items.every(t => t.category === "desk"));

    const custom = buildCustomSvgTemplate({ name: "Anatomy Specimen Rack", category: "lab", style: "blueprint", rows: 4, cols: 5 });
    assert.equal(custom.ok, true);
    assert.equal(custom.template.isCustom, true);
    assert.equal(getSvgTemplateById(custom.template.id, [custom.template])?.name, "Anatomy Specimen Rack");

    const searched = searchSvgTemplates({ query: "Specimen", customTemplates: [custom.template] });
    assert.ok(searched.items.some(t => t.id === custom.template.id));
});
