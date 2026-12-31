import { state, ui } from "#domain/state.js";
import { dueText, gl, goalColor, goalHistorySummary, goalProg } from "#domain/goals-logic.js";
import { dayVal, freqLabel, hasSlots, isDone, isDue, isWeekly, longest, nearEnd, skipped, streak } from "#domain/habits.js";
import { periodOf } from "#domain/schedule-rules.js";
import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { catalogTypeMeta, normalizeDiscoverCatalog } from "#domain/discover-catalog.js";
import { goalById, goalCatalogSummary, goalLinkedHabits, goalLinkedTasks, isoDateOf } from "#domain/plan-agenda.js";
import { stats } from "#domain/stats.js";
import { normalizePriority, subtaskProgress } from "#domain/tasks.js";
import { TODAY, addDays, formatDate, pct } from "#domain/time-math.js";

import { dispatch } from "#application/dispatcher.js";
import { setGoalStatus } from "#application/goals-commands.js";

import { bottomPager } from "#ui/kit/bottom-pager.js";
import { burstConfetti } from "#ui/kit/celebrate.js";
import { openCheckInDialog } from "#ui/kit/check-in-dialog.js";
import { overflowMenu } from "#ui/kit/overflow-menu.js";
import { paginationBar } from "#ui/kit/pagination.js";
import { onSwipe } from "#ui/kit/swipe.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, render, ring } from "#ui/kit/ui-kit.js";
import { PRIORITY_LABELS, planStatusBadge } from "./plan-fields.js";
import { discoverIcon } from "./discover-icons.js";
import { goalLinkedCatalogCard, resetGoalCatalogFilter } from "./goal-catalog-card.js";
import { planIcon } from "./plan-icons.js";
import { typeLabel } from "./view-day.js";
import { objCard, objForm } from "./view-goals.js";
import { editPanel, leftText } from "./view-habits.js";

/* plan-detail.js: Level-3 Entity Detail Pages for Plan (Task, Goal, Habit, Promise).
   Reuses the two-row .los-section-header pattern used across Plan, Palace, and Coach. */

const SECTION_LABELS = {
    tasks: "Tasks",
    goals: "Goals",
    hab: "Habits",
    promises: "Promises",
};

const TASK_STATUS_META = {
    open: ["Open", "active"],
    completed: ["Completed", "active"],
    deferred: ["Deferred", "warn"],
    cancelled: ["Cancelled", ""],
};

const GOAL_STATUS_META = {
    active: ["Active", "active"],
    paused: ["Paused", "warn"],
    done: ["Done", "active"],
};

const PROMISE_STATUS_META = {
    active: ["Active", "active"],
    kept: ["Kept", "active"],
    forgiven: ["Forgiven", ""],
    missed: ["Missed", "warn"],
    cancelled: ["Cancelled", ""],
    archived: ["Archived", ""],
};

const fmtStamp = val => {
    if (!val) { return ""; }
    const iso = isoDateOf(typeof val === "number" ? new Date(val).toISOString() : String(val));
    return iso ? formatDate(iso) : String(val);
};

let habitLogDays = 14;
let lastDetailKey = "";
const detailPages = {};
if (typeof document !== "undefined") { document.addEventListener("pd-gcat-reset", () => { detailPages.gcat = 1; }); }

function paginateDetail(key, items, pageSize, attr, label) {
    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.max(1, Math.min(totalPages, Number(detailPages[key]) || 1));
    detailPages[key] = page;
    const start = (page - 1) * pageSize;
    const slice = items.slice(start, start + pageSize);
    const pager = paginationBar({
        page,
        totalPages,
        total,
        summary: total > pageSize ? `${start + 1}–${Math.min(total, start + slice.length)} of ${total}` : "",
        attr,
        label,
    });
    return { slice, pager };
}

function siblingStep(tab, id) {
    if (!tab || !id) { return null; }
    const list = tab === "tasks" ? (state.tasks || []).filter(Boolean)
        : tab === "goals" ? gl().filter(Boolean)
            : tab === "hab" ? (state.habits || []).filter(Boolean)
                : tab === "promises" ? (state.promises || []).filter(Boolean)
                    : [];
    if (list.length < 2) { return null; }
    const idx = list.findIndex(item => item && item.id === id);
    if (idx < 0) { return null; }
    const titleOf = item => item.title || item.name || "Untitled";
    return {
        index: idx,
        total: list.length,
        prevId: idx > 0 ? list[idx - 1].id : "",
        prevTitle: idx > 0 ? titleOf(list[idx - 1]) : "",
        nextId: idx < list.length - 1 ? list[idx + 1].id : "",
        nextTitle: idx < list.length - 1 ? titleOf(list[idx + 1]) : "",
    };
}



function detailHeader({ backTab, itemId = "", icon = "", title, badge = "", primaryAction = "", overflowItems = [], meta = "" }) {
    const backLabel = SECTION_LABELS[backTab] || "Plan";
    const shownIcon = icon ? html`<span style="margin-right:6px" aria-hidden="true">${icon}</span>` : planIcon(backTab);
    const step = siblingStep(backTab, itemId);
    const stepper = step ? html`
      <div class="mp-stepper" role="group" aria-label="Navigate ${backLabel}">
        <button type="button" class="btn-ghost" data-plan-detail="${backTab}" data-plan-item="${step.prevId}"${step.prevId ? "" : " disabled"} aria-label="Previous item" title="Previous">‹</button>
        <span class="meta mp-tabular" style="padding:0 2px;white-space:nowrap">${step.index + 1}/${step.total}</span>
        <button type="button" class="btn-ghost" data-plan-detail="${backTab}" data-plan-item="${step.nextId}"${step.nextId ? "" : " disabled"} aria-label="Next item" title="Next">›</button>
      </div>` : "";
    return html`
      <div class="los-card los-section-header" style="min-width:0;max-width:100%">
        <div class="los-sh-top" style="flex-wrap:wrap;gap:6px">
          <button type="button" class="btn-ghost" data-plan-detail-back="${backTab}" aria-label="Back to ${backLabel}">← ${backLabel}</button>
          <div class="los-sh-actions">
            ${stepper}
            ${primaryAction}
            ${overflowMenu({
                label: `More options for ${title}`,
                items: overflowItems,
            })}
          </div>
        </div>
        <div class="row wrap" style="gap:8px;align-items:center;min-width:0">
          <h2 class="los-sh-title" style="min-width:0;overflow-wrap:anywhere">${shownIcon}${title}</h2>
          ${badge}
        </div>
        ${meta ? html`<p class="meta" style="margin:0;overflow-wrap:anywhere">${meta}</p>` : ""}
      </div>`;
}

function notFoundView(tab) {
    const backLabel = SECTION_LABELS[tab] || "Plan";
    return html`
      <div class="los-section-header">
        ${detailHeader({
            backTab: tab || "overview",
            title: "Item not found",
            meta: `This item may have been deleted or moved out of ${backLabel}.`,
        })}
        <section class="los-card">
          <button type="button" class="btn-ghost" data-plan-detail-back="${tab || "overview"}">← Back to ${backLabel}</button>
        </section>
      </div>`;
}

function taskSubtasksCard(task, prog, subPct) {
    const subs = Array.isArray(task.subtasks) ? task.subtasks : [];
    const subPaged = paginateDetail("sub", subs, 10, "data-pd-sub-page", "Subtasks pagination");
    return html`
      <section class="los-card" aria-label="Subtasks" style="min-width:0">
        <div class="mh" style="margin-bottom:8px">
          <span class="meta"><b>Subtasks</b>${prog.total ? ` (${prog.done}/${prog.total})` : ""}</span>
          ${prog.total ? html`<span class="meta" style="font-variant-numeric:tabular-nums">${subPct}%</span>` : ""}
        </div>
        ${prog.total ? html`<div class="los-bar" style="margin-bottom:10px"><div class="los-bar-fill" style="width:${subPct}%"></div></div>` : ""}
        ${subPaged.slice.length
            ? html`<ul class="los-list" style="margin:0">
                ${subPaged.slice.map(s => html`
                  <li class="los-list-item mh">
                    <label class="chkrow" style="min-width:0">
                      <input type="checkbox" data-sub-toggle="${task.id}" data-sub-id="${s.id}"${s.done ? " checked" : ""}>
                      <span style="overflow-wrap:anywhere">${s.done ? html`<s>${s.title}</s>` : s.title}</span>
                    </label>
                    <button type="button" class="btn-ghost" data-sub-del="${task.id}" data-sub-id="${s.id}" aria-label="Remove ${s.title}">Remove</button>
                  </li>`)}
              </ul>${subPaged.pager}`
            : html`<p class="hint" style="margin:0">No subtasks yet.</p>`}
        <form class="row wrap" data-sub-add="${task.id}" style="margin-top:10px;gap:6px">
          <input name="title" placeholder="Add a step…" maxlength="120" required aria-label="New subtask for ${task.title}" style="flex:1;min-width:180px">
          <button type="submit" class="btn-ghost">+ Add step</button>
        </form>
      </section>`;
}

function taskDetailSide(linkedGoal, timestamps) {
    if (!linkedGoal && !timestamps.length) { return ""; }
    return html`
      <aside class="pd-side">
        ${linkedGoal ? html`
          <section class="los-card" aria-label="Linked goal" style="min-width:0">
            <div class="mh" style="flex-wrap:wrap;gap:6px">
              <span class="meta"><b>Linked Goal</b></span>
              <button type="button" class="btn-ghost" data-plan-detail="goals" data-plan-item="${linkedGoal.id}" style="text-align:left;max-width:100%;overflow-wrap:anywhere;white-space:normal">${planIcon("goals")}${linkedGoal.name} →</button>
            </div>
          </section>` : ""}
        ${timestamps.length ? html`
          <section class="los-card" aria-label="Activity">
            <div class="meta" style="margin-bottom:6px"><b>Activity</b></div>
            <ul class="los-list" style="margin:0">
              ${timestamps.map(([lbl, val]) => html`<li class="los-list-item mh"><span class="meta">${lbl}</span><span style="font-size:.86rem;font-variant-numeric:tabular-nums">${val}</span></li>`)}
            </ul>
          </section>` : ""}
      </aside>`;
}

function taskDetailView(task) {
    const prog = subtaskProgress(task);
    const subPct = prog.total ? Math.round((prog.done / prog.total) * 100) : 0;
    const status = task.status || "open";
    const isOpen = status === "open";
    const [statusLabel, statusTone] = TASK_STATUS_META[status] || [status, ""];
    const prio = normalizePriority(task.priority);
    const dueIso = isoDateOf(task.dueAt);
    const linkedGoal = goalById(task.goalId, gl());
    const meta = [
        dueIso ? `Due ${formatDate(dueIso)}` : "",
        task.estMinutes ? `${task.estMinutes} min` : "",
        `${PRIORITY_LABELS[prio]} priority`,
        prog.total ? `${prog.done}/${prog.total} subtasks` : "",
    ].filter(Boolean).join(" · ");
    const primaryAction = isOpen
        ? html`<button type="button" class="btn primary" data-task-complete="${task.id}">Complete</button>`
        : html`<button type="button" class="btn primary" data-task-reopen="${task.id}">Reopen</button>`;
    const overflowItems = isOpen
        ? [
            { label: "Edit", attr: "data-task-edit-toggle", value: task.id },
            { label: "Defer", attr: "data-task-defer", value: task.id },
            { label: "Make habit", attr: "data-task-to-habit", value: task.id },
            { label: "Cancel", attr: "data-task-cancel", value: task.id },
            { label: "Delete", attr: "data-task-del", value: task.id },
        ]
        : [
            { label: "Edit", attr: "data-task-edit-toggle", value: task.id },
            { label: "Reopen", attr: "data-task-reopen", value: task.id },
            { label: "Delete", attr: "data-task-del", value: task.id },
        ];
    const timestamps = [
        task.createdAt ? ["Created", fmtStamp(task.createdAt)] : null,
        dueIso ? ["Due", formatDate(dueIso)] : null,
        task.completedAt ? ["Completed", fmtStamp(task.completedAt)] : null,
        task.updatedAt && task.updatedAt !== task.createdAt ? ["Updated", fmtStamp(task.updatedAt)] : null,
    ].filter(Boolean);
    return html`
      <div class="los-section-header" style="min-width:0;max-width:100%">
        ${detailHeader({ backTab: "tasks", itemId: task.id, title: task.title || "Untitled task", badge: planStatusBadge(statusLabel, statusTone), primaryAction, overflowItems, meta })}
        <div class="pd-grid">
          <div class="pd-main">
            ${task.notes ? html`<section class="los-card" aria-label="Task notes" style="min-width:0"><div class="meta" style="margin-bottom:6px"><b>Notes</b></div><p class="desc" style="margin:0;white-space:pre-wrap;overflow-wrap:anywhere">${task.notes}</p></section>` : ""}
            ${taskSubtasksCard(task, prog, subPct)}
          </div>
          ${taskDetailSide(linkedGoal, timestamps)}
        </div>
      </div>`;
}

function goalLinkedCard(g, linkedHabits, linkedTasks) {
    const habPaged = paginateDetail("ghab", linkedHabits, 10, "data-pd-ghab-page", "Linked habits pagination");
    const taskPaged = paginateDetail("gtask", linkedTasks, 10, "data-pd-gtask-page", "Linked tasks pagination");
    return html`
      <section class="los-card" aria-label="Linked habits and tasks" style="min-width:0">
        <div class="mh" style="margin-bottom:8px;flex-wrap:wrap;gap:6px">
          <span class="meta"><b>Linked Habits</b> (${linkedHabits.length})</span>
        </div>
        ${habPaged.slice.length
            ? html`<ul class="los-list" style="margin:0">
                ${habPaged.slice.map(h => html`
                  <li class="los-list-item mh" style="flex-wrap:wrap;gap:6px;min-width:0">
                    <button type="button" class="btn-ghost" data-plan-detail="hab" data-plan-item="${h.id}"
                      style="font-weight:600;padding:2px 0;text-align:left;min-width:0;max-width:100%;overflow-wrap:anywhere;white-space:normal">
                      ${h.icon ? html`<span style="margin-right:6px" aria-hidden="true">${h.icon}</span>` : planIcon("hab")}${h.name}
                    </button>
                    <span class="meta" style="white-space:nowrap">${h.archived || h.arch ? "Archived" : `${streak(h)}d streak`}</span>
                  </li>`)}
              </ul>${habPaged.pager}`
            : html`<p class="hint" style="margin:0">No habits linked yet. Edit a habit and choose an objective under this goal.</p>`}
        <div class="mh" style="margin:14px 0 8px;flex-wrap:wrap;gap:6px">
          <span class="meta"><b>Linked Tasks</b> (${linkedTasks.length})</span>
          <button type="button" class="btn-ghost" data-goal-add-task="${g.id}">+ Add task</button>
        </div>
        ${taskPaged.slice.length
            ? html`<ul class="los-list" style="margin:0">
                ${taskPaged.slice.map(t => html`
                  <li class="los-list-item mh" style="gap:8px;min-width:0">
                    <span style="display:inline-flex;align-items:center;min-width:0;flex:1;gap:6px">
                      ${t.status === "open"
                          ? html`<button type="button" class="chk" data-task-complete="${t.id}" aria-pressed="false" aria-label="Complete ${t.title}" style="flex:0 0 auto"></button>`
                          : ""}
                      <button type="button" class="btn-ghost" data-plan-detail="tasks" data-plan-item="${t.id}"
                        style="text-align:left;padding:2px 0;min-width:0;overflow-wrap:anywhere;white-space:normal">
                        ${t.status === "completed" ? html`<s>${t.title}</s>` : t.title}
                      </button>
                    </span>
                    <span class="meta" style="flex:0 0 auto;white-space:nowrap">${t.status === "completed" ? "Done" : (t.priority || "normal")}</span>
                  </li>`)}
              </ul>${taskPaged.pager}`
            : html`<p class="hint" style="margin:0">No tasks linked yet.</p>`}
      </section>`;
}

function goalDetailSide(kbItems, recentTaskActivity, hist) {
    const hasHist = Boolean(hist.count && hist.latest);
    if (!kbItems.length && !recentTaskActivity.length && !hasHist) { return ""; }
    const kbPaged = paginateDetail("kb", kbItems, 5, "data-pd-kb-page", "Knowledge Bank pagination");
    const actPaged = paginateDetail("gact", recentTaskActivity, 5, "data-pd-gact-page", "Recent activity pagination");
    return html`
      <aside class="pd-side">
        ${kbItems.length ? html`
          <section class="los-card" aria-label="Linked Knowledge Bank ideas" style="min-width:0">
            <div class="mh" style="margin-bottom:8px"><span class="meta"><b>Knowledge Bank</b> (${kbItems.length})</span></div>
            <ul class="los-list" style="margin:0">
              ${kbPaged.slice.map(it => html`
                <li class="los-list-item" style="display:grid;gap:4px;min-width:0">
                  <div class="mh" style="flex-wrap:wrap;gap:6px">
                    <b style="font-size:.9rem;min-width:0;overflow-wrap:anywhere">${it.title || "Untitled idea"}</b>
                    ${it.stage ? planStatusBadge(it.stage, it.stage === "mastered" || it.stage === "proven" ? "active" : "") : ""}
                  </div>
                  ${it.summary ? html`<small class="muted" style="overflow-wrap:anywhere">${it.summary}</small>` : ""}
                </li>`)}
            </ul>${kbPaged.pager}
          </section>` : ""}
        ${(recentTaskActivity.length || hasHist) ? html`
          <section class="los-card" aria-label="Recent activity" style="min-width:0">
            <div class="meta" style="margin-bottom:6px"><b>Recent Activity</b>${recentTaskActivity.length ? ` (${recentTaskActivity.length})` : ""}</div>
            <ul class="los-list" style="margin:0">
              ${hasHist ? html`
                <li class="los-list-item mh" style="flex-wrap:wrap;gap:6px">
                  <span class="meta" style="overflow-wrap:anywhere">Goal updated (${hist.replacedFields.join(", ")})</span>
                  <span class="meta" style="font-variant-numeric:tabular-nums;white-space:nowrap">${fmtStamp(hist.latest.at)}</span>
                </li>` : ""}
              ${actPaged.slice.map(t => html`
                <li class="los-list-item mh" style="gap:8px;min-width:0">
                  <button type="button" class="btn-ghost" data-plan-detail="tasks" data-plan-item="${t.id}"
                    style="padding:2px 0;text-align:left;min-width:0;flex:1;overflow-wrap:anywhere;white-space:normal">
                    ${t.status === "completed" ? `Completed: ${t.title}` : `Updated: ${t.title}`}
                  </button>
                  <span class="meta" style="font-variant-numeric:tabular-nums;flex:0 0 auto;white-space:nowrap">${fmtStamp(t.completedAt || t.updatedAt)}</span>
                </li>`)}
            </ul>${actPaged.pager}
          </section>` : ""}
      </aside>`;
}

function goalDetailView(g) {
    const goals = gl();
    const col = goalColor(Math.max(0, goals.findIndex(x => x && x.id === g.id)));
    const p = goalProg(g);
    const st = g.status || "active";
    const [statusLabel, statusTone] = GOAL_STATUS_META[st] || [st, ""];
    const linkedHabits = goalLinkedHabits(g, state.habits || []);
    const linkedTasks = goalLinkedTasks(g.id, state.tasks || []);
    const openTasks = linkedTasks.filter(t => t.status === "open").length;
    const catSummary = goalCatalogSummary(g.id, normalizeDiscoverCatalog(state.settings?.discoverCatalog));
    const kbItems = (Array.isArray(state.knowledgeBank) ? state.knowledgeBank : []).filter(it => it && it.goalId === g.id);
    const meta = [
        dueText(g.due),
        `${g.obj.length} ${g.obj.length === 1 ? "objective" : "objectives"}`,
        linkedHabits.length ? `${linkedHabits.length} ${linkedHabits.length === 1 ? "habit" : "habits"}` : "",
        openTasks ? `${openTasks} open ${openTasks === 1 ? "task" : "tasks"}` : "",
        catSummary.total ? `${catSummary.done}/${catSummary.target} library` : "",
    ].filter(Boolean).join(" · ");
    const primaryAction = st === "done"
        ? html`<button type="button" class="btn primary" data-xg-resume="${g.id}">Reopen</button>`
        : html`<button type="button" class="btn primary" data-xg-done="${g.id}">Mark done</button>`;
    const overflowItems = [
        { label: "Edit goal", attr: "data-xgedit", value: g.id },
        { label: "Add task", attr: "data-goal-add-task", value: g.id },
        st === "paused" ? { label: "Resume", attr: "data-xg-resume", value: g.id } : (st === "active" ? { label: "Pause", attr: "data-xg-pause", value: g.id } : null),
        { label: ui.gArm === "g" + g.id ? "Tap again to delete" : "Delete goal", attr: "data-xgdel", value: g.id },
    ];
    const recentTaskActivity = linkedTasks.filter(t => t.completedAt || t.updatedAt).sort((a, b) => String(b.completedAt || b.updatedAt || "").localeCompare(String(a.completedAt || a.updatedAt || "")));
    const objPaged = paginateDetail("obj", g.obj, 10, "data-pd-obj-page", "Objectives pagination");
    return html`
      <div class="los-section-header" style="--c:${col};min-width:0;max-width:100%">
        ${detailHeader({ backTab: "goals", itemId: g.id, title: g.name || "Untitled goal", badge: planStatusBadge(statusLabel, statusTone), primaryAction, overflowItems, meta })}
        <div class="pd-grid">
          <div class="pd-main">
            <section class="los-card" aria-label="Goal progress" style="min-width:0">
              <div class="row" style="gap:12px;align-items:center;min-width:0">
                ${ring(p, col, 48, "gd:" + g.id)}
                <div style="flex:1;min-width:0;display:grid;gap:6px">
                  <div class="mh"><span class="meta"><b>Overall progress</b></span><span style="font-weight:600;font-variant-numeric:tabular-nums">${p}%</span></div>
                  <div class="los-bar"><div class="los-bar-fill" style="width:${p}%;background:${col}"></div></div>
                </div>
              </div>
              ${g.desc ? html`<p class="desc" style="margin:10px 0 0;white-space:pre-wrap;overflow-wrap:anywhere">${g.desc}</p>` : ""}
            </section>
            <section class="los-card" aria-label="Objectives and milestones" style="min-width:0">
              <div class="mh" style="margin-bottom:8px;flex-wrap:wrap;gap:6px"><span class="meta"><b>Objectives</b> (${g.obj.length})</span><button type="button" class="btn-ghost" data-xonew="${g.id}">+ Add objective</button></div>
              ${objPaged.slice.length ? html`<div class="los-list" style="min-width:0">${objPaged.slice.map(objCard)}</div>${objPaged.pager}` : html`<p class="hint" style="margin:0">No objectives yet. Add one you can measure.</p>`}
              ${ui.gObjNew === g.id ? html`<div style="margin-top:8px">${objForm(g)}</div>` : ""}
            </section>
            ${goalLinkedCard(g, linkedHabits, linkedTasks)}
            ${goalLinkedCatalogCard(col, catSummary, paginateDetail)}
          </div>
          ${goalDetailSide(kbItems, recentTaskActivity, goalHistorySummary(g))}
        </div>
      </div>`;
}

function habitGoalLink(h) {
    if (!h.obj) { return null; }
    for (const g of gl()) {
        if (!Array.isArray(g.obj)) { continue; }
        const o = g.obj.find(item => item && item.id === h.obj);
        if (o) { return { goal: g, obj: o }; }
    }
    return null;
}

function buildHabitLogDays(h, today) {
    const logDays = [];
    for (let i = 0; i < habitLogDays; i++) {
        const d = addDays(today, -i);
        const due = isDue(h, d);
        const done = isDone(h, d);
        const skip = skipped(h, d);
        const val = dayVal(h, d);
        let status = due ? "Missed" : "Off";
        let tone = "";
        if (done) { status = h.type === "num" && val ? `${val}${h.unit ? " " + h.unit : ""}` : "Done"; tone = "active"; }
        else if (skip) { status = "Skipped"; tone = "warn"; }
        else if (d === today && due) { status = "Due today"; }
        logDays.push({ d, status, tone, due, done, skip });
    }
    return logDays;
}

function habitActivityCard(h, today) {
    const logDays = buildHabitLogDays(h, today);
    const hlogPaged = paginateDetail("hlog", logDays, 7, "data-pd-hlog-page", "Habit activity pagination");
    const dotStrip = [...logDays].reverse().map(row => {
        const cls = row.done ? "is-done" : (row.skip ? "is-skip" : (row.due ? "is-miss" : "is-off"));
        const todayCls = row.d === today ? " is-today" : "";
        const label = `${row.d === today ? "Today" : formatDate(row.d)}: ${row.status}`;
        return html`<span class="pd-dot ${cls}${todayCls}" title="${label}" aria-label="${label}"></span>`;
    });
    return html`
      <section class="los-card pd-card" aria-label="Recent activity">
        <div class="mh" style="margin-bottom:8px;flex-wrap:wrap;gap:6px">
          <span class="meta"><b>Recent Activity</b> (last ${habitLogDays} days)</span>
          <div class="row" style="gap:4px">
            <button type="button" class="btn-ghost" data-hab-log-days="14" aria-pressed="${String(habitLogDays === 14)}" style="font-weight:${habitLogDays === 14 ? "600" : "400"}">14d</button>
            <button type="button" class="btn-ghost" data-hab-log-days="30" aria-pressed="${String(habitLogDays === 30)}" style="font-weight:${habitLogDays === 30 ? "600" : "400"}">30d</button>
          </div>
        </div>
        <div class="pd-dots" role="img" aria-label="Consistency strip for the last ${habitLogDays} days">${dotStrip}</div>
        <ul class="los-list" style="margin:0">
          ${hlogPaged.slice.map(row => html`<li class="los-list-item mh"><span style="font-size:.86rem;font-variant-numeric:tabular-nums">${row.d === today ? "Today" : formatDate(row.d)}</span>${planStatusBadge(row.status, row.tone)}</li>`)}
        </ul>${hlogPaged.pager}
      </section>`;
}

function habitDetailSide(h, link) {
    const linkedLib = normalizeDiscoverCatalog(state.settings?.discoverCatalog).filter(it => it.linkedHabitId === h.id);
    const hasDetails = Boolean(h.desc || h.cue || h.target || h.tiny || hasSlots(h));
    if (!hasDetails && !link && !linkedLib.length) { return ""; }
    return html`
      <aside class="pd-side">
        ${hasDetails ? html`
          <section class="los-card pd-card" aria-label="Schedule and details">
            <div class="meta" style="margin-bottom:6px"><b>Details</b></div>
            ${h.desc ? html`<p class="desc" style="margin:0 0 8px;white-space:pre-wrap;overflow-wrap:anywhere">${h.desc}</p>` : ""}
            <ul class="los-list" style="margin:0">
              ${h.cue ? html`<li class="los-list-item mh" style="flex-wrap:wrap;gap:6px"><span class="meta">Cue</span><span style="overflow-wrap:anywhere">${h.cue}</span></li>` : ""}
              ${h.target ? html`<li class="los-list-item mh" style="flex-wrap:wrap;gap:6px"><span class="meta">Target</span><span>${h.target}${h.unit ? " " + h.unit : ""}</span></li>` : ""}
              ${h.tiny ? html`<li class="los-list-item mh" style="flex-wrap:wrap;gap:6px"><span class="meta">Small step</span><span>${h.tiny}${h.unit ? " " + h.unit : ""}</span></li>` : ""}
              ${hasSlots(h) ? html`<li class="los-list-item mh" style="flex-wrap:wrap;gap:6px"><span class="meta">Sessions</span><span style="overflow-wrap:anywhere">${h.slots.map(s => (s && typeof s === "object" ? s.name : s)).filter(Boolean).join(", ")}</span></li>` : ""}
            </ul>
          </section>` : ""}
        ${link ? html`<section class="los-card pd-card" aria-label="Linked goal"><div class="mh" style="flex-wrap:wrap;gap:6px"><span class="meta"><b>Supports Goal</b></span><button type="button" class="btn-ghost pd-link-btn" data-plan-detail="goals" data-plan-item="${link.goal.id}">${planIcon("goals")}${link.goal.name} · ${link.obj.name} →</button></div></section>` : ""}
        ${linkedLib.length ? html`
          <section class="los-card pd-card" aria-label="Linked Discover library items">
            <div class="mh" style="margin-bottom:6px;flex-wrap:wrap;gap:6px"><span class="meta"><b>Linked Library</b> (${linkedLib.length})</span><button type="button" class="btn-ghost pd-link-btn" data-view="discover">Discover →</button></div>
            <ul class="los-list" style="margin:0">
              ${linkedLib.map(it => html`<li class="los-list-item mh" style="flex-wrap:wrap;gap:6px"><button type="button" class="btn-ghost pd-link-btn" data-disc-detail="${it.id}">${discoverIcon(it.type)}<b>${it.title}</b> <span class="meta">· ${catalogTypeMeta(it.type).singular}${it.progress ? ` · ${it.progress}` : ""}</span> →</button><span class="los-badge${it.status === "ongoing" ? " los-badge-active" : ""}">${it.status}</span></li>`)}
            </ul>
          </section>` : ""}
      </aside>`;
}

function habitDetailView(h) {
    const today = TODAY();
    const isArch = Boolean(h.archived || h.arch);
    const isGroup = h.type === "group";
    const s14 = stats(h, addDays(today, -13), today);
    const s30 = stats(h, addDays(today, -29), today);
    const unit = isWeekly(h) ? "w" : "d";
    const cat = (state.cats || []).find(c => c.id === h.cat);
    const isEditing = ui.editing === h.id;
    const badge = isArch ? planStatusBadge("Archived", "") : (h.tier === "anchor" ? planStatusBadge("Anchor", "active") : (h.tier === "optional" ? planStatusBadge("Optional", "") : ""));
    const meta = [
        typeLabel(h),
        !isGroup ? freqLabel(h) : "",
        cat ? cat.name : "",
        h.by && !hasSlots(h) && periodOf(h.by) ? `by ${periodOf(h.by).name.toLowerCase()}` : "",
    ].filter(Boolean).join(" · ");
    const primaryAction = !isGroup && !isArch
        ? html`<button type="button" class="btn primary" data-hab-toggle-today="${h.id}">${isDone(h, today) ? "Done today ✓" : "Check in"}</button>`
        : "";
    const overflowItems = [
        { label: isEditing ? "Close editor" : "Edit", attr: "data-edit", value: h.id },
        nearEnd(h) ? { label: "Add 66 days", attr: "data-extend", value: h.id } : null,
        { label: isArch ? "Restore" : "Archive", attr: "data-arch", value: h.id },
        { label: ui.armed === h.id ? "Tap again to delete" : "Delete", attr: "data-rm", value: h.id },
    ];
    return html`
      <div class="los-section-header">
        ${detailHeader({ backTab: "hab", itemId: h.id, icon: h.icon || "", title: h.name || "Untitled habit", badge, primaryAction, overflowItems, meta })}
        <div class="pd-grid">
          <div class="pd-main">
            ${isEditing ? html`<section class="los-card" aria-label="Edit habit">${editPanel(h)}</section>` : ""}
            <section class="los-card pd-card" aria-label="Habit metrics">
              <div class="pd-metrics">
                <div class="pd-metric"><div class="pd-metric-val">${streak(h)}${unit}</div><div class="meta">Streak</div></div>
                <div class="pd-metric"><div class="pd-metric-val">${longest(h)}${unit}</div><div class="meta">Best</div></div>
                <div class="pd-metric"><div class="pd-metric-val">${s14.el ? pct(s14.dn, s14.el) : 0}%</div><div class="meta">14 days</div></div>
                <div class="pd-metric"><div class="pd-metric-val">${s30.el ? pct(s30.dn, s30.el) : 0}%</div><div class="meta">30 days</div></div>
              </div>
              ${nearEnd(h) ? html`<p class="meta" style="margin:8px 0 0">⚠ ${leftText(h)}</p>` : ""}
            </section>
            ${!isGroup ? habitActivityCard(h, today) : ""}
          </div>
          ${habitDetailSide(h, habitGoalLink(h))}
        </div>
      </div>`;
}

function promiseStakesCard(p, consequenceText, target) {
    const ev = p.evidenceSnapshot && typeof p.evidenceSnapshot === "object" ? p.evidenceSnapshot : null;
    return html`
      <section class="los-card pd-card" aria-label="Stakes and consequence">
        <div class="meta" style="margin-bottom:6px"><b>Stakes & Consequence</b></div>
        <p class="desc" style="margin:0">If missed: <b>${consequenceText}</b>. Rough, grief, breakup, or illness days are always protected.</p>
        ${ev ? html`
          <div class="pd-metrics" style="margin-top:10px">
            <div class="pd-metric"><div class="pd-metric-val">${ev.baselineEffort ?? 0}</div><div class="meta">Baseline effort</div></div>
            <div class="pd-metric"><div class="pd-metric-val">${ev.maxTarget ?? target}</div><div class="meta">Evidence cap</div></div>
            <div class="pd-metric"><div class="pd-metric-val" style="text-transform:capitalize">${ev.evidenceLevel || "starter"}</div><div class="meta">Evidence (${ev.sampleSize ?? 0}d)</div></div>
          </div>` : ""}
      </section>`;
}

function promiseDetailHistory(p, statusLabel) {
    return [
        p.createdAt ? ["Created", fmtStamp(p.createdAt)] : null,
        p.startDate ? ["Started", formatDate(p.startDate)] : null,
        p.lastLoggedDate ? ["Last check-in", formatDate(p.lastLoggedDate)] : null,
        p.endDate ? ["Target end", formatDate(p.endDate)] : null,
        p.evaluatedAt ? ["Evaluated", fmtStamp(p.evaluatedAt)] : null,
        ["Status", statusLabel],
    ].filter(Boolean);
}

function promiseDetailView(p) {
    const vm = buildLifeOsViewModel();
    const status = p.status || "active";
    const [statusLabel, statusTone] = PROMISE_STATUS_META[status] || [status, ""];
    const progress = Number(p.progress || 0);
    const target = Math.max(1, Number(p.target || 1));
    const pctDone = Math.min(100, Math.round((progress / target) * 100));
    const periodDays = Number(p.periodDays || 1);
    const isActive = status === "active";
    const isFull = progress >= target;
    const loggedToday = periodDays > 1 && target <= periodDays && p.lastLoggedDate === vm.today;
    const meta = [
        `${progress}/${target} completed`,
        `${periodDays}d window`,
        p.endDate ? (isActive ? `Due ${formatDate(p.endDate)}` : `Ended ${formatDate(p.endDate)}`) : "",
    ].filter(Boolean).join(" · ");
    const primaryAction = isActive
        ? (isFull ? html`<button type="button" class="btn primary" data-los-eval-promise="${p.id}">Complete</button>` : html`<button type="button" class="btn primary" data-los-log-promise="${p.id}"${isFull || loggedToday ? " disabled" : ""}>${loggedToday ? "Logged today" : "+1 Check in"}</button>`)
        : "";
    const overflowItems = isActive
        ? [{ label: isFull ? "Complete" : "Evaluate", attr: "data-los-eval-promise", value: p.id }, { label: "Cancel", attr: "data-los-cancel-promise", value: p.id }]
        : (status !== "archived" ? [{ label: "Archive", attr: "data-los-arch-promise", value: p.id }] : []);
    const consequenceText = p.consequenceLabel || (p.consequenceType === "timer_freeze" ? "1-day timer freeze" : "7-day new-habit cooldown");
    const history = promiseDetailHistory(p, statusLabel);
    return html`
      <div class="los-section-header" style="min-width:0;max-width:100%">
        ${detailHeader({ backTab: "promises", itemId: p.id, title: p.title || "Untitled promise", badge: planStatusBadge(statusLabel, statusTone), primaryAction, overflowItems, meta })}
        <div class="pd-grid">
          <div class="pd-main">
            <section class="los-card pd-card" aria-label="Promise progress">
              <div class="mh" style="margin-bottom:6px"><span class="meta"><b>Progress</b> (${progress}/${target} in ${periodDays} days)</span><span style="font-weight:600;font-variant-numeric:tabular-nums">${pctDone}%</span></div>
              <div class="los-bar"><div class="los-bar-fill" style="width:${pctDone}%"></div></div>
            </section>
            ${promiseStakesCard(p, consequenceText, target)}
          </div>
          <aside class="pd-side">
            <section class="los-card pd-card" aria-label="Promise history">
              <div class="meta" style="margin-bottom:6px"><b>History</b></div>
              <ul class="los-list" style="margin:0">
                ${history.map(([lbl, val]) => html`<li class="los-list-item mh"><span class="meta">${lbl}</span><span style="font-size:.86rem;font-variant-numeric:tabular-nums">${val}</span></li>`)}
              </ul>
            </section>
          </aside>
        </div>
      </div>`;
}

export function planDetailView({ tab, id }) {
    if (!tab || !id) { return notFoundView(tab); }
    const nextKey = `${tab}:${id}`;
    if (nextKey !== lastDetailKey) {
        lastDetailKey = nextKey;
        for (const k of Object.keys(detailPages)) { delete detailPages[k]; }
        resetGoalCatalogFilter();
    }
    let body = "";
    if (tab === "tasks") {
        const t = (state.tasks || []).find(x => x && x.id === id);
        if (t) { body = taskDetailView(t); }
    } else if (tab === "goals") {
        const g = gl().find(x => x && x.id === id);
        if (g) { body = goalDetailView(g); }
    } else if (tab === "hab") {
        const h = (state.habits || []).find(x => x && x.id === id);
        if (h) { body = habitDetailView(h); }
    } else if (tab === "promises") {
        const p = (state.promises || []).find(x => x && x.id === id);
        if (p) { body = promiseDetailView(p); }
    }
    if (!body) { return notFoundView(tab); }
    const step = siblingStep(tab, id);
    const footerNav = step ? bottomPager({
        label: SECTION_LABELS[tab] || "items",
        index: step.index,
        total: step.total,
        prevAttrs: `data-pd-step="prev" data-plan-detail="${tab}" data-plan-item="${step.prevId}"`,
        nextAttrs: `data-pd-step="next" data-plan-detail="${tab}" data-plan-item="${step.nextId}"`,
        prevTitle: step.prevTitle,
        nextTitle: step.nextTitle,
        hasPrev: Boolean(step.prevId),
        hasNext: Boolean(step.nextId),
    }) : "";
    return html`<div class="pd-shell"${step ? html` data-pd-swipe` : ""}>${body}${footerNav}</div>`;
}

/* Single-attribute handlers for overflowMenu items and detail actions */
onAction("data-task-defer", el => {
    const id = el.dataset.taskDefer;
    if (!id) { return; }
    const res = dispatch("tasks/update", { id, patch: { status: "deferred" } });
    if (res?.ok) { toast("Task deferred.", false, { tone: "warn" }); render(); }
    else if (res?.error) { toast(res.error, false, { tone: "err" }); }
});

onAction("data-task-cancel", el => {
    const id = el.dataset.taskCancel;
    if (!id) { return; }
    const res = dispatch("tasks/update", { id, patch: { status: "cancelled" } });
    if (res?.ok) { toast("Task cancelled.", false, { tone: "warn" }); render(); }
    else if (res?.error) { toast(res.error, false, { tone: "err" }); }
});

onAction("data-task-reopen", el => {
    const id = el.dataset.taskReopen;
    if (!id) { return; }
    const res = dispatch("tasks/update", { id, patch: { status: "open" } });
    if (res?.ok) { toast("Task reopened.", false, { tone: "ok" }); render(); }
    else if (res?.error) { toast(res.error, false, { tone: "err" }); }
});

onAction("data-xg-done", el => {
    const id = el.dataset.xgDone;
    if (!id) { return; }
    setGoalStatus(id, "done");
    burstConfetti(el, { intensity: "milestone" });
    toast("Goal completed!", false, { tone: "ok" });
});

onAction("data-xg-pause", el => {
    const id = el.dataset.xgPause;
    if (!id) { return; }
    setGoalStatus(id, "paused");
    toast("Goal paused.");
});

onAction("data-xg-resume", el => {
    const id = el.dataset.xgResume;
    if (!id) { return; }
    setGoalStatus(id, "active");
    toast("Goal resumed.", false, { tone: "ok" });
});

onAction("data-hab-toggle-today", (el, e) => {
    e?.stopPropagation?.();
    const id = el.dataset.habToggleToday;
    if (!id) { return; }
    openCheckInDialog({ kind: "habit", id });
});

onAction("data-hab-log-days", el => {
    habitLogDays = Number(el.dataset.habLogDays) === 30 ? 30 : 14;
    detailPages.hlog = 1;
    render();
});

for (const [key, attr, prop] of [
    ["sub", "data-pd-sub-page", "pdSubPage"],
    ["obj", "data-pd-obj-page", "pdObjPage"],
    ["ghab", "data-pd-ghab-page", "pdGhabPage"],
    ["gtask", "data-pd-gtask-page", "pdGtaskPage"],
    ["gcat", "data-pd-gcat-page", "pdGcatPage"],
    ["kb", "data-pd-kb-page", "pdKbPage"],
    ["gact", "data-pd-gact-page", "pdGactPage"],
    ["hlog", "data-pd-hlog-page", "pdHlogPage"],
]) {
    onAction(attr, el => {
        detailPages[key] = Math.max(1, Number(el.dataset[prop]) || 1);
        render();
    });
}

onSwipe("[data-pd-swipe]", {
    onLeft: el => el.querySelector("[data-pd-step='next']:not(:disabled)")?.click(),
    onRight: el => el.querySelector("[data-pd-step='prev']:not(:disabled)")?.click(),
});
