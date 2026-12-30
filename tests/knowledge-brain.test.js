import { test } from "node:test";
import assert from "node:assert/strict";
import { state } from "#domain/state.js";
import { dispatch, resetDispatcher } from "#application/dispatcher.js";
import { registerAllCommands } from "#application/register-commands.js";
import {
    createKnowledgeItem,
    deriveAutoListIds,
    detectPlatform,
    normalizePublishedDate,
    parseLinkMetadata,
    recordApplication,
} from "#domain/knowledge-bank.js";
import { buildKnowledgeGraph, getKnowledgeStage } from "#domain/knowledge-graph.js";
import { buildKnowledgeFocusProfile } from "#domain/knowledge-focus.js";
import { findRelevantKnowledge } from "#domain/knowledge-retrieval.js";
import { buildTopicPack, importTopicPack, parseTopicPack, TOPIC_PACK_FORMAT } from "#domain/knowledge-export.js";
import { buildMindActionOverview } from "#domain/mind-action-alignment.js";
import { reset } from "./helpers.js";

const makeUrl = (host, pathAndQuery) => `https://${host}${pathAndQuery}`;

test("detectPlatform and parseLinkMetadata extract platform, domain, and fallback titles offline", () => {
    const ytUrl = makeUrl("www.youtube.com", "/watch?v=demo123");
    const wikiUrl = makeUrl("en.wikipedia.org", "/wiki/Method_of_loci");
    const ghUrl = makeUrl("github.com", "/owner/repo");
    const arxivUrl = makeUrl("arxiv.org", "/abs/2401.00001");
    const articleUrl = makeUrl("example.org", "/deep-work-guide.html");

    assert.equal(detectPlatform(ytUrl), "youtube");
    assert.equal(detectPlatform(makeUrl("youtu.be", "/demo456")), "youtube");
    assert.equal(detectPlatform(wikiUrl), "wikipedia");
    assert.equal(detectPlatform(ghUrl), "github");
    assert.equal(detectPlatform(arxivUrl), "arxiv");
    assert.equal(detectPlatform(articleUrl), "article");

    const wiki = parseLinkMetadata(wikiUrl);
    assert.equal(wiki.platform, "wikipedia");
    assert.equal(wiki.domain, "en.wikipedia.org");
    assert.equal(wiki.suggestedTitle, "Method of loci");

    const yt = parseLinkMetadata(ytUrl);
    assert.equal(yt.platform, "youtube");
    assert.equal(yt.suggestedTitle, "YouTube video (demo123)");

    assert.equal(parseLinkMetadata("not a url"), null);
    assert.equal(normalizePublishedDate("2026-05-14T08:00:00Z"), "2026-05-14");
    assert.equal(normalizePublishedDate("invalid"), null);
});

test("createKnowledgeItem auto-parses links and assigns opt-in auto lists", () => {
    const res = createKnowledgeItem({
        url: makeUrl("en.wikipedia.org", "/wiki/Spaced_repetition"),
        publishedAt: "2025-11-02",
        goalId: "g1",
    }, "2026-12-25T10:00:00Z");

    assert.equal(res.ok, true);
    assert.equal(res.item.kind, "link");
    assert.equal(res.item.title, "Spaced repetition");
    assert.equal(res.item.platform, "wikipedia");
    assert.equal(res.item.domain, "en.wikipedia.org");
    assert.equal(res.item.publishedAt, "2025-11-02");
    assert.deepEqual(res.item.autoListIds, ["list:platform:wikipedia", "list:stage:inbox", "list:goal:g1"]);

    const manualOnly = createKnowledgeItem({
        title: "Custom note",
        autoListEnabled: false,
    }, "2026-12-25T10:00:00Z");
    assert.equal(manualOnly.item.autoListEnabled, false);
    assert.deepEqual(manualOnly.item.autoListIds, []);
    const appliedManual = recordApplication(manualOnly.item, "Tried once", "2026-12-26T10:00:00Z");
    assert.deepEqual(appliedManual.item.autoListIds, []);

    const applied = recordApplication(res.item, "Used for exam prep", "2026-12-26T10:00:00Z", { taskId: "t1" });
    assert.equal(applied.item.applications.length, 1);
    assert.equal(applied.item.applications[0].taskId, "t1");
    assert.equal(applied.item.appliedAt, "2026-12-26T10:00:00Z");
    assert.ok(deriveAutoListIds(applied.item).includes("list:stage:proven"));
});

test("knowledge and memory palace stay bidirectionally synced across place, update, recall, unplace, and delete", () => {
    reset({
        knowledgeBank: [],
        memoryPalaces: [],
    });
    resetDispatcher();
    registerAllCommands();

    try {
        const p = dispatch("palace/create", { name: "Study", theme: "library" });
        const r = dispatch("palace/addRoom", { palaceId: p.palace.id, name: "Desk" });
        const k = dispatch("knowledge/create", {
            title: "Retrieval practice",
            summary: "Test before re-reading",
            url: makeUrl("en.wikipedia.org", "/wiki/Testing_effect"),
        });

        const placed = dispatch("knowledge/placeInPalace", {
            id: k.item.id,
            palaceId: p.palace.id,
            roomId: r.room.id,
            anchor: "Lamp",
            today: "2026-12-25",
        });
        assert.equal(placed.ok, true);
        assert.equal(placed.locus.knowledgeId, k.item.id);
        assert.ok(placed.item.autoListIds.includes("list:stage:memorizing"));

        const updated = dispatch("knowledge/update", {
            id: k.item.id,
            summary: "Recall actively before checking the source",
        });
        assert.equal(updated.ok, true);
        const syncedLocus = state.memoryPalaces[0].rooms[0].loci[0];
        assert.equal(syncedLocus.fact, "Recall actively before checking the source");

        const recalled = dispatch("palace/recall", {
            palaceId: p.palace.id,
            roomId: r.room.id,
            locusId: placed.locus.id,
            quality: 5,
            today: "2026-12-25",
        });
        assert.equal(recalled.ok, true);
        const afterRecall = state.knowledgeBank.find(i => i.id === k.item.id);
        assert.equal(afterRecall.recallCount, 1);
        assert.equal(afterRecall.lastRecallQuality, 5);

        const unplaced = dispatch("knowledge/unplaceFromPalace", { id: k.item.id, removeLocus: false });
        assert.equal(unplaced.ok, true);
        assert.equal(unplaced.item.palaceLink, null);
        assert.equal(state.memoryPalaces[0].rooms[0].loci[0].knowledgeId, null);

        dispatch("knowledge/placeInPalace", {
            id: k.item.id,
            palaceId: p.palace.id,
            roomId: r.room.id,
            anchor: "Notebook",
            today: "2026-12-25",
        });
        const deleted = dispatch("knowledge/delete", { id: k.item.id, removeLocus: true });
        assert.equal(deleted.ok, true);
        assert.equal(state.knowledgeBank.length, 0);
        assert.equal(state.memoryPalaces[0].rooms[0].loci.length, 1);
    } finally {
        resetDispatcher();
    }
});

test("buildKnowledgeGraph derives nodes, edges, topic clusters, and lifecycle stages", () => {
    const a = createKnowledgeItem({
        id: "k1",
        title: "Active recall",
        tags: ["learning", "memory"],
        goalId: "g1",
        palaceLink: { palaceId: "p1", roomId: "r1", locusId: "l1" },
    }).item;
    const b = recordApplication(
        createKnowledgeItem({
            id: "k2",
            title: "Testing effect",
            tags: ["learning"],
            relatedIds: ["k1"],
        }).item,
        "Built flashcards",
        "2026-12-25T10:00:00Z"
    ).item;

    const palaces = [{ id: "p1", name: "Home", rooms: [{ id: "r1", name: "Desk", loci: [{ id: "l1", reps: 3 }] }] }];
    const goals = [{ id: "g1", title: "Master Spanish" }];

    assert.equal(getKnowledgeStage(a, new Map([["l1", { reps: 3 }]])), "mastered");
    assert.equal(getKnowledgeStage(b), "proven");

    const graph = buildKnowledgeGraph({ knowledgeBank: [a, b], goals, memoryPalaces: palaces });
    assert.equal(graph.stats.totalItems, 2);
    assert.deepEqual(graph.topicClusters, [{ tag: "learning", count: 2 }, { tag: "memory", count: 1 }]);
    assert.ok(graph.edges.some(e => e.kind === "related"));
    assert.ok(graph.edges.some(e => e.kind === "goal"));
    assert.ok(graph.edges.some(e => e.kind === "palace"));
    assert.equal(graph.stats.stageCounts.mastered, 1);
    assert.equal(graph.stats.stageCounts.proven, 1);

    const filtered = buildKnowledgeGraph({ knowledgeBank: [a, b], goals, memoryPalaces: palaces, topicFilter: "memory" });
    assert.ok(filtered.nodes.some(n => n.id === "k1"));
    assert.ok(!filtered.nodes.some(n => n.id === "k2"));
});

test("buildKnowledgeFocusProfile derives weighted themes, build-vs-collect ratio, platforms, and nudges", () => {
    const items = [
        createKnowledgeItem({
            id: "f1",
            title: "Active recall video",
            url: makeUrl("www.youtube.com", "/watch?v=abc"),
            tags: ["learning"],
            goalId: "g1",
        }).item,
        recordApplication(
            createKnowledgeItem({
                id: "f2",
                title: "Spaced repetition wiki",
                url: makeUrl("en.wikipedia.org", "/wiki/Spaced_repetition"),
                tags: ["learning", "memory"],
                recallCount: 2,
                palaceLink: { palaceId: "p1", roomId: "r1", locusId: "l1" },
            }).item,
            "Applied to study plan",
            "2026-12-25T10:00:00Z"
        ).item,
        createKnowledgeItem({
            id: "f3",
            title: "Mastered locus unused",
            tags: ["memory"],
            palaceLink: { palaceId: "p1", roomId: "r1", locusId: "l2" },
        }).item,
    ];
    const goals = [{ id: "g1", title: "Pass Exam" }];
    const palaces = [{
        id: "p1",
        name: "Study",
        rooms: [{
            id: "r1",
            name: "Desk",
            loci: [{ id: "l1", reps: 2 }, { id: "l2", reps: 4 }],
        }],
    }];

    const profile = buildKnowledgeFocusProfile({ knowledgeBank: items, goals, memoryPalaces: palaces });
    assert.equal(profile.totalItems, 3);
    assert.equal(profile.activeCount, 1);
    assert.equal(profile.passiveCount, 2);
    assert.equal(profile.buildVsCollectRatio, 0.33);
    assert.equal(profile.topThemes[0].tag, "learning");
    assert.equal(profile.preferredPlatforms[0].platform, "wikipedia");
    assert.deepEqual(profile.unanchoredGoalIdeas.map(i => i.id), ["f1"]);
    assert.deepEqual(profile.masteredUnusedIdeas.map(i => i.id), ["f3"]);
});

test("findRelevantKnowledge weights recall count, application count, and active goals", () => {
    const base = createKnowledgeItem({ id: "r1", title: "Focus sprint", tags: ["focus"] }).item;
    const recalledAndGoal = createKnowledgeItem({
        id: "r2",
        title: "Focus sprint notes",
        tags: ["focus"],
        goalId: "g-active",
        recallCount: 2,
    }).item;
    const matches = findRelevantKnowledge([base, recalledAndGoal], "focus", 2, { activeGoalIds: ["g-active"] });
    assert.deepEqual(matches.map(m => m.item.id), ["r2", "r1"]);
    assert.equal(matches[0].goalAligned, true);
    assert.match(matches[0].reason, /recalled 2×/);
    assert.match(matches[0].reason, /linked to an active goal/);
});

test("buildTopicPack exports only shareable items and strips private fields", () => {
    const pubA = createKnowledgeItem({
        id: "s1",
        title: "Loci guide",
        summary: "Public overview",
        notes: "Private diary note",
        url: makeUrl("en.wikipedia.org", "/wiki/Method_of_loci"),
        tags: ["memory"],
        relatedIds: ["s2", "priv1"],
        goalId: "g1",
        visibility: "shareable",
    }).item;
    const pubB = createKnowledgeItem({
        id: "s2",
        title: "Spaced repetition",
        tags: ["memory"],
        visibility: "shareable",
    }).item;
    const priv = createKnowledgeItem({
        id: "priv1",
        title: "Private thought",
        tags: ["memory"],
        visibility: "private",
    }).item;

    const pack = buildTopicPack({
        topic: "memory",
        knowledgeBank: [pubA, pubB, priv],
        exportedAt: "2026-12-25T12:00:00Z",
    });

    assert.equal(pack.format, "life-os-topic-pack");
    assert.equal(pack.count, 2);
    assert.deepEqual(pack.items.map(i => i.id), ["s1", "s2"]);
    assert.deepEqual(pack.items[0].relatedIds, ["s2"]);
    assert.equal("notes" in pack.items[0], false);
    assert.equal("applications" in pack.items[0], false);
    assert.equal("goalId" in pack.items[0], false);
    assert.equal("palaceLink" in pack.items[0], false);
});

test("buildMindActionOverview compares Brain (knowledge) vs Limbs (habits, tasks, promises) and detects goal gaps", () => {
    const passiveIdea = createKnowledgeItem({
        id: "b0",
        title: "Unread bookmark",
        goalId: "g-sleep",
    }).item;
    const passiveOnly = buildMindActionOverview({
        knowledgeBank: [passiveIdea],
        goals: [{ id: "g-sleep", title: "Better sleep" }],
        habits: [],
        tasks: [],
        promises: [],
        dateKey: "2026-12-25",
    });
    assert.equal(passiveOnly.balance, "resting");
    assert.equal(passiveOnly.goalGaps[0].kind, "idea_without_action");

    const ideaForGoal = createKnowledgeItem({
        id: "b1",
        title: "Sleep hygiene guide",
        goalId: "g-sleep",
        recallCount: 1,
    }).item;

    const thinkingHeavy = buildMindActionOverview({
        knowledgeBank: [ideaForGoal],
        goals: [{ id: "g-sleep", title: "Better sleep" }],
        habits: [{ id: "h1", name: "Read", log: {} }],
        tasks: [],
        promises: [{ id: "p1", status: "active" }],
        dateKey: "2026-12-25",
    });
    assert.equal(thinkingHeavy.balance, "thinking_heavy");
    assert.equal(thinkingHeavy.limbs.completedSignals, 0);
    assert.equal(thinkingHeavy.goalGaps[0].kind, "idea_without_action");

    const aligned = buildMindActionOverview({
        knowledgeBank: [ideaForGoal],
        goals: [{ id: "g-sleep", title: "Better sleep" }],
        habits: [{ id: "h1", name: "Read", log: { "2026-12-25": true } }],
        tasks: [{ id: "t1", title: "Dim lights", status: "done", goalId: "g-sleep" }],
        promises: [{ id: "p1", status: "kept" }],
        dateKey: "2026-12-25",
    });
    assert.equal(aligned.balance, "aligned");
    assert.equal(aligned.limbs.habitsDone, 1);
    assert.equal(aligned.limbs.tasksDone, 1);
    assert.equal(aligned.limbs.promisesKept, 1);
    assert.equal(aligned.goalGaps.length, 0);

    const actingHeavy = buildMindActionOverview({
        knowledgeBank: [],
        goals: [{ id: "g-run", title: "Run 5k" }],
        habits: [],
        tasks: [{ id: "t2", title: "Morning jog", status: "done", goalId: "g-run" }],
        promises: [],
    });
    assert.equal(actingHeavy.balance, "acting_heavy");
    assert.equal(actingHeavy.goalGaps[0].kind, "action_without_reflection");

    const resting = buildMindActionOverview({});
    assert.equal(resting.balance, "resting");
});

test("palace updateLocus, deleteLocus, deleteRoom, and deletePalace maintain linked knowledge integrity", () => {
    reset();
    state.knowledgeBank = [];
    state.memoryPalaces = [];
    resetDispatcher();
    registerAllCommands();

    try {
        const p1 = dispatch("palace/create", { name: "Home", theme: "home" }).palace;
        const r1 = dispatch("palace/addRoom", { palaceId: p1.id, name: "Desk" }).room;
        const r2 = dispatch("palace/addRoom", { palaceId: p1.id, name: "Kitchen" }).room;
        const k1 = dispatch("knowledge/create", { title: "Opt-out note", autoListEnabled: false }).item;
        const k2 = dispatch("knowledge/create", { title: "Kettle cue" }).item;

        const placed1 = dispatch("knowledge/placeInPalace", { id: k1.id, palaceId: p1.id, roomId: r1.id, anchor: "Lamp" });
        const placed2 = dispatch("knowledge/placeInPalace", { id: k2.id, palaceId: p1.id, roomId: r2.id, anchor: "Kettle" });
        assert.deepEqual(placed1.item.autoListIds, []);

        const updK1 = dispatch("knowledge/update", { id: k1.id, summary: "Updated summary" });
        assert.equal(updK1.item.autoListEnabled, false);
        assert.deepEqual(updK1.item.autoListIds, []);

        const updLocus = dispatch("palace/updateLocus", {
            palaceId: p1.id,
            roomId: r1.id,
            locusId: placed1.locus.id,
            anchor: "Brass Lamp",
            cue: "Warm glow",
            fact: "Updated fact",
        });
        assert.equal(updLocus.ok, true);
        assert.equal(updLocus.locus.anchor, "Brass Lamp");

        const delLocus = dispatch("palace/deleteLocus", { palaceId: p1.id, roomId: r1.id, locusId: placed1.locus.id });
        assert.equal(delLocus.ok, true);
        assert.equal(state.knowledgeBank.find(i => i.id === k1.id).palaceLink, null);

        const delRoom = dispatch("palace/deleteRoom", { palaceId: p1.id, roomId: r2.id });
        assert.equal(delRoom.ok, true);
        assert.equal(state.knowledgeBank.find(i => i.id === k2.id).palaceLink, null);
        assert.equal(placed2.ok, true);

        const delPalace = dispatch("palace/deletePalace", { palaceId: p1.id });
        assert.equal(delPalace.ok, true);
        assert.equal(state.memoryPalaces.length, 0);
    } finally {
        resetDispatcher();
    }
});

test("loci support propId pinning, clamped x/y coordinates, and cleanup on prop removal", () => {
    reset();
    state.knowledgeBank = [];
    state.memoryPalaces = [];
    resetDispatcher();
    registerAllCommands();

    try {
        const p = dispatch("palace/create", { name: "Pin Studio", theme: "home" }).palace;
        const r = dispatch("palace/addRoom", { palaceId: p.id, name: "Desk" }).room;
        const prop = dispatch("palace/addProp", {
            palaceId: p.id,
            roomId: r.id,
            kind: "lamp",
            label: "Lamp",
            x: 150,
            y: 120,
        }).prop;
        const loc = dispatch("palace/addLocus", {
            palaceId: p.id,
            roomId: r.id,
            anchor: "Shade",
            fact: "Use warm light",
            propId: prop.id,
        }).locus;
        assert.equal(loc.propId, prop.id);
        assert.equal(loc.x, null);
        assert.equal(loc.y, null);

        const positioned = dispatch("palace/updateLocus", {
            palaceId: p.id,
            roomId: r.id,
            locusId: loc.id,
            x: 999,
            y: 10,
        });
        assert.equal(positioned.ok, true);
        assert.equal(positioned.locus.x, 365);
        assert.equal(positioned.locus.y, 54);
        assert.equal(positioned.locus.propId, prop.id);

        const cleared = dispatch("palace/removeProp", {
            palaceId: p.id,
            roomId: r.id,
            propId: prop.id,
        });
        assert.equal(cleared.ok, true);
        assert.equal(state.memoryPalaces[0].rooms[0].loci[0].propId, null);
    } finally {
        resetDispatcher();
    }
});

test("parseTopicPack validates format and importTopicPack remaps IDs and skips duplicate URLs", () => {
    assert.equal(parseTopicPack("").ok, false);
    assert.equal(parseTopicPack("not-json").ok, false);
    assert.equal(parseTopicPack({ format: "other", items: [] }).ok, false);
    assert.equal(parseTopicPack({ format: TOPIC_PACK_FORMAT }).ok, false);

    const existing = createKnowledgeItem({
        id: "local-dup",
        title: "Existing Loci",
        url: makeUrl("en.wikipedia.org", "/wiki/Method_of_loci/"),
    }).item;

    const packJson = JSON.stringify({
        format: TOPIC_PACK_FORMAT,
        version: 1,
        topic: "memory",
        items: [
            {
                id: "ext-dup",
                kind: "link",
                title: "Dup Loci",
                url: makeUrl("EN.WIKIPEDIA.ORG", "/wiki/Method_of_loci"),
                tags: ["memory"],
                relatedIds: ["ext-1"],
            },
            {
                id: "ext-1",
                kind: "idea",
                title: "Chunking",
                summary: "Group facts into meaningful units",
                tags: ["memory"],
                relatedIds: ["ext-2", "ext-dup"],
            },
            {
                id: "ext-2",
                kind: "idea",
                title: "Dual coding",
                summary: "Pair words with imagery",
                tags: ["memory"],
                relatedIds: ["ext-1"],
            },
        ],
    });

    const res = importTopicPack(packJson, { existingItems: [existing], now: "2026-12-25T15:00:00Z" });
    assert.equal(res.ok, true);
    assert.equal(res.topic, "memory");
    assert.equal(res.skippedDuplicates, 1);
    assert.equal(res.items.length, 2);

    const [chunking, dualCoding] = res.items;
    assert.notEqual(chunking.id, "ext-1");
    assert.notEqual(dualCoding.id, "ext-2");
    assert.equal(chunking.visibility, "private");
    assert.equal(dualCoding.visibility, "private");
    assert.deepEqual(chunking.relatedIds, [dualCoding.id]);
    assert.deepEqual(dualCoding.relatedIds, [chunking.id]);
});

test("knowledge/importPack appends imported items to state.knowledgeBank", () => {
    reset();
    state.knowledgeBank = [];
    state.memoryPalaces = [];
    resetDispatcher();
    registerAllCommands();

    try {
        dispatch("knowledge/create", {
            title: "Already saved",
            url: makeUrl("example.org", "/guide"),
        });
        const rawPack = JSON.stringify({
            format: TOPIC_PACK_FORMAT,
            topic: "focus",
            items: [
                { id: "p1", title: "Dup guide", url: makeUrl("example.org", "/guide/") },
                { id: "p2", title: "Deep work block", summary: "90-min sprint", tags: ["focus"] },
            ],
        });
        const res = dispatch("knowledge/importPack", { rawPack });
        assert.equal(res.ok, true);
        assert.equal(res.skippedDuplicates, 1);
        assert.equal(res.items.length, 1);
        assert.equal(state.knowledgeBank.length, 2);
        assert.equal(state.knowledgeBank[1].title, "Deep work block");
        assert.equal(state.knowledgeBank[1].visibility, "private");
    } finally {
        resetDispatcher();
    }
});

test("brain integrity upgrades: re-place detach, delete cleans relatedIds, mastered preserved, clear URL clears platform, activeGoalIds forwarded, factCustomized preserved", () => {
    reset();
    state.knowledgeBank = [];
    state.memoryPalaces = [];
    state.settings = { ...state.settings, goals: [{ id: "g-active", title: "Ship v2", status: "active", archived: false }] };
    resetDispatcher();
    registerAllCommands();

    try {
        const a = dispatch("knowledge/create", {
            title: "Spacing effect",
            url: makeUrl("www.youtube.com", "/watch?v=abc"),
            summary: "Original summary",
            goalId: "g-active",
        }).item;
        assert.equal(a.platform, "youtube");

        // Self-reference stripped on update
        const b = dispatch("knowledge/create", {
            title: "Retrieval practice",
            summary: "Test yourself",
            relatedIds: [a.id],
        }).item;
        const selfCheck = dispatch("knowledge/update", {
            id: b.id,
            relatedIds: [a.id, b.id],
        });
        assert.deepEqual(selfCheck.item.relatedIds, [a.id]);

        // activeGoalIds forwarded in knowledge/findRelevant
        const matches = dispatch("knowledge/findRelevant", { query: "spacing", limit: 3 }).matches;
        assert.equal(matches.length, 1);
        assert.equal(matches[0].goalAligned, true);

        // Place in palace, recall 3 times to master
        const p = dispatch("palace/create", { name: "Home" }).palace;
        const r = dispatch("palace/addRoom", { palaceId: p.id, name: "Hall" }).room;
        const placed1 = dispatch("knowledge/placeInPalace", {
            id: a.id,
            palaceId: p.id,
            roomId: r.id,
            anchor: "Door",
            today: "2026-12-01",
        });
        for (const day of ["2026-12-01", "2026-12-02", "2026-12-05"]) {
            dispatch("palace/recall", {
                palaceId: p.id,
                roomId: r.id,
                locusId: placed1.locus.id,
                quality: 4,
                today: day,
            });
        }

        // Updating a mastered item preserves list:stage:mastered and clearing URL clears platform
        const updatedMastered = dispatch("knowledge/update", {
            id: a.id,
            url: "",
            tags: ["memory"],
        });
        assert.equal(updatedMastered.item.url, null);
        assert.equal(updatedMastered.item.domain, null);
        assert.equal(updatedMastered.item.platform, null);
        assert.equal(updatedMastered.item.autoListIds.includes("list:stage:mastered"), true);
        assert.equal(updatedMastered.item.autoListIds.includes("list:platform:youtube"), false);

        // Customizing locus fact protects it from subsequent knowledge/update overwrites
        dispatch("palace/updateLocus", {
            palaceId: p.id,
            roomId: r.id,
            locusId: placed1.locus.id,
            fact: "My custom spatial fact",
        });
        dispatch("knowledge/update", {
            id: a.id,
            summary: "New knowledge summary",
        });
        const locusAfterSync = state.memoryPalaces[0].rooms[0].loci.find(l => l.id === placed1.locus.id);
        assert.equal(locusAfterSync.fact, "My custom spatial fact");
        assert.equal(locusAfterSync.factCustomized, true);

        // Re-placing item detaches old locus knowledgeId
        const placed2 = dispatch("knowledge/placeInPalace", {
            id: a.id,
            palaceId: p.id,
            roomId: r.id,
            anchor: "Desk",
            today: "2026-12-06",
        });
        const oldLocus = state.memoryPalaces[0].rooms[0].loci.find(l => l.id === placed1.locus.id);
        const newLocus = state.memoryPalaces[0].rooms[0].loci.find(l => l.id === placed2.locus.id);
        assert.equal(oldLocus.knowledgeId, null);
        assert.equal(newLocus.knowledgeId, a.id);

        // Deleting item cleans up relatedIds references on other items
        dispatch("knowledge/delete", { id: a.id });
        const bAfterDelete = state.knowledgeBank.find(entry => entry.id === b.id);
        assert.deepEqual(bAfterDelete.relatedIds, []);
    } finally {
        resetDispatcher();
    }
});
