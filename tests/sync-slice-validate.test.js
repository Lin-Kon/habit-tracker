import test from "node:test";
import assert from "node:assert/strict";
import {
    cleanCosmetics,
    cleanDiscoverCatalog,
    cleanDiscoverShelves,
    cleanExperiments,
    cleanFocusMode,
    cleanFriendMessages,
    cleanFriends,
    cleanIntelligence,
    cleanKnowledgeBank,
    cleanObservationPrefs,
    cleanPeriodPlans,
    cleanPeriodReflections,
    cleanRoutine,
    cleanTasks,
} from "#infrastructure/sync-slice-validate.js";
import { KEYRE, cleanValue } from "#infrastructure/sync-validate.js";
import { MAX_UNPACK_BYTES, pipeBytes, syncPack, unpackSyncPayload } from "#infrastructure/sync-codec.js";
import { SYNC_FEATURES, SYNC_SETTINGS_EXT, syncApply, syncFlat, syncPlan } from "#infrastructure/sync-core.js";
import { vaultLock, vaultSetup } from "#infrastructure/vault.js";
import { state } from "#domain/state.js";

test("expanded sync sanitizers enforce caps, enums, and URL safety", () => {
    assert.equal(cleanTasks("nope"), undefined);
    assert.equal(cleanTasks(Array.from({ length: 1001 }, (_, i) => ({ id: `t${i}`, title: "x" }))), undefined);
    const tasks = cleanTasks([{
        id: "task-1",
        title: " Ship sync ",
        priority: "urgent",
        status: "bogus",
        estMinutes: 9999,
        subtasks: [{ id: "s1", title: " Check caps ", done: 1 }, { id: "bad!", title: "drop" }],
        evil: true,
    }]);
    assert.equal(tasks[0].title, "Ship sync");
    assert.equal(tasks[0].priority, "normal");
    assert.equal(tasks[0].status, "open");
    assert.equal(tasks[0].estMinutes, null);
    assert.equal(tasks[0].subtasks.length, 1);
    assert.equal("evil" in tasks[0], false);

    assert.equal(cleanExperiments("nope"), undefined);
    const exps = cleanExperiments([{
        id: "exp-1",
        question: " Morning walk? ",
        status: "invalid",
        observations: [{ id: "obs-1", text: " Felt alert ", energy: "hyper", date: "2026-12-30" }],
    }]);
    assert.equal(exps[0].status, "active");
    assert.equal(exps[0].observations[0].energy, "");

    const friends = cleanFriends([{ id: "mira", name: " Mira ", style: "loud" }]);
    assert.equal(friends[0].style, "quiet");

    const plans = cleanPeriodPlans([{ id: "plan-1", period: "decade", status: "hacked", goalIds: ["g1", "bad!"] }]);
    assert.equal(plans[0].period, "daily");
    assert.equal(plans[0].status, "draft");
    assert.deepEqual(plans[0].goalIds, ["g1"]);

    const focus = cleanFocusMode({ active: 1, label: "Deep work", allowUrgent: false });
    assert.deepEqual(focus, { active: true, until: null, label: "Deep work", allowUrgent: false });

    const routine = cleanRoutine({
        bufferPct: 99,
        blocks: [{ id: "b1", label: "Work", kind: "weird", start: "09:00", end: "17:00", days: [1, 1, 9] }, { id: "b2", label: "Bad", start: "25:00", end: "26:00" }],
    });
    assert.equal(routine.bufferPct, 40);
    assert.equal(routine.blocks.length, 1);
    assert.equal(routine.blocks[0].kind, "fixed");
    assert.deepEqual(routine.blocks[0].days, [1]);

    const cos = cleanCosmetics({ ownedIds: ["light_lantern", "fake_item"], equipped: { lighting: "light_lantern", decor: "decor_bench" } });
    assert.equal(cos.ownedIds.includes("light_lantern"), true);
    assert.equal(cos.ownedIds.includes("fake_item"), false);
    assert.equal(cos.equipped.lighting, "light_lantern");
    assert.equal(cos.equipped.decor, "decor_none");

    const cat = cleanDiscoverCatalog([{
        id: "cat_book_1",
        type: "book",
        title: "Dune",
        url: "javascript:alert(1)",
        thumbnailUrl: "http://insecure.example/x.jpg",
        rating: 99,
        source: "evil",
    }]);
    assert.equal(cat[0].url, "");
    assert.equal(cat[0].thumbnailUrl, "");
    assert.equal(cat[0].rating, 0);
    assert.equal(cat[0].source, "sample");

    const shelves = cleanDiscoverShelves([{ id: "sh1", number: 0, name: "", itemIds: ["a", "a", "bad!"] }]);
    assert.equal(shelves[0].number, 1);
    assert.equal(shelves[0].name, "Shelf 1");
    assert.deepEqual(shelves[0].itemIds, ["a"]);
});

test("cleanObservationPrefs and cleanIntelligence block prototype-pollution keys", () => {
    const poisonedPrefs = JSON.parse('{"dismissedIds":["ok","__proto__"],"corrections":{"__proto__":"bad","constructor":"bad","obs1":" Real note "}}');
    const prefs = cleanObservationPrefs(poisonedPrefs);
    assert.deepEqual(prefs.dismissedIds, ["ok"]);
    assert.deepEqual(Object.keys(prefs.corrections), ["obs1"]);
    assert.equal(prefs.corrections.obs1, "Real note");

    const poisonedIntel = JSON.parse('{"leverBandit":{"buckets":{"__proto__":{"ego":{"alpha":99}},"balanced|steady|general":{"ego":{"alpha":4.25,"beta":1.5,"trials":3,"lastShown":"2026-12-30"},"evil":{"alpha":99}}},"mutedLevers":["curiosity","hacked"],"pinnedLever":"bad","totalObservations":3}}');
    const intel = cleanIntelligence(poisonedIntel);
    assert.deepEqual(Object.keys(intel.leverBandit.buckets), ["balanced|steady|general"]);
    assert.deepEqual(Object.keys(intel.leverBandit.buckets["balanced|steady|general"]), ["ego"]);
    assert.deepEqual(intel.leverBandit.mutedLevers, ["curiosity"]);
    assert.equal(intel.leverBandit.pinnedLever, null);
});

test("peer sync excludes cloud-only and transient slices (notifications, account, circles)", () => {
    assert.equal(SYNC_FEATURES.includes("notifications"), false);
    assert.equal(SYNC_FEATURES.includes("account"), false);
    assert.equal(SYNC_FEATURES.includes("circles"), false);
    assert.equal(KEYRE.test("s|notifications"), false);
    assert.equal(KEYRE.test("s|account"), false);
    assert.equal(KEYRE.test("s|circles"), false);
    for (const key of [...SYNC_FEATURES, ...SYNC_SETTINGS_EXT]) {
        assert.equal(KEYRE.test(`s|${key}`), true, `KEYRE should allow s|${key}`);
    }
});

test("Vault-active sync emits zero plaintext/ciphertext and preserves local encrypted Vault fields on merge", async () => {
    const prev = {
        vault: state.settings.vault,
        moodLogs: state.moodLogs,
        knowledgeBank: state.knowledgeBank,
        friendMessages: state.friendMessages,
        periodReflections: state.periodReflections,
    };
    try {
        await vaultSetup("vault sync roundtrip test");
        const fakeBlob = { iv: "abcd", ct: "secret-cipher-text" };
        state.moodLogs = [{ date: "2026-12-30", mood: 4, energy: 3, tags: ["calm"], note: { ...fakeBlob } }];
        state.knowledgeBank = [{ id: "kb-1", title: "Note", notes: { ...fakeBlob }, createdAt: "2026-12-30", updatedAt: "2026-12-30" }];
        state.friendMessages = [{ id: "fm-1", friendId: "mira", from: "user", text: "PLAINTEXT-MSG", at: "2026-12-30T09:00:00Z" }];
        state.periodReflections = [{ id: "pr-1", period: "daily", periodKey: "2026-12-30", text: { ...fakeBlob }, whatMattered: "PLAINTEXT-WM", learned: { ...fakeBlob }, createdAt: "2026-12-30", updatedAt: "2026-12-30" }];

        const flat = syncFlat();
        const serialized = JSON.stringify(flat);
        assert.equal(serialized.includes("secret-cipher-text"), false);
        assert.equal(serialized.includes("PLAINTEXT-MSG"), false);
        assert.equal(serialized.includes("PLAINTEXT-WM"), false);
        assert.equal(flat["s|knowledgeBank"][0].notes, "");
        assert.equal(flat["s|friendMessages"][0].text, "");
        assert.equal(flat["s|periodReflections"][0].text, "");
        assert.equal(flat["s|periodReflections"][0].whatMattered, "");
        assert.equal(flat["s|periodReflections"][0].learned, "");

        // Incoming sanitizers also refuse both plaintext and Vault blobs while Vault is active.
        assert.equal(cleanKnowledgeBank([{ id: "kb-1", title: "Note", notes: "leak" }], { vaultActive: true })[0].notes, "");
        assert.equal(cleanFriendMessages([{ id: "fm-1", friendId: "mira", text: { iv: "a", ct: "b" } }], { vaultActive: true })[0].text, "");
        assert.equal(cleanPeriodReflections([{ id: "pr-1", text: "leak", whatMattered: "leak", learned: { iv: "a", ct: "b" } }], { vaultActive: true })[0].learned, "");
        assert.equal(cleanValue("s|knowledgeBank", [{ id: "kb-1", title: "Note", notes: "leak" }])[0].notes, "");

        // Merging a stripped incoming update preserves the receiver's local Vault blobs.
        const now = Date.now() + 1000;
        const plan = syncPlan({
            app: "lifeos",
            v: 1,
            acct: state.settings.syncAccount?.id || "a1",
            an: "Test",
            dev: "d_peer99",
            dn: "Phone",
            at: now,
            n: 3,
            r: {
                [now]: [
                    ["s|knowledgeBank", [{ id: "kb-1", title: "Updated Title", notes: "", createdAt: "2026-12-30", updatedAt: "2026-12-30" }]],
                    ["s|periodReflections", [{ id: "pr-1", period: "daily", periodKey: "2026-12-30", text: "", whatMattered: "", learned: "", createdAt: "2026-12-30", updatedAt: "2026-12-30" }]],
                    ["s|moodLogs", [{ date: "2026-12-30", mood: 5, energy: 4, note: "" }]],
                ],
            },
        });
        syncApply(plan);
        assert.equal(state.knowledgeBank[0].title, "Updated Title");
        assert.deepEqual(state.knowledgeBank[0].notes, fakeBlob);
        assert.deepEqual(state.periodReflections[0].text, fakeBlob);
        assert.deepEqual(state.periodReflections[0].learned, fakeBlob);
        assert.equal(state.moodLogs[0].mood, 5);
        assert.deepEqual(state.moodLogs[0].note, fakeBlob);

        // QR pack/unpack + decompression bomb limit stay intact.
        const packed = await syncPack({ app: "lifeos", v: 1, acct: "a1", an: "Test", dev: "d1234", dn: "PC", at: now, n: 0, r: flat });
        const unpacked = await unpackSyncPayload(packed, { devices: {}, pending: {} });
        assert.equal(unpacked.r["s|knowledgeBank"][0].notes, "");
        if (typeof CompressionStream === "function" && typeof DecompressionStream === "function") {
            const big = new Uint8Array(120_000).fill(65);
            const compressed = await pipeBytes(big, CompressionStream, 1_000_000);
            await assert.rejects(() => pipeBytes(compressed, DecompressionStream, 50_000), /size limit/i);
            assert.equal(MAX_UNPACK_BYTES, 2_000_000);
        }
    } finally {
        vaultLock();
        if (prev.vault) { state.settings.vault = prev.vault; } else { delete state.settings.vault; }
        state.moodLogs = prev.moodLogs;
        state.knowledgeBank = prev.knowledgeBank;
        state.friendMessages = prev.friendMessages;
        state.periodReflections = prev.periodReflections;
    }
});

test("all sync-slice-validate sanitizers cover valid, fallback, boundary, and rejection branches", () => {
    // cleanTasks: invalid entry, valid rich entry, subtasks absent, non-finite estMinutes
    assert.equal(cleanTasks([{ id: "bad!", title: "x" }]), undefined);
    assert.equal(cleanTasks([{ id: "t1", title: "   " }]), undefined);
    assert.equal(cleanTasks(["not-an-obj"]), undefined);
    const richTasks = cleanTasks([
        {
            id: "t-ok",
            title: "Read chapter",
            notes: "Notes",
            dueAt: "2026-12-31T10:00:00Z",
            estMinutes: 25.4,
            priority: "high",
            goalId: "goal-1",
            lifeArea: "learning",
            subtasks: [{ id: "st-1", title: "Skim", done: true }, { id: "st-2", title: "   " }],
            status: "completed",
            createdAt: "2026-12-01",
            updatedAt: "2026-12-30",
            completedAt: "2026-12-30",
        },
        {
            id: "t-min",
            title: "Walk",
            estMinutes: "bad",
            subtasks: null,
            goalId: "bad id!",
        },
    ]);
    assert.equal(richTasks[0].priority, "high");
    assert.equal(richTasks[0].status, "completed");
    assert.equal(richTasks[0].estMinutes, 25);
    assert.equal(richTasks[0].goalId, "goal-1");
    assert.equal(richTasks[0].lifeArea, "learning");
    assert.equal(richTasks[0].subtasks.length, 1);
    assert.equal(richTasks[1].estMinutes, null);
    assert.equal(richTasks[1].goalId, null);
    assert.deepEqual(richTasks[1].subtasks, []);

    // cleanKnowledgeBank: rejections, valid fields, Vault off vs on, bad palaceLink, self ref
    assert.equal(cleanKnowledgeBank("nope"), undefined);
    assert.equal(cleanKnowledgeBank(Array.from({ length: 501 }, (_, i) => ({ id: `k${i}`, title: "x" }))), undefined);
    assert.equal(cleanKnowledgeBank([{ id: "k1", title: "" }]), undefined);
    const kb = cleanKnowledgeBank([
        {
            id: "k-1",
            kind: "link",
            title: " Spaced Repetition ",
            summary: "Summary",
            notes: "My note",
            source: "Article",
            url: "https://example.com/sr",
            platform: " Wikipedia ",
            domain: "example.com",
            publishedAt: "2026-05-01T00:00:00Z",
            tags: ["memory", "memory", "", 42],
            relatedIds: ["k-1", "k-2", "bad!"],
            listIds: ["l1", "l1"],
            autoListEnabled: false,
            autoListIds: ["auto-1"],
            visibility: "shareable",
            origin: "coach",
            goalId: "g-1",
            taskId: "t-1",
            palaceLink: { palaceId: "p1", roomId: "r1", locusId: "loc1" },
            recallCount: 4,
            lastRecalledAt: "2026-12-20",
            lastRecallQuality: 4.6,
            applications: [{ at: "2026-12-21", note: "Used it", goalId: "g-1", taskId: "t-1" }, null],
            appliedAt: "2026-12-21",
            applicationNote: "Applied",
        },
        {
            id: "k-2",
            kind: "bogus",
            title: "Plain idea",
            url: "ftp://bad.example/x",
            publishedAt: "not-a-date",
            tags: "not-an-array",
            relatedIds: "nope",
            palaceLink: { palaceId: "p1", roomId: "bad!", locusId: "l1" },
            recallCount: "NaN",
            lastRecallQuality: 9,
            applications: "nope",
            notes: 123,
        },
    ], { vaultActive: false });
    assert.equal(kb[0].kind, "link");
    assert.equal(kb[0].notes, "My note");
    assert.equal(kb[0].url, "https://example.com/sr");
    assert.equal(kb[0].platform, "wikipedia");
    assert.equal(kb[0].publishedAt, "2026-05-01");
    assert.deepEqual(kb[0].relatedIds, ["k-2"]);
    assert.equal(kb[0].autoListEnabled, false);
    assert.equal(kb[0].visibility, "shareable");
    assert.equal(kb[0].origin, "coach");
    assert.deepEqual(kb[0].palaceLink, { palaceId: "p1", roomId: "r1", locusId: "loc1" });
    assert.equal(kb[0].recallCount, 4);
    assert.equal(kb[0].lastRecallQuality, 5);
    assert.equal(kb[0].applications.length, 1);
    assert.equal(kb[1].kind, "idea");
    assert.equal(kb[1].url, null);
    assert.equal(kb[1].publishedAt, null);
    assert.equal(kb[1].palaceLink, null);
    assert.equal(kb[1].recallCount, 0);
    assert.equal(kb[1].lastRecallQuality, null);
    assert.equal(kb[1].notes, "");

    // cleanExperiments: >200, invalid entry, valid fields, empty observations
    assert.equal(cleanExperiments(Array.from({ length: 201 }, (_, i) => ({ id: `e${i}`, question: "q" }))), undefined);
    assert.equal(cleanExperiments([{ id: "e1", question: "   " }]), undefined);
    const exps = cleanExperiments([
        {
            id: "e-ok",
            question: "Tea vs coffee",
            idea: "Try green tea",
            status: "completed",
            observations: [{ id: "o1", text: "Steady", energy: "high", date: "2026-12-30", at: "2026-12-30T09:00:00Z" }, { id: "o2", text: " " }],
            learning: "Steadier afternoon",
        },
        { id: "e-min", question: "Short walk", observations: null },
    ]);
    assert.equal(exps[0].status, "completed");
    assert.equal(exps[0].observations.length, 1);
    assert.equal(exps[0].observations[0].energy, "high");
    assert.equal(exps[0].observations[0].date, "2026-12-30");
    assert.deepEqual(exps[1].observations, []);

    // cleanFriends: non-array, >50, invalid, timestamps present vs absent
    assert.equal(cleanFriends("nope"), undefined);
    assert.equal(cleanFriends(Array.from({ length: 51 }, (_, i) => ({ id: `f${i}`, name: "x" }))), undefined);
    assert.equal(cleanFriends([{ id: "f1", name: "" }]), undefined);
    const fr = cleanFriends([
        { id: "f1", name: "Mira", style: "curious", lastSeenAt: "2026-12-30", createdAt: "2026-12-01", updatedAt: "2026-12-30" },
        { id: "f2", name: "Sana", style: "quiet" },
    ]);
    assert.equal(fr[0].style, "curious");
    assert.equal(fr[0].lastSeenAt, "2026-12-30");
    assert.equal("lastSeenAt" in fr[1], false);

    // cleanFriendMessages: non-array, >500, invalid, user/friend, intent, vaultActive false
    assert.equal(cleanFriendMessages("nope"), undefined);
    assert.equal(cleanFriendMessages(Array.from({ length: 501 }, (_, i) => ({ id: `m${i}`, friendId: "f1" }))), undefined);
    assert.equal(cleanFriendMessages([{ id: "m1", friendId: "bad!" }]), undefined);
    const msgs = cleanFriendMessages([
        { id: "m1", friendId: "f1", from: "user", text: "Hello", intent: "check_in", at: "2026-12-30" },
        { id: "m2", friendId: "f1", from: "friend", text: 999 },
    ], { vaultActive: false });
    assert.equal(msgs[0].from, "user");
    assert.equal(msgs[0].text, "Hello");
    assert.equal(msgs[0].intent, "check_in");
    assert.equal(msgs[1].from, "friend");
    assert.equal(msgs[1].text, "");
    assert.equal("intent" in msgs[1], false);

    // cleanPeriodReflections: non-array, >500, invalid, vaultActive false vs true
    assert.equal(cleanPeriodReflections("nope"), undefined);
    assert.equal(cleanPeriodReflections(Array.from({ length: 501 }, (_, i) => ({ id: `r${i}` }))), undefined);
    assert.equal(cleanPeriodReflections([{ id: "bad!" }]), undefined);
    const refls = cleanPeriodReflections([
        { id: "r1", period: "weekly", periodKey: "2026-W52", text: "Good week", whatMattered: "Rest", learned: "Less is more", next: "Keep pace" },
        { id: "r2", period: "invalid", text: 123 },
    ], { vaultActive: false });
    assert.equal(refls[0].period, "weekly");
    assert.equal(refls[0].text, "Good week");
    assert.equal(refls[1].period, "daily");
    assert.equal(refls[1].text, "");

    // cleanPeriodPlans: non-array, >300, invalid, valid fields
    assert.equal(cleanPeriodPlans("nope"), undefined);
    assert.equal(cleanPeriodPlans(Array.from({ length: 301 }, (_, i) => ({ id: `p${i}` }))), undefined);
    assert.equal(cleanPeriodPlans([{ id: "bad!" }]), undefined);
    const pl = cleanPeriodPlans([
        { id: "p1", period: "monthly", title: "Jan Plan", status: "approved", priorities: ["Sleep", ""], goalIds: ["g1"] },
        { id: "p2" },
    ]);
    assert.equal(pl[0].period, "monthly");
    assert.equal(pl[0].status, "approved");
    assert.equal(pl[0].title, "Jan Plan");
    assert.equal(pl[1].title, "Plan");

    // cleanFocusMode & cleanRoutine
    assert.equal(cleanFocusMode("nope"), undefined);
    assert.equal(cleanRoutine("nope"), undefined);
    const rt = cleanRoutine({
        blocks: [{ id: "b1", label: "Deep work", kind: "flex", start: "08:00", end: "10:00", days: [9] }],
        bufferPct: "NaN",
        setupDismissed: true,
    });
    assert.equal(rt.bufferPct, 15);
    assert.equal(rt.setupDismissed, true);
    assert.equal(rt.blocks[0].kind, "flex");
    assert.deepEqual(rt.blocks[0].days, [0, 1, 2, 3, 4, 5, 6]);
    assert.deepEqual(cleanRoutine({ blocks: null }).blocks, []);

    // cleanCosmetics
    assert.equal(cleanCosmetics("nope"), undefined);
    const cosEmpty = cleanCosmetics({ ownedIds: null, equipped: null });
    assert.equal(cosEmpty.ownedIds.length > 0, true);

    // cleanDiscoverCatalog: non-array, >500, invalid, full valid fields + history
    assert.equal(cleanDiscoverCatalog("nope"), undefined);
    assert.equal(cleanDiscoverCatalog(Array.from({ length: 501 }, (_, i) => ({ id: `d${i}`, title: "x" }))), undefined);
    assert.equal(cleanDiscoverCatalog([{ id: "d1", title: "  " }]), undefined);
    const cat = cleanDiscoverCatalog([
        {
            id: "c1",
            type: "movie",
            title: "Arrival",
            url: "http://example.com/arrival",
            thumbnailUrl: "https://covers.openlibrary.org/a.jpg",
            videoId: "abcDEF12345",
            rating: 5,
            source: "api",
            addedAt: "2026-12-30T10:00:00Z",
            history: [{ id: "h1", date: "2026-12-30", note: "Great", progress: "100%" }, { id: "bad!" }],
        },
        { id: "c2", type: "unknown", title: "Item", url: 42, thumbnailUrl: 42, source: "admin", addedAt: "nope", history: null },
    ]);
    assert.equal(cat[0].type, "movie");
    assert.equal(cat[0].url, "http://example.com/arrival");
    assert.equal(cat[0].thumbnailUrl, "https://covers.openlibrary.org/a.jpg");
    assert.equal(cat[0].videoId, "abcDEF12345");
    assert.equal(cat[0].rating, 5);
    assert.equal(cat[0].source, "api");
    assert.equal(cat[0].addedAt, "2026-12-30");
    assert.equal(cat[0].history.length, 1);
    assert.equal(cat[1].type, "book");
    assert.equal(cat[1].source, "admin");
    assert.equal(cat[1].addedAt, "");
    assert.deepEqual(cat[1].history, []);

    // cleanDiscoverShelves
    assert.equal(cleanDiscoverShelves("nope"), undefined);
    assert.equal(cleanDiscoverShelves(Array.from({ length: 101 }, (_, i) => ({ id: `s${i}` }))), undefined);
    assert.equal(cleanDiscoverShelves([{ id: "bad!" }]), undefined);
    const sh = cleanDiscoverShelves([{ id: "s1", number: 3, name: "Favorites", palaceId: "p1", zoneId: "z1", itemIds: ["c1"] }]);
    assert.equal(sh[0].name, "Favorites");
    assert.equal(sh[0].palaceId, "p1");

    // cleanObservationPrefs & cleanIntelligence
    assert.equal(cleanObservationPrefs("nope"), undefined);
    assert.deepEqual(cleanObservationPrefs({ dismissedIds: null, corrections: { a: "   " } }).corrections, {});
    assert.equal(cleanIntelligence("nope"), undefined);
    assert.deepEqual(cleanIntelligence({}), {});
    const intel = cleanIntelligence({
        leverBandit: {
            buckets: {
                "valid|key": { ego: "not-obj", curiosity: { alpha: 99999, beta: -5, trials: 2, lastShown: "2026-12-30" } },
                badBucket: "not-obj",
            },
            mutedLevers: null,
            pinnedLever: "curiosity",
            totalObservations: 2,
        },
        sleepAnalysis: { consentGranted: true, pausedUntil: "2027-01-05" },
    });
    assert.equal(intel.leverBandit.buckets["valid|key"].curiosity.alpha, 1.5);
    assert.equal(intel.leverBandit.buckets["valid|key"].curiosity.beta, 1.5);
    assert.equal(intel.leverBandit.pinnedLever, "curiosity");
    assert.deepEqual(intel.sleepAnalysis, { consentGranted: true, pausedUntil: "2027-01-05" });
    assert.deepEqual(cleanIntelligence({ leverBandit: { buckets: null } }).leverBandit.buckets, {});
});
