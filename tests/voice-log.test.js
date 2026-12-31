import test from "node:test";
import assert from "node:assert/strict";
import { parseVoiceLogTranscript } from "#domain/voice-log.js";
import { pickNextAction } from "#domain/home-logic.js";

const SAMPLE_HABITS = [
    { id: "read", name: "Reading", type: "num" },
    { id: "run", name: "Morning run", type: "num" },
    { id: "water", name: "Drink water", type: "yes" },
    { id: "grp", name: "Health", type: "group" },
];

test("parseVoiceLogTranscript extracts duration, habit, mood, and note", () => {
    const parsed = parseVoiceLogTranscript("did 10 mins reading, feeling tired", SAMPLE_HABITS);
    assert.equal(parsed.domain, "habit");
    assert.equal(parsed.durationMin, 10);
    assert.equal(parsed.habitQuery, "reading");
    assert.equal(parsed.matchedHabitId, "read");
    assert.equal(parsed.matchedHabitName, "Reading");
    assert.deepEqual(parsed.mood, { value: 2, label: "tired" });
    assert.equal(parsed.note, "did 10 mins reading, feeling tired");
});

test("parseVoiceLogTranscript converts hours to minutes", () => {
    const parsed = parseVoiceLogTranscript("finished 1.5 hours morning run, feeling focused", SAMPLE_HABITS);
    assert.equal(parsed.domain, "habit");
    assert.equal(parsed.durationMin, 90);
    assert.equal(parsed.matchedHabitId, "run");
    assert.equal(parsed.mood?.value, 4);
});

test("parseVoiceLogTranscript routes explicit non-habit domains", () => {
    assert.equal(parseVoiceLogTranscript("task buy groceries", { habits: SAMPLE_HABITS }).domain, "task");
    assert.equal(parseVoiceLogTranscript("task buy groceries", { habits: SAMPLE_HABITS }).title, "buy groceries");
    assert.equal(parseVoiceLogTranscript("promise to walk every morning", { habits: SAMPLE_HABITS }).domain, "promise");
    assert.equal(parseVoiceLogTranscript("goal read 12 books", { habits: SAMPLE_HABITS }).domain, "goal");
    assert.equal(parseVoiceLogTranscript("idea build a quiet reading corner", { habits: SAMPLE_HABITS }).domain, "knowledge");
    assert.equal(parseVoiceLogTranscript("reflect today went calmly", { habits: SAMPLE_HABITS }).domain, "reflection");
    assert.equal(parseVoiceLogTranscript("feeling tired", { habits: SAMPLE_HABITS }).domain, "mood");
});

test("parseVoiceLogTranscript matches existing tasks when no habit matches", () => {
    const parsed = parseVoiceLogTranscript("finish quarterly report", {
        habits: SAMPLE_HABITS,
        tasks: [{ id: "t1", title: "Finish quarterly report", status: "open" }],
    });
    assert.equal(parsed.domain, "task");
    assert.equal(parsed.matchedTaskId, "t1");
});

test("parseVoiceLogTranscript handles empty input cleanly", () => {
    const parsed = parseVoiceLogTranscript("   ", SAMPLE_HABITS);
    assert.equal(parsed.durationMin, null);
    assert.equal(parsed.matchedHabitId, null);
    assert.equal(parsed.mood, null);
    assert.equal(parsed.habitQuery, "");
});

test("pickNextAction prioritizes running timer over pending habits", () => {
    const action = pickNextAction(
        { all: [SAMPLE_HABITS[0]], pending: [SAMPLE_HABITS[0]], due: [SAMPLE_HABITS[0]] },
        {},
        { mode: "running", run: { habit: SAMPLE_HABITS[1] } }
    );
    assert.equal(action.kind, "timer-running");
    assert.equal(action.id, "run");
    assert.equal(action.title, "Morning run");
});

test("pickNextAction returns due habit when idle, and done when finished", () => {
    const next = pickNextAction(
        { all: [SAMPLE_HABITS[2]], pending: [SAMPLE_HABITS[2]], due: [SAMPLE_HABITS[2]] },
        {},
        { mode: "ready" }
    );
    assert.equal(next.kind, "habit");
    assert.equal(next.id, "water");
    assert.equal(next.actionLabel, "Done");

    const done = pickNextAction(
        { all: [SAMPLE_HABITS[2]], pending: [], due: [] },
        {},
        { mode: "ready" }
    );
    assert.equal(done.kind, "done");
});

test("pickNextAction follows cross-app priority: task > palace > promise > habit > reflection", () => {
    const plan = { all: [SAMPLE_HABITS[2]], pending: [SAMPLE_HABITS[2]], due: [SAMPLE_HABITS[2]] };
    const dueLoci = [{ palaceId: "p1", palaceName: "Home", locus: { label: "Desk" } }];
    const activePromises = [{ id: "pr1", title: "Walk daily", status: "active" }];
    const overdueTask = { id: "t1", title: "Pay bill", status: "open", dueAt: "2026-12-30" };

    const taskFirst = pickNextAction(plan, { today: "2026-12-31", openTasks: [overdueTask], dueLoci, activePromises }, { mode: "ready" });
    assert.equal(taskFirst.kind, "task");
    assert.equal(taskFirst.id, "t1");
    assert.equal(taskFirst.subtitle, "Overdue task");

    const palaceSecond = pickNextAction(plan, { today: "2026-12-31", openTasks: [], dueLoci, activePromises }, { mode: "ready" });
    assert.equal(palaceSecond.kind, "palace");
    assert.equal(palaceSecond.palaceId, "p1");

    const promiseThird = pickNextAction(plan, { today: "2026-12-31", openTasks: [], dueLoci: [], activePromises }, { mode: "ready" });
    assert.equal(promiseThird.kind, "promise");
    assert.equal(promiseThird.id, "pr1");

    const reflectLast = pickNextAction({ all: [SAMPLE_HABITS[2]], pending: [], due: [] }, { needsReflection: true }, { mode: "ready" });
    assert.equal(reflectLast.kind, "reflection");
});
