import { state } from "#domain/state.js";
import { gl } from "#domain/goals-logic.js";
import { buildNewHabit, newHabitFields, startWindow } from "#domain/habits.js";
import { PLAN_KINDS } from "#domain/plan-agenda.js";
import { normalizePriority } from "#domain/tasks.js";
import { TODAY } from "#domain/time-math.js";

import { dispatch } from "#application/dispatcher.js";
import { addGoal, editGoal } from "#application/goals-commands.js";
import { addHabit } from "#application/habit-commands.js";

import { openCoachChat } from "#ui/chat.js";
import { closeActiveFormDialog, openFormDialog } from "#ui/kit/dialog.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onChange, onSubmit, render } from "#ui/kit/ui-kit.js";
import { TIERS, categoryOptions, goalFields, objectiveOptionGroups, planKindMeta, promiseFields, taskFields } from "./plan-fields.js";
import { planIcon } from "./plan-icons.js";

/* plan-creator.js: Smooth, zero-flash DRY modal composer for creating AND editing Plan items
   (Task, Habit, Goal, Promise). Reuses shared fields from plan-fields.js and updates #upc-root in place. */

let creatorState = {
    mode: "create",
    editId: "",
    step: 1,
    kind: "task",
    title: "",
    defaultGoalId: "",
    defaultDue: "",
    onCreated: null,
};

function stepIndicator() {
    if (creatorState.mode === "edit") { return ""; }
    const s = creatorState.step;
    return html`
      <div class="row" role="navigation" aria-label="Plan creation steps" style="gap:8px;align-items:center">
        <button type="button" class="btn-ghost" data-upc-step="1" aria-current="${s === 1 ? "step" : "false"}" style="font-size:.82rem;font-weight:${s === 1 ? "600" : "400"}">1. Type</button>
        <span class="meta" aria-hidden="true">→</span>
        <button type="button" class="btn-ghost" data-upc-step="2" aria-current="${s === 2 ? "step" : "false"}" style="font-size:.82rem;font-weight:${s === 2 ? "600" : "400"}">2. Details</button>
      </div>`;
}

function renderHabitFields(title) {
    const w = startWindow();
    const oo = objectiveOptionGroups();
    return html`
      <div class="los-form-panel" style="display:grid;gap:8px">
        <label class="note" for="upc-title">Habit name</label>
        <input id="upc-title" name="title" maxlength="60" required value="${title}" placeholder="e.g. Read 20 pages">
        <div class="cols">
          <div>
            <label class="note" for="upc-cat">Category</label>
            <select id="upc-cat" name="cat">${categoryOptions()}</select>
          </div>
          <div>
            <label class="note" for="upc-tier">Priority tier</label>
            <select id="upc-tier" name="tier">
              ${TIERS.map(([v, l]) => html`<option value="${v}"${v === "growth" ? " selected" : ""}>${l}</option>`)}
            </select>
          </div>
        </div>
        <label class="note" for="upc-htype">Tracking type</label>
        <select id="upc-htype" name="type" data-upc-htype>
          <option value="yes">Yes or no</option>
          <option value="num">A number (minutes, pages, glasses…)</option>
          <option value="time">A time of day (wake up, meals…)</option>
          <option value="group">Group (checklist of sub-habits)</option>
        </select>
        <div class="cols" id="upc-numopts" hidden>
          <div>
            <label class="note" for="upc-unit">Unit</label>
            <input id="upc-unit" name="unit" maxlength="14" placeholder="e.g. minutes">
          </div>
          <div>
            <label class="note" for="upc-target">Daily goal (optional)</label>
            <input id="upc-target" name="goal" type="number" min="0" step="any" inputmode="decimal" placeholder="e.g. 20">
          </div>
        </div>
        <div id="upc-timeopts" hidden>
          <label class="note" for="upc-time">On or before (optional)</label>
          <input id="upc-time" name="time" type="time">
        </div>
        <label class="note" for="upc-cue">Cue trigger (optional)</label>
        <input id="upc-cue" name="cue" maxlength="140" placeholder="After I make coffee, I will…">
        <div class="cols">
          <div id="upc-sdwrap">
            <label class="note" for="upc-start">Start date</label>
            <input id="upc-start" name="start" type="date" value="${TODAY()}" min="${w.min}" max="${w.max}">
          </div>
          ${oo.length ? html`
          <div>
            <label class="note" for="upc-obj">Supports objective</label>
            <select id="upc-obj" name="obj"><option value="">None</option>${oo}</select>
          </div>` : ""}
        </div>
      </div>`;
}

function renderStepOne() {
    const kind = creatorState.kind;
    return html`
      <form id="upc-step1-form" class="upc-stage" novalidate style="display:grid;gap:12px">
        <p class="meta" style="margin:0">Choose what kind of plan you want to create.</p>
        <div class="cols" role="radiogroup" aria-label="Plan type" style="gap:8px">
          ${PLAN_KINDS.map(k => html`
            <button type="button" class="los-form-panel upc-kind-card${k.id === kind ? " on" : ""}" data-upc-kind="${k.id}" role="radio" aria-checked="${String(k.id === kind)}" style="text-align:left;cursor:pointer;gap:4px;padding:12px;border-width:${k.id === kind ? "2px" : "1px"}">
              <span class="row" style="justify-content:space-between;align-items:center;gap:6px">
                <span style="font-weight:600;font-size:.92rem">${planIcon(k.id)}${k.label}</span>
                <span class="los-badge${k.id === kind ? " los-badge-active" : ""}">${k.short}</span>
              </span>
              <span class="meta" style="font-size:.78rem;line-height:1.35">${k.summary}</span>
            </button>`)}
        </div>
        <div class="los-form-panel">
          <label class="note" for="upc-title-seed">Name it now (optional)</label>
          <input id="upc-title-seed" name="title" maxlength="120" value="${creatorState.title}" placeholder="e.g. Read 20 pages, Submit draft, Pass exam…">
        </div>
        <div class="row wrap" style="justify-content:space-between;align-items:center;gap:8px">
          <button type="button" class="btn-ghost" data-upc-coach>✨ Ask Coach</button>
          <div class="row" style="gap:8px">
            <button type="button" class="btn-ghost" data-upc-cancel>Cancel</button>
            <button type="submit" class="btn primary">Next →</button>
          </div>
        </div>
      </form>`;
}

function renderStepTwo() {
    const kind = creatorState.kind;
    const isEdit = creatorState.mode === "edit";
    const meta = planKindMeta(kind);
    const editTask = isEdit && kind === "task" ? (state.tasks || []).find(t => t && t.id === creatorState.editId) : null;
    const editGoal = isEdit && kind === "goal" ? gl().find(g => g && g.id === creatorState.editId) : null;

    const fields = kind === "habit"
        ? renderHabitFields(creatorState.title)
        : kind === "goal"
            ? html`<div class="los-form-panel">${goalFields({ prefix: "upc", name: editGoal ? editGoal.name : creatorState.title, desc: editGoal ? editGoal.desc || "" : "", due: editGoal ? editGoal.due || "" : creatorState.defaultDue, nameAttr: "title" })}</div>`
            : kind === "promise"
                ? html`<div class="los-form-panel">${promiseFields({ idPrefix: "upc", title: creatorState.title, periodAttr: "data-upc-period" })}</div>`
                : html`<div class="los-form-panel">${taskFields({
                    idPrefix: "upc",
                    title: editTask ? editTask.title : creatorState.title,
                    priority: editTask ? editTask.priority : "normal",
                    estMinutes: editTask ? (editTask.estMinutes || "") : "",
                    dueAt: editTask ? (editTask.dueAt || "") : creatorState.defaultDue,
                    goalId: editTask ? (editTask.goalId || "") : creatorState.defaultGoalId,
                    notes: editTask ? (editTask.notes || "") : "",
                    showNotes: true,
                })}</div>`;

    return html`
      <form id="upc-form" class="upc-stage" novalidate style="display:grid;gap:12px">
        ${isEdit ? "" : html`
        <div class="los-form-panel row" style="justify-content:space-between;align-items:center;padding:8px 12px">
          <span>${meta.icon} <b>${meta.label}</b> · <span class="meta">${meta.short}</span></span>
          <button type="button" class="btn-ghost" data-upc-step="1">Change</button>
        </div>`}
        ${fields}
        <p class="err" id="upc-err" role="alert" hidden></p>
        <div class="row wrap" style="justify-content:space-between;align-items:center;gap:8px">
          ${isEdit ? html`<button type="button" class="btn-ghost" data-upc-cancel>Cancel</button>` : html`<button type="button" class="btn-ghost" data-upc-step="1">← Back</button>`}
          <div class="row" style="gap:8px">
            ${isEdit ? "" : html`<button type="button" class="btn-ghost" data-upc-coach>✨ Coach</button>`}
            <button type="submit" class="btn primary">${isEdit ? `Save ${meta.label}` : `Create ${meta.label}`}</button>
          </div>
        </div>
      </form>`;
}

function renderDialogBody() {
    return html`
      <div style="display:grid;gap:12px">
        ${stepIndicator()}
        ${creatorState.step === 1 ? renderStepOne() : renderStepTwo()}
      </div>`;
}

function syncRootInPlace({ focus = "" } = {}) {
    const root = document.getElementById("upc-root");
    if (!root) { return false; }
    // html-safe: renderDialogBody() uses the escaped html`` tagged template helper.
    root.innerHTML = renderDialogBody();
    const stage = root.querySelector(".upc-stage");
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (stage && typeof stage.animate === "function" && !reduced) {
        stage.animate(
            [{ opacity: 0.2, transform: "translateY(6px)" }, { opacity: 1, transform: "translateY(0)" }],
            { duration: 180, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
        );
    }
    if (focus) {
        const target = root.querySelector(focus);
        if (target && typeof target.focus === "function") {
            try { target.focus({ preventScroll: true }); } catch { /* noop */ }
        }
    }
    return true;
}

function showCreatorError(msg) {
    const el = document.getElementById("upc-err");
    if (!el) { return; }
    el.textContent = msg || "";
    el.hidden = !msg;
}

function captureCurrentTitle() {
    const activeTitle = document.getElementById("upc-title") || document.getElementById("upc-title-seed");
    if (activeTitle) {
        creatorState.title = activeTitle.value || "";
    }
}

function updateKindSelectionInPlace(nextKind) {
    creatorState.kind = nextKind;
    const root = document.getElementById("upc-root");
    if (!root) { return; }
    root.querySelectorAll(".upc-kind-card").forEach(btn => {
        const active = btn.dataset.upcKind === nextKind;
        btn.classList.toggle("on", active);
        btn.setAttribute("aria-checked", String(active));
        btn.style.borderWidth = active ? "2px" : "1px";
        btn.querySelector(".los-badge")?.classList.toggle("los-badge-active", active);
    });
}

function goToStep(step) {
    captureCurrentTitle();
    creatorState.step = step === 2 ? 2 : 1;
    syncRootInPlace({ focus: creatorState.step === 2 ? "#upc-title" : "#upc-title-seed" });
}

function handleCreatorSubmit(fd) {
    const kind = creatorState.kind;
    const isEdit = creatorState.mode === "edit";
    const title = String(fd.get("title") || "").trim();
    if (!title) {
        showCreatorError(`Enter a ${kind} title first.`);
        (document.getElementById("upc-title") || document.getElementById("upc-name"))?.focus();
        return;
    }

    let created = null;
    if (kind === "task") {
        const estRaw = Number(fd.get("estMinutes"));
        const dueRaw = String(fd.get("dueAt") || "").trim();
        const data = {
            title,
            notes: String(fd.get("notes") || "").trim(),
            priority: normalizePriority(String(fd.get("priority") || "normal")),
            estMinutes: Number.isFinite(estRaw) && estRaw > 0 ? estRaw : null,
            dueAt: dueRaw ? `${dueRaw}T23:59:59` : null,
            goalId: String(fd.get("goalId") || "").trim() || null,
        };
        const res = isEdit
            ? dispatch("tasks/update", { id: creatorState.editId, patch: data })
            : dispatch("tasks/create", data);
        if (!res?.ok) { showCreatorError(res?.error || "Could not save task."); return; }
        created = { kind: "task", item: res.task };
        toast(isEdit ? "Task updated." : "Task added.", false, { tone: "ok" });
    } else if (kind === "habit") {
        const type = String(fd.get("type") || "yes");
        const f = newHabitFields(type);
        const made = buildNewHabit({
            name: title,
            type,
            cat: String(fd.get("cat") || state.cats?.[0]?.id || "health"),
            start: f.startDate ? String(fd.get("start") || TODAY()) : "",
            unit: String(fd.get("unit") || ""),
            goal: parseFloat(String(fd.get("goal") || "")),
            time: String(fd.get("time") || ""),
        });
        if (made.error) { showCreatorError(made.error); return; }
        const tier = String(fd.get("tier") || "growth");
        if (["anchor", "growth", "optional"].includes(tier)) { made.habit.tier = tier; }
        const cue = String(fd.get("cue") || "").trim();
        if (cue) { made.habit.cue = cue.slice(0, 140); }
        const obj = String(fd.get("obj") || "").trim();
        if (obj && type !== "group") { made.habit.obj = obj; }
        addHabit(made.habit);
        created = { kind: "habit", item: made.habit };
        toast("Habit added.", false, { tone: "ok" });
    } else if (kind === "goal") {
        const data = { name: title, desc: String(fd.get("desc") || ""), due: String(fd.get("due") || "") };
        const res = isEdit ? editGoal(creatorState.editId, data) : addGoal(data);
        if (!res?.ok) { showCreatorError(res?.error || "Could not save goal."); return; }
        created = { kind: "goal", item: res.goal };
        toast(isEdit ? "Goal updated." : "Goal added.", false, { tone: "ok" });
    } else if (kind === "promise") {
        const res = dispatch("promises/create", {
            title,
            target: Number(fd.get("target") || 1),
            periodDays: Number(fd.get("periodDays") || 7),
            consequenceType: String(fd.get("consequenceType") || "habit_cooldown"),
            consentAcknowledged: fd.get("consent") === "on",
        });
        if (!res?.ok) { showCreatorError(res?.error || "Could not create promise."); return; }
        created = { kind: "promise", item: res.promise };
        toast("Promise created.", false, { tone: "ok" });
    }

    const cb = creatorState.onCreated;
    creatorState.title = "";
    closeActiveFormDialog();
    if (typeof cb === "function" && created) { cb(created); }
    render();
}

onAction("data-upc-kind", el => {
    const nextKind = el.dataset.upcKind;
    if (!PLAN_KINDS.some(k => k.id === nextKind)) { return; }
    updateKindSelectionInPlace(nextKind);
});

onAction("data-upc-step", el => {
    goToStep(Number(el.dataset.upcStep) || 1);
});

onAction("data-upc-period", el => {
    const pEl = document.getElementById("upc-period");
    if (pEl) { pEl.value = String(Number(el.dataset.upcPeriod) || 7); }
});

onAction("data-upc-cancel", () => {
    closeActiveFormDialog();
});

onAction("data-upc-coach", () => {
    closeActiveFormDialog();
    openCoachChat();
});

onChange("data-upc-htype", el => {
    const root = document.getElementById("upc-root");
    if (!root) { return; }
    const f = newHabitFields(el.value);
    const num = root.querySelector("#upc-numopts");
    const tim = root.querySelector("#upc-timeopts");
    const sd = root.querySelector("#upc-sdwrap");
    if (num) { num.hidden = !f.numeric; }
    if (tim) { tim.hidden = !f.timed; }
    if (sd) { sd.hidden = !f.startDate; }
});

onSubmit("upc-step1-form", () => {
    goToStep(2);
});

onSubmit("upc-form", form => {
    handleCreatorSubmit(new FormData(form));
});

function getActiveRoot() {
    const root = document.getElementById("upc-root");
    if (!root) { return null; }
    const dlg = root.closest?.("dialog");
    if (dlg && (dlg.classList?.contains("leaving") || (typeof dlg.showModal === "function" && !dlg.open))) {
        return null;
    }
    return root;
}

export function openPlanCreator({ kind = "task", step = 1, title = "", defaultGoalId = "", defaultDue = "", onCreated = null } = {}) {
    creatorState = {
        mode: "create",
        editId: "",
        step: step === 2 ? 2 : 1,
        kind: PLAN_KINDS.some(k => k.id === kind) ? kind : "task",
        title: String(title || ""),
        defaultGoalId: String(defaultGoalId || ""),
        defaultDue: String(defaultDue || ""),
        onCreated: typeof onCreated === "function" ? onCreated : null,
    };
    const root = getActiveRoot();
    if (root) {
        syncRootInPlace({ focus: creatorState.step === 2 ? "#upc-title" : "#upc-title-seed" });
        return;
    }
    openFormDialog({
        title: "New plan",
        bodyHtml: html`<div id="upc-root">${renderDialogBody()}</div>`,
        focusSelector: creatorState.step === 2 ? "#upc-title" : "#upc-title-seed",
    });
}

export function openPlanEditor({ kind = "task", id = "", onSaved = null } = {}) {
    if (!id || (kind !== "task" && kind !== "goal")) { return; }
    const meta = planKindMeta(kind);
    creatorState = {
        mode: "edit",
        editId: String(id),
        step: 2,
        kind,
        title: "",
        defaultGoalId: "",
        defaultDue: "",
        onCreated: typeof onSaved === "function" ? onSaved : null,
    };
    const root = getActiveRoot();
    if (root) {
        syncRootInPlace({ focus: kind === "goal" ? "#upc-name" : "#upc-title" });
        return;
    }
    openFormDialog({
        title: `Edit ${meta.label}`,
        bodyHtml: html`<div id="upc-root">${renderDialogBody()}</div>`,
        focusSelector: kind === "goal" ? "#upc-name" : "#upc-title",
    });
}
