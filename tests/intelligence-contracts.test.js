import test from "node:test";
import assert from "node:assert/strict";
import { state } from "#domain/state.js";
import { buildSampleState } from "#domain/sample.js";
import { buildAppContext } from "#domain/intelligence-context.js";
import { buildMomentGuidance } from "#domain/moment-coach.js";
import { buildMindActionOverview } from "#domain/mind-action-alignment.js";
import { derivePatternObservations } from "#domain/self-discovery.js";
import { homeDomainSnapshot } from "#domain/home-logic.js";
import { coachContextSnapshot } from "#domain/coach.js";
import { selectActiveHabits, selectCompletedTasks, selectGardenStage, selectMoodEntries, selectOpenTasks, selectOverdueTasks, selectActiveTimer } from "#domain/selectors.js";
import { TODAY, addDays } from "#domain/time-math.js";
import { reset } from "./helpers.js";

test("selectors read canonical Life OS slices with zero silent drift", () => {
    const t = TODAY();
    assert.equal(selectGardenStage({ stage: 0 }), 0);
    assert.equal(selectGardenStage({ stage: 3 }), 3);
    assert.equal(selectGardenStage({}), 0);

    const tasks = [
        { id: "t1", status: "open", dueAt: `${addDays(t, -2)}T10:00:00Z` },
        { id: "t2", status: "completed", dueAt: `${addDays(t, -5)}T10:00:00Z` },
        { id: "t3", status: "deferred", dueAt: `${addDays(t, -3)}T10:00:00Z` },
        { id: "t4", status: "cancelled", dueAt: `${addDays(t, -1)}T10:00:00Z` },
    ];
    assert.deepEqual(selectOpenTasks(tasks).map(x => x.id), ["t1"]);
    assert.deepEqual(selectCompletedTasks(tasks).map(x => x.id), ["t2"]);
    assert.deepEqual(selectOverdueTasks(tasks, t).map(x => x.id), ["t1"]);

    const timer = selectActiveTimer({ run: { hid: "h1", at: 123456 } });
    assert.equal(timer.running, true);
    assert.equal(timer.habitId, "h1");

    const moods = selectMoodEntries({
        moodLogs: [{ date: t, mood: 4, energy: 3, tags: ["calm"] }],
    });
    assert.equal(moods.length, 1);
    assert.equal(moods[0].mood, 4);
    assert.equal(moods[0].energy, 3);
});

test("canonical sample.js state works end-to-end across all intelligence engines", () => {
    const t = TODAY();
    reset(buildSampleState(t));

    // Ensure at least one completed habit today & one completed task & moodLog exist
    const activeHabits = selectActiveHabits(state.habits);
    assert.ok(activeHabits.length > 0, "Sample data should include active habits");
    const firstHabit = activeHabits[0];
    firstHabit.done = firstHabit.done || {};
    firstHabit.done[t] = firstHabit.type === "num" ? (firstHabit.target || 1) : 1;

    state.tasks = [
        { id: "ct1", title: "Finished task", status: "completed", dueAt: `${addDays(t, -1)}T09:00:00Z` },
        { id: "ot1", title: "Overdue task", status: "open", dueAt: `${addDays(t, -2)}T09:00:00Z`, priority: "high" },
    ];
    state.moodLogs = [
        { id: "m1", date: addDays(t, -2), mood: 4, energy: 4, tags: ["steady"] },
        { id: "m2", date: addDays(t, -1), mood: 3, energy: 3, tags: ["steady"] },
        { id: "m3", date: t, mood: 4, energy: 4, tags: ["fresh"] },
    ];
    state.settings.run = { hid: firstHabit.id, at: Date.now() - 60000 };

    // 1. intelligence-context detects running timer, mood, and overdue task via dueAt
    const appCtx = buildAppContext(state, { today: t, hour: 10 });
    assert.equal(appCtx.hasActiveTimer, true);
    assert.equal(appCtx.hasMoodToday, true);
    assert.equal(appCtx.overdueTasks, 1);

    // 2. home-logic counts only status === "open" as open
    const snap = homeDomainSnapshot(state, { habitsDone: 1, habitsTotal: activeHabits.length });
    assert.equal(snap.tasks.open, 1);

    // 3. mind-action-alignment recognizes canonical h.done and status === "completed"
    const align = buildMindActionOverview({
        knowledgeBank: state.knowledgeBank,
        memoryPalaces: state.memoryPalaces,
        goals: state.settings.goals,
        habits: state.habits,
        tasks: state.tasks,
        promises: state.promises,
        dateKey: t,
    });
    assert.ok(align.limbs.habitsDone >= 1, "Expected completed canonical habit to count in Limbs");
    assert.equal(align.limbs.tasksDone, 1, "Expected status='completed' task to count in Limbs");
    assert.equal(align.limbs.tasksOpen, 1);

    // 4. moment-coach reads canonical moodLogs[] and h.done (does not propose already-done habit)
    const moment = buildMomentGuidance({
        now: new Date(2026, 11, 30, 10, 0),
        dateKey: t,
        habits: state.habits,
        tasks: state.tasks,
        goals: state.settings.goals,
        promises: state.promises,
        moodLogs: state.moodLogs,
        knowledgeBank: state.knowledgeBank,
        memoryPalaces: state.memoryPalaces,
        routine: state.routine,
        settings: state.settings,
    });
    assert.equal(moment.moodScore, 4);
    assert.equal(moment.energyLevel, "high");
    assert.ok(!moment.planner.candidates.some(c => c.id === `hab:${firstHabit.id}`), "Completed habit must not appear as pending");

    // 5. self-discovery fires mood baseline from canonical moodLogs[]
    const disc = derivePatternObservations(state);
    assert.ok(disc.observations.some(o => o.id === "pat-mood-baseline"));

    // 6. coachContextSnapshot includes canonical moodLogs[]
    const ctxText = coachContextSnapshot();
    assert.match(ctxText, /Latest mood/);
    assert.match(ctxText, /4\/5/);
});
