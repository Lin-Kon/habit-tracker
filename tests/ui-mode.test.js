import test from "node:test";
import assert from "node:assert/strict";
import {
    PRIMARY_SCREENS,
    isSimpleScreen,
    normalizeUiMode,
    normalizeUnlockedScreens,
    shouldSuggestFullView,
    withScreenMode,
    withUiMode,
} from "../js/domain/ui-mode.js";

test("normalizeUiMode defaults existing profiles to full and accepts simple", () => {
    assert.equal(normalizeUiMode(undefined), "full");
    assert.equal(normalizeUiMode("legacy"), "full");
    assert.equal(normalizeUiMode("full"), "full");
    assert.equal(normalizeUiMode("simple"), "simple");
});

test("isSimpleScreen respects global uiMode and per-screen unlocks", () => {
    assert.deepEqual(PRIMARY_SCREENS, ["home", "plan", "discover", "palace", "guide"]);
    assert.equal(isSimpleScreen({}, "home"), false);
    assert.equal(isSimpleScreen({ uiMode: "simple" }, "home"), true);
    assert.equal(isSimpleScreen({ uiMode: "simple" }, "settings"), false);
    assert.equal(isSimpleScreen({ uiMode: "simple", unlockedScreens: { plan: true } }, "plan"), false);
    assert.equal(isSimpleScreen({ uiMode: "simple", unlockedScreens: { plan: true } }, "discover"), true);
});

test("withUiMode and withScreenMode update settings immutably", () => {
    const start = { theme: "dark" };
    const simple = withUiMode(start, "simple");
    assert.equal(start.uiMode, undefined);
    assert.equal(simple.uiMode, "simple");
    assert.deepEqual(simple.unlockedScreens, {});

    const unlockedPlan = withScreenMode(simple, "plan", "full");
    assert.equal(isSimpleScreen(unlockedPlan, "plan"), false);
    assert.equal(isSimpleScreen(unlockedPlan, "home"), true);

    const relockedPlan = withScreenMode(unlockedPlan, "plan", "simple");
    assert.equal(isSimpleScreen(relockedPlan, "plan"), true);

    assert.deepEqual(normalizeUnlockedScreens({ plan: true, bogus: true, home: false }), { plan: true });
});

test("shouldSuggestFullView checks usage thresholds for all 5 primary screens", () => {
    assert.equal(shouldSuggestFullView("home", { habits: [{ log: { "2026-12-01": 1, "2026-12-02": 1 } }] }), false);
    assert.equal(shouldSuggestFullView("home", { habits: [{ log: { "2026-12-01": 1, "2026-12-02": 1, "2026-12-03": 1 } }] }), true);

    assert.equal(shouldSuggestFullView("plan", { habits: [{}], tasks: [{}] }), false);
    assert.equal(shouldSuggestFullView("plan", { habits: [{}], tasks: [{}], promises: [{}] }), true);

    assert.equal(shouldSuggestFullView("discover", { settings: { discoverCatalog: [1, 2, 3, 4] } }), false);
    assert.equal(shouldSuggestFullView("discover", { settings: { discoverCatalog: [1, 2, 3, 4, 5] } }), true);

    assert.equal(shouldSuggestFullView("palace", { memoryPalaces: [{ rooms: [{ loci: [{}] }] }] }), false);
    assert.equal(shouldSuggestFullView("palace", { memoryPalaces: [{ rooms: [{ loci: [{}, {}] }] }] }), true);

    assert.equal(shouldSuggestFullView("guide", { friendMessages: [{ role: "user" }] }), false);
    assert.equal(shouldSuggestFullView("guide", { friendMessages: [{ role: "user" }, { role: "assistant" }, { role: "user" }] }), true);
});
