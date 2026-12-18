import test from "node:test";
import assert from "node:assert/strict";
import { norm } from "#domain/core.js";
import { PAL, safeColor } from "#domain/habits.js";
import { state } from "#domain/state.js";
import { timelineHtml } from "#ui/insights.js";

test("safeColor allows hex colors and rejects CSS injection payloads", () => {
    assert.equal(safeColor("#2f9e6e"), "#2f9e6e");
    assert.equal(safeColor(" #09f "), "#09f");
    assert.equal(safeColor("#2f9e6e80"), "#2f9e6e80");
    assert.equal(safeColor("url(https://evil.example)", "#123456"), "#123456");
    assert.equal(safeColor("#fff;background-image:url(https://evil.example)", "#123456"), "#123456");
});

test("norm and timelineHtml replace unsafe imported colors with palette fallbacks", () => {
    const payload = "#2f9e6e;background-image:url(https://evil.example)";
    state.cats = [{ id: "c1", name: "Study", color: payload }];
    state.habits = [{
        id: "h1",
        name: "Read",
        type: "yes",
        cat: "c1",
        color: payload,
        done: {},
        notes: {},
        ent: { "2026-12-15": [{ t: "09:00", d: 1800 }] },
    }];

    norm();
    assert.equal(state.cats[0].color, PAL[0]);
    assert.equal(state.habits[0].color, PAL[0]);

    // Also guard against unnormalized in-memory mutation before render.
    state.habits[0].color = payload;
    const out = String(timelineHtml("2026-12-15"));
    assert.equal(out.includes("url("), false);
    assert.equal(out.includes(`background:${PAL[0]}`), true);
});
