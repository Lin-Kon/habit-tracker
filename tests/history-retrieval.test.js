import { test } from "node:test";
import assert from "node:assert/strict";
import { retrieveRelevantHistory, formatEvidenceSummary } from "#domain/history-retrieval.js";

function sampleState(shareSlices = { habits: true, goals: true, mood: true, reflections: true }) {
    return {
        account: { enabled: true, shareSlices },
        habits: [
            { id: "h1", name: "Morning walk", desc: "Walk 20 minutes outside" },
            { id: "h2", name: "Read book", desc: "Evening reading before sleep" },
        ],
        settings: {
            goals: [
                { id: "g1", name: "Build sleep routine", desc: "Consistent bedtime", obj: [{ name: "No screens" }] },
            ],
        },
        moodLogs: [
            { date: "2026-12-20", mood: 4, energy: 4, tags: ["walk", "calm"], note: "Felt steady after walking" },
        ],
        reflections: {
            "2026-12-20": "Private reflection about sleep stress",
        },
    };
}

test("retrieves matching approved history and excludes locked vault notes", () => {
    const res = retrieveRelevantHistory("sleep", sampleState(), { vaultLocked: true });
    assert.equal(res.excludedVaultNotes, true);
    assert.ok(res.includedSlices.includes("habits"));
    assert.ok(res.includedSlices.includes("goals"));
    assert.equal(res.includedSlices.includes("reflections"), false);
    assert.ok(res.items.some(i => i.slice === "habits" && i.id === "h2"));
    assert.ok(res.items.some(i => i.slice === "goals" && i.id === "g1"));
    assert.equal(res.items.some(i => i.slice === "reflections"), false);
    assert.match(res.evidenceSummary, /Locked vault notes excluded/i);
});

test("respects disabled shareSlices and includes reflections only when unlocked and approved", () => {
    const restricted = sampleState({ habits: false, goals: true, mood: false, reflections: false });
    const r1 = retrieveRelevantHistory("walk", restricted, { vaultLocked: false });
    assert.equal(r1.items.length, 0);
    assert.deepEqual(r1.includedSlices, ["goals"]);

    const unlocked = retrieveRelevantHistory("sleep", sampleState(), { vaultLocked: false });
    assert.equal(unlocked.excludedVaultNotes, false);
    assert.ok(unlocked.items.some(i => i.slice === "reflections"));
    assert.match(formatEvidenceSummary(unlocked), /reflections/i);
});
