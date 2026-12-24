import { test } from "node:test";
import assert from "node:assert/strict";
import { CHARACTER_ARCS, STORY_CATEGORIES, VIGNETTES, filterStoryLibrary, findStoryById } from "#domain/story-library.js";

test("catalog includes 18 category vignettes across 6 categories and 4 character arcs", () => {
    assert.equal(STORY_CATEGORIES.length, 6);
    assert.equal(VIGNETTES.length, 18);
    assert.equal(CHARACTER_ARCS.length, 4);
    for (const cat of STORY_CATEGORIES) {
        const count = VIGNETTES.filter(v => v.category === cat.id).length;
        assert.equal(count, 3, `Expected 3 vignettes for ${cat.id}`);
    }
});

test("filterStoryLibrary filters by category, kind, query, and optional dark-mode safeguard", () => {
    const all = filterStoryLibrary();
    assert.equal(all.totalCount, 22);

    const study = filterStoryLibrary({ category: "study", kind: "vignettes" });
    assert.equal(study.vignettes.length, 3);
    assert.equal(study.arcs.length, 0);

    const arcs = filterStoryLibrary({ kind: "arcs" });
    assert.equal(arcs.vignettes.length, 0);
    assert.equal(arcs.arcs.length, 4);

    const safeOnly = filterStoryLibrary({ includeDarkMode: false });
    assert.ok(safeOnly.totalCount < 22);
    assert.ok(safeOnly.totalCount > 10);
    assert.ok(safeOnly.vignettes.every(v => !v.darkMode));
    assert.ok(safeOnly.arcs.every(a => !a.darkMode));

    const search = filterStoryLibrary({ query: "Bengali" });
    assert.equal(search.vignettes.length, 1);
    assert.equal(search.vignettes[0].character, "Elena");
});

test("findStoryById resolves both vignettes and character arcs", () => {
    assert.equal(findStoryById("vignette:study-highlighter").character, "Nadia");
    assert.equal(findStoryById("journey:ghost").character, "Maya");
    assert.equal(findStoryById("missing:id"), null);
});
