/* Finite task domain. Tasks are distinct from recurring habits and outcome goals.
   Tasks may hold lightweight inline subtasks (checklists) without creating a separate module. */
const id = (prefix = "task") => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const TASK_STATUSES = ["open", "completed", "deferred", "cancelled"];
export const TASK_PRIORITIES = ["high", "normal", "low"];
const PRIORITY_RANK = { high: 0, normal: 1, low: 2 };

export function normalizePriority(val) {
    return TASK_PRIORITIES.includes(val) ? val : "normal";
}

export function normalizeSubtasks(raw) {
    if (!Array.isArray(raw)) { return []; }
    return raw
        .map(s => {
            if (!s || typeof s !== "object") { return null; }
            const title = String(s.title || "").trim();
            if (!title) { return null; }
            return {
                id: typeof s.id === "string" && s.id.trim() ? s.id.trim() : id("sub"),
                title,
                done: Boolean(s.done),
            };
        })
        .filter(Boolean);
}

export function createTask(input = {}, now = new Date().toISOString()) {
    const title = String(input.title || "").trim();
    if (!title) { return { ok: false, error: "Task title is required." }; }
    const estMinutes = typeof input.estMinutes === "number" && input.estMinutes > 0
        ? Math.round(input.estMinutes)
        : null;
    return {
        ok: true,
        task: {
            id: input.id || id("task"),
            title,
            notes: String(input.notes || "").trim(),
            dueAt: input.dueAt || null,
            estMinutes,
            priority: normalizePriority(input.priority),
            goalId: input.goalId || null,
            lifeArea: input.lifeArea || null,
            subtasks: normalizeSubtasks(input.subtasks),
            status: "open",
            createdAt: now,
            updatedAt: now,
            completedAt: null,
        },
    };
}

export function updateTask(task, patch = {}, now = new Date().toISOString()) {
    if (!task) { return { ok: false, error: "Task not found." }; }
    const next = { ...task, ...patch, id: task.id, updatedAt: now };
    next.priority = normalizePriority(next.priority);
    if (patch.subtasks !== undefined) {
        next.subtasks = normalizeSubtasks(patch.subtasks);
    } else if (!Array.isArray(next.subtasks)) {
        next.subtasks = [];
    }
    if (!String(next.title || "").trim()) { return { ok: false, error: "Task title is required." }; }
    if (!TASK_STATUSES.includes(next.status)) { return { ok: false, error: "Invalid task status." }; }
    if (next.status === "completed" && !next.completedAt) { next.completedAt = now; }
    if (next.status !== "completed") { next.completedAt = null; }
    return { ok: true, task: next };
}

export function addSubtask(task, title, now = new Date().toISOString()) {
    if (!task) { return { ok: false, error: "Task not found." }; }
    const clean = String(title || "").trim();
    if (!clean) { return { ok: false, error: "Subtask title is required." }; }
    const sub = { id: id("sub"), title: clean, done: false };
    return updateTask(task, { subtasks: [...normalizeSubtasks(task.subtasks), sub] }, now);
}

export function toggleSubtask(task, subtaskId, now = new Date().toISOString()) {
    if (!task) { return { ok: false, error: "Task not found." }; }
    const list = normalizeSubtasks(task.subtasks);
    const idx = list.findIndex(s => s.id === subtaskId);
    if (idx < 0) { return { ok: false, error: "Subtask not found." }; }
    list[idx] = { ...list[idx], done: !list[idx].done };
    return updateTask(task, { subtasks: list }, now);
}

export function removeSubtask(task, subtaskId, now = new Date().toISOString()) {
    if (!task) { return { ok: false, error: "Task not found." }; }
    const list = normalizeSubtasks(task.subtasks).filter(s => s.id !== subtaskId);
    return updateTask(task, { subtasks: list }, now);
}

export function subtaskProgress(task) {
    const list = normalizeSubtasks(task?.subtasks);
    const done = list.filter(s => s.done).length;
    return { done, total: list.length, allDone: list.length > 0 && done === list.length };
}

export const isOpenTask = task => task && task.status === "open";
export const sortTasksByPriority = (tasks = []) =>
    [...tasks].sort((a, b) => {
        const pa = PRIORITY_RANK[normalizePriority(a?.priority)] ?? 1;
        const pb = PRIORITY_RANK[normalizePriority(b?.priority)] ?? 1;
        if (pa !== pb) { return pa - pb; }
        const da = a?.dueAt || "9999";
        const db = b?.dueAt || "9999";
        if (da !== db) { return da.localeCompare(db); }
        return String(a?.createdAt || "").localeCompare(String(b?.createdAt || ""));
    });
export const dueTasks = (tasks = [], now = new Date()) =>
    sortTasksByPriority(tasks.filter(isOpenTask).filter(t => !t.dueAt || new Date(t.dueAt) <= now));
