/* plan-agenda.js: Pure domain module unifying Habits, Tasks, Goals, and Promises
   as different kinds of plans with distinct parameters, cross-links, and agendas.
   No DOM, no storage, no browser imports. */

export const PLAN_KINDS = Object.freeze([
    {
        id: "task",
        label: "Task",
        short: "One-off",
        icon: "☑",
        summary: "Finite action with optional due date, priority, duration, and linked goal.",
    },
    {
        id: "habit",
        label: "Habit",
        short: "Recurring",
        icon: "↻",
        summary: "Repeated practice with type, category, priority tier, cue, and 66-day cycle.",
    },
    {
        id: "goal",
        label: "Goal",
        short: "Outcome",
        icon: "◎",
        summary: "Longer outcome broken into measurable objectives, linked habits, and tasks.",
    },
    {
        id: "promise",
        label: "Promise",
        short: "Commitment",
        icon: "◇",
        summary: "Evidence-gated target inside a fixed period with explicit, bounded consequence.",
    },
]);

export const isoDateOf = value => {
    if (typeof value !== "string") { return ""; }
    const m = value.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    return m ? m[1] : "";
};

export function goalById(goalId, goals = []) {
    if (!goalId || !Array.isArray(goals)) { return null; }
    return goals.find(g => g && g.id === goalId) || null;
}

export function goalLinkedTasks(goalId, tasks = []) {
    if (!goalId || !Array.isArray(tasks)) { return []; }
    return tasks.filter(t => t && t.goalId === goalId);
}

export function goalLinkedHabits(goal, habits = []) {
    if (!goal || !Array.isArray(goal.obj) || !Array.isArray(habits)) { return []; }
    const objIds = new Set(goal.obj.map(o => o && o.id).filter(Boolean));
    if (!objIds.size) { return []; }
    return habits.filter(h => h && h.obj && objIds.has(h.obj));
}

export function planAgendaForDate(date, { tasks = [], goals = [], promises = [] } = {}) {
    const key = isoDateOf(date);
    if (!key) { return { date: "", tasks: [], goals: [], promises: [], total: 0 }; }

    const dueTasks = (Array.isArray(tasks) ? tasks : []).filter(t => t && t.status === "open" && isoDateOf(t.dueAt) === key);
    const dueGoals = (Array.isArray(goals) ? goals : []).filter(g => g && g.status !== "done" && isoDateOf(g.due) === key);
    const duePromises = (Array.isArray(promises) ? promises : []).filter(p => p && p.status === "active" && isoDateOf(p.endDate) === key);

    return {
        date: key,
        tasks: dueTasks,
        goals: dueGoals,
        promises: duePromises,
        total: dueTasks.length + dueGoals.length + duePromises.length,
    };
}

export function planAgendaCountsByDate(dates = [], sources = {}) {
    const map = {};
    for (const d of dates) {
        const key = isoDateOf(d);
        if (!key) { continue; }
        const a = planAgendaForDate(key, sources);
        if (a.total > 0) {
            map[key] = {
                tasks: a.tasks.length,
                goals: a.goals.length,
                promises: a.promises.length,
                total: a.total,
            };
        }
    }
    return map;
}

export function upcomingAgendaItems({ tasks = [], goals = [], promises = [] } = {}) {
    const items = [];
    for (const t of (Array.isArray(tasks) ? tasks : [])) {
        if (!t || t.status !== "open") { continue; }
        const due = isoDateOf(t.dueAt);
        if (due) { items.push({ id: t.id, tab: "tasks", icon: "☑", title: t.title, due, label: "Task" }); }
    }
    for (const g of (Array.isArray(goals) ? goals : [])) {
        if (!g || g.status !== "active") { continue; }
        const due = isoDateOf(g.due);
        if (due) { items.push({ id: g.id, tab: "goals", icon: "◎", title: g.name, due, label: "Goal" }); }
    }
    for (const p of (Array.isArray(promises) ? promises : [])) {
        if (!p || p.status !== "active" || Number(p.progress || 0) >= Number(p.target || 1)) { continue; }
        const due = isoDateOf(p.endDate);
        if (due) { items.push({ id: p.id, tab: "promises", icon: "◇", title: p.title, due, label: `${p.progress || 0}/${p.target || 1}` }); }
    }
    items.sort((a, b) => a.due.localeCompare(b.due));
    return items;
}

export function unifiedPlanCounts({ habits = [], tasks = [], goals = [], promises = [], today = "" } = {}) {
    const activeHabits = (Array.isArray(habits) ? habits : []).filter(h => h && h.type !== "group" && !h.archived && !h.arch).length;
    const openTasksList = (Array.isArray(tasks) ? tasks : []).filter(t => t && t.status === "open");
    const activeGoalsList = (Array.isArray(goals) ? goals : []).filter(g => g && g.status === "active");
    const activePromisesList = (Array.isArray(promises) ? promises : []).filter(p => p && p.status === "active");

    let overdue = 0;
    const tKey = isoDateOf(today);
    if (tKey) {
        overdue += openTasksList.filter(t => {
            const d = isoDateOf(t.dueAt);
            return Boolean(d && d < tKey);
        }).length;
        overdue += activeGoalsList.filter(g => {
            const d = isoDateOf(g.due);
            return Boolean(d && d < tKey);
        }).length;
        overdue += activePromisesList.filter(p => {
            const d = isoDateOf(p.endDate);
            return Boolean(d && d < tKey && Number(p.progress || 0) < Number(p.target || 1));
        }).length;
    }

    return {
        habits: activeHabits,
        tasks: openTasksList.length,
        goals: activeGoalsList.length,
        promises: activePromisesList.length,
        overdue,
    };
}

export function planStatusCounts(items = [], getStatus, allowed = []) {
    const counts = { all: 0 };
    for (const s of allowed) { counts[s] = 0; }
    for (const item of (Array.isArray(items) ? items : [])) {
        if (!item) { continue; }
        const st = getStatus(item);
        counts.all += 1;
        if (Object.prototype.hasOwnProperty.call(counts, st)) {
            counts[st] += 1;
        }
    }
    return counts;
}
