import { test } from "node:test";
import assert from "node:assert/strict";
import { reset, H } from "./helpers.js";
import { state } from "#domain/state.js";
import { DEFAULT_CATS } from "#domain/habits.js";
import { TEMPLATES } from "#domain/templates.js";
import {
    applyTemplate,
    clearAllData,
    exportCsv,
    exportJson,
    importHabits,
    loadSampleData,
} from "#application/data-commands.js";

test("exportCsv quotes habit names, categories, and notes from injected lookup", () => {
    reset({
        habits: [H({ id: "h1", name: 'Read "Deep Work"', type: "yes", cat: "c_mind", done: { "2026-01-10": 1 }, notes: { "2026-01-10": "raw" } })],
    });
    state.cats = [{ id: "c_mind", name: "Mind, Body", color: "#000", icon: "🧠" }];
    const csv = exportCsv((h, d) => (h.id === "h1" && d === "2026-01-10" ? 'Note with "quotes", comma' : ""));
    const lines = csv.split("\n");
    assert.equal(lines[0], "date,habit,category,type,value,done,skipped,note");
    assert.equal(lines[1], '"2026-01-10","Read ""Deep Work""","Mind, Body","yes","1",yes,,"Note with ""quotes"", comma"');
});

test("exportJson returns formatted JSON with version, habits, cats, and settings", () => {
    reset({ habits: [H({ id: "h1", name: "Walk" })] });
    const parsed = JSON.parse(exportJson());
    assert.equal(parsed.v, 6);
    assert.equal(parsed.habits.length, 1);
    assert.equal(parsed.habits[0].name, "Walk");
});

test("importHabits rejects non-habit JSON without mutating state", () => {
    reset({ habits: [H({ id: "keep" })] });
    const res = importHabits({ foo: "bar" });
    assert.equal(res.ok, false);
    assert.ok(res.error);
    assert.equal(state.habits.length, 1);
    assert.equal(state.habits[0].id, "keep");
});

test("importHabits imports valid habits, cats, and settings", () => {
    reset({ habits: [] });
    const res = importHabits({
        habits: [H({ id: "imp1", name: "Meditate" })],
        cats: [{ id: "c1", name: "Calm", color: "#123", icon: "🧘" }],
        settings: { theme: "dark" },
    });
    assert.equal(res.ok, true);
    assert.equal(res.count, 1);
    assert.equal(state.habits[0].name, "Meditate");
    assert.equal(state.cats[0].name, "Calm");
    assert.equal(state.settings.theme, "dark");
});

test("applyTemplate is idempotent when applied twice", () => {
    reset({ habits: [] });
    const tpl = TEMPLATES[0];
    const first = applyTemplate(tpl.id);
    assert.ok(first.added > 0);
    const countAfterFirst = state.habits.length;

    const second = applyTemplate(tpl.id);
    assert.equal(second.added, 0);
    assert.equal(state.habits.length, countAfterFirst);
});

test("loadSampleData and clearAllData reset exact transient lists", () => {
    reset({ habits: [H({ id: "old" })] });
    Object.assign(state.settings, {
        badges: { b1: true },
        plan: { "2026-01-01": ["old"] },
        reflections: { "2026-01-01": "old" },
        rough: { "2026-01-01": true },
        rest: { "2026-01-01": true },
        adjLog: [{ id: "a1" }],
        collapsed: { g1: true },
        hcollapsed: { h1: true },
        periods: [{ id: "p1", name: "Morning" }],
        profile: null,
    });

    loadSampleData();
    assert.ok(state.habits.length > 0);
    assert.ok(state.settings.goals.length > 0);
    assert.deepEqual(state.cats, DEFAULT_CATS);
    assert.deepEqual(state.settings.badges, {});
    assert.deepEqual(state.settings.plan, {});
    assert.deepEqual(state.settings.reflections, {});
    assert.deepEqual(state.settings.rough, {});
    assert.deepEqual(state.settings.rest, {});
    assert.deepEqual(state.settings.adjLog, []);
    assert.deepEqual(state.settings.collapsed, {});
    assert.deepEqual(state.settings.hcollapsed, {});
    assert.ok(state.settings.profile);

    clearAllData();
    assert.deepEqual(state.habits, []);
    assert.deepEqual(state.cats, DEFAULT_CATS);
    assert.deepEqual(state.settings.goals, []);
    assert.deepEqual(state.settings.badges, {});
    assert.deepEqual(state.settings.plan, {});
    assert.deepEqual(state.settings.reflections, {});
    assert.deepEqual(state.settings.rough, {});
    assert.deepEqual(state.settings.rest, {});
    assert.deepEqual(state.settings.adjLog, []);
    assert.deepEqual(state.settings.collapsed, {});
    assert.deepEqual(state.settings.hcollapsed, {});
    assert.equal(state.settings.periods, null);
    assert.equal(state.settings.profile, null);
});
