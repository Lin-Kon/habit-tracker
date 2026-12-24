import test from "node:test";
import assert from "node:assert/strict";
import {
    defaultRoutineState,
    normalizeRoutineState,
    getRoutinePreset,
    routineToBaseline,
    suggestHabitPlacements,
} from "../js/domain/routine.js";
import {
    createTask,
    addSubtask,
    toggleSubtask,
    removeSubtask,
    subtaskProgress,
} from "../js/domain/tasks.js";
import { buildAdaptiveSchedule } from "../js/domain/scheduler.js";
import { state } from "../js/domain/state.js";
import { snapshotState } from "../js/domain/core.js";
import { exportObj } from "../js/application/data-commands.js";
import { buildLifeOsViewModel } from "../js/domain/hub-logic.js";

test("routine normalization and student preset", () => {
    assert.deepEqual(normalizeRoutineState(null), defaultRoutineState());
    const preset = getRoutinePreset("school");
    assert.ok(preset.some(b => b.label === "School" && b.kind === "fixed"));
    assert.ok(preset.some(b => b.kind === "social"));

    const baseline = routineToBaseline({ blocks: preset, bufferPct: 10 }, { start: "23:00", end: "07:00" }, 1);
    assert.equal(baseline.wake, "07:00");
    assert.equal(baseline.sleep, "23:00");
    assert.equal(baseline.blocks.length, 3);
    assert.equal(baseline.bufferPct, 10);
});

test("suggestHabitPlacements prioritizes anchor tier and respects hot env tag", () => {
    const suggestions = suggestHabitPlacements({
        habits: [
            { id: "h1", name: "Optional stretch", tier: "optional", estMinutes: 15 },
            { id: "h2", name: "Drink water", tier: "anchor", estMinutes: 5 },
            { id: "h3", name: "Outdoor run", tier: "growth", estMinutes: 20 },
        ],
        freeWindows: [
            { start: "13:00", end: "14:00", minutes: 60 },
            { start: "18:00", end: "19:00", minutes: 60 },
        ],
        bufferPct: 10,
        envTags: ["hot"],
    });
    assert.equal(suggestions[0].id, "h2");
    assert.equal(suggestions[0].slot.start, "18:00");
    assert.equal(suggestions[1].id, "h3");
    assert.equal(suggestions[1].slot.start, "18:00");
    assert.match(suggestions[0].reason, /cooler/i);
});

test("task subtasks CRUD and progress", () => {
    const created = createTask({ title: "Prepare biology lab", estMinutes: 30, subtasks: [{ title: "Print sheet" }] });
    assert.equal(created.ok, true);
    assert.equal(created.task.subtasks.length, 1);

    const added = addSubtask(created.task, "Pack notebook");
    assert.equal(added.ok, true);
    assert.equal(added.task.subtasks.length, 2);

    const firstId = added.task.subtasks[0].id;
    const toggled = toggleSubtask(added.task, firstId);
    assert.deepEqual(subtaskProgress(toggled.task), { done: 1, total: 2, allDone: false });

    const removed = removeSubtask(toggled.task, added.task.subtasks[1].id);
    assert.deepEqual(subtaskProgress(removed.task), { done: 1, total: 1, allDone: true });
});

test("buildAdaptiveSchedule projects both habits and open tasks within buffered budget", () => {
    const schedule = buildAdaptiveSchedule({
        habits: [{ id: "h1", name: "Read", type: "yes", estMinutes: 20 }],
        tasks: [
            { id: "t1", title: "Submit homework", status: "open", estMinutes: 25 },
            { id: "t2", title: "Old task", status: "completed", estMinutes: 30 },
            { id: "t3", title: "Too long task", status: "open", estMinutes: 100 },
        ],
        routineBaseline: { wake: "08:00", sleep: "10:00", blocks: [], bufferPct: 20 },
    });
    // 120 min total * 0.8 = 96 usable min
    assert.equal(schedule.availableMinutes, 96);
    assert.deepEqual(schedule.slots.map(s => s.id), ["h1", "t1"]);
    assert.deepEqual(schedule.deferred.map(d => d.id), ["t3"]);
});

test("snapshotState and exportObj persist tasks and routine", () => {
    const prevTasks = state.tasks;
    const prevRoutine = state.routine;
    try {
        state.tasks = [{ id: "t1", title: "Buy pens", status: "open" }];
        state.routine = { blocks: [{ id: "b1", label: "School", kind: "fixed", start: "08:00", end: "14:00", days: [1] }], bufferPct: 15, setupDismissed: true };
        assert.equal(snapshotState().tasks.length, 1);
        assert.equal(snapshotState().routine.blocks.length, 1);
        assert.equal(exportObj().tasks.length, 1);
        assert.equal(exportObj().routine.blocks.length, 1);
    } finally {
        state.tasks = prevTasks;
        state.routine = prevRoutine;
    }
});

test("buildLifeOsViewModel ignores stale prior-day mood for today schedule", () => {
    const prevMood = state.moodLogs;
    const prevRoutine = state.routine;
    try {
        state.moodLogs = [{ date: "2020-01-01", mood: 1, energy: 1, tags: ["illness"] }];
        state.routine = { blocks: [], bufferPct: 15, setupDismissed: false };
        const vm = buildLifeOsViewModel("2026-12-24");
        assert.equal(vm.activeShock, "none");
        assert.equal(vm.latestMood.mood, 3);
        assert.equal(vm.schedule.mode, "normal");
    } finally {
        state.moodLogs = prevMood;
        state.routine = prevRoutine;
    }
});

test("routine and subtask commands update state via dispatcher", async () => {
    const { dispatch, resetDispatcher } = await import("../js/application/dispatcher.js");
    const { registerPromisesCommands } = await import("../js/application/promises-commands.js");
    const prevTasks = state.tasks;
    const prevRoutine = state.routine;
    try {
        resetDispatcher();
        registerPromisesCommands();
        state.tasks = [];
        state.routine = defaultRoutineState();

        const created = await dispatch("tasks/create", { title: "Study chapter 4", estMinutes: 25 });
        assert.equal(created.ok, true);
        const taskId = created.task.id;

        const withSub = await dispatch("tasks/subtask/add", { taskId, title: "Highlight key terms" });
        assert.equal(withSub.ok, true);
        assert.equal(withSub.task.subtasks.length, 1);

        const toggled = await dispatch("tasks/subtask/toggle", { taskId, subtaskId: withSub.task.subtasks[0].id });
        assert.equal(toggled.task.subtasks[0].done, true);

        const preset = await dispatch("routine/applyPreset", { role: "uni" });
        assert.equal(preset.ok, true);
        assert.equal(state.routine.setupDismissed, true);
        assert.ok(state.routine.blocks.length >= 2);

        const added = await dispatch("routine/addBlock", { label: "Evening tea", kind: "rest", start: "19:00", end: "19:30" });
        assert.equal(added.ok, true);
        assert.ok(state.routine.blocks.some(b => b.label === "Evening tea"));

        const updated = await dispatch("routine/updateBlock", { id: added.block.id, patch: { start: "19:15", end: "19:45" } });
        assert.equal(updated.ok, true);
        assert.equal(state.routine.blocks.find(b => b.id === added.block.id).start, "19:15");

        const { formatTime, formatTimeRange } = await import("../js/domain/time-math.js");
        assert.equal(formatTime("09:00", "12h"), "9:00 AM");
        assert.equal(formatTime("17:30", "12h"), "5:30 PM");
        assert.equal(formatTime("00:05", "12h"), "12:05 AM");
        assert.equal(formatTime("17:30", "24h"), "17:30");
        assert.equal(formatTimeRange("17:00", "18:00", "12h"), "5:00 pm–6:00 pm");
        assert.equal(formatTimeRange("09:00", "11:30", "12h"), "9:00 am–11:30 am");
        assert.equal(formatTimeRange("17:00", "18:00", "24h"), "17:00–18:00");

        const taskEdited = await dispatch("tasks/update", { id: taskId, patch: { title: "Revised essay", estMinutes: 45 } });
        assert.equal(taskEdited.ok, true);
        assert.equal(state.tasks.find(t => t.id === taskId).title, "Revised essay");
        assert.equal(state.tasks.find(t => t.id === taskId).estMinutes, 45);

        const taskDeleted = await dispatch("tasks/delete", { id: taskId });
        assert.equal(taskDeleted.ok, true);
        assert.ok(!state.tasks.some(t => t.id === taskId));

        const buf = await dispatch("routine/setBuffer", { bufferPct: 20 });
        assert.equal(buf.ok, true);
        assert.equal(state.routine.bufferPct, 20);

        const removed = await dispatch("routine/removeBlock", { id: added.block.id });
        assert.equal(removed.ok, true);
        assert.ok(!state.routine.blocks.some(b => b.id === added.block.id));
    } finally {
        state.tasks = prevTasks;
        state.routine = prevRoutine;
        resetDispatcher();
    }
});

test("setHabitField validates habit tier values", async () => {
    const { setHabitField } = await import("../js/application/habit-commands.js");
    const prevHabits = state.habits;
    try {
        state.habits = [{ id: "h-tier", name: "Stretch", type: "yes", cat: "health", tier: "growth", done: {} }];
        const r1 = setHabitField("h-tier", "tier", "anchor");
        assert.equal(r1.ok, true);
        assert.equal(state.habits[0].tier, "anchor");
        const r2 = setHabitField("h-tier", "tier", "invalid-value");
        assert.equal(r2.ok, true);
        assert.equal(state.habits[0].tier, "growth");
    } finally {
        state.habits = prevHabits;
    }
});

test("formatDate respects short and long preferences", async () => {
    const { formatDate } = await import("../js/domain/time-math.js");
    const short = formatDate("2026-12-24", "short");
    const long = formatDate("2026-12-24", "long");
    assert.ok(short.includes("24"), `expected day 24 in short date: ${short}`);
    assert.ok(long.includes("2026") && long.includes("24"), `expected year and day in long date: ${long}`);
    assert.equal(formatDate("not-a-date", "short"), "not-a-date");
    assert.equal(formatDate("", "long"), "");
});

test("task priority sorting and routine suggestions include open tasks", async () => {
    const { createTask, sortTasksByPriority } = await import("../js/domain/tasks.js");
    const { suggestHabitPlacements } = await import("../js/domain/routine.js");
    const tLow = createTask({ id: "t-low", title: "Clean desk", priority: "low", estMinutes: 15 }).task;
    const tHigh = createTask({ id: "t-high", title: "Send report", priority: "high", estMinutes: 20 }).task;
    const tNorm = createTask({ id: "t-norm", title: "Buy notebook", priority: "invalid", estMinutes: 10 }).task;
    assert.equal(tNorm.priority, "normal");
    const sorted = sortTasksByPriority([tLow, tNorm, tHigh]);
    assert.deepEqual(sorted.map(t => t.id), ["t-high", "t-norm", "t-low"]);

    const placed = suggestHabitPlacements({
        habits: [{ id: "h1", name: "Read", tier: "anchor", estMinutes: 15 }],
        tasks: [tLow, tHigh],
        freeWindows: [{ start: "17:00", end: "19:00", minutes: 120 }],
        bufferPct: 10,
    });
    assert.equal(placed[0].kind, "habit");
    assert.equal(placed[1].kind, "task");
    assert.equal(placed[1].id, "t-high");
    assert.equal(placed[2].id, "t-low");
});

test("cosmetic storefront enforces cosmeticOnly and blocks owned or unknown items", async () => {
    const { DEFAULT_COSMETIC_INVENTORY, listCosmeticStore, createCosmeticCheckoutIntent } = await import("../js/domain/cosmetics.js");
    const store = listCosmeticStore(DEFAULT_COSMETIC_INVENTORY);
    assert.ok(store.some(i => i.id === "light_default" && i.owned && i.equipped && !i.purchasable));
    assert.ok(store.some(i => i.id === "light_lantern" && !i.owned && i.purchasable));

    const okRes = createCosmeticCheckoutIntent(DEFAULT_COSMETIC_INVENTORY, "light_lantern");
    assert.equal(okRes.ok, true);
    assert.equal(okRes.intent.cosmeticOnly, true);
    assert.equal(okRes.intent.status, "pending_provider");

    assert.equal(createCosmeticCheckoutIntent(DEFAULT_COSMETIC_INVENTORY, "light_default").ok, false);
    assert.equal(createCosmeticCheckoutIntent(DEFAULT_COSMETIC_INVENTORY, "missing_item").ok, false);
});

