/* Finite task domain. Tasks are distinct from recurring habits and outcome goals. */
const id = () => `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const TASK_STATUSES = ["open", "completed", "deferred", "cancelled"];

export function createTask(input = {}, now = new Date().toISOString()) {
    const title = String(input.title || "").trim();
    if (!title) { return { ok: false, error: "Task title is required." } };
    return { ok: true, task: { id: input.id || id(), title, notes: String(input.notes || "").trim(), dueAt: input.dueAt || null, goalId: input.goalId || null, lifeArea: input.lifeArea || null, status: "open", createdAt: now, updatedAt: now, completedAt: null } };
}

export function updateTask(task, patch = {}, now = new Date().toISOString()) {
    if (!task) { return { ok: false, error: "Task not found." } };
    const next = { ...task, ...patch, id: task.id, updatedAt: now };
    if (!String(next.title || "").trim()) { return { ok: false, error: "Task title is required." } };
    if (!TASK_STATUSES.includes(next.status)) { return { ok: false, error: "Invalid task status." } };
    if (next.status === "completed" && !next.completedAt) { next.completedAt = now };
    if (next.status !== "completed") { next.completedAt = null };
    return { ok: true, task: next };
}

export const isOpenTask = task => task && task.status === "open";
export const dueTasks = (tasks = [], now = new Date()) => tasks.filter(isOpenTask).filter(t => !t.dueAt || new Date(t.dueAt) <= now).sort((a, b) => (a.dueAt || "9999").localeCompare(b.dueAt || "9999"));
