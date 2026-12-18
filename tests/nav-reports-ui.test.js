import test from "node:test";
import assert from "node:assert/strict";
import { ui } from "#domain/state.js";
import { navSnap, navigateTo, resetTransientUi } from "#ui/kit/nav.js";
import { scopeInfo, setReportRange, setReportScope } from "#ui/views/view-reports.js";

test("navSnap captures all expected screen-state keys", () => {
    const snap = navSnap();
    for (const key of ["view", "sel", "repScope", "rng", "calMode", "calScope", "calDate", "calPick", "editing"]) {
        assert.ok(key in snap, `missing key ${key} in navSnap()`);
        assert.equal(snap[key], ui[key]);
    }
});

test("resetTransientUi clears armed and noteOpen", () => {
    ui.armed = "habit-1";
    ui.noteOpen = { "2026-12-13": true };
    resetTransientUi();
    assert.equal(ui.armed, null);
    assert.deepEqual(ui.noteOpen, {});
});

test("setReportRange and setReportScope update ui screen state", () => {
    const prevRng = ui.rng;
    const prevScope = ui.repScope;
    try {
        setReportRange("30");
        assert.equal(ui.rng, 30);

        setReportScope("all");
        assert.equal(ui.repScope, "all");
    } finally {
        ui.rng = prevRng;
        ui.repScope = prevScope;
    }
});

test("scopeInfo resolves without mutating ui.repScope", () => {
    const prevScope = ui.repScope;
    try {
        ui.repScope = "nonexistent-scope";
        const S = scopeInfo();
        assert.equal(S.id, "all");
        assert.equal(ui.repScope, "nonexistent-scope");
    } finally {
        ui.repScope = prevScope;
    }
});

test("navigateTo updates view, sel, moreOpen, armed, and noteOpen", () => {
    const prev = navSnap();
    try {
        ui.moreOpen = true;
        ui.armed = "x";
        ui.noteOpen = { "2026-12-13": true };
        navigateTo("day", { sel: "2026-12-13", resetNotes: true });
        assert.equal(ui.view, "day");
        assert.equal(ui.sel, "2026-12-13");
        assert.equal(ui.moreOpen, false);
        assert.equal(ui.armed, null);
        assert.deepEqual(ui.noteOpen, {});
    } finally {
        ui.view = prev.view;
        ui.sel = prev.sel;
        ui.moreOpen = false;
    }
});
