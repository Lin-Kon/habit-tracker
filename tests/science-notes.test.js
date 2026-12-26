import test from "node:test";
import assert from "node:assert/strict";
import {
    MAX_SCIENCE_PAUSE_DAYS,
    SCIENCE_PAPERS,
    areScienceNotesVisible,
    computeSciencePauseUntil,
    resolveResearchContext,
} from "../js/domain/science-notes.js";

test("all SCIENCE_PAPERS entries have valid metadata and https URLs", () => {
    const entries = Object.entries(SCIENCE_PAPERS);
    assert.ok(entries.length >= 10);
    for (const [key, paper] of entries) {
        assert.ok(paper.id, `${key} missing id`);
        assert.ok(paper.shortCite, `${key} missing shortCite`);
        assert.ok(paper.title, `${key} missing title`);
        assert.ok(paper.why, `${key} missing why`);
        assert.match(paper.url, /^https:\/\//, `${key} URL must use https://`);
    }
});

test("computeSciencePauseUntil clamps duration to 1..MAX_SCIENCE_PAUSE_DAYS", () => {
    const baseMs = Date.parse("2026-12-26T00:00:00Z");
    assert.equal(computeSciencePauseUntil(0, baseMs), "2026-12-27");
    assert.equal(computeSciencePauseUntil(-5, baseMs), "2026-12-27");
    assert.equal(computeSciencePauseUntil(7, baseMs), "2027-01-02");
    assert.equal(computeSciencePauseUntil(999, baseMs), computeSciencePauseUntil(MAX_SCIENCE_PAUSE_DAYS, baseMs));
});

test("areScienceNotesVisible respects valid future pause dates only", () => {
    assert.equal(areScienceNotesVisible({}, "2026-12-26"), true);
    assert.equal(areScienceNotesVisible({ scienceNotesPausedUntil: null }, "2026-12-26"), true);
    assert.equal(areScienceNotesVisible({ scienceNotesPausedUntil: "not-a-date" }, "2026-12-26"), true);
    assert.equal(areScienceNotesVisible({ scienceNotesPausedUntil: "2026-12-25" }, "2026-12-26"), true);
    assert.equal(areScienceNotesVisible({ scienceNotesPausedUntil: "2026-12-26" }, "2026-12-26"), true);
    assert.equal(areScienceNotesVisible({ scienceNotesPausedUntil: "2026-12-27" }, "2026-12-26"), false);
});

test("resolveResearchContext falls back to global research and prefers verified local overrides", () => {
    const fallback = resolveResearchContext("goalSetting", { locale: "bn-BD" });
    assert.equal(fallback.scope, "global");
    assert.equal(fallback.scopeLabel, "Global research");
    assert.equal(fallback.requestedLocale, "bn-bd");
    assert.equal(fallback.paper.id, "goal-setting");

    const bdSleep = resolveResearchContext("sleepConsolidation", { locale: "BD" });
    assert.equal(bdSleep.scope, "local");
    assert.equal(bdSleep.scopeLabel, "Local research");
    assert.equal(bdSleep.paper.id, "sleep-consolidation-bd");

    const localSample = {
        "bn-bd": {
            goalSetting: {
                id: "goal-setting-bd",
                shortCite: "Local Study, 2026",
                title: "Local goal-setting study",
                why: "Local verified rationale.",
                url: "https://example.org/study",
            },
        },
    };
    const matched = resolveResearchContext("goalSetting", { locale: "bn_BD", localeOverrides: localSample });
    assert.equal(matched.scope, "local");
    assert.equal(matched.scopeLabel, "Local research");
    assert.equal(matched.matchedLocale, "bn-bd");
    assert.equal(matched.paper.id, "goal-setting-bd");
    assert.equal(resolveResearchContext("unknownKey"), null);
});

test("per-note snooze isolates individual notes and extends duration after reading", async () => {
    const {
        DEFAULT_NOTE_SNOOZE_DAYS,
        READ_NOTE_SNOOZE_DAYS,
        getScienceNoteSummary,
        isScienceNoteVisible,
        markScienceNoteRead,
        snoozeScienceNote,
    } = await import("../js/domain/science-notes.js");

    const baseMs = Date.parse("2026-12-26T00:00:00Z");
    const first = snoozeScienceNote({}, "method-of-loci", { nowMs: baseMs });
    assert.equal(first.days, DEFAULT_NOTE_SNOOZE_DAYS);

    // Snoozing one note MUST keep other notes visible.
    const settings1 = { scienceNoteState: first.nextState };
    assert.equal(isScienceNoteVisible(settings1, "method-of-loci", "2026-12-26"), false);
    assert.equal(isScienceNoteVisible(settings1, "goal-setting", "2026-12-26"), true);

    // Reading the paper before snoozing gives the longer 30-day smart snooze.
    const withRead = markScienceNoteRead(first.nextState, "goal-setting", "2026-12-26");
    const second = snoozeScienceNote(withRead, "goal-setting", { nowMs: baseMs });
    assert.equal(second.days, READ_NOTE_SNOOZE_DAYS);

    const summary = getScienceNoteSummary({ scienceNoteState: second.nextState }, "2026-12-26");
    assert.equal(summary.explored, 2);
    assert.equal(summary.paused, 2);
    assert.equal(summary.active, summary.total - 2);
});
