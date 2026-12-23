import { state } from "#domain/state.js";
import { buildAdaptiveSchedule } from "#domain/scheduler.js";
import { createPromise, evaluatePromise, isCooldownActive } from "#domain/promises.js";
import { addLiking, logMoodEntry } from "#domain/mood.js";
import { enqueueNotification } from "#domain/focus.js";
import { createTask, updateTask } from "#domain/tasks.js";
import { recordGardenCare } from "#domain/garden.js";
import { registerCommand } from "./dispatcher.js";

/* promises-commands.js: application-layer commands for promises, cooldowns, mood, likings, scheduler, and tasks.
   Pure Node-importable; no DOM, no storage, no infrastructure imports. */

export function registerPromisesCommands() {
    registerCommand("tasks/create", (payload, ctx) => {
        const res = createTask(payload);
        if (!res.ok) { return res; }
        state.tasks.push(res.task);
        ctx.emit("task/created", res.task);
        return { ok: true, task: res.task };
    });
    registerCommand("tasks/update", (payload, ctx) => {
        const idx = state.tasks.findIndex(t => t && t.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Task not found." }; }
        const res = updateTask(state.tasks[idx], payload?.patch || payload);
        if (!res.ok) { return res; }
        state.tasks[idx] = res.task;
        ctx.emit("task/updated", res.task);
        return { ok: true, task: res.task };
    });
    registerCommand("tasks/complete", (payload, ctx) => {
        const idx = state.tasks.findIndex(t => t && t.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Task not found." }; }
        const res = updateTask(state.tasks[idx], { status: "completed" });
        state.tasks[idx] = res.task;
        state.garden = recordGardenCare(state.garden, "sunlight", 1, `Completed task: ${res.task.title}`);
        ctx.emit("task/completed", res.task);
        return { ok: true, task: res.task };
    });
    registerCommand("scheduler/build", payload => ({
        ok: true,
        skipCommit: true,
        schedule: buildAdaptiveSchedule({
            habits: state.habits,
            routineBaseline: payload?.routineBaseline ?? null,
            mood: payload?.mood ?? 3,
            energy: payload?.energy ?? 3,
            availableMinutes: payload?.availableMinutes ?? null,
            shock: payload?.shock ?? "none",
        }),
    }));
    registerCommand("mood/log", (payload, ctx) => {
        const res = logMoodEntry(state.moodLogs, payload);
        state.moodLogs = res.entries;
        ctx.emit("mood/logged", res.entry);
        return { ok: true, entry: res.entry };
    });
    registerCommand("likings/add", (payload, ctx) => {
        const res = addLiking(state.likings, payload);
        if (!res.ok) { return res; }
        state.likings = res.likings;
        ctx.emit("liking/added", res.liking);
        return { ok: true, liking: res.liking };
    });
    registerCommand("promises/create", (payload, ctx) => {
        const res = createPromise(payload);
        if (!res.ok) { return res; }
        state.promises.push(res.promise);
        ctx.emit("promise/created", res.promise);
        return { ok: true, promise: res.promise };
    });
    registerCommand("promises/progress", (payload, ctx) => {
        const idx = state.promises.findIndex(p => p && p.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Promise not found." }; }
        const current = state.promises[idx];
        if (current.status !== "active") { return { ok: false, error: "Promise is not active." }; }
        const target = Math.max(1, Number(current.target || 1));
        if (Number(current.progress || 0) >= target) {
            return { ok: false, error: "Target already reached. Click Complete to finish." };
        }
        const today = payload?.today || new Date().toISOString().slice(0, 10);
        if (Number(current.periodDays || 1) > 1 && target <= Number(current.periodDays || 1) && current.lastLoggedDate === today) {
            return { ok: false, error: "Already logged today. Come back tomorrow!" };
        }
        const delta = Number(payload?.delta ?? 1);
        const nextProgress = Math.min(target, Math.max(0, Number(current.progress || 0) + (Number.isFinite(delta) ? delta : 1)));
        state.promises[idx] = { ...current, progress: nextProgress, lastLoggedDate: today };
        ctx.emit("promise/progressed", { id: current.id, progress: nextProgress });
        return { ok: true, promise: state.promises[idx] };
    });
    registerCommand("promises/evaluate", (payload, ctx) => {
        const idx = state.promises.findIndex(p => p && p.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Promise not found." }; }
        const res = evaluatePromise(state.promises[idx], payload);
        if (!res.ok) { return res; }
        state.promises[idx] = { ...state.promises[idx], status: res.status };
        if (res.cooldown) {
            state.cooldowns.push(res.cooldown);
            ctx.emit("cooldown/applied", res.cooldown);
        }
        ctx.emit("promise/evaluated", { id: state.promises[idx].id, outcome: res.outcome });
        const pTitle = state.promises[idx].title || "Promise";
        const pMsg = res.outcome === "kept"
            ? `Kept: ${pTitle}`
            : res.outcome === "forgiven"
                ? `Protected: ${pTitle}`
                : `Missed: ${pTitle}`;
        const nRes = enqueueNotification(state.notifications, state.focusMode, {
            title: pMsg,
            body: res.message || "",
            priority: res.cooldown ? "urgent" : "normal",
            kind: "reminder",
            actionView: "plan",
        });
        if (nRes.ok) { state.notifications = nRes.notifications; }
        return { ok: true, ...res };
    });
    registerCommand("promises/isCooldownActive", payload => ({
        ok: true,
        skipCommit: true,
        active: isCooldownActive(state.cooldowns, payload?.type, payload?.today),
    }));
}
