import test from "node:test";
import assert from "node:assert/strict";
import {
    cleanBaseProgression,
    cleanCooldowns,
    cleanLikings,
    cleanMemoryPalaces,
    cleanMentorState,
    cleanMoodLogs,
    cleanPromises,
    cleanReviews,
    cleanTimeLogs,
} from "#infrastructure/sync-feature-validate.js";

test("cleanMoodLogs clamps values, deduplicates tags, preserves checkIns, and strips notes when vault is active", () => {
    assert.equal(cleanMoodLogs("nope"), undefined);
    assert.equal(cleanMoodLogs([{ date: "bad-date" }]), undefined);

    const input = [{
        date: "2026-12-26",
        at: "2026-12-26T09:00:00Z",
        mood: 99,
        energy: 0,
        tags: [" calm ", "calm", "", 123],
        note: "Private note",
        checkIns: [{ at: "09:00", mood: 4, energy: 2, tags: ["ok", 42] }, null],
    }];
    const open = cleanMoodLogs(input, { vaultActive: false });
    assert.equal(open[0].mood, 5);
    assert.equal(open[0].energy, 1);
    assert.deepEqual(open[0].tags, ["calm"]);
    assert.equal(open[0].note, "Private note");
    assert.equal(open[0].checkIns.length, 1);

    const locked = cleanMoodLogs(input, { vaultActive: true });
    assert.equal(locked[0].note, "");
});

test("cleanLikings validates ids/labels and clamps weights", () => {
    assert.equal(cleanLikings(null), undefined);
    assert.equal(cleanLikings([{ id: "bad!", label: "Tea" }]), undefined);
    assert.equal(cleanLikings([{ id: "l1", label: "  " }]), undefined);

    const res = cleanLikings([{ id: "l1", category: " Drinks ", label: " Green Tea ", weight: 99 }, { id: "l2", label: "Walk", weight: "bad" }]);
    assert.deepEqual(res[0], { id: "l1", category: "drinks", label: "Green Tea", weight: 5 });
    assert.equal(res[1].category, "general");
    assert.equal(res[1].weight, 1);
});

test("cleanPromises validates targets/dates, sanitizes enums, and handles evidenceSnapshot", () => {
    assert.equal(cleanPromises({}), undefined);
    assert.equal(cleanPromises([{ id: "p1", title: "X", target: 0, startDate: "2026-12-01", endDate: "2026-12-07" }]), undefined);
    assert.equal(cleanPromises([{ id: "p1", title: "X", target: 5, startDate: "bad", endDate: "2026-12-07" }]), undefined);

    const res = cleanPromises([{
        id: "p1",
        title: " Run 10km ",
        target: 10,
        progress: 4,
        periodDays: 999,
        startDate: "2026-12-01",
        endDate: "2026-12-07",
        consequenceType: "invalid",
        consequenceLabel: "Pause",
        consequenceDays: 0,
        consentAcknowledged: 1,
        status: "kept",
        evidenceSnapshot: { maxTarget: 12, baselineEffort: 3, sampleSize: 15, evidenceLevel: "strong" },
    }]);
    assert.equal(res[0].consequenceType, "habit_cooldown");
    assert.equal(res[0].periodDays, 365);
    assert.equal(res[0].consequenceDays, 1);
    assert.equal(res[0].consentAcknowledged, true);
    assert.equal(res[0].status, "kept");
    assert.deepEqual(res[0].evidenceSnapshot, { maxTarget: 12, baselineEffort: 3, sampleSize: 15, evidenceLevel: "strong" });
});

test("cleanCooldowns validates dates and normalizes type", () => {
    assert.equal(cleanCooldowns("bad"), undefined);
    assert.equal(cleanCooldowns([{ startsOn: "bad", endsOn: "2026-12-10" }]), undefined);

    const res = cleanCooldowns([{ type: "timer_freeze", label: "Break", startsOn: "2026-12-01", endsOn: "2026-12-03", reason: "Missed" }]);
    assert.equal(res[0].type, "timer_freeze");
    assert.equal(res[0].label, "Break");
});

test("cleanMentorState and cleanBaseProgression clamp and deduplicate fields", () => {
    assert.equal(cleanMentorState([]), undefined);
    const ms = cleanMentorState({ persona: "bad!", tone: "invalid", closeness: 150, honesty: 2, sharedSecretsCount: -5, unlockedCompanions: ["a", "a", "bad!"] });
    assert.equal(ms.persona, "stoic_companion");
    assert.equal(ms.tone, "compassionate");
    assert.equal(ms.closeness, 1);
    assert.equal(ms.honesty, 0.6);
    assert.equal(ms.sharedSecretsCount, 0);
    assert.deepEqual(ms.unlockedCompanions, ["a"]);

    assert.equal(cleanBaseProgression(null), undefined);
    const bp = cleanBaseProgression({ xp: -1, level: 0, upgrades: ["u1", "u1", "bad!"], unlocks: ["k1"] });
    assert.equal(bp.xp, 0);
    assert.equal(bp.level, 1);
    assert.deepEqual(bp.upgrades, ["u1"]);
    assert.deepEqual(bp.unlocks, ["k1"]);
});

test("cleanReviews sanitizes wins, blindSpots, proposals, and dismissed flag", () => {
    assert.equal(cleanReviews({}), undefined);
    assert.equal(cleanReviews([{ id: "bad!" }]), undefined);

    const res = cleanReviews([{
        id: "rev_1",
        period: "monthly",
        label: "Dec",
        headline: "Solid month",
        totalCompletions: 42,
        roughDays: 2,
        avgMood: 4.2,
        wins: [{ id: "h1", name: "Read", doneCount: 20, rate: 0.9 }, null],
        blindSpots: [{ id: "h2", name: "Stretch", doneCount: 2, rate: 5 }],
        proposals: [{ id: "pr1", kind: "adjust", habitId: "h2", title: "Lower target", reason: "Low rate", suggestedTarget: 3, status: "approved" }, { id: "bad!" }],
        dismissed: true,
    }]);
    assert.equal(res[0].period, "monthly");
    assert.equal(res[0].wins.length, 1);
    assert.equal(res[0].blindSpots[0].rate, 0);
    assert.equal(res[0].proposals.length, 1);
    assert.equal(res[0].proposals[0].status, "approved");
    assert.equal(res[0].dismissed, true);
});

test("cleanMemoryPalaces sanitizes rooms, props, loci, visibility, and attribution", () => {
    assert.equal(cleanMemoryPalaces("nope"), undefined);
    assert.equal(cleanMemoryPalaces([{ id: "p1", name: " " }]), undefined);

    const res = cleanMemoryPalaces([{
        id: "mp1",
        name: " Study ",
        visibility: "family",
        createdAt: "2026-12-01",
        attribution: { creatorName: "Sam", sourcePalaceId: "src1", isSharedCopy: 1, originApp: "" },
        rooms: [{
            id: "r1",
            name: "",
            color: "indigo",
            props: [{ id: "pr1", kind: "LAMP", label: "", x: 10, y: 200 }, { id: "pr2", kind: "invalid" }],
            loci: [{ id: "loc1", anchor: "Desk", cue: "Warm glow", fact: "42", reps: 3, interval: 7, ease: 2.8, due: "2026-12-30", factCustomized: true, knowledgeId: "kb1", propId: "pr1", x: 100, y: 120 }, null],
        }],
    }]);
    assert.equal(res[0].name, "Study");
    assert.equal(res[0].visibility, "family");
    assert.equal(res[0].attribution.sourcePalaceId, "src1");
    assert.equal(res[0].attribution.originApp, "Life OS");
    assert.equal(res[0].rooms[0].name, "Room");
    assert.equal(res[0].rooms[0].color, "indigo");
    assert.equal(res[0].rooms[0].props.length, 1);
    assert.equal(res[0].rooms[0].props[0].kind, "lamp");
    assert.equal(res[0].rooms[0].props[0].x, 35);
    assert.equal(res[0].rooms[0].props[0].y, 162);
    assert.equal(res[0].rooms[0].loci.length, 1);
    assert.equal(res[0].rooms[0].loci[0].factCustomized, true);
    assert.equal(res[0].rooms[0].loci[0].knowledgeId, "kb1");
    assert.equal(res[0].rooms[0].loci[0].x, 100);
});

test("cleanTimeLogs validates ids, dates, targets, times, and clamps laps/notes", () => {
    assert.equal(cleanTimeLogs("nope"), undefined);
    const res = cleanTimeLogs([
        { id: "bad!", date: "2026-12-31", start: "09:00", secs: 60, side: "p", target: { kind: "custom", label: "Bad" } },
        { id: "tl1", date: "2026-12-31", start: "09:30", secs: 1200, side: "b", target: { kind: "custom", id: "ignored", label: " Laundry ", color: "moss" }, laps: [{ at: 1000, elapsedSecs: 300, label: "Load" }], notes: [{ at: 2000, text: " Warm " }, { at: 3000, text: "  " }] },
    ]);
    assert.equal(res.length, 1);
    assert.equal(res[0].id, "tl1");
    assert.equal(res[0].side, "b");
    assert.deepEqual(res[0].target, { kind: "custom", id: null, label: "Laundry", color: "moss" });
    assert.equal(res[0].laps.length, 1);
    assert.equal(res[0].notes.length, 1);
    assert.equal(res[0].notes[0].text, "Warm");
});
