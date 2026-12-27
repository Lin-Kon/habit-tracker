import { state, getViewState } from "#domain/state.js";
import { openSec } from "#domain/core.js";
import { buildNewHabit } from "#domain/habits.js";
import { TASK_PRIORITIES, normalizePriority, sortTasksByPriority, subtaskProgress } from "#domain/tasks.js";
import { formatDate } from "#domain/time-math.js";

import { addHabit } from "#application/habit-commands.js";
import { dispatch } from "#application/dispatcher.js";

import { burstConfetti } from "#ui/kit/celebrate.js";
import { itemCard, itemGrid } from "#ui/kit/item-grid.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onSubmit, render } from "#ui/kit/ui-kit.js";
import { scienceNote } from "#ui/kit/science-note.js";

/* tasks-card.js: one-off tasks (create, edit, priority ordering, complete, delete),
   inline subtasks checklist, and one-tap convert-to-habit. Mounted by Today and Plan. */

const taskUi = () => getViewState("tasks", { showForm: false });
const editOpen = new Set();
const PRIORITY_LABELS = { high: "High", normal: "Normal", low: "Low" };

function prioritySelect(cur = "normal", ariaLabel = "Task priority") {
    const val = normalizePriority(cur);
    return html`<select name="priority" aria-label="${ariaLabel}">${TASK_PRIORITIES.map(p => html`<option value="${p}"${val === p ? " selected" : ""}>${PRIORITY_LABELS[p]}</option>`)}</select>`;
}

function taskEditForm(task, prio, dueIso) {
    return html`<form class="los-form-panel" data-task-edit-form="${task.id}">
        <input name="title" value="${task.title}" maxlength="120" required aria-label="Edit task title">
        <div class="cols">
            ${prioritySelect(prio, "Edit task priority")}
            <input name="estMinutes" type="number" min="1" max="480" value="${task.estMinutes || ""}" placeholder="Minutes" aria-label="Edit estimated minutes">
        </div>
        <div class="cols">
            <input name="dueAt" type="date" value="${dueIso}" aria-label="Edit due date">
            <button type="submit" class="btn">Save</button>
        </div>
    </form>`;
}

function taskSubtasks(task, subs, prog, secKey) {
    return html`<details class="los-disclosure" data-sec="${secKey}"${openSec[secKey] ? " open" : ""}>
        <summary>${prog.total ? `Subtasks (${prog.done}/${prog.total})` : "Subtasks"}</summary>
        ${subs.length
            ? html`<ul class="los-list">${subs.map(s => html`<li class="los-list-item mh">
                <label class="chkrow"><input type="checkbox" data-sub-toggle="${task.id}" data-sub-id="${s.id}"${s.done ? " checked" : ""}> ${s.done ? html`<s>${s.title}</s>` : s.title}</label>
                <button type="button" class="link" data-sub-del="${task.id}" data-sub-id="${s.id}" aria-label="Remove ${s.title}">Remove</button>
            </li>`)}</ul>`
            : html`<p class="hint">No subtasks yet.</p>`}
        <form class="row wrap" data-sub-add="${task.id}">
            <input name="title" placeholder="Add a step…" maxlength="120" required aria-label="New subtask for ${task.title}">
            <button type="submit" class="nb">Add step</button>
        </form>
    </details>`;
}

export function taskRow(task, viewMode = "list") {
    const subs = Array.isArray(task.subtasks) ? task.subtasks : [];
    const prog = subtaskProgress(task);
    const secKey = `tsk_${task.id}`;
    const isEditing = editOpen.has(task.id);
    const prio = normalizePriority(task.priority);
    const dueIso = typeof task.dueAt === "string" && /^\d{4}-\d{2}-\d{2}/.test(task.dueAt) ? task.dueAt.slice(0, 10) : "";
    const meta = [
        task.estMinutes ? `${task.estMinutes} min` : "",
        dueIso ? `Due ${formatDate(dueIso)}` : "",
        prog.total ? `${prog.done}/${prog.total} steps` : "",
    ].filter(Boolean).join(" · ");

    return itemCard({
        viewMode,
        className: "task-row",
        expanded: isEditing || subs.length > 0,
        title: html`<button type="button" class="chk" data-task-complete="${task.id}" aria-pressed="false" aria-label="Complete ${task.title}" style="vertical-align:middle;margin-right:6px"></button>${task.title}`,
        badge: prio !== "normal" ? html`<span class="los-badge${prio === "high" ? " los-badge-active" : ""}">${PRIORITY_LABELS[prio]}</span>` : "",
        description: meta,
        extra: html`${isEditing ? taskEditForm(task, prio, dueIso) : ""}${taskSubtasks(task, subs, prog, secKey)}`,
        actions: html`
            <button type="button" class="link" data-task-edit-toggle="${task.id}">${isEditing ? "Close" : "Edit"}</button>
            <button type="button" class="link" data-task-to-habit="${task.id}">Make habit</button>
            <button type="button" class="link" data-task-del="${task.id}" aria-label="Delete ${task.title}">Delete</button>`,
    });
}

export function tasksSection({ viewMode = "list", showHeader = true } = {}) {
    const tasks = sortTasksByPriority((state.tasks || []).filter(task => task && task.status === "open"));
    return html`<section class="today-tasks" aria-label="Tasks">
        ${showHeader ? html`<div class="row" style="justify-content:space-between;align-items:center">
            <h2 class="tsec">Tasks${tasks.length ? html` <span class="meta">(${tasks.length})</span>` : ""}</h2>
            <button type="button" class="nb" data-task-new-toggle>${taskUi().showForm ? "Cancel" : "+ New task"}</button>
        </div>` : ""}
        ${taskUi().showForm ? html`<form id="today-task-add-form" class="los-form-panel">
            <input name="title" placeholder="Add a one-off task…" maxlength="120" required aria-label="Task title">
            <div class="cols">
                ${prioritySelect("normal", "Task priority")}
                <input name="estMinutes" type="number" min="1" max="480" placeholder="Minutes" aria-label="Estimated minutes">
            </div>
            <div class="cols">
                <input name="dueAt" type="date" aria-label="Due date">
                <button type="submit" class="btn">+ Add task</button>
            </div>
            ${scienceNote("implementationIntentions", { label: "Why specific plans work", compact: true })}
        </form>` : ""}
        ${tasks.length
            ? itemGrid({ viewMode, items: tasks.map(t => taskRow(t, viewMode)) })
            : (!taskUi().showForm ? html`<p class="empty">No open tasks. Add a one-off task above to keep it out of your recurring habits.</p>` : "")}
    </section>`;
}

onAction("data-task-new-toggle", () => {
    const vs = taskUi();
    vs.showForm = !vs.showForm;
    render();
});

onAction("data-task-edit-toggle", el => {
    const id = el.dataset.taskEditToggle;
    if (editOpen.has(id)) { editOpen.delete(id); } else { editOpen.add(id); }
    render();
});

onAction("data-task-complete", el => {
    const task = (state.tasks || []).find(t => t && t.id === el.dataset.taskComplete);
    const res = dispatch("tasks/complete", { id: el.dataset.taskComplete });
    if (res?.ok) {
        burstConfetti(el, { intensity: "normal" });
        editOpen.delete(el.dataset.taskComplete);
        toast(task?.title ? `Completed “${task.title}”.` : "Task completed.", false, { tone: "ok" });
        render();
    }
});

onAction("data-task-del", el => {
    const res = dispatch("tasks/delete", { id: el.dataset.taskDel });
    if (res?.ok) { editOpen.delete(el.dataset.taskDel); toast("Task deleted.", false, { tone: "warn" }); render(); }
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
    editOpen.delete(task.id);
    burstConfetti(el, { intensity: "normal" });
    toast(`Converted “${task.title}” into a habit.`, false, { tone: "ok" });
    render();
});

onAction("data-sub-del", el => {
    const res = dispatch("tasks/subtask/remove", { taskId: el.dataset.subDel, subtaskId: el.dataset.subId });
    if (res?.ok) { toast("Step removed."); render(); }
});

onSubmit("today-task-add-form", form => {
    const fd = new FormData(form);
    const estRaw = Number(fd.get("estMinutes"));
    const dueRaw = String(fd.get("dueAt") || "").trim();
    const res = dispatch("tasks/create", {
        title: String(fd.get("title") || "").trim(),
        priority: normalizePriority(String(fd.get("priority") || "normal")),
        estMinutes: Number.isFinite(estRaw) && estRaw > 0 ? estRaw : null,
        dueAt: dueRaw ? `${dueRaw}T23:59:59` : null,
    });
    if (res?.ok) { taskUi().showForm = false; form.reset(); toast("Task added."); render(); }
    else if (res?.error) { toast(res.error); }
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
        if (form.dataset.taskEditForm) {
            e.preventDefault();
            const fd = new FormData(form);
            const estRaw = Number(fd.get("estMinutes"));
            const dueRaw = String(fd.get("dueAt") || "").trim();
            const res = dispatch("tasks/update", {
                id: form.dataset.taskEditForm,
                patch: {
                    title: String(fd.get("title") || "").trim(),
                    priority: normalizePriority(String(fd.get("priority") || "normal")),
                    estMinutes: Number.isFinite(estRaw) && estRaw > 0 ? estRaw : null,
                    dueAt: dueRaw ? `${dueRaw}T23:59:59` : null,
                },
            });
            if (res?.ok) { editOpen.delete(form.dataset.taskEditForm); toast("Task updated.", false, { tone: "ok" }); render(); }
            else if (res?.error) { toast(res.error, false, { tone: "err" }); }
            return;
        }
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
