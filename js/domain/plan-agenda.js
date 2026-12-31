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

export function goalLinkedCatalog(goalId, catalog = []) {
    if (!goalId || !Array.isArray(catalog)) { return []; }
    return catalog.filter(it => it && it.linkedGoalId === goalId);
}

export function goalCatalogSummary(goalId, catalog = [], { target = 0 } = {}) {
    const items = goalLinkedCatalog(goalId, catalog);
    let done = 0;
    let ongoing = 0;
    let planned = 0;
    for (const it of items) {
        if (it.status === "done") { done += 1; }
        else if (it.status === "ongoing") { ongoing += 1; }
        else { planned += 1; }
    }
    const total = items.length;
    const rawTarget = Number(target);
    const effectiveTarget = Number.isFinite(rawTarget) && rawTarget > 0 ? Math.floor(rawTarget) : total;
    const pct = effectiveTarget > 0 ? Math.min(100, Math.round((done / effectiveTarget) * 100)) : 0;
    return { items, total, done, ongoing, planned, target: effectiveTarget, pct };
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

export const PLAN_LIMIT_DEFAULTS = Object.freeze({
    statusDropdownThreshold: 5,
    agendaPreviewLimit: 6,
    maxActiveHabits: 25,
    maxActiveGoals: 10,
    maxOpenTasks: 100,
    maxActivePromises: 5,
    retentionNoiseDays: 0,
    retentionClosedDays: 0,
});

export const PLAN_LIMIT_OPTIONS = Object.freeze({
    maxActiveHabits: Object.freeze([10, 15, 25, 50, 0]),
    maxActiveGoals: Object.freeze([3, 5, 10, 20, 0]),
    maxOpenTasks: Object.freeze([50, 100, 250, 500, 0]),
    maxActivePromises: Object.freeze([1, 3, 5, 10, 0]),
    statusDropdownThreshold: Object.freeze([3, 4, 5, 6, 8]),
    agendaPreviewLimit: Object.freeze([3, 4, 6, 8]),
});

export const RETENTION_DAY_OPTIONS = Object.freeze([30, 90, 180, 365, 0]);

export function normalizePlanPrefs(raw = {}) {
    const src = raw && typeof raw === "object" ? raw : {};
    const pick = (key, allowed) => {
        const val = src[key];
        if (val === undefined || val === null || val === "") { return PLAN_LIMIT_DEFAULTS[key]; }
        const n = Number(val);
        return allowed.includes(n) ? n : PLAN_LIMIT_DEFAULTS[key];
    };
    return {
        statusDropdownThreshold: pick("statusDropdownThreshold", PLAN_LIMIT_OPTIONS.statusDropdownThreshold),
        agendaPreviewLimit: pick("agendaPreviewLimit", PLAN_LIMIT_OPTIONS.agendaPreviewLimit),
        maxActiveHabits: pick("maxActiveHabits", PLAN_LIMIT_OPTIONS.maxActiveHabits),
        maxActiveGoals: pick("maxActiveGoals", PLAN_LIMIT_OPTIONS.maxActiveGoals),
        maxOpenTasks: pick("maxOpenTasks", PLAN_LIMIT_OPTIONS.maxOpenTasks),
        maxActivePromises: pick("maxActivePromises", PLAN_LIMIT_OPTIONS.maxActivePromises),
        retentionNoiseDays: pick("retentionNoiseDays", RETENTION_DAY_OPTIONS),
        retentionClosedDays: pick("retentionClosedDays", RETENTION_DAY_OPTIONS),
    };
}

const PLAN_LIMIT_META = Object.freeze({
    habit: { prefKey: "maxActiveHabits", label: "active habit" },
    goal: { prefKey: "maxActiveGoals", label: "active goal" },
    task: { prefKey: "maxOpenTasks", label: "open task" },
    promise: { prefKey: "maxActivePromises", label: "active promise" },
});

export function checkPlanLimit(kind, currentCount, rawPrefs = {}) {
    const meta = PLAN_LIMIT_META[kind];
    if (!meta) {
        return { ok: true, kind, current: Number(currentCount) || 0, max: 0, remaining: Infinity, unlimited: true };
    }
    const prefs = normalizePlanPrefs(rawPrefs);
    const max = prefs[meta.prefKey];
    const current = Math.max(0, Number(currentCount) || 0);
    if (!max || max <= 0) {
        return { ok: true, kind, current, max: 0, remaining: Infinity, unlimited: true };
    }
    const remaining = Math.max(0, max - current);
    if (current >= max) {
        return {
            ok: false,
            kind,
            current,
            max,
            remaining: 0,
            unlimited: false,
            error: `Limit reached (${current}/${max} ${meta.label}s). Archive or complete one, or raise the limit in Developer Admin Console.`,
        };
    }
    return { ok: true, kind, current, max, remaining, unlimited: false };
}

function isoDaysAgo(todayIso, days) {
    const base = isoDateOf(todayIso);
    if (!base || !days || days <= 0) { return ""; }
    const [y, m, d] = base.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    dt.setUTCDate(dt.getUTCDate() - days);
    return dt.toISOString().slice(0, 10);
}

const itemDateOf = (item, keys) => {
    if (!item || typeof item !== "object") { return ""; }
    for (const k of keys) {
        const val = item[k];
        if (typeof val === "number" && Number.isFinite(val)) {
            return new Date(val).toISOString().slice(0, 10);
        }
        const iso = isoDateOf(val);
        if (iso) { return iso; }
    }
    return "";
};

/**
 * Pure dry-run preview of records eligible for cleanup under the configured
 * retention windows. Never includes habit daily logs, reflections, or palaces.
 */
export function findExpiredRecords(src = {}, rawPrefs = {}, today = "") {
    const prefs = normalizePlanPrefs(rawPrefs);
    const noiseCutoff = isoDaysAgo(today, prefs.retentionNoiseDays);
    const closedCutoff = isoDaysAgo(today, prefs.retentionClosedDays);

    const notifications = noiseCutoff
        ? (Array.isArray(src.notifications) ? src.notifications : []).filter(n => {
            const d = itemDateOf(n, ["createdAt", "at", "ts", "date"]);
            return Boolean(d && d < noiseCutoff);
        })
        : [];
    const adjLog = noiseCutoff
        ? (Array.isArray(src.adjLog) ? src.adjLog : []).filter(entry => {
            const d = itemDateOf(entry, ["date", "at", "ts", "createdAt"]);
            return Boolean(d && d < noiseCutoff);
        })
        : [];
    const completedTasks = closedCutoff
        ? (Array.isArray(src.tasks) ? src.tasks : []).filter(t => {
            if (!t || (t.status !== "completed" && t.status !== "cancelled")) { return false; }
            const d = itemDateOf(t, ["completedAt", "updatedAt", "dueAt", "createdAt"]);
            return Boolean(d && d < closedCutoff);
        })
        : [];
    const closedPromises = closedCutoff
        ? (Array.isArray(src.promises) ? src.promises : []).filter(p => {
            if (!p || !["kept", "broken", "cancelled"].includes(p.status)) { return false; }
            const d = itemDateOf(p, ["endDate", "updatedAt", "createdAt"]);
            return Boolean(d && d < closedCutoff);
        })
        : [];

    const counts = {
        notifications: notifications.length,
        adjLog: adjLog.length,
        completedTasks: completedTasks.length,
        closedPromises: closedPromises.length,
    };
    const total = counts.notifications + counts.adjLog + counts.completedTasks + counts.closedPromises;

    return {
        noiseCutoff,
        closedCutoff,
        notifications,
        adjLog,
        completedTasks,
        closedPromises,
        counts,
        total,
    };
}
