import assert from "node:assert/strict";
import test from "node:test";

import {
    CATALOG_TYPES,
    analyzeDiscoverTaste,
    buildDiscoverCatalogEntry,
    normalizeDiscoverCatalog,
    resolveHabitLink,
} from "#domain/discover-catalog.js";
import { makeSampleDiscoverCatalog, summarizeSampleCatalogCounts } from "#domain/sample/discover-sample.js";

test("normalizeDiscoverCatalog falls back to sample items when unset", () => {
    const items = normalizeDiscoverCatalog(undefined);
    assert.ok(items.length >= 6);
    assert.ok(items.every(it => it.id && it.title && it.type && it.status));
});

test("buildDiscoverCatalogEntry validates title and creates unique IDs", () => {
    const bad = buildDiscoverCatalogEntry({ title: "   ", type: "book" });
    assert.equal(bad.ok, false);

    const good = buildDiscoverCatalogEntry({
        type: "movie",
        title: "Arrival",
        creator: "Denis Villeneuve",
        tags: "sci-fi, language",
        status: "planned",
    });
    assert.equal(good.ok, true);
    assert.equal(good.item.type, "movie");
    assert.deepEqual(good.item.tags, ["sci-fi", "language"]);
    assert.equal(good.item.source, "admin");
});

test("resolveHabitLink prefers explicit linkedHabitId over keyword match", () => {
    const habits = [
        { id: "h_read", name: "Read 20 pages", type: "num", archived: false },
        { id: "h_custom", name: "Night unwind", type: "yes", archived: false },
    ];
    const explicit = resolveHabitLink({ type: "book", title: "Dune", linkedHabitId: "h_custom" }, habits);
    assert.equal(explicit.explicit, true);
    assert.equal(explicit.habit?.id, "h_custom");

    const auto = resolveHabitLink({ type: "book", title: "Dune", tags: [] }, habits);
    assert.equal(auto.explicit, false);
    assert.equal(auto.habit?.id, "h_read");
});

test("makeSampleDiscoverCatalog covers every catalog type and links matching habits", () => {
    const habits = [
        { id: "h_read", name: "Daily Reading", type: "yes", archived: false },
        { id: "h_music", name: "Listen to calm music", type: "yes", archived: false },
    ];
    const goals = [
        { id: "g_focus", name: "Build deep focus", desc: "Daily uninterrupted work and reading" },
    ];
    const items = makeSampleDiscoverCatalog(habits, goals, "2026-12-28");
    const counts = summarizeSampleCatalogCounts(items);
    assert.ok(items.length >= 200, `expected at least 200 sample items, got ${items.length}`);
    for (const t of CATALOG_TYPES) {
        assert.ok(counts[t.id] >= 25, `expected at least 25 sample items for type ${t.id}, got ${counts[t.id]}`);
    }
    const book = items.find(it => it.type === "book");
    assert.equal(book?.linkedHabitId, "h_read");
    assert.ok(Array.isArray(book?.history) && book.history.length >= 1, "expected sample history on book");
    assert.ok(book?.rating >= 1 && book?.rating <= 5, "expected sample rating on book");
    assert.ok(Boolean(book?.notes), "expected sample notes on book");
    const song = items.find(it => it.type === "song");
    assert.equal(song?.linkedHabitId, "h_music");
    assert.equal(song?.linkedGoalId, "g_focus");
});

test("analyzeDiscoverTaste surfaces tentative top themes and linked counts", () => {
    const habits = [{ id: "h_read", name: "Read daily", type: "yes", archived: false }];
    const catalog = [
        { id: "1", type: "book", title: "Book A", tags: ["focus", "calm"], status: "ongoing", linkedHabitId: "h_read" },
        { id: "2", type: "song", title: "Song A", tags: ["calm"], status: "done", linkedHabitId: "" },
        { id: "3", type: "wiki", title: "Wiki A", tags: ["focus", "memory"], status: "planned", linkedHabitId: "" },
    ];
    const res = analyzeDiscoverTaste(catalog, habits);
    assert.equal(res.totalItems, 3);
    assert.equal(res.ongoingCount, 1);
    assert.equal(res.doneCount, 1);
    assert.equal(res.linkedCount, 1);
    assert.equal(res.topThemes[0]?.tag, "calm");
    assert.match(res.summary, /tentative/i);
});
