import test from "node:test";
import assert from "node:assert/strict";
import {
    GLOBAL_SEARCH_SCOPES,
    buildGlobalSearchIndex,
    computeContextualBoost,
    rankAdaptiveSections,
    scoreSearchMatch,
    searchGlobalIndex,
} from "../js/domain/global-search.js";

function sampleState() {
    return {
        settings: {
            sleep: { active: false },
            goals: [
                { id: "g1", name: "Run a Half Marathon", status: "active", due: "2027-03-01", desc: "Build endurance", obj: [{ name: "Long Sunday run" }] },
            ],
        },
        focusMode: { active: true },
        habits: [
            { id: "h1", name: "Morning Run", cat: "Health", note: "5km easy jog" },
            { id: "h2", name: "Evening Reading", cat: "Learning", archived: true },
        ],
        tasks: [
            { id: "t1", title: "Buy running shoes", priority: "high", status: "open", due: "2027-01-05", subtasks: [{ title: "Check trail grip" }] },
        ],
        promises: [
            { id: "p1", title: "No sugar weekdays", status: "active", consequenceType: "reflection" },
        ],
        knowledgeBank: [
            { id: "k1", title: "Zettelkasten Method", type: "article", tags: ["notes", "thinking"], summary: "Atomic evergreen notes" },
        ],
        memoryPalaces: [
            { id: "mp1", name: "Home Study", theme: "minimal", rooms: [{ id: "rm1", name: "Desk Corner", loci: [{ name: "Lamp", anchor: "warm light", content: "Spaced repetition rule" }] }] },
        ],
        reflections: {
            "2026-12-27": "Felt calm after morning run and planning week.",
        },
        experiments: [
            { id: "e1", title: "No phone before bed", status: "active", hypothesis: "Better deep sleep" },
        ],
        reviews: [
            { id: "r1", period: "weekly", key: "2026-W52", summary: "Strong habit consistency" },
        ],
        friends: [
            { id: "f1", name: "Mira", role: "Accountability buddy", bio: "Runs on Fridays" },
        ],
    };
}

test("scoreSearchMatch ranks exact and prefix title matches above body matches", () => {
    const exact = scoreSearchMatch("morning run", { label: "Morning Run" });
    const prefix = scoreSearchMatch("morning", { label: "Morning Run" });
    const keyword = scoreSearchMatch("jog", { label: "Morning Run", keywords: ["jog"] });
    const body = scoreSearchMatch("easy", { label: "Morning Run", body: "5km easy jog" });
    const miss = scoreSearchMatch("piano", { label: "Morning Run", body: "5km easy jog" });

    assert.ok(exact > prefix);
    assert.ok(prefix > keyword);
    assert.ok(keyword > body);
    assert.equal(miss, 0);
    assert.equal(scoreSearchMatch("", { label: "Anything" }), 1);
});

test("buildGlobalSearchIndex restores scrollable category scopes and omits clunky Plan · X entries", () => {
    const ids = GLOBAL_SEARCH_SCOPES.map(s => s.id);
    assert.ok(ids.includes("actions"));
    assert.ok(ids.includes("habits"));
    assert.ok(ids.includes("tasks"));
    assert.ok(ids.includes("goals"));
    assert.ok(ids.includes("palaces"));
    assert.equal(ids.includes("tabs"), false);

    const index = buildGlobalSearchIndex(sampleState(), {
        voiceSupported: true,
        overdueTasks: 2,
        dueRecall: 3,
    });
    assert.equal(index.some(i => i.label.startsWith("Plan ·")), false);
    assert.equal(index.some(i => i.label.startsWith("Insights ·")), false);
    assert.equal(index.some(i => i.id === "review-overdue"), true);
    assert.equal(index.some(i => i.id === "practice-recall"), true);
    assert.equal(index.some(i => i.id === "voice-refl"), true);
    assert.equal(index.find(i => i.id === "hab:h1")?.editTarget?.type, "plan-tab");
    assert.equal(index.find(i => i.id === "task:t1")?.editTarget?.type, "edit-plan-item");
});

test("computeContextualBoost adapts to time-of-day and active app state", () => {
    const sleepEntry = { id: "toggle-sleep", scope: "actions" };
    const reflEntry = { id: "new-refl", scope: "actions" };
    const focusEntry = { id: "toggle-focus", scope: "actions" };

    // Night boosts Start Sleep & Write reflection.
    assert.ok(computeContextualBoost(sleepEntry, { hour: 22, isSleep: false }) > 0);
    assert.ok(computeContextualBoost(reflEntry, { hour: 22, isSleep: false }) > 0);

    // Sleeping strongly prioritizes Log Awake (end sleep).
    assert.ok(
        computeContextualBoost(sleepEntry, { hour: 8, isSleep: true })
        > computeContextualBoost(sleepEntry, { hour: 8, isSleep: false }),
    );

    // Active Focus Mode prioritizes turning it off.
    assert.ok(
        computeContextualBoost(focusEntry, { hour: 14, focusOn: true })
        > computeContextualBoost(focusEntry, { hour: 14, focusOn: false }),
    );
});

test("rankAdaptiveSections surfaces recent, popular, and suggested-for-now without duplicates", () => {
    const index = buildGlobalSearchIndex(sampleState(), {
        voiceSupported: true,
        overdueTasks: 2,
        dueRecall: 1,
    });
    const usageMap = {
        "hab:h1": { count: 1, lastUsed: 500 },
        "open-qtimer": { count: 1, lastUsed: 450 },
        "go-set": { count: 1, lastUsed: 400 },
        "create-task": { count: 9, lastUsed: 100 },
    };
    const { recent, popular, suggested } = rankAdaptiveSections(index, usageMap, {
        hour: 22,
        isSleep: false,
        overdueTasks: 2,
        dueRecall: 1,
    });
    assert.equal(recent[0].id, "hab:h1");
    assert.equal(popular[0].id, "create-task");
    assert.ok(suggested.some(e => e.id === "review-overdue"));
    assert.ok(suggested.some(e => e.id === "practice-recall"));
    assert.ok(suggested.some(e => e.id === "toggle-sleep"));
});

test("searchGlobalIndex returns live per-category counts and respects scope filtering", () => {
    const index = buildGlobalSearchIndex(sampleState(), { voiceSupported: true });
    const runRes = searchGlobalIndex(index, { query: "run", scope: "all" });
    assert.equal(runRes.counts.habits, 1);
    assert.equal(runRes.counts.tasks, 1);
    assert.equal(runRes.counts.goals, 1);
    assert.equal(runRes.counts.reflections, 1);
    assert.equal(runRes.counts.social, 1);

    const scoped = searchGlobalIndex(index, { query: "run", scope: "habits" });
    assert.equal(scoped.items.length, 1);
    assert.equal(scoped.items[0].id, "hab:h1");
    assert.equal(scoped.counts.goals, 1);

    const empty = searchGlobalIndex(index, { query: "zzznomatchxyz" });
    assert.equal(empty.total, 0);
    assert.equal(empty.items.length, 0);
});

test("buildGlobalSearchIndex surfaces canonical task dueAt dates and settings.goals", () => {
    const s = sampleState();
    s.tasks = [{ id: "t-due", title: "Renew passport", priority: "high", status: "open", dueAt: "2027-02-10T09:00:00Z" }];
    const index = buildGlobalSearchIndex(s);
    const taskEntry = index.find(i => i.id === "task:t-due");
    assert.ok(taskEntry);
    assert.match(taskEntry.subtitle, /Due 2027-02-10/);
    assert.ok(taskEntry.keywords.includes("2027-02-10"));
    assert.equal(searchGlobalIndex(index, { query: "2027-02-10", scope: "tasks" }).items.length, 1);
});
