import { state } from "#domain/state.js";
import { buildAdaptiveSchedule } from "#domain/scheduler.js";
import { findDuplicateRoutineBlock, findOverlappingRoutineBlocks, formatOverlapWarning, getRoutinePreset, getStarterPresetMeta, normalizeDayPresets, normalizeRoutineBlock, normalizeRoutinePreset, normalizeRoutineState, routineToBaseline } from "#domain/routine.js";
import { archivePromise, cancelPromise, createPromise, evaluatePromise, isCooldownActive } from "#domain/promises.js";
import { addLiking, logMoodEntry, markLikingHelped, removeLiking } from "#domain/mood.js";
import { enqueueNotification } from "#domain/focus.js";
import { addSubtask, createTask, removeSubtask, toggleSubtask, updateTask } from "#domain/tasks.js";
import { applyGardenEvidence } from "./evidence-seam.js";
import { registerCommand } from "./dispatcher.js";
import { getVault } from "./ports.js";

/* promises-commands.js: application-layer commands for promises, cooldowns, mood, likings, scheduler, and tasks.
   Pure Node-importable; no DOM, no storage, no infrastructure imports. */

const sameName = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();

export function registerPromisesCommands() {
    registerCommand("tasks/create", (payload, ctx) => {
        const res = createTask(payload);
        if (!res.ok) { return res; }
        if (state.tasks.some(t => t && t.status === "open" && sameName(t.title, res.task.title))) {
            return { ok: false, error: `An open task named "${res.task.title}" already exists.` };
        }
        state.tasks.push(res.task);
        ctx.dirty("tasks");
        ctx.emit("task/created", res.task);
        return { ok: true, task: res.task };
    });
    registerCommand("tasks/update", (payload, ctx) => {
        const idx = state.tasks.findIndex(t => t && t.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Task not found." }; }
        const res = updateTask(state.tasks[idx], payload?.patch || payload);
        if (!res.ok) { return res; }
        if (res.task.status === "open" && state.tasks.some((t, i) => i !== idx && t && t.status === "open" && sameName(t.title, res.task.title))) {
            return { ok: false, error: `An open task named "${res.task.title}" already exists.` };
        }
        state.tasks[idx] = res.task;
        ctx.dirty("tasks");
        ctx.emit("task/updated", res.task);
        return { ok: true, task: res.task };
    });
    registerCommand("tasks/complete", (payload, ctx) => {
        const idx = state.tasks.findIndex(t => t && t.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Task not found." }; }
        const res = updateTask(state.tasks[idx], { status: "completed" });
        state.tasks[idx] = res.task;
        ctx.dirty("tasks");
        applyGardenEvidence(ctx, { kind: "sunlight", amount: 1, reason: `Completed task: ${res.task.title}`, sourceKind: "task", sourceId: res.task.id, actionKind: "complete" });
        ctx.emit("task/completed", res.task);
        return { ok: true, task: res.task };
    });
    registerCommand("tasks/delete", (payload, ctx) => {
        const idx = state.tasks.findIndex(t => t && t.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Task not found." }; }
        const [removed] = state.tasks.splice(idx, 1);
        ctx.dirty("tasks");
        ctx.emit("task/deleted", removed);
        return { ok: true, task: removed };
    });
    registerCommand("tasks/subtask/add", (payload, ctx) => {
        const idx = state.tasks.findIndex(t => t && t.id === payload?.taskId);
        if (idx < 0) { return { ok: false, error: "Task not found." }; }
        const existingSubs = Array.isArray(state.tasks[idx].subtasks) ? state.tasks[idx].subtasks : [];
        if (existingSubs.some(s => s && sameName(s.title, payload?.title))) {
            return { ok: false, error: `A subtask named "${String(payload?.title || "").trim()}" already exists.` };
        }
        const res = addSubtask(state.tasks[idx], payload?.title);
        if (!res.ok) { return res; }
        state.tasks[idx] = res.task;
        ctx.dirty("tasks");
        ctx.emit("task/updated", res.task);
        return { ok: true, task: res.task };
    });
    registerCommand("tasks/subtask/toggle", (payload, ctx) => {
        const idx = state.tasks.findIndex(t => t && t.id === payload?.taskId);
        if (idx < 0) { return { ok: false, error: "Task not found." }; }
        const res = toggleSubtask(state.tasks[idx], payload?.subtaskId);
        if (!res.ok) { return res; }
        state.tasks[idx] = res.task;
        ctx.dirty("tasks");
        ctx.emit("task/updated", res.task);
        return { ok: true, task: res.task };
    });
    registerCommand("tasks/subtask/remove", (payload, ctx) => {
        const idx = state.tasks.findIndex(t => t && t.id === payload?.taskId);
        if (idx < 0) { return { ok: false, error: "Task not found." }; }
        const res = removeSubtask(state.tasks[idx], payload?.subtaskId);
        if (!res.ok) { return res; }
        state.tasks[idx] = res.task;
        ctx.dirty("tasks");
        ctx.emit("task/updated", res.task);
        return { ok: true, task: res.task };
    });
    registerCommand("routine/addBlock", (payload, ctx) => {
        const norm = normalizeRoutineState(state.routine);
        const block = normalizeRoutineBlock(payload);
        if (!block) { return { ok: false, error: "Label, start, and end time are required." }; }
        if (findDuplicateRoutineBlock(norm.blocks, block.label)) {
            return { ok: false, error: `A routine block named "${block.label}" already exists.` };
        }
        const overlaps = findOverlappingRoutineBlocks(norm.blocks, block);
        const warning = formatOverlapWarning(overlaps);
        state.routine = { ...norm, blocks: [...norm.blocks, block] };
        ctx.emit("routine/updated", state.routine);
        return warning
            ? { ok: true, routine: state.routine, block, overlaps, warning }
            : { ok: true, routine: state.routine, block, overlaps };
    });
    registerCommand("routine/updateBlock", (payload, ctx) => {
        const norm = normalizeRoutineState(state.routine);
        const idx = norm.blocks.findIndex(b => b.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Routine block not found." }; }
        const merged = normalizeRoutineBlock({ ...norm.blocks[idx], ...(payload?.patch || payload), id: norm.blocks[idx].id });
        if (!merged) { return { ok: false, error: "Invalid routine block values." }; }
        if (findDuplicateRoutineBlock(norm.blocks, merged.label, merged.id)) {
            return { ok: false, error: `A routine block named "${merged.label}" already exists.` };
        }
        const overlaps = findOverlappingRoutineBlocks(norm.blocks, merged, merged.id);
        const warning = formatOverlapWarning(overlaps);
        const blocks = norm.blocks.slice();
        blocks[idx] = merged;
        state.routine = { ...norm, blocks };
        ctx.emit("routine/updated", state.routine);
        return warning
            ? { ok: true, routine: state.routine, block: merged, overlaps, warning }
            : { ok: true, routine: state.routine, block: merged, overlaps };
    });
    registerCommand("routine/removeBlock", (payload, ctx) => {
        const norm = normalizeRoutineState(state.routine);
        state.routine = { ...norm, blocks: norm.blocks.filter(b => b.id !== payload?.id) };
        ctx.emit("routine/updated", state.routine);
        return { ok: true, routine: state.routine };
    });
    registerCommand("routine/applyPreset", (payload, ctx) => {
        const norm = normalizeRoutineState(state.routine);
        const role = payload?.role || "school";
        const meta = getStarterPresetMeta(role);
        const preset = getRoutinePreset(role).map(normalizeRoutineBlock).filter(Boolean);
        state.routine = { ...norm, blocks: preset, bufferPct: meta.bufferPct ?? norm.bufferPct, setupDismissed: true, activePresetId: null };
        ctx.emit("routine/updated", state.routine);
        return { ok: true, routine: state.routine };
    });
    registerCommand("routine/duplicateBlock", (payload, ctx) => {
        const norm = normalizeRoutineState(state.routine);
        const src = norm.blocks.find(b => b.id === payload?.id);
        if (!src) { return { ok: false, error: "Routine block not found." }; }
        let label = `${src.label} (copy)`;
        let n = 2;
        while (findDuplicateRoutineBlock(norm.blocks, label)) {
            label = `${src.label} (copy ${n++})`;
        }
        const block = normalizeRoutineBlock({ ...src, id: undefined, label });
        if (!block) { return { ok: false, error: "Could not duplicate routine block." }; }
        state.routine = { ...norm, blocks: [...norm.blocks, block] };
        ctx.emit("routine/updated", state.routine);
        return { ok: true, routine: state.routine, block };
    });
    registerCommand("routine/clearBlocks", (_payload, ctx) => {
        const norm = normalizeRoutineState(state.routine);
        state.routine = { ...norm, blocks: [], activePresetId: null };
        ctx.emit("routine/updated", state.routine);
        return { ok: true, routine: state.routine };
    });
    registerCommand("routine/savePreset", (payload, ctx) => {
        const norm = normalizeRoutineState(state.routine);
        const name = String(payload?.name || "").trim();
        if (!name) { return { ok: false, error: "Preset name is required." }; }
        const sourceBlocks = Array.isArray(payload?.blocks) ? payload.blocks : norm.blocks;
        const candidate = normalizeRoutinePreset({
            id: payload?.id || undefined,
            name,
            description: payload?.description || "",
            days: payload?.days,
            bufferPct: payload?.bufferPct ?? norm.bufferPct,
            blocks: sourceBlocks.map(b => ({ ...b, id: undefined })),
        });
        if (!candidate) { return { ok: false, error: "Invalid preset values." }; }
        const existingIdx = norm.presets.findIndex(p => p.id === candidate.id || p.name.toLowerCase() === candidate.name.toLowerCase());
        const presets = norm.presets.slice();
        let saved = candidate;
        if (existingIdx >= 0 && !payload?.createNew) {
            saved = { ...candidate, id: presets[existingIdx].id };
            presets[existingIdx] = saved;
        } else if (existingIdx >= 0 && payload?.createNew) {
            return { ok: false, error: `A preset named "${candidate.name}" already exists.` };
        } else {
            presets.push(saved);
        }
        const dayPresets = { ...norm.dayPresets };
        if (Array.isArray(payload?.assignDays)) {
            for (const d of payload.assignDays) {
                if (Number.isInteger(d) && d >= 0 && d <= 6) { dayPresets[d] = saved.id; }
            }
        }
        state.routine = { ...norm, presets, dayPresets, activePresetId: saved.id, setupDismissed: true };
        ctx.emit("routine/updated", state.routine);
        return { ok: true, routine: state.routine, preset: saved };
    });
    registerCommand("routine/renamePreset", (payload, ctx) => {
        const norm = normalizeRoutineState(state.routine);
        const idx = norm.presets.findIndex(p => p.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Preset not found." }; }
        const name = String(payload?.name ?? norm.presets[idx].name).trim();
        if (!name) { return { ok: false, error: "Preset name is required." }; }
        const dup = norm.presets.find(p => p.id !== payload.id && p.name.toLowerCase() === name.toLowerCase());
        if (dup) { return { ok: false, error: `A preset named "${name}" already exists.` }; }
        const updated = normalizeRoutinePreset({
            ...norm.presets[idx],
            ...(payload?.patch || {}),
            id: norm.presets[idx].id,
            name,
        });
        if (!updated) { return { ok: false, error: "Invalid preset values." }; }
        const presets = norm.presets.slice();
        presets[idx] = updated;
        state.routine = { ...norm, presets };
        ctx.emit("routine/updated", state.routine);
        return { ok: true, routine: state.routine, preset: updated };
    });
    registerCommand("routine/deletePreset", (payload, ctx) => {
        const norm = normalizeRoutineState(state.routine);
        const id = payload?.id;
        const presets = norm.presets.filter(p => p.id !== id);
        const validIds = new Set(presets.map(p => p.id));
        const dayPresets = normalizeDayPresets(norm.dayPresets, validIds);
        const activePresetId = norm.activePresetId === id ? null : norm.activePresetId;
        state.routine = { ...norm, presets, dayPresets, activePresetId };
        ctx.emit("routine/updated", state.routine);
        return { ok: true, routine: state.routine };
    });
    registerCommand("routine/applySavedPreset", (payload, ctx) => {
        const norm = normalizeRoutineState(state.routine);
        const preset = norm.presets.find(p => p.id === payload?.id);
        if (!preset) { return { ok: false, error: "Preset not found." }; }
        const blocks = preset.blocks.map(b => normalizeRoutineBlock({ ...b, id: undefined })).filter(Boolean);
        state.routine = { ...norm, blocks, bufferPct: preset.bufferPct, activePresetId: preset.id, setupDismissed: true };
        ctx.emit("routine/updated", state.routine);
        return { ok: true, routine: state.routine, preset };
    });
    registerCommand("routine/setDayPreset", (payload, ctx) => {
        const norm = normalizeRoutineState(state.routine);
        const presetId = typeof payload?.presetId === "string" && payload.presetId.trim() ? payload.presetId.trim() : null;
        if (presetId && !norm.presets.some(p => p.id === presetId)) {
            return { ok: false, error: "Preset not found." };
        }
        const rawDays = Array.isArray(payload?.days) ? payload.days : (Number.isInteger(payload?.day) ? [payload.day] : []);
        if (!rawDays.length) { return { ok: false, error: "Choose at least one day." }; }
        const dayPresets = { ...norm.dayPresets };
        for (const d of rawDays) {
            const day = Number(d);
            if (!Number.isInteger(day) || day < 0 || day > 6) { continue; }
            if (presetId) { dayPresets[day] = presetId; }
            else { delete dayPresets[day]; }
        }
        state.routine = { ...norm, dayPresets };
        ctx.emit("routine/updated", state.routine);
        return { ok: true, routine: state.routine, dayPresets };
    });
    registerCommand("routine/setBuffer", (payload, ctx) => {
        const next = normalizeRoutineState({ ...state.routine, bufferPct: payload?.bufferPct });
        state.routine = next;
        ctx.emit("routine/updated", state.routine);
        return { ok: true, routine: state.routine };
    });
    registerCommand("routine/dismissSetup", (payload, ctx) => {
        const norm = normalizeRoutineState(state.routine);
        state.routine = { ...norm, setupDismissed: payload?.dismissed !== false };
        ctx.emit("routine/updated", state.routine);
        return { ok: true, routine: state.routine };
    });
    registerCommand("scheduler/build", payload => {
        const baseline = payload?.routineBaseline !== undefined
            ? payload.routineBaseline
            : ((state.routine?.blocks?.length || Object.keys(state.routine?.dayPresets || {}).length) ? routineToBaseline(state.routine, state.settings?.sleep) : null);
        return {
            ok: true,
            skipCommit: true,
            schedule: buildAdaptiveSchedule({
                habits: state.habits,
                tasks: state.tasks,
                routineBaseline: baseline,
                mood: payload?.mood ?? 3,
                energy: payload?.energy ?? 3,
                availableMinutes: payload?.availableMinutes ?? null,
                shock: payload?.shock ?? "none",
            }),
        };
    });
    registerCommand("mood/log", (payload, ctx) => {
        const vault = getVault();
        const incomingNote = typeof payload?.note === "string" ? payload.note.trim() : "";
        const sealNote = Boolean(incomingNote && vault.vaultOn());
        if (sealNote && vault.vaultLocked()) {
            return { ok: false, error: "Unlock the Vault to save a private mood note." };
        }
        const safePayload = sealNote ? { ...payload, note: "" } : payload;
        const res = logMoodEntry(state.moodLogs, safePayload);
        state.moodLogs = res.entries;
        if (sealNote) {
            vault.fieldSet(res.entry, "note", vault.moodNoteKey(res.entry), incomingNote);
        }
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
    registerCommand("likings/helped", (payload, ctx) => {
        const res = markLikingHelped(state.likings, payload?.id);
        if (!res.ok) { return res; }
        state.likings = res.likings;
        ctx.emit("liking/helped", res.liking);
        return { ok: true, liking: res.liking };
    });
    registerCommand("likings/remove", (payload, ctx) => {
        const res = removeLiking(state.likings, payload?.id);
        if (!res.ok) { return res; }
        state.likings = res.likings;
        ctx.emit("liking/removed", res.liking);
        return { ok: true, liking: res.liking };
    });
    registerCommand("promises/create", (payload, ctx) => {
        const res = createPromise(payload);
        if (!res.ok) { return res; }
        if (state.promises.some(p => p && p.status === "active" && sameName(p.title, res.promise.title))) {
            return { ok: false, error: `An active promise named "${res.promise.title}" already exists.` };
        }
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
    registerCommand("promises/cancel", (payload, ctx) => {
        const idx = state.promises.findIndex(p => p && p.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Promise not found." }; }
        const res = cancelPromise(state.promises[idx]);
        if (!res.ok) { return res; }
        state.promises[idx] = res.promise;
        ctx.emit("promise/cancelled", { id: res.promise.id });
        return { ok: true, promise: res.promise };
    });
    registerCommand("promises/archive", (payload, ctx) => {
        const idx = state.promises.findIndex(p => p && p.id === payload?.id);
        if (idx < 0) { return { ok: false, error: "Promise not found." }; }
        const res = archivePromise(state.promises[idx]);
        if (!res.ok) { return res; }
        state.promises[idx] = res.promise;
        ctx.emit("promise/archived", { id: res.promise.id });
        return { ok: true, promise: res.promise };
    });
    registerCommand("promises/isCooldownActive", payload => ({
        ok: true,
        skipCommit: true,
        active: isCooldownActive(state.cooldowns, payload?.type, payload?.today),
    }));
}
