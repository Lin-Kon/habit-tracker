import assert from "node:assert/strict";
import test from "node:test";

import { analyzeMultiSignalTaste } from "#domain/intelligence/taste-analysis.js";

test("analyzeMultiSignalTaste stays honest on empty and small-sample states", () => {
    const empty = analyzeMultiSignalTaste({}, { today: "2026-12-30" });
    assert.equal(empty.hypotheses.length, 0);
    assert.equal(empty.multiSignalThemes.length, 0);
    assert.equal(empty.typeComparison, null);
    assert.equal(empty.fdrSummary.testsRun, 0);
    assert.match(empty.summary, /add library items/i);

    // Zero-variance baseline (all rated 5/5) must not fabricate lift signals
    const allFives = analyzeMultiSignalTaste({
        settings: {
            discoverCatalog: Array.from({ length: 8 }, (_, i) => ({
                id: `b${i}`,
                type: "book",
                title: `Book ${i}`,
                tags: ["focus"],
                status: "done",
                rating: 5,
            })),
        },
    }, { today: "2026-12-30" });
    assert.equal(allFives.hypotheses.filter(h => h.signal === "rating").length, 0);
    assert.equal(allFives.hypotheses.filter(h => h.signal === "follow_through").length, 0);
});

test("analyzeMultiSignalTaste detects corroborated multi-signal patterns with FDR and Wilson CIs", () => {
    const catalog = [];
    const moodLogs = [];
    const shelfItemIds = [];

    // 10 "calm" books: 9/10 rated 5, 9/10 shelved, 9/10 done, logged on 8 good-mood days
    for (let i = 0; i < 10; i += 1) {
        const d = `2026-11-${String(1 + i).padStart(2, "0")}`;
        catalog.push({
            id: `calm_${i}`,
            type: "book",
            title: `Calm Book ${i}`,
            tags: ["calm"],
            status: i < 9 ? "done" : "planned",
            rating: i < 9 ? 5 : 2,
            linkedHabitId: "h_read",
            history: i < 8 ? [{ id: `hc_${i}`, date: d, note: "Read quietly", progress: "Ch. 1" }] : [],
        });
        if (i < 9) { shelfItemIds.push(`calm_${i}`); }
        if (i < 8) { moodLogs.push({ date: d, mood: i < 7 ? 5 : 2, energy: i < 7 ? 4 : 2 }); }
    }

    // 12 "noise" movies: 1/12 rated 5, 1/12 shelved, 2/12 done, logged on lower-mood days
    for (let i = 0; i < 12; i += 1) {
        const d = `2026-11-${String(11 + i).padStart(2, "0")}`;
        catalog.push({
            id: `noise_${i}`,
            type: "movie",
            title: `Movie ${i}`,
            tags: ["thriller"],
            status: i < 2 ? "done" : "planned",
            rating: i < 1 ? 5 : 2,
            history: i < 8 ? [{ id: `hn_${i}`, date: d, note: "Watched late", progress: "Done" }] : [],
        });
        if (i < 1) { shelfItemIds.push(`noise_${i}`); }
        if (i < 8) { moodLogs.push({ date: d, mood: i < 1 ? 5 : 2, energy: i < 1 ? 4 : 2 }); }
    }

    const res = analyzeMultiSignalTaste({
        habits: [
            {
                id: "h_read",
                name: "Read daily",
                type: "yes",
                done: {
                    "2026-11-01": true,
                    "2026-11-02": true,
                    "2026-11-03": true,
                    "2026-11-04": true,
                    "2026-11-05": true,
                    "2026-11-06": true,
                    "2026-11-07": true,
                    "2026-11-08": true,
                },
            },
        ],
        moodLogs,
        experiments: [
            {
                id: "exp1",
                question: "Does calm reading help evening energy?",
                status: "active",
                observations: [
                    { id: "o1", text: "Felt calm and steady", energy: "steady", date: "2026-11-01" },
                    { id: "o2", text: "Calm wind-down worked well", energy: "high", date: "2026-11-02" },
                    { id: "o3", text: "Calm book before bed", energy: "steady", date: "2026-11-03" },
                    { id: "o4", text: "Calm evening", energy: "high", date: "2026-11-04" },
                    { id: "o5", text: "Tired after thriller", energy: "low", date: "2026-11-12" },
                    { id: "o6", text: "Low after thriller", energy: "low", date: "2026-11-13" },
                    { id: "o7", text: "Restless after thriller", energy: "low", date: "2026-11-14" },
                ],
            },
        ],
        settings: {
            discoverCatalog: catalog,
            discoverShelves: [{ id: "s1", name: "Quiet Shelf", itemIds: shelfItemIds }],
        },
    }, { today: "2026-12-01" });

    assert.ok(res.fdrSummary.testsRun >= 8);
    assert.ok(res.fdrSummary.passedFdr >= 2);
    const calmRating = res.hypotheses.find(h => h.id === "taste:rating:tag:calm");
    assert.ok(calmRating);
    assert.equal(calmRating.status, "signal");
    assert.ok(calmRating.hypothesis.startsWith("Hypothesis:"));
    assert.ok(calmRating.ci.lower > 0.5 && calmRating.ci.upper <= 1);
    assert.ok(calmRating.corroboratedBy.length >= 1);
    assert.ok(res.multiSignalThemes.some(t => t.subject === "calm" && t.direction === "higher"));
    assert.equal(res.typeComparison?.verdict, "clear_leader");
    assert.equal(res.typeComparison?.winnerLabel, "Books");
});

test("analyzeMultiSignalTaste deduplicates multiple same-day sessions into one mood vote", () => {
    const catalog = [];
    // 5 items tagged "batch" all logged on ONE single great day ("2026-12-01")
    for (let i = 0; i < 5; i += 1) {
        catalog.push({
            id: `batch_${i}`,
            type: "song",
            title: `Track ${i}`,
            tags: ["batch"],
            status: "planned",
            history: [{ id: `h_${i}`, date: "2026-12-01", note: "Played", progress: "" }],
        });
    }
    const moodLogs = [
        { date: "2026-12-01", mood: 5, energy: 5 },
        { date: "2026-12-02", mood: 2, energy: 2 },
        { date: "2026-12-03", mood: 2, energy: 2 },
        { date: "2026-12-04", mood: 2, energy: 2 },
        { date: "2026-12-05", mood: 2, energy: 2 },
    ];
    const res = analyzeMultiSignalTaste({
        moodLogs,
        settings: { discoverCatalog: catalog },
    }, { today: "2026-12-10" });

    assert.equal(res.hypotheses.some(h => h.id === "taste:mood:tag:batch"), false);
    assert.equal(res.withheld.some(h => h.id === "taste:mood:tag:batch"), false);
});

test("analyzeMultiSignalTaste honors dismissal, user corrections, and windowDays", () => {
    const catalog = [];
    for (let i = 0; i < 10; i += 1) {
        catalog.push({
            id: `c_${i}`,
            type: "book",
            title: `B${i}`,
            tags: ["systems"],
            status: "done",
            rating: i < 9 ? 5 : 2,
            history: [{ id: `hc_${i}`, date: `2026-12-${String(1 + i).padStart(2, "0")}`, note: "Session", progress: "" }],
        });
    }
    for (let i = 0; i < 10; i += 1) {
        catalog.push({
            id: `w_${i}`,
            type: "wiki",
            title: `W${i}`,
            tags: ["trivia"],
            status: "planned",
            rating: i < 1 ? 5 : 2,
            history: [{ id: `hw_${i}`, date: `2026-10-${String(1 + i).padStart(2, "0")}`, note: "Old session", progress: "" }],
        });
    }
    const res = analyzeMultiSignalTaste({
        settings: {
            discoverCatalog: catalog,
            observationPrefs: {
                dismissedIds: ["taste:rating:tag:systems"],
                corrections: { "taste:rating:type:books": "I only log books I already enjoy." },
            },
        },
    }, { today: "2026-12-30", windowDays: 35 });

    assert.equal(res.hypotheses.some(h => h.id === "taste:rating:tag:systems"), false);
    assert.equal(res.fdrSummary.dismissedCount, 1);
    const booksRating = res.hypotheses.find(h => h.id === "taste:rating:type:book");
    assert.ok(booksRating);
    assert.equal(booksRating.userCorrection, "");
    assert.equal(res.signalCoverage.historyDates, 10); // October entries excluded by 35d window

    const corrected = analyzeMultiSignalTaste({
        settings: {
            discoverCatalog: catalog,
            observationPrefs: {
                corrections: { "taste:rating:type:book": "I only rate books I finish." },
            },
        },
    }, { today: "2026-12-30", windowDays: 35 });
    const bookHyp = corrected.hypotheses.find(h => h.id === "taste:rating:type:book");
    assert.ok(bookHyp);
    assert.equal(bookHyp.userCorrection, "I only rate books I finish.");
});
