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
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { openPlanCreator, openPlanEditor } from "./plan-creator.js";
import { PRIORITY_LABELS, planStatusBadge, planStatusBar } from "./plan-fields.js";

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

export function setTaskStatusFilter(status) {
    taskStatusFilter = TASK_STATUS_KEYS.includes(status) || status === "all" ? status : "open";
}

function taskSubtasks(task, subs, prog, secKey) {
    const pct = prog.total ? Math.round((prog.done / prog.total) * 100) : 0;
    return html`<details class="los-disclosure" data-sec="${secKey}"${openSec[secKey] ? " open" : ""}>
        <summary>${prog.total ? `Subtasks (${prog.done}/${prog.total})` : "Subtasks"}</summary>
        ${prog.total ? html`<div class="los-bar" style="margin:6px 0"><div class="los-bar-fill" style="width:${pct}%"></div></div>` : ""}
        ${subs.length
            ? html`<ul class="los-list" style="margin-top:6px">${subs.map(s => html`<li class="los-list-item mh">
                <label class="chkrow"><input type="checkbox" data-sub-toggle="${task.id}" data-sub-id="${s.id}"${s.done ? " checked" : ""}> ${s.done ? html`<s>${s.title}</s>` : s.title}</label>
                <button type="button" class="btn-ghost" data-sub-del="${task.id}" data-sub-id="${s.id}" aria-label="Remove ${s.title}">Remove</button>
            </li>`)}</ul>`
            : html`<p class="hint">No subtasks yet.</p>`}
        <form class="row wrap" data-sub-add="${task.id}" style="margin-top:6px;gap:6px">
            <input name="title" placeholder="Add a step…" maxlength="120" required aria-label="New subtask for ${task.title}">
            <button type="submit" class="btn-ghost">Add step</button>
        </form>
    </details>`;
}

export function taskRow(task, viewMode = "list") {
    const subs = Array.isArray(task.subtasks) ? task.subtasks : [];
    const prog = subtaskProgress(task);
    const secKey = `tsk_${task.id}`;
    const status = task.status || "open";
    const isOpen = status === "open";
    const [statusLabel, statusTone] = TASK_STATUS_META[status] || [status, ""];
    const prio = normalizePriority(task.priority);
    const linkedGoal = goalById(task.goalId, gl());
    const dueIso = typeof task.dueAt === "string" && /^\d{4}-\d{2}-\d{2}/.test(task.dueAt) ? task.dueAt.slice(0, 10) : "";
    const meta = [
        task.estMinutes ? `${task.estMinutes} min` : "",
        dueIso ? `Due ${formatDate(dueIso)}` : "",
        prog.total ? `${prog.done}/${prog.total} steps` : "",
    ].filter(Boolean).join(" · ");

    const badge = !isOpen
        ? planStatusBadge(statusLabel, statusTone)
        : (prio !== "normal" ? planStatusBadge(PRIORITY_LABELS[prio], prio === "high" ? "active" : "") : "");

    const goalChip = linkedGoal
        ? html`<div class="row wrap" style="gap:4px;align-items:center;margin-top:2px"><span class="meta">Goal:</span><button type="button" class="btn-ghost" data-plan-jump="goals" data-plan-item="${linkedGoal.id}">◎ ${linkedGoal.name}</button></div>`
        : "";

    const actions = isOpen
        ? html`
            <button type="button" class="btn-ghost" data-task-edit-toggle="${task.id}">Edit</button>
            <button type="button" class="btn-ghost" data-task-status-set="${task.id}" data-next-status="deferred">Defer</button>
            <button type="button" class="btn-ghost" data-task-to-habit="${task.id}">Make habit</button>
            <button type="button" class="btn-ghost" data-task-status-set="${task.id}" data-next-status="cancelled">Cancel</button>
            <button type="button" class="btn-ghost" data-task-del="${task.id}" aria-label="Delete ${task.title}">Delete</button>`
        : html`
            <button type="button" class="btn-ghost" data-task-status-set="${task.id}" data-next-status="open">Reopen</button>
            <button type="button" class="btn-ghost" data-task-del="${task.id}" aria-label="Delete ${task.title}">Delete</button>`;

    return itemCard({
        viewMode,
        className: "task-row",
        expanded: subs.length > 0 || Boolean(openSec[secKey]),
        title: isOpen
            ? html`<button type="button" class="chk" data-task-complete="${task.id}" aria-pressed="false" aria-label="Complete ${task.title}" style="vertical-align:middle;margin-right:6px"></button>${task.title}`
            : (status === "completed" ? html`<s>${task.title}</s>` : task.title),
        badge,
        description: meta,
        extra: html`${goalChip}${task.notes ? html`<p class="desc">${task.notes}</p>` : ""}${isOpen || subs.length ? taskSubtasks(task, subs, prog, secKey) : ""}`,
        actions,
    });
}

export function tasksSection({ viewMode = "list", showHeader = true, showStatusFilter = false } = {}) {
    const allTasks = (Array.isArray(state.tasks) ? state.tasks : []).filter(Boolean);
    const activeFilter = showStatusFilter ? taskStatusFilter : "open";
    const counts = planStatusCounts(allTasks, t => t.status || "open", TASK_STATUS_KEYS);
    const visible = activeFilter === "all"
        ? allTasks
        : allTasks.filter(t => (t.status || "open") === activeFilter);
    const tasks = sortTasksByPriority(visible);

    const statusBar = showStatusFilter
        ? planStatusBar({
            options: TASK_STATUS_OPTIONS.filter(([v]) => v === "open" || v === "all" || counts[v] > 0 || taskStatusFilter === v),
            active: taskStatusFilter,
            attr: "data-task-status",
            counts,
            label: "Filter tasks by status",
        })
        : "";

    const emptyMsg = allTasks.length === 0
        ? "No tasks yet. Use + New task to add a one-off task and keep it out of your recurring habits."
        : `No ${activeFilter === "all" ? "" : activeFilter + " "}tasks.`;

    return html`<section class="today-tasks" aria-label="Tasks">
        ${showHeader ? html`<div class="row" style="justify-content:space-between;align-items:center">
            <h2 class="tsec">Tasks${tasks.length ? html` <span class="meta">(${tasks.length})</span>` : ""}</h2>
            <button type="button" class="nb" data-task-new-toggle>+ New task</button>
        </div>` : ""}
        ${statusBar}
        ${tasks.length
            ? itemGrid({ viewMode, items: tasks.map(t => taskRow(t, viewMode)) })
            : html`<p class="empty">${emptyMsg}</p>`}
    </section>`;
}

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
    const res = dispatch("tasks/delete", { id: el.dataset.taskDel });
    if (res?.ok) { toast("Task deleted.", false, { tone: "warn" }); render(); }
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
