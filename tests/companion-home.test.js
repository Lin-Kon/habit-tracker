import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { state } from "#domain/state.js";
import { setPersistence } from "#domain/core.js";
import { onCommit } from "#application/commit.js";
import { detectFriendIntent, greetAsFriend, recommendAsFriend, replyAsFriend } from "#domain/friends.js";
import { FRIEND_RECOMMENDATIONS, FRIEND_STYLE_TIPS, INTENT_REPLIES, STYLE_GREETINGS } from "#domain/dialogue/friend-dialogue.js";
import { dispatch, onEvent, resetDispatcher } from "#application/dispatcher.js";
import { registerAllCommands } from "#application/register-commands.js";
import { reset } from "./helpers.js";
import { gardenProgress, gardenSeason, recordGardenCare, detectHomeAbsence, summarizeGardenEvidence } from "#domain/garden.js";
import { careForPet, describePetCare, petBondLabel, proactivePetMessage, selectPet } from "#domain/pets.js";
import { PET_PROFILES, PROACTIVE_PET_LINES, USER_CARE_LINES } from "#domain/dialogue/pet-dialogue.js";
import { CAT_PROFILE, CAT_PROACTIVE_LINES } from "#domain/dialogue/pet-cat.js";
import { DOG_PROFILE, DOG_PROACTIVE_LINES } from "#domain/dialogue/pet-dog.js";
import { SNAKE_PROFILE, SNAKE_PROACTIVE_LINES } from "#domain/dialogue/pet-snake.js";
import { BIRD_PROFILE, BIRD_PROACTIVE_LINES } from "#domain/dialogue/pet-bird.js";
import { offlineCoachReply } from "#domain/coach-offline.js";
import { createTask } from "#domain/tasks.js";
import { createKnowledgeItem } from "#domain/knowledge-bank.js";
import { findRelevantKnowledge } from "#domain/knowledge-retrieval.js";
import { createPeriodReflection } from "#domain/period-reflections.js";
import { createPeriodPlan } from "#domain/period-plans.js";
import { COSMETIC_CATALOG, DEFAULT_COSMETIC_INVENTORY, equipCosmetic, grantCosmetic, normalizeInventory } from "#domain/cosmetics.js";
import { isQuietHoursActive } from "../js/domain/focus.js";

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

test("proactivePetMessage appends pet-initiated check-ins without incrementing careCount or adding a userLine", () => {
    const start = selectPet(undefined, "bird").garden;
    const ping1 = proactivePetMessage(start, "2026-01-01T11:00:00Z");

    assert.equal(ping1.ok, true);
    assert.equal(ping1.pet.name, "Peep");
    assert.equal(ping1.pet.careCount, 0);
    assert.equal(ping1.entry.action, "proactive");
    assert.equal(ping1.entry.userLine, "");
    assert.equal(ping1.entry.at, "2026-01-01T11:00:00Z");
    assert.equal(ping1.pet.history.length, 1);

    // Subsequent proactive pings rotate through lines and cap history at 8 entries
    let garden = ping1.garden;
    for (let i = 0; i < 10; i++) {
        garden = proactivePetMessage(garden, `2026-01-01T11:0${i + 1}:00Z`).garden;
    }
    assert.equal(garden.pet.history.length, 8);
    assert.equal(garden.pet.careCount, 0);
    assert.equal(garden.petMemories.bird.history.length, 8);
});

test("split dialogue modules expose complete, non-empty care and proactive pools for every species", () => {
    assert.strictEqual(PET_PROFILES.cat, CAT_PROFILE);
    assert.strictEqual(PET_PROFILES.dog, DOG_PROFILE);
    assert.strictEqual(PET_PROFILES.snake, SNAKE_PROFILE);
    assert.strictEqual(PET_PROFILES.bird, BIRD_PROFILE);

    assert.strictEqual(PROACTIVE_PET_LINES.cat, CAT_PROACTIVE_LINES);
    assert.strictEqual(PROACTIVE_PET_LINES.dog, DOG_PROACTIVE_LINES);
    assert.strictEqual(PROACTIVE_PET_LINES.snake, SNAKE_PROACTIVE_LINES);
    assert.strictEqual(PROACTIVE_PET_LINES.bird, BIRD_PROACTIVE_LINES);

    for (const [species, profile] of Object.entries(PET_PROFILES)) {
        assert.ok(profile.name && profile.emoji && profile.intro, `${species} has metadata`);
        for (const action of ["feed", "play", "rest", "pet"]) {
            assert.ok(Array.isArray(profile.care[action]) && profile.care[action].length > 0, `${species}.${action} has lines`);
        }
        assert.ok(Array.isArray(PROACTIVE_PET_LINES[species]) && PROACTIVE_PET_LINES[species].length > 0, `${species} proactive lines exist`);
    }

    for (const action of ["pet", "feed", "play", "rest"]) {
        assert.ok(Array.isArray(USER_CARE_LINES[action]) && USER_CARE_LINES[action].length > 0, `USER_CARE_LINES.${action} has lines`);
    }
});

test("garden/petProactive dispatches end-to-end, commits state, and emits garden/petProactive event", () => {
    reset({});
    resetDispatcher();
    registerAllCommands();

    const persistedSnapshots = [];
    const emittedEvents = [];
    let commitCount = 0;

    setPersistence(snap => persistedSnapshots.push(snap));
    const unsubCommit = onCommit(() => { commitCount++; });
    const unsubEvent = onEvent("garden/petProactive", ev => emittedEvents.push(ev));

    try {
        // Select a specific pet first so proactive messaging targets a known species
        const setRes = dispatch("garden/setPet", { type: "snake" });
        assert.equal(setRes.ok, true);

        // Reset counters before testing proactive dispatch in isolation
        persistedSnapshots.length = 0;
        commitCount = 0;

        const res = dispatch("garden/petProactive");
        assert.equal(res.ok, true);
        assert.equal(res.pet.name, "Noodle");
        assert.equal(res.pet.careCount, 0);
        assert.equal(res.entry.action, "proactive");
        assert.equal(res.entry.userLine, "");
        assert.ok(res.entry.line.includes("Noodle"));

        // Verify state mutation & persistence commit
        assert.equal(state.garden.pet.name, "Noodle");
        assert.equal(state.garden.pet.history[0].action, "proactive");
        assert.equal(state.garden.petMemories.snake.history.length, 1);
        assert.equal(commitCount, 1);
        assert.equal(persistedSnapshots.length, 1);

        // Verify dispatcher event payload & onEvent listener delivery
        assert.equal(res.events.length, 1);
        assert.equal(res.events[0].type, "garden/petProactive");
        assert.equal(emittedEvents.length, 1);
        assert.equal(emittedEvents[0].type, "garden/petProactive");
        assert.equal(emittedEvents[0].command, "garden/petProactive");
        assert.equal(emittedEvents[0].data.name, "Noodle");
    } finally {
        unsubEvent();
        unsubCommit();
        setPersistence(() => { });
        resetDispatcher();
    }
});
test("starter pet SVGs exist for all 20 species/mood states and stay under 25 KB", () => {
    const speciesList = ["cat", "dog", "snake", "bird"];
    const states = ["resting", "sleeping", "content", "playful", "petting"];

    for (const species of speciesList) {
        for (const mood of states) {
            const relPath = path.join("assets", "pets", species, `${mood}.svg`);
            assert.ok(fs.existsSync(relPath), `Missing SVG asset: ${relPath}`);
            const stat = fs.statSync(relPath);
            assert.ok(stat.size > 0 && stat.size <= 25 * 1024, `${relPath} must be > 0 B and <= 25 KB (got ${stat.size} B)`);
            const svg = fs.readFileSync(relPath, "utf8");
            assert.match(svg, /<svg[^>]+viewBox="0 0 160 160"/, `${relPath} must use 160x160 viewBox`);
        }
    }
});

test("non-repeating pickVariant avoids back-to-back repeats for friend replies and pet care", () => {
    // Friend reply avoids repeating recentReplies even when passed the exact same seed
    const mira = { id: "mira", style: "curious", line: "" };
    const first = replyAsFriend(mira, "I want to rest", 0, []);
    const second = replyAsFriend(mira, "I want to rest", 0, [first.text]);
    assert.notEqual(first.text, second.text);

    // Consecutive identical pet care actions pick distinct lines from the pool
    const start = selectPet(undefined, "cat").garden;
    const feed1 = careForPet(start, "feed", "2026-01-01T12:00:00Z");
    const feed2 = careForPet(feed1.garden, "feed", "2026-01-01T12:05:00Z");
    assert.notEqual(feed1.pet.line, feed2.pet.line);
    assert.notEqual(feed1.pet.history[0].userLine, feed2.pet.history[0].userLine);
});

test("friend-dialogue.js and recommendAsFriend expose complete non-mutating style packs", () => {
    const styles = ["curious", "playful", "quiet"];
    const intents = ["rest", "learn", "effort", "garden", "warm", "default"];

    for (const style of styles) {
        assert.ok(typeof FRIEND_STYLE_TIPS[style] === "string" && FRIEND_STYLE_TIPS[style].length > 0);
        assert.ok(Array.isArray(STYLE_GREETINGS[style]) && STYLE_GREETINGS[style].length > 0);
        assert.ok(Array.isArray(FRIEND_RECOMMENDATIONS[style]) && FRIEND_RECOMMENDATIONS[style].length > 0);

        for (const intent of intents) {
            const pool = INTENT_REPLIES[style]?.[intent];
            assert.ok(Array.isArray(pool) && pool.length > 0, `Missing INTENT_REPLIES.${style}.${intent}`);
        }

        const rec = recommendAsFriend({ id: "test", style });
        assert.equal(rec.style, style);
        assert.deepEqual(rec.ideas, FRIEND_RECOMMENDATIONS[style]);
        assert.match(rec.note, /Optional draft/i);
    }
});

test("friends/chat and friends/recommend dispatch end-to-end with non-repeating replies and event emission", () => {
    reset({
        friends: [
            { id: "mira", name: "Mira", emoji: "🌿", style: "curious", line: "Hello", visits: 0 },
            { id: "orin", name: "Orin", emoji: "🦊", style: "playful", line: "Hey", visits: 0 },
        ],
        friendMessages: [],
    });
    resetDispatcher();
    registerAllCommands();

    const sentEvents = [];
    const receivedEvents = [];
    const unsubSent = onEvent("friend/messageSent", ev => sentEvents.push(ev));
    const unsubReceived = onEvent("friend/messageReceived", ev => receivedEvents.push(ev));

    try {
        // 1. Dispatch friends/chat twice with the same intent and assert distinct replies
        const chat1 = dispatch("friends/chat", { id: "mira", text: "I want a quiet evening to rest" });
        assert.equal(chat1.ok, true);
        assert.equal(chat1.message.from, "user");
        assert.equal(chat1.reply.from, "friend");
        assert.equal(chat1.reply.intent, "rest");

        const chat2 = dispatch("friends/chat", { id: "mira", text: "Still feeling tired and need rest" });
        assert.equal(chat2.ok, true);
        assert.equal(chat2.reply.intent, "rest");
        assert.notEqual(chat1.reply.text, chat2.reply.text);

        // Verify persisted friendMessages and updated friend.line
        assert.equal(state.friendMessages.length, 4);
        const updatedMira = state.friends.find(f => f.id === "mira");
        assert.equal(updatedMira.line, chat2.reply.text);

        // Verify emitted events
        assert.equal(sentEvents.length, 2);
        assert.equal(receivedEvents.length, 2);
        assert.equal(receivedEvents[1].data.text, chat2.reply.text);

        // 2. Dispatch friends/recommend and verify draft ideas without mutating state
        const msgCountBefore = state.friendMessages.length;
        const rec = dispatch("friends/recommend", { id: "orin" });
        assert.equal(rec.ok, true);
        assert.equal(rec.friend.id, "orin");
        assert.equal(rec.style, "playful");
        assert.ok(Array.isArray(rec.ideas) && rec.ideas.length > 0);
        assert.match(rec.note, /Optional draft/i);
        assert.equal(state.friendMessages.length, msgCountBefore);

        // 3. Error handling for missing friend or empty message
        assert.equal(dispatch("friends/chat", { id: "unknown", text: "Hi" }).ok, false);
        assert.equal(dispatch("friends/chat", { id: "mira", text: "   " }).ok, false);
        assert.equal(dispatch("friends/recommend", { id: "unknown" }).ok, false);
    } finally {
        unsubSent();
        unsubReceived();
        resetDispatcher();
    }
});

test("friend-dialogue.js and recommendAsFriend expose complete non-mutating style packs", () => {
    const styles = ["curious", "playful", "quiet"];
    const intents = ["rest", "learn", "effort", "garden", "warm", "default"];
    for (const style of styles) {
        assert.ok(typeof FRIEND_STYLE_TIPS[style] === "string" && FRIEND_STYLE_TIPS[style].length > 0);
        assert.ok(Array.isArray(STYLE_GREETINGS[style]) && STYLE_GREETINGS[style].length >= 4 && STYLE_GREETINGS[style].length <= 6);
        assert.ok(Array.isArray(FRIEND_RECOMMENDATIONS[style]) && FRIEND_RECOMMENDATIONS[style].length >= 4 && FRIEND_RECOMMENDATIONS[style].length <= 6);
        for (const intent of intents) {
            const pool = INTENT_REPLIES[style]?.[intent];
            assert.ok(Array.isArray(pool) && pool.length >= 4 && pool.length <= 6, `Expected 4-6 lines for INTENT_REPLIES.${style}.${intent}`);
        }
        const rec = recommendAsFriend({ id: "test", style });
        assert.equal(rec.style, style);
        assert.deepEqual(rec.ideas, FRIEND_RECOMMENDATIONS[style]);
        assert.match(rec.note, /Optional draft/i);
    }
});

test("replyAsFriend supports optional pet and garden context on garden and warm intents without breaking determinism", () => {
    const mira = { id: "mira", style: "curious", line: "" };
    const plain = replyAsFriend(mira, "How is the garden doing?", 0, []);
    const enriched = replyAsFriend(mira, "How is the garden doing?", 0, [], {
        garden: { stage: 2, pet: { type: "dog", name: "Biscuit" } },
    });
    assert.equal(plain.intent, "garden");
    assert.equal(enriched.intent, "garden");
    assert.ok(enriched.text.startsWith(plain.text));
    assert.match(enriched.text, /Biscuit/);
    assert.match(enriched.text, /sprout/i);

    const enrichedRepeat = replyAsFriend(mira, "How is the garden doing?", 0, [enriched.text], {
        garden: { stage: 2, pet: { type: "dog", name: "Biscuit" } },
    });
    assert.notEqual(enriched.text, enrichedRepeat.text);
    assert.match(enrichedRepeat.text, /Biscuit/);

    // Non-garden/warm intents remain unchanged even when context is passed
    const restPlain = replyAsFriend(mira, "I need rest", 0, []);
    const restWithCtx = replyAsFriend(mira, "I need rest", 0, [], {
        garden: { stage: 2, pet: { type: "dog", name: "Biscuit" } },
    });
    assert.equal(restWithCtx.text, restPlain.text);
});

test("summarizeGardenEvidence aggregates care totals and distinct recent reasons per category", () => {
    let g = recordGardenCare(undefined, "water", 1, "Completed Walk", "2026-12-20T08:00:00.000Z");
    g = recordGardenCare(g, "water", 2, "Small step: Read", "2026-12-20T09:00:00.000Z");
    g = recordGardenCare(g, "water", 1, "Completed Walk", "2026-12-20T10:00:00.000Z");
    g = recordGardenCare(g, "roots", 1, "Gentle rest return", "2026-12-20T11:00:00.000Z");

    const summary = summarizeGardenEvidence(g);
    assert.equal(summary.totalEntries, 4);
    assert.deepEqual(summary.counts, { water: 4, sunlight: 0, nutrients: 0, roots: 1 });
    assert.deepEqual(summary.recentReasons.water, ["Completed Walk", "Small step: Read"]);
    assert.deepEqual(summary.recentReasons.roots, ["Gentle rest return"]);
});

test("detectHomeAbsence welcomes returns after >= 3 days with Rest/Talk/Explore/Continue and respects pause", () => {
    const nowMs = Date.parse("2026-12-24T10:00:00.000Z");
    const twoDaysAgo = recordGardenCare(undefined, "water", 1, "Walk", "2026-12-22T12:00:00.000Z");
    const fourDaysAgo = recordGardenCare(undefined, "water", 1, "Walk", "2026-12-20T09:00:00.000Z");

    assert.equal(detectHomeAbsence(twoDaysAgo, { nowMs }).absent, false);

    const away = detectHomeAbsence(fourDaysAgo, { nowMs });
    assert.equal(away.absent, true);
    assert.equal(away.daysAway, 4);
    assert.deepEqual(away.choices.map(c => c.id), ["rest", "talk", "explore", "continue"]);

    const paused = detectHomeAbsence(fourDaysAgo, { nowMs, paused: true });
    assert.equal(paused.absent, false);
    assert.equal(paused.paused, true);
});

test("isQuietHoursActive handles overnight, daytime, disabled, and boundary minutes", () => {
    assert.equal(isQuietHoursActive({ enabled: false, start: "22:00", end: "07:00" }, 23 * 60), false);

    // Overnight window: 22:00 (1320) -> 07:00 (420)
    const overnight = { enabled: true, start: "22:00", end: "07:00" };
    assert.equal(isQuietHoursActive(overnight, 21 * 60 + 59), false);
    assert.equal(isQuietHoursActive(overnight, 22 * 60), true);
    assert.equal(isQuietHoursActive(overnight, 2 * 60), true);
    assert.equal(isQuietHoursActive(overnight, 6 * 60 + 59), true);
    assert.equal(isQuietHoursActive(overnight, 7 * 60), false);

    // Daytime window: 13:00 (780) -> 15:00 (900)
    const daytime = { enabled: true, start: "13:00", end: "15:00" };
    assert.equal(isQuietHoursActive(daytime, 12 * 60 + 59), false);
    assert.equal(isQuietHoursActive(daytime, 13 * 60 + 30), true);
    assert.equal(isQuietHoursActive(daytime, 15 * 60), false);
});

test("findRelevantKnowledge searches all fields, ranks applied matches higher, explains reasons, and honors dismissals", () => {
    const items = [
        createKnowledgeItem({ id: "k-title", title: "Pomodoro focus blocks", summary: "Work in sprints", notes: "", source: "", tags: ["focus"] }, "2026-01-01T10:00:00Z").item,
        { ...createKnowledgeItem({ id: "k-applied", title: "Time blocking sprints", summary: "Deep focus intervals", notes: "", source: "", tags: ["focus"] }, "2026-01-01T10:00:00Z").item, appliedAt: "2026-01-02T10:00:00Z" },
        createKnowledgeItem({ id: "k-notes", title: "Evening log", summary: "", notes: "Try spaced recall before bed", source: "", tags: [] }, "2026-01-01T10:00:00Z").item,
        createKnowledgeItem({ id: "k-source", title: "Atomic habits cue", summary: "", notes: "", source: "James Clear book", tags: [] }, "2026-01-01T10:00:00Z").item,
        { ...createKnowledgeItem({ id: "k-unrelated-applied", title: "Drink water", summary: "Hydrate early", notes: "", source: "", tags: ["health"] }, "2026-01-01T10:00:00Z").item, appliedAt: "2026-01-02T10:00:00Z" },
    ];

    // Prefers previously applied matching item, while keeping unapplied matching item ahead of unrelated applied item
    const focusMatches = findRelevantKnowledge(items, "focus", 3);
    assert.deepEqual(focusMatches.map(m => m.item.id), ["k-applied", "k-title"]);
    assert.deepEqual(focusMatches[0].matchedFields, ["summary", "tags"]);
    assert.equal(focusMatches[0].applied, true);
    assert.match(focusMatches[0].reason, /Matches summary and tags; you have applied this before\./);
    assert.match(focusMatches[1].reason, /Matches title and tags\./);

    // Searches notes and source fields
    const notesMatch = findRelevantKnowledge(items, "spaced", 3);
    assert.equal(notesMatch[0].item.id, "k-notes");
    assert.deepEqual(notesMatch[0].matchedFields, ["notes"]);

    const sourceMatch = findRelevantKnowledge(items, "Clear", 3);
    assert.equal(sourceMatch[0].item.id, "k-source");
    assert.deepEqual(sourceMatch[0].matchedFields, ["source"]);

    // Honors dismissedIds
    const filtered = findRelevantKnowledge(items, "focus", 3, { dismissedIds: ["k-applied"] });
    assert.deepEqual(filtered.map(m => m.item.id), ["k-title"]);

    // Empty query surfaces previously applied items
    const appliedOnly = findRelevantKnowledge(items, "", 3);
    assert.equal(appliedOnly.length, 2);
    assert.ok(appliedOnly.every(m => m.applied));

    // Read-only command never mutates tasks, periodPlans, or knowledgeBank
    reset({});
    state.knowledgeBank = items;
    state.tasks = [];
    state.periodPlans = [];
    resetDispatcher();
    registerAllCommands();
    try {
        const res = dispatch("knowledge/findRelevant", { query: "focus", limit: 3, dismissedIds: ["k-applied"] });
        assert.equal(res.ok, true);
        assert.equal(res.skipCommit, true);
        assert.deepEqual(res.matches.map(m => m.item.id), ["k-title"]);
        assert.equal(state.tasks.length, 0);
        assert.equal(state.periodPlans.length, 0);
        assert.equal(state.knowledgeBank.length, items.length);
    } finally {
        resetDispatcher();
    }
});
