import { state, ui } from "#domain/state.js";
import { dueText, gl, goalColor, goalHistorySummary, goalProg, goalsOrder, objLinked, objProg } from "#domain/goals-logic.js";
import { goalLinkedHabits, goalLinkedTasks, planStatusCounts } from "#domain/plan-agenda.js";
import { itemCard, itemGrid } from "#ui/kit/item-grid.js";
import { html } from "#ui/kit/template.js";
import { onAction, pageHero, render, ring } from "#ui/kit/ui-kit.js";
import { scienceNote } from "#ui/kit/science-note.js";
import { planStatusBadge, planStatusBar } from "./plan-fields.js";

/* view-goals.js: Unified Goals list/card collection with status filters (active, paused, done, all).
   Goal creation and editing use the shared plan-creator.js modal. Objectives and linked habits/tasks
   use the shared .los-list / .los-bar / .btn-ghost primitives and cross-tab jump links. */

const GOAL_STATUS_OPTIONS = [
    ["active", "Active"],
    ["paused", "Paused"],
    ["done", "Done"],
    ["all", "All"],
];
const GOAL_STATUS_KEYS = ["active", "paused", "done"];
const GOAL_STATUS_META = {
    active: ["Active", "active"],
    paused: ["Paused", "warn"],
    done: ["Done", "active"],
};
let goalStatusFilter = "active";

export function setGoalStatusFilter(status) {
    goalStatusFilter = GOAL_STATUS_KEYS.includes(status) || status === "all" ? status : "active";
}

export const objText = (o, p) => o.mode === "check" ? (o.done ? "Done" : "Not done") : p.v + " of " + p.t + (o.mode === "days" ? " check-ins" : o.unit ? " " + o.unit : o.mode === "time" ? " h" : "");
export const objForm = (g, o) => {
    const p = o ? "xoe" : "xo", m = o ? o.mode : "time";
    return html`
        <div class="los-form-panel">
            <label class="note" for="${p}-name">Objective name</label>
            <input id="${p}-name" maxlength="80" value="${o ? o.name : ""}" placeholder="e.g. Finish the English grammar syllabus">
            <label class="note" for="${p}-mode">How to measure progress</label>
            <select id="${p}-mode">
                <option value="time"${m === "time" ? " selected" : ""}>Time from linked habits (hours)</option>
                <option value="days"${m === "days" ? " selected" : ""}>Check-ins from linked habits (days done)</option>
                <option value="num"${m === "num" ? " selected" : ""}>A number I update myself</option>
                <option value="check"${m === "check" ? " selected" : ""}>Simply done or not done</option>
            </select>
            <div class="cols">
                <div>
                    <label class="note" for="${p}-target">Target (hours, days or amount)</label>
                    <input id="${p}-target" type="number" min="0" step="any" inputmode="decimal" value="${o && o.target != null ? o.target : ""}">
                </div>
                <div>
                    <label class="note" for="${p}-unit">Unit (e.g. h, min, day, pages)</label>
                    <input id="${p}-unit" maxlength="14" value="${o ? o.unit || "" : ""}" placeholder="e.g. min, pages">
                </div>
            </div>
            <label class="note" for="${p}-due">Due date (optional)</label>
            <input id="${p}-due" type="date" value="${o ? o.due || "" : ""}">
            <div class="row wrap" style="gap:6px;justify-content:flex-end">${o ? html`
                <button type="button" class="btn-ghost" data-xoedit="${o.id}">Cancel</button>
                <button type="button" class="btn primary" data-xoeditsave="${o.id}">Save objective</button>` : html`
                <button type="button" class="btn-ghost" data-xonew="${g.id}">Cancel</button>
                <button type="button" class="btn primary" data-xosave="${g.id}">Add objective</button>`}
            </div>
        </div>`;
};
export function objCard(o) {
    if (ui.gObjEdit === o.id) { return objForm(null, o); }
    const p = objProg(o), L = objLinked(o), auto = o.mode === "time" || o.mode === "days";
    const isCheck = o.mode === "check";
    const unit = o.unit ? " " + o.unit : "";
    const linkedChips = auto
        ? (L.length
            ? html`<div class="row wrap" style="gap:4px;align-items:center"><span class="meta">Linked:</span>${L.map(h => html`<button type="button" class="btn-ghost" data-plan-jump="hab" data-plan-item="${h.id}">↻ ${h.name}</button>`)}</div>`
            : html`<p class="hint" style="margin:0">No habits linked yet. Open a habit’s edit panel and choose this objective under “Supports objective”.</p>`)
        : "";
    const numInput = o.mode === "num"
        ? html`<div class="row wrap" style="gap:6px;align-items:center">
            <label class="meta" for="obj-cur-${o.id}">Progress</label>
            <input id="obj-cur-${o.id}" type="number" min="0" step="any" inputmode="decimal" data-xcur="${o.id}" value="${o.cur || ""}" placeholder="0" style="max-width:110px">
            <span class="meta">of ${p.t}${unit}</span>
          </div>`
        : "";
    const titleNode = isCheck
        ? html`<button type="button" class="chk${o.done ? " on" : ""}" data-xocheck="${o.id}" aria-pressed="${String(Boolean(o.done))}" aria-label="${o.done ? "Mark not done" : "Mark done"}: ${o.name}" style="vertical-align:middle;margin-right:6px"></button><span>${o.done ? html`<s>${o.name}</s>` : o.name}</span>`
        : html`<b>${o.name}</b>`;
    return html`<div class="los-list-item" style="display:grid;gap:8px;align-items:stretch">
        <div class="mh" style="gap:8px">
            <span style="display:inline-flex;align-items:center;min-width:0">${titleNode}</span>
            <span class="meta" style="font-variant-numeric:tabular-nums;white-space:nowrap">${objText(o, p)}</span>
        </div>
        ${!isCheck ? html`<div class="los-bar"><div class="los-bar-fill" style="width:${p.p}%;background:var(--c,var(--moss))"></div></div>` : ""}
        ${numInput}
        ${linkedChips}
        <div class="mh" style="gap:8px;flex-wrap:wrap">
            <span class="meta">${dueText(o.due) || ""}</span>
            <span class="row wrap" style="gap:4px">
                <button type="button" class="btn-ghost" data-xoedit="${o.id}">Edit</button>
                <button type="button" class="btn-ghost" data-xodel="${o.id}">${ui.gArm === "o" + o.id ? "Tap again to delete" : "Delete"}</button>
            </span>
        </div>
    </div>`;
}
function goalHistoryDisclosure(g) {
    const hist = goalHistorySummary(g);
    if (!hist.count || !hist.latest) { return ""; }
    return html`<details class="los-disclosure"><summary><b>Change history</b> (${hist.count})</summary><p class="meta">Last change (${hist.latest.at}): replaced ${hist.replacedFields.join(", ")} · carried forward ${hist.carriesForwardCount} objective${hist.carriesForwardCount === 1 ? "" : "s"} at ${hist.latest.carriesForward.progress}% progress. Previous title: “${hist.latest.previous.name}”.</p></details>`;
}
function goalLinkedBlock(g) {
    const linkedTasks = goalLinkedTasks(g.id, state.tasks || []);
    const linkedHabits = goalLinkedHabits(g, state.habits || []);
    const openCount = linkedTasks.filter(t => t.status === "open").length;
    const total = linkedTasks.length + linkedHabits.length;
    return html`<details class="los-disclosure"${total ? " open" : ""}>
        <summary><b>Linked habits & tasks</b>${total ? ` (${linkedHabits.length} habits · ${openCount} open tasks)` : ""}</summary>
        ${linkedHabits.length ? html`<ul class="los-list" style="margin-top:6px">${linkedHabits.map(h => html`<li class="los-list-item mh">
            <span>↻ ${h.name}</span>
            <span class="row" style="gap:6px;align-items:center">
                <span class="meta">Habit</span>
                <button type="button" class="btn-ghost" data-plan-jump="hab" data-plan-item="${h.id}">Open</button>
            </span>
        </li>`)}</ul>` : ""}
        ${linkedTasks.length
            ? html`<ul class="los-list" style="margin-top:6px">${linkedTasks.map(t => html`<li class="los-list-item mh">
                <span style="display:inline-flex;align-items:center;min-width:0">
                    ${t.status === "open"
                        ? html`<button type="button" class="chk" data-task-complete="${t.id}" aria-pressed="false" aria-label="Complete ${t.title}" style="vertical-align:middle;margin-right:6px"></button>`
                        : ""}
                    <span>${t.status === "completed" ? html`<s>${t.title}</s>` : t.title}</span>
                </span>
                <span class="row" style="gap:6px;align-items:center">
                    <span class="meta">${t.status === "completed" ? "Done" : (t.priority || "normal")}</span>
                    <button type="button" class="btn-ghost" data-plan-jump="tasks" data-plan-item="${t.id}">Open</button>
                </span>
            </li>`)}</ul>`
            : (!linkedHabits.length ? html`<p class="hint">No habits or tasks linked yet.</p>` : "")}
        <button type="button" class="btn-ghost" data-goal-add-task="${g.id}" style="margin-top:6px">+ Add task for this goal</button>
    </details>`;
}
export function goalCard(g, i, viewMode = "list") {
    const p = goalProg(g), open = ui.gOpen === g.id, col = goalColor(i), st = g.status || "active";
    const [statusLabel, statusTone] = GOAL_STATUS_META[st] || [st, ""];
    const taskCount = goalLinkedTasks(g.id, state.tasks || []).filter(t => t.status === "open").length;
    const meta = [
        dueText(g.due),
        g.obj.length + (g.obj.length === 1 ? " objective" : " objectives"),
        taskCount ? `${taskCount} open ${taskCount === 1 ? "task" : "tasks"}` : "",
    ].filter(Boolean).join(" · ");
    const panel = open ? html`
        <div class="pnl" style="display:grid;gap:10px">
            ${g.desc ? html`<p class="desc">${g.desc}</p>` : ""}
            ${g.obj.length
                ? html`<div class="los-list">${g.obj.map(objCard)}</div>`
                : html`<p class="meta">No objectives yet. Add one you can measure.</p>`}
            ${ui.gObjNew === g.id ? objForm(g) : html`<button type="button" class="btn-ghost" data-xonew="${g.id}">+ Add objective</button>`}
            ${goalLinkedBlock(g)}
            ${goalHistoryDisclosure(g)}
            <div class="row wrap" style="padding-top:8px;border-top:1px solid var(--line);gap:6px">
                <button type="button" class="btn-ghost" data-xgedit="${g.id}">Edit goal</button>
                <button type="button" class="btn-ghost" data-xg="${g.id}" data-xgstat="${st === "paused" ? "active" : "paused"}">${st === "paused" ? "Resume" : "Pause"}</button>
                <button type="button" class="btn-ghost" data-xg="${g.id}" data-xgstat="${st === "done" ? "active" : "done"}">${st === "done" ? "Reopen" : "Mark goal done"}</button>
                <button type="button" class="btn-ghost" data-xgdel="${g.id}">${ui.gArm === "g" + g.id ? "Tap again to delete" : "Delete goal"}</button>
            </div>
        </div>` : "";
    return itemCard({
        viewMode,
        style: `--c:${col}`,
        expanded: open,
        title: html`<span style="display:inline-flex;align-items:center;gap:8px">${ring(p, col, 36, "g:" + g.id)}<span>${g.name}</span></span>`,
        badge: st !== "active" ? planStatusBadge(statusLabel, statusTone) : "",
        description: meta,
        extra: panel,
        actions: html`<button type="button" class="btn-ghost" data-xgopen="${g.id}">${open ? "Close" : "Open"}</button>`,
    });
}
export function goalsView({ viewMode = "list", showHeaderAction = true } = {}) {
    const goals = gl();
    const newBtn = html`<button type="button" class="add" data-xgnew>+ New goal</button>`;
    if (!goals.length) {
        return html`${pageHero({
            empty: true,
            icon: "🎯",
            titleId: "goals-empty-title",
            title: "Start with one goal",
            note: "Break an outcome into measurable objectives, then link your habits to them.",
            cta: showHeaderAction ? newBtn : "",
        })}`;
    }
    const counts = planStatusCounts(goals, g => g.status || "active", GOAL_STATUS_KEYS);
    const ordered = goalsOrder();
    const visible = goalStatusFilter === "all"
        ? ordered
        : ordered.filter(x => (x.g.status || "active") === goalStatusFilter);

    const statusBar = planStatusBar({
        options: GOAL_STATUS_OPTIONS.filter(([v]) => v === "active" || v === "all" || counts[v] > 0 || goalStatusFilter === v),
        active: goalStatusFilter,
        attr: "data-goal-status",
        counts,
        label: "Filter goals by status",
    });

    const active = goals.filter(g => g.status !== "done" && g.status !== "paused");
    const done = goals.filter(g => g.status === "done").length;
    const avgPct = Math.round(goals.reduce((s, g) => s + goalProg(g), 0) / goals.length);
    const doneAll = done === goals.length;
    const hero = showHeaderAction
        ? pageHero({
            visual: ring(avgPct, doneAll ? "var(--emerald)" : "var(--moss)", 58, "goals-hero"),
            title: "Your goals",
            topAction: newBtn,
            note: `${active.length} active · ${done} done · ${goals.length} total`,
            doneAll,
            ariaLabel: "Goals summary",
        })
        : "";
    const emptyMsg = `No ${goalStatusFilter === "all" ? "" : goalStatusFilter + " "}goals.`;
    return html`${hero}${statusBar}${visible.length ? itemGrid({ viewMode, items: visible.map(x => goalCard(x.g, x.i, viewMode)) }) : html`<p class="empty">${emptyMsg}</p>`}${scienceNote("goalSetting", { label: "Why specific goals work", compact: true })}`;
}

onAction("data-goal-status", el => {
    goalStatusFilter = el.dataset.goalStatus || "active";
    render();
});
