import { state } from "#domain/state.js";
import { gl } from "#domain/goals-logic.js";
import { PLAN_KINDS } from "#domain/plan-agenda.js";
import { TASK_PRIORITIES, normalizePriority } from "#domain/tasks.js";
import { html } from "#ui/kit/template.js";

/* plan-fields.js: Single DRY source of shared form fields and metadata
   for Tasks, Habits, Goals, and Promises across inline forms and the unified modal. */

export const PRIORITY_LABELS = { high: "High", normal: "Normal", low: "Low" };
export const TIERS = [["anchor", "Anchor (essential)"], ["growth", "Growth (default)"], ["optional", "Optional"]];
export const PERIOD_PILLS = [3, 7, 14, 30];

export function planKindMeta(kind) {
    return PLAN_KINDS.find(k => k.id === kind) || PLAN_KINDS[0];
}

export function taskPrioritySelect(cur = "normal", { id = "", name = "priority", ariaLabel = "Task priority" } = {}) {
    const val = normalizePriority(cur);
    return html`<select${id ? html` id="${id}"` : ""} name="${name}" aria-label="${ariaLabel}">${TASK_PRIORITIES.map(p => html`<option value="${p}"${val === p ? " selected" : ""}>${PRIORITY_LABELS[p]}</option>`)}</select>`;
}

export function taskGoalSelect(cur = "", { id = "", name = "goalId", ariaLabel = "Link to goal" } = {}) {
    const goals = gl().filter(g => g && (g.status !== "done" || g.id === cur));
    if (!goals.length) { return ""; }
    return html`<select${id ? html` id="${id}"` : ""} name="${name}" aria-label="${ariaLabel}"><option value="">No linked goal</option>${goals.map(g => html`<option value="${g.id}"${cur === g.id ? " selected" : ""}>${g.name}</option>`)}</select>`;
}

export function objectiveOptionGroups(cur = "") {
    return gl().filter(g => g && Array.isArray(g.obj) && g.obj.length).map(g =>
        html`<optgroup label="${g.name}">${g.obj.map(o => html`<option value="${o.id}"${o.id === cur ? " selected" : ""}>${o.name}</option>`)}</optgroup>`
    );
}

export function hasSelectableGoals(cur = "") {
    return gl().some(g => g && (g.status !== "done" || g.id === cur));
}

export function taskFields({
    idPrefix = "tsk",
    title = "",
    priority = "normal",
    estMinutes = "",
    dueAt = "",
    goalId = "",
    notes = "",
    showNotes = true,
    titlePlaceholder = "e.g. Outline next week's sprint",
    ariaSuffix = "",
} = {}) {
    const gSel = taskGoalSelect(goalId, {
        id: `${idPrefix}-goal`,
        ariaLabel: ariaSuffix ? `Link to goal ${ariaSuffix}` : "Link to goal",
    });
    const dueIso = typeof dueAt === "string" && /^\d{4}-\d{2}-\d{2}/.test(dueAt) ? dueAt.slice(0, 10) : "";
    const pSel = taskPrioritySelect(priority, {
        id: `${idPrefix}-priority`,
        ariaLabel: ariaSuffix ? `Task priority ${ariaSuffix}` : "Task priority",
    });
    return html`
      <div style="display:grid;gap:8px">
        <div>
          <label class="note" for="${idPrefix}-title">Task title</label>
          <input id="${idPrefix}-title" name="title" maxlength="120" required value="${title}" placeholder="${titlePlaceholder}" aria-label="${ariaSuffix ? `Task title ${ariaSuffix}` : "Task title"}">
        </div>
        <div class="cols">
          <div>
            <label class="note" for="${idPrefix}-priority">Priority</label>
            ${pSel}
          </div>
          <div>
            <label class="note" for="${idPrefix}-est">Est. minutes (optional)</label>
            <input id="${idPrefix}-est" name="estMinutes" type="number" min="1" max="480" value="${estMinutes || ""}" placeholder="e.g. 25" aria-label="Estimated minutes">
          </div>
        </div>
        <div class="cols">
          <div>
            <label class="note" for="${idPrefix}-due">Due date (optional)</label>
            <input id="${idPrefix}-due" name="dueAt" type="date" value="${dueIso}" aria-label="Due date">
          </div>
          ${gSel ? html`<div><label class="note" for="${idPrefix}-goal">Link to goal (optional)</label>${gSel}</div>` : ""}
        </div>
        ${showNotes ? html`
        <div>
          <label class="note" for="${idPrefix}-notes">Notes (optional)</label>
          <textarea id="${idPrefix}-notes" name="notes" rows="2" maxlength="300" placeholder="Context or definition of done" aria-label="Task notes">${notes || ""}</textarea>
        </div>` : ""}
      </div>`;
}

export function goalFields({
    prefix = "xg",
    name = "",
    desc = "",
    due = "",
    nameAttr = "name",
} = {}) {
    return html`
      <div style="display:grid;gap:8px">
        <div>
          <label class="note" for="${prefix}-name">Goal name</label>
          <input id="${prefix}-name" name="${nameAttr}" maxlength="80" required value="${name}" placeholder="e.g. Pass the BCS preliminary">
        </div>
        <div>
          <label class="note" for="${prefix}-desc">Why it matters (optional)</label>
          <textarea id="${prefix}-desc" name="desc" data-f2 rows="2" maxlength="300" placeholder="Short reminder of why this goal matters to you">${desc}</textarea>
        </div>
        <div>
          <label class="note" for="${prefix}-due">Target date (optional)</label>
          <input id="${prefix}-due" name="due" type="date" value="${due}">
        </div>
      </div>`;
}

export function promiseFields({
    idPrefix = "los-promise",
    title = "",
    target = 1,
    periodDays = 7,
    consequenceType = "habit_cooldown",
    periodAttr = "data-upc-period",
    showConsent = true,
    consentChecked = false,
} = {}) {
    return html`
      <div style="display:grid;gap:8px">
        <div>
          <label class="note" for="${idPrefix}-title">Promise</label>
          <input id="${idPrefix}-title" name="title" type="text" maxlength="100" required value="${title}" placeholder="e.g. Read 10 min before bed">
        </div>
        <div class="cols">
          <div>
            <label class="note" for="${idPrefix}-target">Target count</label>
            <input id="${idPrefix}-target" name="target" type="number" min="1" step="1" value="${target}" aria-label="Target">
          </div>
          <div>
            <label class="note" for="${idPrefix}-period">Period (days)</label>
            <div class="row" style="gap:4px;align-items:center">
              <input id="${idPrefix}-period" name="periodDays" type="number" min="1" max="30" value="${periodDays}" style="width:72px" aria-label="Period days">
              ${PERIOD_PILLS.map(d => html`<button type="button" class="nb" ${periodAttr === "data-los-period" ? html`data-los-period="${d}"` : html`data-upc-period="${d}"`} style="font-size:.78rem;padding:4px 8px">${d}d</button>`)}
            </div>
          </div>
        </div>
        <div>
          <label class="note" for="${idPrefix}-consequence">Bounded consequence</label>
          <select id="${idPrefix}-consequence" name="consequenceType" aria-label="Consequence">
            <option value="habit_cooldown"${consequenceType === "habit_cooldown" ? " selected" : ""}>1-week new-habit cooldown</option>
            <option value="timer_freeze"${consequenceType === "timer_freeze" ? " selected" : ""}>1-day timer freeze</option>
          </select>
        </div>
        ${showConsent ? html`
        <label class="chkrow">
          <input name="consent" type="checkbox"${consentChecked ? " checked" : ""}>
          <span class="meta">I accept the bounded consequence if missed (rough, grief, breakup, or illness days are always protected).</span>
        </label>` : ""}
      </div>`;
}

export function categoryOptions(selectedId = "") {
    return (state.cats || []).map(c => html`<option value="${c.id}"${c.id === selectedId ? " selected" : ""}>${c.name}</option>`);
}

export function planStatusBadge(label, tone = "") {
    const cls = tone === "active"
        ? "los-badge los-badge-active"
        : tone === "warn"
            ? "los-badge los-badge-warn"
            : "los-badge";
    return html`<span class="${cls}">${label}</span>`;
}

export function planStatusBar({ options = [], active = "all", attr = "data-plan-status", counts = {}, label = "Filter by status", extra = "" } = {}) {
    const threshold = Number(state.settings?.planPrefs?.statusDropdownThreshold) || 5;
    const useSelect = options.length > threshold;
    const statusControl = useSelect
        ? html`<select class="los-tb-sort" data-plan-status-sel="${attr}" aria-label="${label}">${options.map(([value, text]) => {
            const count = counts[value];
            return html`<option value="${value}"${active === value ? " selected" : ""}>${text}${count !== undefined ? ` (${count})` : ""}</option>`;
        })}</select>`
        : html`<div class="row wrap" role="group" aria-label="${label}" style="gap:4px">
          ${options.map(([value, text]) => {
              const count = counts[value];
              const isAct = active === value;
              const dataAttr = attr === "data-hab-status"
                  ? html`data-hab-status="${value}"`
                  : attr === "data-task-status"
                      ? html`data-task-status="${value}"`
                      : attr === "data-goal-status"
                          ? html`data-goal-status="${value}"`
                          : attr === "data-los-pstatus"
                              ? html`data-los-pstatus="${value}"`
                              : html`data-plan-status="${value}"`;
              return html`<button type="button" class="btn-ghost" ${dataAttr} aria-pressed="${String(isAct)}" style="font-size:.82rem;padding:4px 9px;font-weight:${isAct ? "600" : "400"}">${text}${count !== undefined ? html` <span style="opacity:.78;font-variant-numeric:tabular-nums">(${count})</span>` : ""}</button>`;
          })}
        </div>`;
    return html`
      <div class="row wrap" style="justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
        ${statusControl}
        ${extra ? html`<div class="row" style="gap:6px;align-items:center">${extra}</div>` : ""}
      </div>`;
}
