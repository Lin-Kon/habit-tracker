import test from "node:test";
import assert from "node:assert/strict";
import { listToolbar, applyListQuery } from "../js/ui/kit/list-toolbar.js";

test("listToolbar renders empty shell cleanly with accessible label", () => {
    const out = String(listToolbar({ label: "Habits controls" }));
    assert.match(out, /class="los-toolbar"/);
    assert.match(out, /aria-label="Habits controls"/);
    assert.doesNotMatch(out, /type="search"/);
    assert.doesNotMatch(out, /<details/);
    assert.doesNotMatch(out, /<select/);
    assert.doesNotMatch(out, /los-tb-views/);
});

test("listToolbar renders search slot with clear button only when non-empty", () => {
    const empty = String(listToolbar({ search: { id: "q", value: "", attr: "data-h-search" } }));
    assert.match(empty, /type="search"/);
    assert.match(empty, /data-h-search/);
    assert.doesNotMatch(empty, /data-lt-clear-search/);

    const filled = String(listToolbar({
        search: { id: "q", value: "run", attr: "data-h-search", clearAttr: "data-h-clear" },
    }));
    assert.match(filled, /value="run"/);
    assert.match(filled, /data-h-clear/);
    assert.match(filled, /aria-label="Clear search"/);
});

test("listToolbar renders filter popover with active badge and reset item", () => {
    const out = String(listToolbar({
        filter: {
            label: "Filter habits",
            activeCount: 2,
            items: [
                { value: "due", label: "Due today", active: true, count: 3 },
                { value: "paused", label: "Paused", active: false },
            ],
            attr: "data-h-filter",
            resetAttr: "data-h-reset",
        },
    }));
    assert.match(out, /<details class="los-tb-popover"/);
    assert.match(out, /aria-label="Filter habits \(2 active\)"/);
    assert.match(out, /<span class="los-tb-badge" aria-hidden="true">2<\/span>/);
    assert.match(out, /aria-checked="true"/);
    assert.match(out, /data-h-filter="due"/);
    assert.match(out, /data-h-reset/);
});

test("listToolbar renders quiet sort select and view switcher with aria-pressed", () => {
    const out = String(listToolbar({
        sort: {
            value: "name",
            options: [["recent", "Recent"], ["name", "Name"]],
            attr: "data-h-sort",
        },
        view: {
            value: "cards",
            attr: "data-h-view",
        },
    }));
    assert.match(out, /<select[^>]*data-h-sort[^>]*aria-label="Sort items"/);
    assert.match(out, /<option value="name" selected>Name<\/option>/);
    assert.match(out, /data-h-view="cards" aria-pressed="true"/);
    assert.match(out, /data-h-view="list" aria-pressed="false"/);
    assert.match(out, /data-h-view="compact" aria-pressed="false"/);
});

test("applyListQuery searches, filters, and sorts without mutating input", () => {
    const items = [
        { id: 1, name: "Read book", tag: "mind", score: 2 },
        { id: 2, name: "Morning run", tag: "body", score: 5 },
        { id: 3, name: "Read notes", tag: "mind", score: 4 },
    ];
    const out = applyListQuery(items, {
        query: "READ",
        filters: { tag: "mind" },
        matchFilter: (item, f) => !f.tag || item.tag === f.tag,
        sort: "score-desc",
        comparators: {
            "score-desc": (a, b) => b.score - a.score,
        },
    });
    assert.deepEqual(out.map(i => i.id), [3, 1]);
    assert.deepEqual(items.map(i => i.id), [1, 2, 3]);
});
