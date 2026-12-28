import { state } from "#domain/state.js";
import { openSec } from "#domain/core.js";
import { gl } from "#domain/goals-logic.js";
import { buildNewHabit } from "#domain/habits.js";
import { goalById, planStatusCounts } from "#domain/plan-agenda.js";
import { normalizePriority, sortTasksByPriority, subtaskProgress } from "#domain/tasks.js";
import { formatDate } from "#domain/time-math.js";

import { addHabit } from "#application/habit-commands.js";
import { dispatch } from "#application/dispatcher.js";

import { burstConfetti } from "#ui/kit/celebrate.js";
import { itemCard, itemGrid } from "#ui/kit/item-grid.js";
import { paginationBar } from "#ui/kit/pagination.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onChange, render } from "#ui/kit/ui-kit.js";
import { openPlanCreator, openPlanEditor } from "./plan-creator.js";
import { PRIORITY_LABELS, planStatusBadge, planStatusBar } from "./plan-fields.js";
import { planIcon } from "./plan-icons.js";

/* tasks-card.js: Unified Tasks list/card collection with status filters (open, completed,
   deferred, cancelled, all), inline subtasks checklist, and modal create/edit via plan-creator.js. */

const TASK_STATUS_OPTIONS = [
    ["open", "Open"],
    ["completed", "Completed"],
    ["deferred", "Deferred"],
    ["cancelled", "Cancelled"],
    ["all", "All"],
];
const TASK_STATUS_KEYS = ["open", "completed", "deferred", "cancelled"];
const TASK_STATUS_META = {
    open: ["Open", "active"],
    completed: ["Completed", "active"],
    deferred: ["Deferred", "warn"],
    cancelled: ["Cancelled", ""],
};

let taskStatusFilter = "open";
let onTaskDeleted = null;

export function setOnTaskDeleted(fn) {
    onTaskDeleted = typeof fn === "function" ? fn : null;
}

export function setTaskStatusFilter(status) {
    taskStatusFilter = TASK_STATUS_KEYS.includes(status) || status === "all" ? status : "open";
}

export function taskRow(task, viewMode = "list") {
    const prog = subtaskProgress(task);
    const status = task.status || "open";
    const isOpen = status === "open";
    const [statusLabel, statusTone] = TASK_STATUS_META[status] || [status, ""];
    const prio = normalizePriority(task.priority);
    const linkedGoal = goalById(task.goalId, gl());
    const dueIso = typeof task.dueAt === "string" && /^\d{4}-\d{2}-\d{2}/.test(task.dueAt) ? task.dueAt.slice(0, 10) : "";
    const areaLabel = task.lifeArea ? task.lifeArea.charAt(0).toUpperCase() + task.lifeArea.slice(1) : "";
    const meta = [
        dueIso ? `Due ${formatDate(dueIso)}` : "",
        task.estMinutes ? `${task.estMinutes} min` : "",
        areaLabel,
        prog.total ? `${prog.done}/${prog.total} steps` : "",
        linkedGoal ? html`${planIcon("goals")}${linkedGoal.name}` : "",
    ].filter(Boolean).reduce((acc, part, idx) => idx ? html`${acc} · ${part}` : part, "");

    const badge = !isOpen
        ? planStatusBadge(statusLabel, statusTone)
        : (prio !== "normal" ? planStatusBadge(PRIORITY_LABELS[prio], prio === "high" ? "active" : "") : "");

    const isCard = viewMode !== "list";
    const subPct = prog.total ? Math.round((prog.done / prog.total) * 100) : 0;
    const extra = isCard
        ? html`
          ${prog.total ? html`<div class="los-bar" aria-hidden="true"><div class="los-bar-fill" style="width:${subPct}%"></div></div>` : ""}
          ${task.notes && viewMode === "cards" ? html`<small class="muted los-gal-sub">${task.notes}</small>` : ""}`
        : "";

    const actions = isOpen
        ? (isCard
            ? html`<button type="button" class="los-card-check" data-task-complete="${task.id}" aria-pressed="false" aria-label="Complete ${task.title}">
                <span class="chk" aria-hidden="true"></span>
                <span>Complete</span>
              </button>`
            : html`<button type="button" class="chk" data-task-complete="${task.id}" aria-pressed="false" aria-label="Complete ${task.title}" title="Complete task"></button>`)
        : "";

    return itemCard({
        viewMode,
        className: "task-row",
        title: html`${planIcon("tasks")}${status === "completed" ? html`<s>${task.title}</s>` : task.title}`,
        badge,
        description: meta,
        extra,
        hitAttrs: `data-plan-detail="tasks" data-plan-item="${task.id}"`,
        ariaLabel: `Open task ${task.title}`,
        actions,
    });
}

let taskPage = 1;
let taskPageSize = 15;
const TASK_PAGE_OPTIONS = [15, 30, 50, { value: 0, label: "All" }];

export function tasksSection({ viewMode = "list", showHeader = true, showStatusFilter = false } = {}) {
    const allTasks = (Array.isArray(state.tasks) ? state.tasks : []).filter(Boolean);
    const activeFilter = showStatusFilter ? taskStatusFilter : "open";
    const counts = planStatusCounts(allTasks, t => t.status || "open", TASK_STATUS_KEYS);
    const visible = activeFilter === "all"
        ? allTasks
        : allTasks.filter(t => (t.status || "open") === activeFilter);
    const tasks = sortTasksByPriority(visible);
    const total = tasks.length;
    const effSize = taskPageSize > 0 ? taskPageSize : Math.max(1, total);
    const totalPages = Math.max(1, Math.ceil(total / effSize));
    taskPage = Math.max(1, Math.min(totalPages, taskPage));
    const start = (taskPage - 1) * effSize;
    const pageTasks = taskPageSize > 0 ? tasks.slice(start, start + effSize) : tasks;

    const statusBar = showStatusFilter
        ? planStatusBar({
            options: TASK_STATUS_OPTIONS.filter(([v]) => v === "open" || v === "all" || counts[v] > 0 || taskStatusFilter === v),
            active: taskStatusFilter,
            attr: "data-task-status",
            counts,
            label: "Filter tasks by status",
        })
        : "";

    const pager = paginationBar({
        page: taskPage,
        totalPages,
        total,
        summary: total ? `${start + 1}–${Math.min(total, start + pageTasks.length)} of ${total}` : "",
        attr: "data-task-page",
        label: "Tasks pagination",
        pageSize: taskPageSize,
        pageSizeOptions: TASK_PAGE_OPTIONS,
        pageSizeAttr: "data-task-page-size",
        pageSizeLabel: "Tasks per page",
    });

    const emptyMsg = allTasks.length === 0
        ? "No tasks yet. Use + New task to add a one-off task and keep it out of your recurring habits."
        : `No ${activeFilter === "all" ? "" : activeFilter + " "}tasks.`;

    return html`<section class="today-tasks" aria-label="Tasks">
        ${showHeader ? html`<div class="row" style="justify-content:space-between;align-items:center">
            <h2 class="tsec">Tasks${total ? html` <span class="meta">(${total})</span>` : ""}</h2>
            <button type="button" class="nb" data-task-new-toggle>+ New task</button>
        </div>` : ""}
        ${statusBar}
        ${pageTasks.length
            ? html`${itemGrid({ viewMode, items: pageTasks.map(t => taskRow(t, viewMode)) })}${pager}`
            : html`<p class="empty">${emptyMsg}</p>`}
    </section>`;
}

onAction("data-task-page", el => {
    taskPage = Math.max(1, Number(el.dataset.taskPage) || 1);
    render();
});

onChange("data-task-page-size", el => {
    taskPageSize = Number(el.value);
    taskPage = 1;
    render();
});

onAction("data-task-new-toggle", () => {
    openPlanCreator({ kind: "task", step: 2 });
});

onAction("data-task-edit-toggle", el => {
    const id = el.dataset.taskEditToggle;
    if (!id) { return; }
    openPlanEditor({ kind: "task", id });
});

onAction("data-task-status", el => {
    taskStatusFilter = el.dataset.taskStatus || "open";
    taskPage = 1;
    render();
});

onAction("data-task-status-set", el => {
    const id = el.dataset.taskStatusSet;
    const status = el.dataset.nextStatus;
    if (!id || !status) { return; }
    const res = dispatch("tasks/update", { id, patch: { status } });
    if (res?.ok) {
        const label = status === "open" ? "Task reopened." : status === "deferred" ? "Task deferred." : status === "cancelled" ? "Task cancelled." : "Task updated.";
        toast(label, false, { tone: status === "open" ? "ok" : "warn" });
        render();
    } else if (res?.error) {
        toast(res.error, false, { tone: "err" });
    }
});

onAction("data-task-complete", el => {
    const task = (state.tasks || []).find(t => t && t.id === el.dataset.taskComplete);
    const res = dispatch("tasks/complete", { id: el.dataset.taskComplete });
    if (res?.ok) {
        burstConfetti(el, { intensity: "normal" });
        toast(task?.title ? `Completed “${task.title}”.` : "Task completed.", false, { tone: "ok" });
        render();
    }
});

onAction("data-task-del", el => {
    const id = el.dataset.taskDel;
    const res = dispatch("tasks/delete", { id });
    if (res?.ok) {
        toast("Task deleted.", false, { tone: "warn" });
        if (onTaskDeleted) { onTaskDeleted(id); }
        render();
    }
});

onAction("data-task-to-habit", el => {
    const task = (state.tasks || []).find(t => t && t.id === el.dataset.taskToHabit);
    if (!task) { return; }
    const cat = state.cats[0]?.id || "health";
    const made = buildNewHabit({
        name: task.title,
        type: task.estMinutes ? "num" : "yes",
        cat,
        unit: task.estMinutes ? "minutes" : "",
        goal: task.estMinutes || undefined,
    });
    if (made.error) { toast(made.error); return; }
    addHabit(made.habit);
    dispatch("tasks/complete", { id: task.id });
    burstConfetti(el, { intensity: "normal" });
    toast(`Converted “${task.title}” into a habit.`, false, { tone: "ok" });
    render();
});

onAction("data-sub-del", el => {
    const res = dispatch("tasks/subtask/remove", { taskId: el.dataset.subDel, subtaskId: el.dataset.subId });
    if (res?.ok) { toast("Step removed."); render(); }
});

if (typeof document !== "undefined" && !document.documentElement.dataset.taskSubBound) {
    document.documentElement.dataset.taskSubBound = "1";
    document.addEventListener("change", e => {
        const el = e.target;
        if (el && el.dataset && el.dataset.subToggle) {
            const checked = Boolean(el.checked);
            const res = dispatch("tasks/subtask/toggle", { taskId: el.dataset.subToggle, subtaskId: el.dataset.subId });
            if (res?.ok && checked) {
                burstConfetti(el, { intensity: "micro" });
                toast("Step done.", false, { tone: "ok", duration: 1800 });
            }
            render();
        }
    });
    document.addEventListener("submit", e => {
        const form = e.target;
        if (!(form instanceof HTMLFormElement)) { return; }
        if (form.dataset.subAdd) {
            e.preventDefault();
            const fd = new FormData(form);
            const res = dispatch("tasks/subtask/add", {
                taskId: form.dataset.subAdd,
                title: String(fd.get("title") || "").trim(),
            });
            if (res?.ok) { openSec[`tsk_${form.dataset.subAdd}`] = true; form.reset(); toast("Step added.", false, { tone: "ok", duration: 2000 }); render(); }
            else if (res?.error) { toast(res.error, false, { tone: "err" }); }
        }
    });
}
