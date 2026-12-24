import { test } from "node:test";
import assert from "node:assert/strict";
import { buildHabitLogIndex, buildStateLogIndex, queryLogIndex, rollupByYear } from "#domain/log-index.js";

test("partitions multi-year done and entry logs and rolls up by year", () => {
    const habit = {
        id: "h1",
        done: {
            "2024-12-30": 1,
            "2025-01-02": 1,
            "2025-06-15": 1,
            "2026-03-10": 1,
            "2026-03-11": 0,
        },
        ent: {
            "2025-01-02": [{ d: 1800 }, { d: 600 }],
            "2026-03-10": [{ d: 900 }],
        },
    };
    const idx = buildHabitLogIndex(habit);
    assert.deepEqual(idx.years, ["2024", "2025", "2026"]);
    assert.deepEqual(rollupByYear(idx), [
        { year: "2024", doneDays: 1, entrySeconds: 0 },
        { year: "2025", doneDays: 2, entrySeconds: 2400 },
        { year: "2026", doneDays: 1, entrySeconds: 900 },
    ]);
    assert.deepEqual(queryLogIndex(idx, { from: "2025-01-01", to: "2025-12-31" }), ["2025-01-02", "2025-06-15"]);
    assert.deepEqual(queryLogIndex(idx, { from: "2025-06-01", to: "2026-03-10" }), ["2025-06-15", "2026-03-10"]);
});

test("buildStateLogIndex indexes multiple habits safely", () => {
    const map = buildStateLogIndex([
        { id: "a", done: { "2026-01-01": 1 } },
        { id: "b", done: { "2025-05-05": 1 } },
        null,
    ]);
    assert.equal(map.size, 2);
    assert.deepEqual(rollupByYear(map.get("a")), [{ year: "2026", doneDays: 1, entrySeconds: 0 }]);
    assert.deepEqual(rollupByYear(map.get("b")), [{ year: "2025", doneDays: 1, entrySeconds: 0 }]);
});
