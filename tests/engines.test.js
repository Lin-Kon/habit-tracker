import { test } from "node:test";
import assert from "node:assert/strict";
import { buildAdaptiveSchedule, computeEffortScale, computeFreeWindows, scaleHabitTarget } from "#domain/scheduler.js";
import { createPromise, evaluatePromise, isCooldownActive, maxAllowedPromiseTarget } from "#domain/promises.js";
import { addLiking, logMoodEntry, removeLiking, summarizeMood } from "#domain/mood.js";
import { addLocus, addRoom, createPalace, getDueLoci, recordRecall } from "#domain/memory-palace.js";
import { decideProposal, generateWrappedReview } from "#domain/reviews.js";
import { recommendTechniques } from "#domain/techniques.js";
import { enqueueNotification, isFocusActive, releaseDeferredNotifications } from "#domain/focus.js";
import { calibrateHonesty, composeMentorLine, deepenCloseness } from "#domain/mentor-engine.js";
import { awardEffortXp, getUnlockedFeatures, purchaseUpgrade } from "#domain/base.js";
import { snapshotState } from "#domain/core.js";
import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { getModalState, getViewState, state } from "#domain/state.js";
import { dispatch, resetDispatcher } from "#application/dispatcher.js";
import { registerGardenCommands } from "#application/garden-commands.js";
import { registerPromisesCommands } from "#application/promises-commands.js";
import { registerReviewCommands } from "#application/review-commands.js";
import { registerKnowledgeCommands } from "#application/knowledge-commands.js";
import { registerFocusCommands } from "#application/focus-commands.js";
import { buildAnonymousToken, discoverPeers, isPeerOptedIn, setPeerOptIn, setPeerTransport } from "#infrastructure/peer-discovery.js";

test("scheduler scales down for grief/low energy and respects time budget", () => {
    const scale = computeEffortScale({ mood: 2, energy: 2, shock: "grief" });
    assert.equal(scale.gentle, true);
    assert.equal(scale.mode, "care");
    assert.ok(scale.factor <= 0.25);

    const tiny = scaleHabitTarget({ id: "h1", name: "Push-ups", type: "num", target: 20, unit: "reps" }, scale.factor);
    assert.equal(tiny.isMicro, true);
    assert.ok(tiny.scaledTarget >= 1 && tiny.scaledTarget <= 2);

    const windows = computeFreeWindows({ wake: "08:00", sleep: "22:00", blocks: [{ start: "09:00", end: "17:00" }] });
    assert.equal(windows.length, 2);
    assert.equal(windows[0].minutes, 60);
    assert.equal(windows[1].minutes, 300);

    const sched = buildAdaptiveSchedule({
        habits: [
            { id: "a", name: "Walk", type: "yes", estMinutes: 20 },
            { id: "b", name: "Read", type: "yes", estMinutes: 30 },
        ],
        availableMinutes: 25,
    });
    assert.equal(sched.slots.length, 1);
    assert.equal(sched.deferred.length, 1);
});

test("promises gate over-promising, require consent, and protect rough days", () => {
    const ev = maxAllowedPromiseTarget([{ completed: 1 }, { completed: 1 }, { completed: 0 }]);
    assert.ok(ev.maxTarget >= 1);

    const noConsent = createPromise({ title: "Run", target: 1, consentAcknowledged: false });
    assert.equal(noConsent.ok, false);

    const tooBig = createPromise({ title: "Run", target: 50, consentAcknowledged: true, history: [{ completed: 1 }] });
    assert.equal(tooBig.ok, false);
    assert.ok(tooBig.maxAllowed >= 1);

    const created = createPromise({
        id: "p1",
        title: "Read daily",
        target: 2,
        periodDays: 7,
        consequenceType: "habit_cooldown",
        consentAcknowledged: true,
        history: [{ effort: 2 }, { effort: 2 }],
        startDate: "2026-01-01",
    });
    assert.equal(created.ok, true);

    const forgiven = evaluatePromise(created.promise, { today: "2026-01-10", context: "grief" });
    assert.equal(forgiven.outcome, "forgiven_protected_day");
    assert.equal(forgiven.cooldown, null);

    const missed = evaluatePromise(created.promise, { today: "2026-01-10", context: "normal" });
    assert.equal(missed.outcome, "missed");
    assert.equal(isCooldownActive([missed.cooldown], "habit_cooldown", "2026-01-12"), true);
    assert.equal(isCooldownActive([missed.cooldown], "habit_cooldown", "2026-01-20"), false);
});

test("mood logs and likings normalize and summarize entries", () => {
    const r1 = logMoodEntry([], { date: "2026-01-01", mood: 2, energy: 2, tags: ["tired"] });
    const r2 = logMoodEntry(r1.entries, { date: "2026-01-02", mood: 4, energy: 4, tags: ["tired", "walk"] });
    const sum = summarizeMood(r2.entries, 7);
    assert.equal(sum.count, 2);
    assert.equal(sum.avgMood, 3);
    assert.equal(sum.lowDays, 1);
    assert.equal(sum.topTags[0].tag, "tired");

    const lk = addLiking([], { category: "music", label: "Lo-fi rain", weight: 5 });
    assert.equal(lk.ok, true);
    assert.equal(lk.likings.length, 1);

    const rmMissing = removeLiking(lk.likings, "missing");
    assert.equal(rmMissing.ok, false);
    const rm = removeLiking(lk.likings, lk.liking.id);
    assert.equal(rm.ok, true);
    assert.equal(rm.likings.length, 0);
});

test("memory palace tracks loci spaced repetition and due reviews", () => {
    let mp = createPalace({ id: "mp1", name: "Home" }).palace;
    const rm = addRoom(mp, { id: "r1", name: "Foyer" });
    mp = rm.palace;
    const lc = addLocus(mp, "r1", { id: "l1", anchor: "Coat rack", cue: "Glowing coat", fact: "ATP", today: "2026-01-01" });
    mp = lc.palace;

    assert.equal(getDueLoci(mp, "2026-01-01").length, 1);
    const updated = recordRecall(lc.locus, 5, "2026-01-01");
    assert.equal(updated.reps, 1);
    assert.equal(updated.attempts, 1);
    assert.equal(updated.nextReview, "2026-01-02");
});

test("reviews synthesize wins/blind spots and allow approving proposals", () => {
    const rev = generateWrappedReview({
        period: "weekly",
        habits: [
            { id: "h1", name: "Read", target: 20, done: { d1: 20, d2: 20, d3: 20, d4: 20, d5: 20, d6: 20 } },
            { id: "h2", name: "Run", target: 10, done: {} },
        ],
    });
    assert.equal(rev.wins[0].id, "h1");
    assert.equal(rev.blindSpots[0].id, "h2");
    assert.ok(rev.proposals.length >= 1);

    const decided = decideProposal(rev, rev.proposals[0].id, "approved");
    assert.equal(decided.ok, true);
    assert.equal(decided.proposal.status, "approved");
});

test("techniques recommend situational methods", () => {
    const recs = recommendTechniques({ struggle: "forgetting" });
    assert.ok(recs.length >= 1);
    assert.ok(recs.some(t => t.category === "memory"));
});

test("focus mode defers non-urgent notifications and releases them", () => {
    const focus = { active: true, until: "2026-01-02T12:00:00Z", allowUrgent: true };
    assert.equal(isFocusActive(focus, "2026-01-02T10:00:00Z"), true);

    const q1 = enqueueNotification([], focus, { title: "Check-in", priority: "normal", at: "2026-01-02T10:00:00Z" });
    assert.equal(q1.silenced, true);
    assert.equal(q1.notification.status, "deferred");

    const q2 = enqueueNotification(q1.notifications, focus, { title: "Alert", priority: "urgent", at: "2026-01-02T10:00:00Z" });
    assert.equal(q2.silenced, false);

    const rel = releaseDeferredNotifications(q2.notifications);
    assert.equal(rel.released, 1);
    assert.equal(rel.notifications.every(n => n.status === "queued"), true);
});

test("mentor supports dark humor tone, honesty calibration, and closeness", () => {
    const base = { tone: "dark_humor", honesty: 0.7, closeness: 1 };
    const line = composeMentorLine(base, "missed");
    assert.equal(line.tone, "dark_humor");
    assert.ok(line.text.length > 0);

    const softer = calibrateHonesty(base, "too_harsh");
    assert.ok(softer.honesty < base.honesty);

    const closer = deepenCloseness(base, { sharedSecret: true });
    assert.ok(closer.closeness > base.closeness);
    assert.equal(closer.sharedSecretsCount, 1);
});

test("base awards XP, unlocks features progressively, and purchases upgrades", () => {
    const res = awardEffortXp({ xp: 20, level: 1, upgrades: [], unlocks: [] }, 20);
    assert.equal(res.base.xp, 40);
    assert.ok(res.newUnlocks.includes("promises"));
    assert.ok(getUnlockedFeatures(res.base).includes("promises"));
    assert.ok(res.celebrations.length >= 1);

    const up = purchaseUpgrade(res.base, "warm_desk");
    assert.equal(up.ok, true);
    assert.ok(up.base.upgrades.includes("warm_desk"));
});

test("command modules register with dispatcher and update snapshotState slices", () => {
    resetDispatcher();
    registerReviewCommands();
    registerGardenCommands();
    registerKnowledgeCommands();
    registerPromisesCommands();
    registerFocusCommands();

    const moodRes = dispatch("mood/log", { date: "2026-02-01", mood: 4, energy: 4, tags: ["focused"] });
    assert.equal(moodRes.ok, true);

    const xpRes = dispatch("base/awardXp", { amount: 35 });
    assert.equal(xpRes.ok, true);
    assert.ok(xpRes.events.some(e => e.type === "feature/unlocked"));

    const mentorRes = dispatch("mentor/configure", { tone: "dark_humor" });
    assert.equal(mentorRes.ok, true);
    assert.equal(state.mentorState.tone, "dark_humor");

    const snap = snapshotState();
    assert.ok(Array.isArray(snap.moodLogs) && snap.moodLogs.length >= 1);
    assert.equal(snap.mentorState.tone, "dark_humor");
    assert.ok(snap.baseProgression.xp >= 35);

    resetDispatcher();
});

test("buildLifeOsViewModel derives activeShock, adaptive schedule, unlocks, and mentor sample", () => {
    state.moodLogs = [{ date: "2026-02-02", mood: 2, energy: 2, tags: ["grief"], note: "" }];
    state.mentorState = { persona: "stoic_companion", tone: "dark_humor", closeness: 3, honesty: 0.8, sharedSecretsCount: 1, unlockedCompanions: ["default"] };
    state.baseProgression = { xp: 65, level: 2, upgrades: [], unlocks: ["promises", "memory_palace"] };

    const vm = buildLifeOsViewModel("2026-02-02");
    assert.equal(vm.activeShock, "grief");
    assert.equal(vm.schedule.mode, "care");
    assert.equal(vm.mentorSample.tone, "dark_humor");
    assert.equal(vm.unlocks.find(u => u.id === "memory_palace").unlocked, true);
    assert.equal(vm.upgrades.find(u => u.id === "warm_desk").canAfford, true);
});

test("getViewState and getModalState isolate scoped UI state bags", () => {
    const v1 = getViewState("lifeos", { tab: "overview" });
    const v2 = getViewState("lifeos", { tab: "other" });
    assert.equal(v1, v2);
    assert.equal(v1.tab, "overview");
    v1.tab = "palace";
    assert.equal(getViewState("lifeos").tab, "palace");

    const m1 = getModalState("promise", { open: false });
    m1.open = true;
    assert.equal(getModalState("promise").open, true);
});

test("peer-discovery enforces explicit opt-in and supports pluggable relay transport", async () => {
    setPeerOptIn(false);
    setPeerTransport(null);
    assert.equal(isPeerOptedIn(), false);

    const blocked = await discoverPeers({ goals: ["a"], focusAreas: ["study"] });
    assert.equal(blocked.ok, false);

    setPeerOptIn(true);
    const offline = await discoverPeers({ goals: ["a", "b"], focusAreas: ["study", "health"] });
    assert.equal(offline.ok, true);
    assert.equal(offline.offline, true);
    assert.deepEqual(offline.token, buildAnonymousToken({ goals: ["a", "b"], focusAreas: ["study", "health"] }));

    setPeerTransport(async token => [{ id: "p1", matchScore: token.focusAreas.length }]);
    const online = await discoverPeers({ goals: ["a"], focusAreas: ["study"] });
    assert.equal(online.ok, true);
    assert.equal(online.offline, false);
    assert.equal(online.peers.length, 1);

    setPeerOptIn(false);
    setPeerTransport(null);
});

test("wrapped review commands generate, dismiss, and apply 1-click plan revisions", async () => {
    registerReviewCommands();
    registerGardenCommands();
    registerKnowledgeCommands();
    registerPromisesCommands();
    registerFocusCommands();
    state.habits = [{ id: "h_rev_1", name: "Deep Work", type: "count", target: 5, done: {} }];
    state.reviews = [];

    const gen = await dispatch("GENERATE_REVIEW", { period: "weekly", label: "2026-W51" });
    assert.equal(gen.ok, true);
    assert.equal(state.reviews.length, 1);
    assert.ok(gen.review.proposals.length >= 1);

    const prop = gen.review.proposals[0];
    const applied = await dispatch("APPLY_REVIEW_PLAN_REVISION", {
        reviewId: gen.review.id,
        proposalId: prop.id,
    });
    assert.equal(applied.ok, true);
    assert.equal(applied.proposal.status, "approved");
    assert.equal(state.habits[0].target, prop.suggestedTarget);

    const dismissed = await dispatch("DISMISS_REVIEW", { reviewId: gen.review.id });
    assert.equal(dismissed.ok, true);
    assert.equal(state.reviews[0].dismissed, true);
});
