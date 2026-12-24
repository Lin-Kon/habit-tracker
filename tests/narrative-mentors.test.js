import { test } from "node:test";
import assert from "node:assert/strict";
import {
    NARRATIVE_MENTORS,
    NARRATIVE_MENTOR_IDS,
    detectNarrativeScenario,
    narrativeScenarioReply,
    narrativeSystemHint,
    normalizeNarrativeState,
    recommendMentorForIntensity,
} from "#domain/narrative-mentors.js";

test("includes cooperative companion default plus four narrative mentors", () => {
    assert.deepEqual(NARRATIVE_MENTOR_IDS, ["companion", "kael", "aris", "lila", "silas"]);
    assert.ok(NARRATIVE_MENTORS.companion.signatureLine);
    assert.ok(NARRATIVE_MENTORS.kael.scenarios.missed_log);
    assert.ok(NARRATIVE_MENTORS.aris.scenarios.plateau);
    assert.ok(NARRATIVE_MENTORS.lila.scenarios.burnout);
    assert.ok(NARRATIVE_MENTORS.silas.scenarios.relapse);
});

test("detectNarrativeScenario routes missed_log, plateau, burnout, and relapse", () => {
    assert.equal(detectNarrativeScenario("I missed my workout yesterday"), "missed_log");
    assert.equal(detectNarrativeScenario("My progress feels stuck at a plateau"), "plateau");
    assert.equal(detectNarrativeScenario("Feeling total burnout and exhausted"), "burnout");
    assert.equal(detectNarrativeScenario("I had a relapse and broke my streak"), "relapse");
    assert.equal(detectNarrativeScenario("Hello there"), null);
});

test("recommendMentorForIntensity matches tier without mutating selected identity", () => {
    assert.equal(recommendMentorForIntensity("supportive").mentorId, "lila");
    assert.equal(recommendMentorForIntensity("balanced").mentorId, "aris");
    assert.equal(recommendMentorForIntensity("challenging").mentorId, "kael");
});

test("normalizeNarrativeState and narrativeScenarioReply respect opt-out and unlocked list", () => {
    const locked = normalizeNarrativeState({ selectedPersona: "kael", enabled: true }, ["companion", "lila"]);
    assert.equal(locked.selectedPersona, "companion");

    const unlocked = normalizeNarrativeState({ selectedPersona: "lila", enabled: true }, ["companion", "lila"]);
    assert.equal(unlocked.selectedPersona, "lila");

    const off = narrativeScenarioReply("lila", "burnout", { enabled: false });
    assert.equal(off, null);
    assert.equal(narrativeSystemHint("lila", { enabled: false }), "");

    const reply = narrativeScenarioReply("lila", "burnout", { enabled: true });
    assert.equal(reply.personaId, "lila");
    assert.equal(reply.scenario, "burnout");
    assert.match(reply.text, /redline|Supportive/i);
});
