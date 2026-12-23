import { test } from "node:test";
import assert from "node:assert/strict";
import { careForPet, describePetCare, gardenProgress, gardenSeason, petBondLabel, recordGardenCare, selectPet } from "#domain/garden.js";
import { offlineCoachReply } from "#domain/coach-offline.js";
import { detectFriendIntent, greetAsFriend, replyAsFriend } from "#domain/friends.js";
import { createTask } from "#domain/tasks.js";
import { createKnowledgeItem } from "#domain/knowledge-bank.js";
import { findRelevantKnowledge } from "#domain/knowledge-retrieval.js";
import { createPeriodReflection } from "#domain/period-reflections.js";
import { createPeriodPlan } from "#domain/period-plans.js";
import { COSMETIC_CATALOG, DEFAULT_COSMETIC_INVENTORY, equipCosmetic, grantCosmetic, normalizeInventory } from "#domain/cosmetics.js";

test("companion home domains preserve evidence and period links", () => {
    const task = createTask({ title: "Read chapter", goalId: "goal-1" }, "2026-01-01T10:00:00Z");
    assert.equal(task.ok, true);
    assert.equal(task.task.goalId, "goal-1");

    const knowledge = createKnowledgeItem({ title: "Active recall", tags: ["learning"] }, "2026-01-01T10:00:00Z");
    assert.equal(knowledge.ok, true);
    assert.equal(findRelevantKnowledge([knowledge.item], "learning")[0].item.id, knowledge.item.id);

    const reflection = createPeriodReflection({ period: "weekly", text: "I returned to reading", next: "Keep it small" }, "2026-01-01T10:00:00Z");
    const plan = createPeriodPlan({ period: reflection.reflection.period, notes: reflection.reflection.next }, "2026-01-01T10:00:00Z");
    assert.equal(plan.plan.status, "draft");
    assert.equal(plan.plan.period, "weekly");

    const garden = recordGardenCare(undefined, "roots", 1, "Rested deliberately");
    assert.equal(garden.roots, 1);
    assert.equal(garden.history[0].reason, "Rested deliberately");
    assert.equal(gardenSeason(garden, Date.now()).key, "growing");
    assert.equal(gardenSeason({ ...garden, lastCareAt: "2020-01-01T00:00:00Z" }, Date.parse("2026-01-01T00:00:00Z")).key, "resting");
    assert.equal(gardenSeason({ ...garden, lastCareAt: null }, Date.now()).key, "resting");
});

test("cosmetic inventory enforces cosmetic-only catalog and ownership", () => {
    assert.ok(COSMETIC_CATALOG.every(item => item.cosmeticOnly === true));
    const base = normalizeInventory(undefined);
    assert.deepEqual(base.equipped, DEFAULT_COSMETIC_INVENTORY.equipped);

    const locked = equipCosmetic(base, "light_lantern");
    assert.equal(locked.ok, false);

    const granted = grantCosmetic(base, "light_lantern");
    assert.equal(granted.ok, true);
    assert.ok(granted.inventory.ownedIds.includes("light_lantern"));

    const equipped = equipCosmetic(granted.inventory, "light_lantern");
    assert.equal(equipped.ok, true);
    assert.equal(equipped.inventory.equipped.lighting, "light_lantern");
});

test("pet care, garden progress, and intent-aware friend replies feel distinct", () => {
    const care = describePetCare("dog", "play", 2);
    assert.equal(care.name, "Biscuit");
    assert.equal(care.mood, "playful");
    assert.equal(care.bond, "Warming up");
    assert.equal(petBondLabel(15), "Old friend");

    const prog = gardenProgress({ water: 2, sunlight: 1, nutrients: 1, roots: 3 });
    assert.equal(prog.totalCare, 7);
    assert.equal(prog.stage, 1);
    assert.equal(prog.progressIntoStage, 2);
    assert.equal(prog.pct, 40);

    assert.equal(detectFriendIntent("I want a quiet evening to rest"), "rest");
    const miraRest = replyAsFriend({ style: "curious" }, "I want a quiet evening", 0);
    const orinRest = replyAsFriend({ style: "playful" }, "I want a quiet evening", 0);
    const sanaRest = replyAsFriend({ style: "quiet" }, "I want a quiet evening", 0);
    assert.notEqual(miraRest.text, orinRest.text);
    assert.notEqual(orinRest.text, sanaRest.text);
    assert.ok(greetAsFriend({ style: "playful" }, 1).length > 0);
});

test("each pet keeps its own memory while central petBondPoints tracks total care", () => {
    const start = selectPet(undefined, "cat").garden;
    const fedCat1 = careForPet(start, "feed", "2026-01-01T10:00:00Z");
    const fedCat2 = careForPet(fedCat1.garden, "play", "2026-01-01T10:05:00Z");
    assert.equal(fedCat2.pet.careCount, 2);
    assert.equal(fedCat2.pet.bond, "Warming up");
    assert.equal(fedCat2.garden.petBondPoints, 2);

    // Switching to dog starts fresh — does NOT inherit Tom's memory or bond
    const switchedToDog = selectPet(fedCat2.garden, "dog");
    assert.equal(switchedToDog.pet.name, "Biscuit");
    assert.equal(switchedToDog.pet.careCount, 0);
    assert.equal(switchedToDog.pet.bond, "Just met");
    assert.equal(switchedToDog.pet.history.length, 0);
    assert.equal(switchedToDog.garden.petBondPoints, 2);

    // Caring for dog increments dog's memory and central points
    const caredDog = careForPet(switchedToDog.garden, "feed", "2026-01-01T10:10:00Z");
    assert.equal(caredDog.pet.careCount, 1);
    assert.equal(caredDog.garden.petBondPoints, 3);

    // Switching back to cat restores cat's own memory intact
    const backToCat = selectPet(caredDog.garden, "cat");
    assert.equal(backToCat.pet.name, "Tom");
    assert.equal(backToCat.pet.careCount, 2);
    assert.equal(backToCat.pet.history.length, 2);
    assert.equal(backToCat.garden.petBondPoints, 3);
});

test("offline Coach reply stays grounded in live local state", () => {
    const reply = offlineCoachReply("plan my remaining day", {
        tone: "compassionate",
        habits: [{ name: "Read 10m" }],
        tasks: [{ title: "Write notes", status: "open" }],
        knowledgeBank: [{ title: "Active recall", summary: "Test yourself" }],
        garden: { water: 2, roots: 1 },
    });
    assert.match(reply, /Read 10m/);
    assert.match(reply, /Write notes/);

    const knowledgeReply = offlineCoachReply("remind me about recall ideas", {
        tone: "neutral",
        knowledgeBank: [{ title: "Active recall", summary: "Test yourself" }],
    });
    assert.match(knowledgeReply, /Active recall/);

    const petted = careForPet(undefined, "pet", "2026-01-01T10:00:00Z");
    assert.equal(petted.pet.mood, "petting");
});
