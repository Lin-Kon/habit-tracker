import test from "node:test";
import assert from "node:assert/strict";
import { state } from "#domain/state.js";
import { coachContextSnapshotV2, CONTEXT_TIERS, selectContextTier, verifyCitations } from "#domain/intelligence/context-contract-v2.js";
import { createAIProposal, SUPPORTED_AI_COMMANDS } from "#domain/ai-proposals.js";
import { clearAIProposals } from "#application/ai-proposal-commands.js";
import { dispatch, resetDispatcher } from "#application/dispatcher.js";
import { registerAllCommands } from "#application/register-commands.js";
import { cleanGarden } from "#infrastructure/sync-feature-validate.js";
import { contextualPetLine } from "#domain/pets.js";
import { replyAsFriend } from "#domain/friends.js";
import { evaluateMentorPresence } from "#domain/mentor-presence.js";
import { reset } from "./helpers.js";

test("context-contract-v2 enforces tiered token budgets, external_ai privacy membrane, and citation verification", () => {
    const sample = {
        settings: {
            place: { country: "BD" },
            goals: [{ id: "g1", title: "Finish book", status: "active" }],
            mentorOutcomes: { entries: [{ mentorId: "companion", helpful: true }, { mentorId: "companion", helpful: false }] },
        },
        account: { shareSlices: { habits: true, goals: true, mood: false, reflections: false } },
        habits: [{ id: "h1", name: "Morning walk", freq: { t: "daily" }, done: { "2026-12-30": 1 } }],
        tasks: [{ id: "t1", title: "Private task secret", status: "open" }],
        moodLogs: [{ id: "m1", date: "2026-12-30", mood: 2, energy: 2 }],
        reflections: { "2026-12-30": "VAULT_SECRET_TEXT" },
        garden: { species: "cherry", stage: 2, water: 8, sunlight: 5, nutrients: 4, roots: 3, rootDays: ["2026-12-20", "2026-12-25"] },
    };

    assert.equal(selectContextTier("hi"), "micro");
    assert.equal(selectContextTier("deep weekly trend analysis"), "deep");
    assert.equal(selectContextTier("what should I do now?"), "standard");

    const micro = coachContextSnapshotV2(sample, { tier: "micro", scope: "external_ai", vaultLocked: true, today: "2026-12-30" });
    const std = coachContextSnapshotV2(sample, { tier: "standard", query: "walk", scope: "external_ai", vaultLocked: true, today: "2026-12-30" });
    const deep = coachContextSnapshotV2(sample, { tier: "deep", query: "walk", scope: "external_ai", vaultLocked: true, today: "2026-12-30" });

    assert.ok(micro.charCount <= CONTEXT_TIERS.micro.maxChars + 30);
    assert.ok(std.charCount <= CONTEXT_TIERS.standard.maxChars + 30);
    assert.ok(deep.charCount <= CONTEXT_TIERS.deep.maxChars + 30);

    // Privacy membrane: mood=false, vaultLocked=true, external excludes raw tasks
    assert.ok(!std.text.includes("VAULT_SECRET_TEXT"));
    assert.ok(!std.text.includes("Private task secret"));
    assert.ok(!std.text.includes("[ev:moo-"));
    assert.ok(std.allowedCitations.includes("ev:hab-h1"));

    // Citation verifier keeps allowlisted tags and strips invented ones
    const check = verifyCitations("Great job on [ev:hab-h1] and [ev:hab-fake999]!", std.allowedCitations);
    assert.equal(check.ok, false);
    assert.deepEqual(check.valid, ["ev:hab-h1"]);
    assert.deepEqual(check.hallucinated, ["ev:hab-fake999"]);
    assert.ok(check.cleanedText.includes("[ev:hab-h1]"));
    assert.ok(!check.cleanedText.includes("fake999"));
    assert.match(check.cleanedText, /Removed 1 unverified citation/);
});

test("ai-proposals v2 supports diffPreview, riskTier, counterfactualNote, and full undo reversal", () => {
    assert.ok(SUPPORTED_AI_COMMANDS.includes("garden/setSpecies"));
    assert.ok(SUPPORTED_AI_COMMANDS.includes("focus/set"));

    const draft = createAIProposal({
        command: "garden/setSpecies",
        payload: { species: "cherry" },
        snapshot: { garden: { species: "oak" } },
    });
    assert.equal(draft.ok, true);
    assert.equal(draft.proposal.riskTier, "low");
    assert.equal(draft.proposal.diffPreview, "Tree species: oak → cherry");

    reset({ garden: { species: "oak", stage: 0, water: 0, sunlight: 0, nutrients: 0, roots: 0, history: [], pet: { type: "cat", name: "Tom", mood: "resting", careCount: 0 } } });
    clearAIProposals();
    resetDispatcher();
    registerAllCommands();
    try {
        const prop = dispatch("ai/propose", {
            command: "garden/setSpecies",
            payload: { species: "pine" },
            summary: "Switch tree to pine",
        });
        assert.equal(prop.ok, true);
        assert.equal(prop.proposal.diffPreview, "Tree species: oak → pine");

        const approved = dispatch("ai/approveProposal", { id: prop.proposal.id });
        assert.equal(approved.ok, true);
        assert.equal(state.garden.species, "pine");
        assert.equal(approved.undoCommand.command, "garden/setSpecies");
        assert.equal(approved.undoCommand.payload.species, "oak");

        const undone = dispatch("ai/undoProposal", { id: prop.proposal.id });
        assert.equal(undone.ok, true);
        assert.equal(state.garden.species, "oak");

        // Double undo must fail cleanly
        const twice = dispatch("ai/undoProposal", { id: prop.proposal.id });
        assert.equal(twice.ok, false);

        // Task proposal includes counterfactual note and reverses cleanly
        const taskProp = dispatch("ai/propose", {
            command: "tasks/create",
            payload: { title: "Read 15 pages", estMinutes: 25 },
            summary: "Add reading task",
        });
        assert.ok(taskProp.proposal.counterfactualNote.includes("25 min/day"));
        const tApp = dispatch("ai/approveProposal", { id: taskProp.proposal.id });
        assert.equal(state.tasks.length, 1);
        const tUndo = dispatch("ai/undoProposal", { id: tApp.proposal.id });
        assert.equal(tUndo.ok, true);
        assert.equal(state.tasks.length, 0);
    } finally {
        clearAIProposals();
        resetDispatcher();
    }
});

test("cleanGarden sanitizes ecology fields, caps arrays, and rejects bad species/proto keys", () => {
    assert.equal(cleanGarden("bad"), undefined);
    const cleaned = cleanGarden({
        species: "invalid_tree",
        stage: 99,
        water: -5,
        sunlight: 4.56789,
        nutrients: 2,
        roots: 1,
        receiptKeys: ["habit:h1:2026-12-30:complete", "__proto__:evil"],
        rootDays: ["2026-12-29", "bad-date", "2026-12-29"],
        dailyCaps: { "2026-12-30": { water: 3, sunlight: 1, nutrients: 0, roots: 0 }, bad: { water: 9 } },
        epochRings: [{ id: "r1", period: "2026-11", totals: { water: 5 }, distinctDays: ["2026-11-01", "nope"], dayCount: 1, entryCount: 4, milestones: ["Walk"], dominantPillar: "water" }],
        pet: { type: "dragon", name: "Rex", careCount: -2 },
        petMemories: { dog: { name: "Biscuit", careCount: 3 }, fish: { name: "Nemo" } },
    });
    assert.equal(cleaned.species, "oak");
    assert.equal(cleaned.stage, 20);
    assert.equal(cleaned.water, 0);
    assert.equal(cleaned.sunlight, 4.5679);
    assert.deepEqual(cleaned.receiptKeys, ["habit:h1:2026-12-30:complete"]);
    assert.deepEqual(cleaned.rootDays, ["2026-12-29"]);
    assert.deepEqual(Object.keys(cleaned.dailyCaps), ["2026-12-30"]);
    assert.equal(cleaned.epochRings.length, 1);
    assert.deepEqual(cleaned.epochRings[0].distinctDays, ["2026-11-01"]);
    assert.equal(cleaned.pet.type, "cat");
    assert.equal(cleaned.pet.careCount, 0);
    assert.deepEqual(Object.keys(cleaned.petMemories), ["dog"]);
});

test("pets, friends, and mentor presence stay coherent under solstice_rest and burnout_risk", () => {
    const petRest = contextualPetLine({ pet: { type: "cat", name: "Tom", mood: "playful" } }, { seasonKey: "solstice_rest", regime: "burnout_risk" });
    assert.equal(petRest.mood, "resting");
    assert.match(petRest.line, /resting keeps everything safe/i);

    const friendRest = replyAsFriend({ id: "mira", style: "curious", line: "" }, "I need to finish work today", 0, [], {
        seasonKey: "solstice_rest",
        regime: "burnout_risk",
    });
    assert.match(friendRest.text, /quiet rest season/i);

    const presence = evaluateMentorPresence("companion", 5, {}, { seasonKey: "solstice_rest", regime: "burnout_risk", gardenStage: 3 });
    assert.match(presence.gardenResonance, /rest season/i);
});
