import { state, ui } from "#domain/state.js";
import { openSec } from "#domain/core.js";
import { periodOf } from "#domain/schedule-rules.js";
import { gl } from "#domain/goals-logic.js";
import { ICONS, PAL, WINDOW, act, buildNewHabit, cycleEnd, dayNo, daysLeft, freq, freqLabel, habitFieldPlan, hasSlots, kids, nearEnd, newHabitFields, safeColor, setSlots, startWindow } from "#domain/habits.js";
import { habitsGroups, habitsOrder } from "#domain/habits-logic.js";
import { TEMPLATES } from "#domain/templates.js";
import { TODAY, WD, fmt, wdOrder } from "#domain/time-math.js";

import { addHabit, deleteHabit, extendCycle, setAllCollapsed, setHabitColor, setHabitField, setHabitFlag, setHabitIcon, setHabitsSort, setHabitsViewMode, setSlotDeadline, toggleArchived, toggleCategoryCollapsed, toggleWeekday } from "#application/habit-commands.js";
import { addCategory, canDeleteCategory, deleteCategory, setBudget, setCategoryField, setCategoryIcon, setPeriodField, setPrompts } from "#application/settings-commands.js";
import { getAI } from "#application/ports.js";

import { html, markup } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { catErr, formErr, onAction, onChange, onInput, onSubmit, render } from "#ui/kit/ui-kit.js";
import { applyTpl } from "../actions.js";
import { ci, ic, typeLabel } from "./view-day.js";

const aiBuilder = { busy: false, steps: [], parentId: null, fr: "", by: "", timer: false, bg: false, slots: [], tiny: 0 };

/* view-habits.js: the Habits tab (compact grouped list, inline edit panel, new-habit form, reorder mode) plus shared pickers, drawn with html templates.
   habits-logic.js decide what is shown; this file draws it. The pickers take attr as attribute markup: a string, or a template result. */

/* ---- shared pickers */
export const swatches = (attr, cur) => html`<div class="sw">${PAL.map(c => html`<button type="button" ${markup(attr)}="${c}" style="--c:${c}" aria-pressed="${String(c === cur)}" aria-label="Colour ${c}"></button>`)}</div>`;
export const catSel = (attr, cur) => html`<select ${markup(attr)} aria-label="Category">${state.cats.map(c => html`<option value="${c.id}"${c.id === cur ? " selected" : ""}>${c.name}</option>`)}</select>`;
export const iconPicker = (attr, cur, none) => html`<div class="ip">${none ? html`<button type="button" ${markup(attr)}="" aria-pressed="${String(!cur)}" aria-label="No icon">∅</button>` : ""}${ICONS.map(i => html`<button type="button" ${markup(attr)}="${i}" aria-pressed="${String(i === cur)}">${i}</button>`)}</div>`;
export const periodSel = (attr, cur) => html`<select ${markup(attr)} aria-label="Finish by"><option value="">No deadline</option>${state.periods.map(p => html`<option value="${p.id}"${p.id === cur ? " selected" : ""}>${p.name} (by ${p.to})</option>`)}</select>`;

/* ---- frequency and sessions */
export const FREQS = [["daily", "Every day"], ["weekdays", "Weekdays"], ["weekends", "Weekends"], ["days", "Specific days"], ["weekly", "Days per week"]];
export const freqSel = x => html`<label class="note">How often</label><select data-f="freq" data-id="${x.id}" aria-label="How often">${FREQS.map(([v, l]) => html`<option value="${v}"${freq(x).t === v ? " selected" : ""}>${l}</option>`)}</select>`;
export function freqExtra(x) {
    const f = freq(x);
    if (f.t === "days") { return html`<div class="dsel">${wdOrder().map(w => html`<button type="button" data-ed="${w}" data-id="${x.id}" aria-pressed="${String((f.days || []).includes(w))}">${WD[w]}</button>`)}</div>`; }
    if (f.t === "weekly") { return html`<div><label class="note">Days per week</label><input data-f="fn" data-id="${x.id}" type="number" min="1" max="7" value="${f.n || 3}"></div>`; }
    return "";
}
const slotRow = (x, s) => html`<div class="slrow"><span>${s.name}</span>${periodSel(html`data-slby="${s.id}" data-id="${x.id}"`, s.by)}</div>`;
export function slotsUI(x) {
    return html`<label class="note">Several times a day? Type session names separated by commas, e.g. Morning, Afternoon, Night. Names must be different. Leave empty for once a day.</label><input data-f="slots" data-id="${x.id}" value="${(x.slots || []).map(s => s.name).join(", ")}" placeholder="Morning, Afternoon, Night">${hasSlots(x) ? html`<div class="slrows">${x.slots.map(s => slotRow(x, s))}</div>${x.type === "yes" ? html`<label class="note">Sessions needed per day</label><input data-f="need" data-id="${x.id}" type="number" min="1" max="${x.slots.length}" value="${x.need || x.slots.length}">` : ""}` : ""}`;
}

/* ---- the 66-day cycle line is only shown in the last 14 days (or after the cycle ends) */
export const warnChip = t => html`<span class="warnchip">⚠ ${t}</span>`;
export const leftText = h => { const d = daysLeft(h); return d < 0 ? "Cycle complete" : d === 0 ? "Ends today" : d === 1 ? "Ends tomorrow" : "Ends in " + d + " days"; };
export const cycNote = h => h.type === "group" ? "" : h.created > TODAY() ? "Starts " + fmt(h.created, { day: "numeric", month: "short" }) : nearEnd(h) ? warnChip(leftText(h)) : "";
export function cycUI(x) {
    if (!nearEnd(x)) { return ""; }
    const e = cycleEnd(x), d = daysLeft(x), end = fmt(e, { day: "numeric", month: "short", year: "numeric" });
    return html`<div class="cycbox">${warnChip(leftText(x))} ${d < 0 ? "The cycle is complete. The habit stopped appearing on " + end + "." : "Day " + dayNo(x, TODAY()) + " of " + WINDOW * (x.cycles || 1) + ". The habit appears until " + end + "."} <button type="button" class="link" data-extend="${x.id}">Add 66 more days</button></div>`;
}

/* ---- the new-habit form */
export const newForm = () => {
    const w = startWindow();
    const preview = !aiBuilder.parentId && aiBuilder.steps.length
        ? html`<div class="ai-subbox"><p class="note">Suggested sub-habits:</p><ul>${aiBuilder.steps.map(s => html`<li>${s}</li>`)}</ul><button type="button" class="btn-ai" data-ai-add-group="1">Add as group + ${aiBuilder.steps.length} sub-habits</button></div>`
        : "";
    const status = aiBuilder.busy === "parse" || aiBuilder.busy === "subtasks"
        ? html`<p class="note ai-status" role="status">⏳ Thinking with local AI…</p>`
        : "";
    return html`<form id="f" novalidate><input id="n" maxlength="60" placeholder="Habit name or e.g. 'Read 20 pages every weekday morning'" aria-label="Habit name" autocomplete="off"><div class="ai-row"><button type="button" class="btn-ai" data-ai-parse="1"${aiBuilder.busy ? " disabled" : ""}>${aiBuilder.busy === "parse" ? "⏳ Parsing…" : "✨ Parse (AI)"}</button><button type="button" class="btn-ai" data-ai-subtasks="1"${aiBuilder.busy ? " disabled" : ""}>${aiBuilder.busy === "subtasks" ? "⏳ Generating…" : "✨ Break into sub-habits (AI)"}</button></div>${status}${preview}<p class="err" id="ferr" role="alert" hidden></p>${catSel('id="cat"', state.cats[0].id)}<select id="t" aria-label="Habit type"><option value="yes">Yes or no</option><option value="num">A number (minutes, glasses, pages…)</option><option value="time">A time of day (wake up, meals…)</option><option value="group">Group (checklist of sub-habits)</option></select><div class="row" id="numopts" hidden><input id="u" maxlength="14" placeholder="Unit, e.g. minutes" aria-label="Unit"><input id="g" type="number" min="0" step="any" inputmode="decimal" placeholder="Daily goal (optional)" aria-label="Daily goal"></div><div id="timeopts" hidden><label class="note" for="tt">On or before (optional)</label><input id="tt" type="time"></div><div id="sdwrap"><label class="note" for="sd">Start date. Set once, up to 7 days back (to fill in the past) or 7 days ahead. It can’t be changed after the habit is added.</label><input id="sd" type="date" value="${TODAY()}" min="${w.min}" max="${w.max}"></div><p class="note">After adding, the edit panel opens so you can set how often, several sessions a day, a finish-by time, details and more.</p><button class="add">Add habit</button></form>`;
};

/* ---- the edit panel: one piece per group of fields, in the order they appear */
const groupPicker = (x, P) => P.showGroupPicker ? html`<label class="note">Part of group</label><select data-f="parent" data-id="${x.id}" aria-label="Part of group"><option value="">None</option>${P.parentChoices.map(h => html`<option value="${h.id}"${h.id === x.parent ? " selected" : ""}>${h.name}</option>`)}</select>` : "";
const targetFields = (x, P) => P.numeric
    ? html`<div class="cols"><div><label class="note">Unit</label><input data-f="unit" data-id="${x.id}" value="${x.unit || ""}" placeholder="e.g. minutes" aria-label="Unit"></div><div><label class="note">Daily goal${P.slots ? " (total)" : ""}</label><input data-f="target" data-id="${x.id}" type="number" min="0" step="any" value="${x.target || ""}" placeholder="optional" aria-label="Daily goal"></div></div>`
    : P.timed ? html`<label class="note">On or before (optional)</label><input data-f="target" data-id="${x.id}" type="time" value="${x.target || ""}">` : "";
const tinyField = x => html`<label class="note">Small step for hard days (optional, same unit). Doing at least this much counts as done and keeps your streak; your full goal is still tracked.</label><input data-f="tiny" data-id="${x.id}" type="number" min="0" step="any" value="${x.tiny || ""}" placeholder="e.g. 5">`;
const timerField = x => html`<label class="chkrow"><input type="checkbox" data-f="timer" data-id="${x.id}"${x.timer ? " checked" : ""}> Track time with a timer</label><p class="hint">Adds Start and Pause buttons and a time log on the Log tab, with manual entries for a forgotten start. Time shows in Reports.</p>`;
const frequencyFields = (x, P) => !P.group
    ? html`<div class="cols"><div>${freqSel(x)}</div><div>${P.finishBy ? html`<label class="note">Finish by</label>${periodSel(html`data-f="by" data-id="${x.id}"`, x.by)}` : ""}</div></div>${freqExtra(x)}`
    : html`<p class="note">${P.subHabitCount} sub-habits. Add more by choosing this group under “Part of group” in another habit.</p>`;
const mpuField = x => html`<label class="note">Minutes per check-in or per unit (optional, counts toward Reports time)</label><input data-f="mpu" data-id="${x.id}" type="number" min="0" step="any" value="${x.mpu || ""}" placeholder="e.g. 40 for a TV episode">`;
const holidayField = x => html`<label class="chkrow"><input type="checkbox" data-f="holPause" data-id="${x.id}"${x.holPause ? " checked" : ""}> Pause on national holidays</label>`;
const weeklyPauseField = x => html`<label class="chkrow"><input type="checkbox" data-f="weekPause" data-id="${x.id}"${x.weekPause ? " checked" : ""}> Lower the weekly goal on off days</label><p class="hint">With one day off in the week, a 3-a-week habit needs 2.</p>`;
const iconAndColour = x => html`<details data-sec="ic${x.id}"${openSec["ic" + x.id] ? " open" : ""}><summary>Icon and colour</summary>${iconPicker(html`data-hic="${x.id}" data-v`, x.icon || "", true)}${swatches(html`data-ec="${x.id}" data-c`, x.color)}</details>`;
const panelActions = x => html`<div class="bar"><span></span><span><button class="link" data-arch="${x.id}">${x.archived ? "Restore" : "Archive"}</button> <button class="link" data-rm="${x.id}">${ui.armed === x.id ? "Tap again to delete all its data" : "Delete"}</button></span></div>`;

export function editPanel(x) {
    const P = habitFieldPlan(x);
    const editSub = aiBuilder.parentId === x.id && aiBuilder.steps.length
        ? html`
            <div class="ai-subbox">
                <p class="note">Suggested sub-habits:</p>
                <ul>${aiBuilder.steps.map(s => html`<li>${s}</li>`)}</ul>
                <button type="button" class="btn-ai" data-ai-add-subhabits="${x.id}">Add ${aiBuilder.steps.length} sub-habits</button>
            </div>`
        : "";
    const aiLabel = aiBuilder.busy === "edit-subtasks" && aiBuilder.parentId === x.id
        ? "⏳ Generating…"
        : "✨ Break into sub-habits (AI)";

    return html`
        <div class="edit" style="--c:${safeColor(x.color)}">
            <div class="ai-name-row">
                <input data-f="name" data-id="${x.id}" value="${x.name}" maxlength="60" aria-label="Habit name">
                <button type="button" class="btn-ai" data-ai-edit-subtasks="${x.id}"${aiBuilder.busy ? " disabled" : ""}>${aiLabel}</button>
            </div>
            ${editSub}
            <textarea data-f="desc" data-id="${x.id}" rows="2" maxlength="300" placeholder="Details (optional): what counts, chapters, targets…" aria-label="Details">${x.desc || ""}</textarea>
            <div class="cols">
                <div>
                    <label class="note">Category${P.parent ? " (from group)" : ""}</label>
                    ${catSel(html`data-f="cat" data-id="${x.id}"${P.parent ? " disabled" : ""}`, x.cat)}
                </div>
                <div>${groupPicker(x, P)}</div>
            </div>
            ${targetFields(x, P)}
            ${P.numeric ? tinyField(x) : ""}
            ${P.sessions ? slotsUI(x) : ""}
            ${P.timer ? timerField(x) : ""}
            ${frequencyFields(x, P)}
            ${P.minutesPerUnit ? mpuField(x) : ""}
            ${P.holidayPause ? holidayField(x) : ""}
            ${P.weeklyPause ? weeklyPauseField(x) : ""}
            ${cycUI(x)}
            ${habitExtras(x)}
            ${habitVisibilityPanel(x)}
            ${iconAndColour(x)}
            ${panelActions(x)}
        </div>`;
}

/* ---- reorder mode */
const grip = n => html`<button class="grip" aria-label="Move ${n}">⠿</button>`;
const reorderKid = k => html`<div class="ritem" data-sid="${k.id}"><div class="rhead">${grip(k.name)}${ic(k)}${k.name}</div></div>`;
const reorderItem = x => html`<div class="ritem" data-sid="${x.id}"><div class="rhead">${grip(x.name)}${ic(x)}${x.name}</div>${x.type === "group" && kids(x).length ? html`<div class="rkids" data-sortbox="k:${x.id}">${kids(x).map(reorderKid)}</div>` : ""}</div>`;
const reorderCat = (c, A) => {
    const T = A.filter(x => !x.parent && x.cat === c.id);
    return html`<div class="rcat" data-sid="${c.id}"><div class="rhead">${grip(c.name)}${ci(c)}${c.name}</div>${T.length ? html`<div data-sortbox="h:${c.id}">${T.map(reorderItem)}</div>` : ""}</div>`;
};
export function reorderView() {
    const A = act();
    return html`<p class="note">Drag the ⠿ handle to reorder, or focus it and use the up and down arrow keys. This order is used on every tab. Habits stay within their category; change a category in the habit’s edit panel.</p><div data-sortbox="cats">${state.cats.map(c => reorderCat(c, A))}</div>`;
}

/* ---- the list */
/* The parts of a row's second line, joined with a dot. Plain text is escaped; a template result goes in as it is. */
const joinMeta = parts => parts.filter(Boolean).map((p, i) => i ? html` · ${p}` : p);
const habitMeta = x => joinMeta([typeLabel(x), x.type === "group" ? "" : freqLabel(x), cycNote(x), x.by && !hasSlots(x) && periodOf(x.by) ? "by " + periodOf(x.by).name.toLowerCase() : "", x.timer ? "⏱ timer" : "", x.mpu && !x.timer ? x.mpu + " min each" : ""]);
const hrow = (x, kid) => html`<div class="hrow${kid ? " kid" : ""}" style="--c:${safeColor(x.color)}"><div class="grow"><div class="name">${ic(x)}${x.name}</div><div class="meta">${habitMeta(x)}</div></div>${nearEnd(x) ? html`<button class="link" data-extend="${x.id}">Add 66 days</button>` : ""}<button class="link" data-edit="${x.id}">${ui.editing === x.id ? "Close" : "Edit"}</button></div>${ui.editing === x.id ? editPanel(x) : ""}`;
const withKids = b => html`${hrow(b.habit, false)}${b.kids.map(k => hrow(k, true))}`;
const listSection = (key, icon, name, color, items) => {
    const col = state.settings.hcollapsed[key];
    return html`<button class="cat" data-hcc="${key}" aria-expanded="${String(!col)}"><i style="background:${color}"></i>${icon}${name}<small>${items.length} ${col ? "▸" : "▾"}</small></button>${col ? "" : items.map(withKids)}`;
};
/* ---- habit management panel (Categories, Templates, Times of day, Daily budgets) */
const HAB_MANAGE_TABS = [["cats", "Categories"], ["tpl", "Templates"], ["tod", "Times of day"], ["bud", "Budgets"]];
const categoryRow = c => html`<div class="crow"><button type="button" class="ico" data-cip="${c.id}" aria-label="Change icon of ${c.name}">${c.icon || "＋"}</button><input type="color" data-cf="color" data-cid="${c.id}" value="${c.color}" aria-label="Colour of ${c.name}"><input data-cf="name" data-cid="${c.id}" value="${c.name}" maxlength="30" aria-label="Category name"><button type="button" class="link" data-cdel="${c.id}">${ui.armed === "c" + c.id ? "Tap again" : "Delete"}</button></div>${ui.iconEdit === c.id ? iconPicker(html`data-cic="${c.id}" data-v`, c.icon, false) : ""}`;
const categoriesPanel = () => html`<div class="set-body">${state.cats.map(categoryRow)}<form id="cfm" class="crow"><input id="cn" maxlength="30" placeholder="New category" aria-label="New category name"><button class="add">Add</button></form><p class="err" id="cerr" role="alert" hidden></p><p class="hint">To change the order of categories and habits, use Reorder above.</p></div>`;
const templatesPanel = () => html`<div class="set-body">${TEMPLATES.map(t => html`<button type="button" class="btn tpl" data-tpl="${t.id}">${t.name}<small>${t.desc}</small></button>`)}<p class="hint">A template adds its habits to what you already have and never replaces anything. Targets and frequencies are suggestions, so edit them to suit you.</p></div>`;
const periodRow = (p, i) => html`<div class="prow"><input data-pi="${i}" data-pf="name" value="${p.name}" maxlength="20" aria-label="Period name">${i === 0 ? html`<input type="time" value="00:00" disabled aria-label="Starts at (fixed)">` : html`<input type="time" data-pi="${i}" data-pf="from" value="${p.from}" aria-label="Starts at">`}<span class="meta">until ${p.to}</span></div>`;
const periodsPanel = () => html`<div class="set-body"><p class="note">Used for “finish by” deadlines. Periods follow each other with no gaps or overlaps, each at least 30 minutes. Late night starts at 00:00 and the last period ends at 23:59.</p>${state.periods.map(periodRow)}</div>`;
const budgetRow = c => html`<div class="crow"><span class="grow">${ci(c)}${c.name}</span><input type="number" min="0" step="5" data-bud="${c.id}" value="${(state.settings.budgets || {})[c.id] || ""}" placeholder="no limit" aria-label="Daily minutes for ${c.name}" style="width:120px"></div>`;
const budgetsPanel = () => html`<div class="set-body"><p class="note">Set a daily time limit per category, in minutes. Going over shows a gentle note on the Log tab. Nothing is blocked.</p>${state.cats.map(budgetRow)}<label class="chkrow"><input type="checkbox" id="prm"${state.settings.prompts !== false ? " checked" : ""}> Show gentle prompts on the Log tab</label></div>`;
function habManagePanel() {
    if (!ui.habManage) { return ""; }
    const body = { cats: categoriesPanel, tpl: templatesPanel, tod: periodsPanel, bud: budgetsPanel }[ui.habManage] || categoriesPanel;
    return html`<section class="gcard hab-mgr" aria-label="Habit setup and categories"><div class="rng subsw" role="tablist">${HAB_MANAGE_TABS.map(([v, l]) => html`<button type="button" class="tab" data-hmgtab="${v}" aria-pressed="${String(ui.habManage === v)}">${l}</button>`)}</div>${body()}</section>`;
}

export function habitsView(all = state.habits) {
    const head = html`<div class="nav"><b style="text-align:left;font-size:1.15rem">Your habits</b><span class="row"><button type="button" class="nb" data-habmanage aria-expanded="${String(!!ui.habManage)}">${ui.habManage ? "Done" : "Manage"}</button><button type="button" class="nb" data-reorder>${ui.reorder ? "Done" : "Reorder"}</button>${ui.reorder ? "" : html`<button type="button" class="add" data-newtoggle>${ui.showNew ? "Cancel" : "+ New habit"}</button>`}</span></div>`;
    if (ui.reorder) { return html`${head}${reorderView()}`; }
    const mgr = habManagePanel();
    const form = ui.showNew ? newForm() : "";
    const model = habitsGroups(all);
    if (!all.length) { return html`${head}${mgr}${form}<p class="empty">No habits yet. Add one above, or start from a template under Manage.</p>`; }
    const anyOpen = state.cats.some(c => !state.settings.hcollapsed[c.id]);
    const archived = model.find(s => s.key === "_arch");
    return html`${head}${mgr}${form}<p style="text-align:right;margin:0"><button class="link" data-hall="${anyOpen ? "collapse" : "expand"}">${anyOpen ? "Collapse all" : "Expand all"}</button></p>${model.filter(s => s.key !== "_arch").map(s => listSection(s.key, ci(s.category), s.category.name, safeColor(s.category.color), s.items))}${archived ? listSection("_arch", "", "Archived", "var(--mute)", archived.items) : ""}`;
}
/* ---- Habits: view modes and sorting (sorting only changes the order shown; the saved manual order is untouched) */
export const HV_SORTS = [["manual", "Manual order"], ["az", "A to Z"], ["time", "Time of day"], ["spent", "Most time, last 30 days"], ["streak", "Best streak"], ["new", "Newest first"]];
export const HV_MODES = [["list", "List"], ["cards", "Cards"], ["compact", "Compact"]];
/* Habits screen: the sort and view bar, then the list in the chosen order. The saved manual order is untouched. */
export function habitsScreen() {
    if (ui.reorder) { return habitsView(); }
    const hv = state.settings.hv, list = habitsOrder(state.habits, hv);
    return html`<div class="hvbar"><div class="rng">${HV_MODES.map(([v, l]) => html`<button class="tab" data-xhvm="${v}" aria-pressed="${String(hv.mode === v)}">${l}</button>`)}</div><select id="hvsort" aria-label="Sort habits">${HV_SORTS.map(([v, l]) => html`<option value="${v}"${hv.sort === v ? " selected" : ""}>${l}</option>`)}</select></div><div class="hv hv-${hv.mode}">${habitsView(list)}</div>`;
}

/* ---- edit panel extras: the objective a habit supports, and whether it can run in the background */
export const objOpts = cur => gl().filter(g => g.obj.length).map(g => html`<optgroup label="${g.name}">${g.obj.map(o => html`<option value="${o.id}"${o.id === cur ? " selected" : ""}>${o.name}</option>`)}</optgroup>`);
export function habitExtras(x) {
    if (x.type === "group") { return ""; }
    const oo = objOpts(x.obj), bgOk = habitFieldPlan(x).background;
    if (!oo.length && !bgOk) { return ""; }
    const objective = html`<div><label class="note">Supports objective</label><select data-f="obj" data-id="${x.id}" aria-label="Supports objective"><option value="">None</option>${oo}</select></div>`;
    const background = html`<div><label class="chkrow"><input type="checkbox" data-f="bg" data-id="${x.id}"${x.bg ? " checked" : ""}> Can run in background</label><p class="hint">For things that play while you do something else, like a TV series or music. Shows up as a quick pick on Home.</p></div>`;
    return html`<div class="cols">${oo.length ? objective : ""}${bgOk ? background : ""}</div>`;
}

function habitVisibilityPanel(x) {
    if (!state.account?.enabled) { return ""; }
    const vis = x.visibility || "private";
    return html`
    <div class="slrow" style="margin-top:8px">
      <span>Visibility</span>
      <div class="row wrap" style="gap:6px">
        <select data-hvis="${x.id}" aria-label="Habit visibility">
          <option value="private"${vis === "private" ? " selected" : ""}>Private (default)</option>
          <option value="partners"${vis === "partners" ? " selected" : ""}>Circle partners</option>
          <option value="public"${vis === "public" ? " selected" : ""}>Public feed</option>
        </select>
        ${vis === "public" ? html`
          <button type="button" class="btn" data-hpub="${x.id}">Publish to feed</button>
        ` : ""}
      </div>
    </div>
  `;
}

onChange("data-hvis", async el => {
    const { dispatch } = await import("#application/dispatcher.js");
    const out = dispatch("account/setHabitVisibility", { habitId: el.dataset.hvis, visibility: el.value });
    const res = await out?.result;
    toast(res?.ok ? `Visibility set to ${res.visibility}.` : (res?.error || "Could not update visibility."));
    render();
});

onAction("data-hpub", async el => {
    const { dispatch } = await import("#application/dispatcher.js");
    const out = dispatch("account/publishHabit", { habitId: el.dataset.hpub });
    const res = await out?.result;
    toast(res?.ok ? "Published habit template to community feed." : (res?.error || "Publish failed."));
    render();
});

/* ---- the list's actions. The changes themselves are in habit-commands.js: these handlers read the element, call a command and show what it returns. */
onAction("data-xhvm", el => setHabitsViewMode(el.dataset.xhvm));
onInput("hvsort", el => setHabitsSort(el.value));
/* Every field on a habit's edit panel carries data-f and data-id. The boxes are flags; every other field is text. */
const FLAGS = new Set(["bg", "timer", "holPause", "weekPause"]);
onChange("data-f", el => {
    const r = FLAGS.has(el.dataset.f) ? setHabitFlag(el.dataset.id, el.dataset.f, el.checked) : setHabitField(el.dataset.id, el.dataset.f, el.value);
    if (r.restore !== undefined) { el.value = r.restore; }
    if (r.value !== undefined) { el.value = r.value; }
    if (r.error) { toast(r.error); }
    if (r.notice) { toast(r.notice); }
    if (r.redraw) { render(); }
});
onChange("data-slby", el => setSlotDeadline(el.dataset.id, el.dataset.slby, el.value));
/* the new-habit form: the type decides which fields apply */
onInput("t", el => {
    const f = newHabitFields(el.value);
    document.getElementById("numopts").hidden = !f.numeric;
    document.getElementById("timeopts").hidden = !f.timed;
    document.getElementById("sdwrap").hidden = !f.startDate;
});
onSubmit("f", () => {
    const type = document.getElementById("t").value, cat = document.getElementById("cat").value;
    const made = buildNewHabit({
        name: document.getElementById("n").value.trim(), type, cat,
        start: newHabitFields(type).startDate ? document.getElementById("sd").value : "",
        unit: document.getElementById("u").value,
        goal: parseFloat(document.getElementById("g").value),
        time: document.getElementById("tt").value,
    });
    if (made.error && made.onName) { formErr(made.error); return; }
    formErr("");
    if (made.error) { toast(made.error); return; }
    if (aiBuilder.fr) {
        made.habit.freq = aiBuilder.fr === "d" ? { t: "daily" } : aiBuilder.fr === "wd" ? { t: "weekdays" } : { t: "weekly", n: +aiBuilder.fr.slice(1) };
    }
    if (aiBuilder.by && made.habit.freq?.t !== "weekly") { made.habit.by = aiBuilder.by; }
    if (aiBuilder.timer && made.habit.type !== "group") { made.habit.timer = true; }
    if (aiBuilder.bg && made.habit.type !== "group") { made.habit.bg = true; }
    if (aiBuilder.tiny && made.habit.type === "num") { made.habit.tiny = aiBuilder.tiny; }
    if (aiBuilder.slots.length && made.habit.type !== "group") { setSlots(made.habit, aiBuilder.slots); }
    aiBuilder.fr = "";
    aiBuilder.by = "";
    aiBuilder.timer = false;
    aiBuilder.bg = false;
    aiBuilder.slots = [];
    aiBuilder.tiny = 0;
    aiBuilder.steps = [];
    aiBuilder.parentId = null;
    ui.editing = made.habit.id;
    ui.showNew = false;
    addHabit(made.habit);
    const el = document.querySelector(".edit");
    if (el) { el.scrollIntoView({ block: "center" }); }
    toast("Added. Set how often, several sessions a day, a finish-by time and more below.");
});
/* ---- what is open, armed or shown is the screen's own state; the rest are commands */
onAction("data-edit", el => { const id = el.dataset.edit; ui.editing = ui.editing === id ? null : id; ui.armed = null; render(); });
onAction("data-newtoggle", () => { ui.showNew = !ui.showNew; ui.habManage = ""; render(); });
onAction("data-habmanage", () => { ui.habManage = ui.habManage ? "" : "cats"; ui.showNew = false; ui.reorder = false; ui.armed = null; render(); });
onAction("data-hmgtab", el => { ui.habManage = el.dataset.hmgtab; ui.armed = null; render(); });
onAction("data-reorder", () => { ui.reorder = !ui.reorder; ui.showNew = false; ui.habManage = ""; render(); });
onAction("data-tpl", el => applyTpl(el.dataset.tpl));
onAction("data-ai-parse", async () => {
    const inp = document.getElementById("n");
    const raw = inp?.value.trim();
    if (!raw) { formErr("Type a habit description first, e.g. 'Read 20 pages every weekday morning'."); return; }
    formErr("");
    aiBuilder.busy = "parse";
    render();
    try {
        const parsed = await getAI().parseHabitPrompt(raw, state.cats.map(c => c.name));
        const nEl = document.getElementById("n"), tEl = document.getElementById("t"), catEl = document.getElementById("cat");
        if (nEl) { nEl.value = parsed.name; }
        if (catEl && parsed.cat) {
            const match = state.cats.find(c => c.name.toLowerCase() === parsed.cat.toLowerCase());
            if (match) { catEl.value = match.id; }
        }
        if (tEl) {
            tEl.value = parsed.type;
            tEl.dispatchEvent(new Event("change", { bubbles: true }));
        }
        if (parsed.type === "num") {
            const uEl = document.getElementById("u"), gEl = document.getElementById("g");
            if (uEl) { uEl.value = parsed.unit; }
            if (gEl && parsed.target) { gEl.value = String(parsed.target); }
        } else if (parsed.type === "time" && parsed.target) {
            const ttEl = document.getElementById("tt");
            if (ttEl) { ttEl.value = parsed.target; }
        }
        aiBuilder.fr = parsed.fr;
        aiBuilder.by = parsed.by;
        aiBuilder.timer = parsed.timer;
        aiBuilder.bg = parsed.bg;
        aiBuilder.slots = parsed.slots;
        aiBuilder.tiny = parsed.tiny;
        toast("Pre-filled from AI! Review and click Add habit.");
    } catch {
        toast("Local AI is offline or couldn't parse that. Start your local AI server on port 8080.");
    } finally {
        aiBuilder.busy = false;
        const nVal = document.getElementById("n")?.value;
        const catVal = document.getElementById("cat")?.value;
        const tVal = document.getElementById("t")?.value;
        const uVal = document.getElementById("u")?.value;
        const gVal = document.getElementById("g")?.value;
        const ttVal = document.getElementById("tt")?.value;
        render();
        if (nVal !== undefined && document.getElementById("n")) { document.getElementById("n").value = nVal; }
        if (catVal && document.getElementById("cat")) { document.getElementById("cat").value = catVal; }
        if (tVal && document.getElementById("t")) {
            document.getElementById("t").value = tVal;
            document.getElementById("t").dispatchEvent(new Event("change", { bubbles: true }));
        }
        if (uVal !== undefined && document.getElementById("u")) { document.getElementById("u").value = uVal; }
        if (gVal !== undefined && document.getElementById("g")) { document.getElementById("g").value = gVal; }
        if (ttVal !== undefined && document.getElementById("tt")) { document.getElementById("tt").value = ttVal; }
    }
});
onAction("data-ai-subtasks", async () => {
    const raw = document.getElementById("n")?.value.trim();
    if (!raw) { formErr("Enter a habit name first."); return; }
    formErr("");
    aiBuilder.busy = "subtasks";
    aiBuilder.parentId = null;
    render();
    try {
        aiBuilder.steps = await getAI().generateSubtasks(raw);
        if (!aiBuilder.steps.length) { toast("Couldn't generate sub-habits."); }
    } catch {
        toast("Local AI is offline. Start your local AI server on port 8080.");
    } finally {
        aiBuilder.busy = false;
        render();
        const nEl = document.getElementById("n");
        if (nEl && !nEl.value) { nEl.value = raw; }
    }
});
onAction("data-ai-add-group", () => {
    const name = document.getElementById("n")?.value.trim();
    const cat = document.getElementById("cat")?.value || state.cats[0].id;
    const start = document.getElementById("sd")?.value || TODAY();
    const grp = buildNewHabit({ name, type: "group", cat, start });
    if (grp.error) { formErr(grp.error); return; }
    addHabit(grp.habit);
    let added = 0;
    for (const step of aiBuilder.steps) {
        const sub = buildNewHabit({ name: step, type: "yes", cat, start });
        if (!sub.error) {
            sub.habit.parent = grp.habit.id;
            addHabit(sub.habit);
            added++;
        }
    }
    aiBuilder.steps = [];
    aiBuilder.parentId = null;
    ui.showNew = false;
    ui.editing = grp.habit.id;
    render();
    toast(`Added group "${grp.habit.name}" with ${added} sub-habits.`);
});
onAction("data-ai-edit-subtasks", async el => {
    const id = el.dataset.aiEditSubtasks;
    const h = state.habits.find(x => x.id === id);
    if (!h) { return; }
    aiBuilder.busy = "edit-subtasks";
    aiBuilder.parentId = id;
    render();
    try {
        aiBuilder.steps = await getAI().generateSubtasks(h.name);
        if (!aiBuilder.steps.length) { toast("Couldn't generate sub-habits."); }
    } catch {
        toast("Local AI is offline. Start your local AI server on port 8080.");
    } finally {
        aiBuilder.busy = false;
        render();
    }
});
onAction("data-ai-add-subhabits", el => {
    const id = el.dataset.aiAddSubhabits;
    const h = state.habits.find(x => x.id === id);
    if (!h) { return; }
    let targetGroupId = h.type === "group" ? h.id : null;
    if (!targetGroupId) {
        const grp = buildNewHabit({ name: `${h.name} (Group)`, type: "group", cat: h.cat, start: TODAY() });
        if (grp.error) { toast(grp.error); return; }
        addHabit(grp.habit);
        targetGroupId = grp.habit.id;
    }
    let added = 0;
    for (const step of aiBuilder.steps) {
        const sub = buildNewHabit({ name: step, type: "yes", cat: h.cat, start: TODAY() });
        if (!sub.error) {
            sub.habit.parent = targetGroupId;
            addHabit(sub.habit);
            added++;
        }
    }
    aiBuilder.steps = [];
    aiBuilder.parentId = null;
    render();
    toast(`Added ${added} sub-habits.`);
});
onAction("data-cip", el => { ui.iconEdit = ui.iconEdit === el.dataset.cip ? null : el.dataset.cip; render(); });
onAction("data-cic", el => { ui.iconEdit = null; setCategoryIcon(el.dataset.cic, el.dataset.v); });
onAction("data-cdel", el => {
    const id = el.dataset.cdel;
    if (!canDeleteCategory()) {
        toast("Keep at least one category.");
        return;
    }
    if (ui.armed !== "c" + id) {
        ui.armed = "c" + id;
        render();
        return;
    }
    ui.armed = null;
    deleteCategory(id);
});
onChange("data-cf", el => {
    const r = setCategoryField(el.dataset.cid, el.dataset.cf, el.value);
    if (r.restore !== undefined) { el.value = r.restore; }
    if (r.error) { toast(r.error); }
});
onChange("data-pi", el => {
    const r = setPeriodField(el.dataset.pi, el.dataset.pf, el.value);
    if (r.restore !== undefined) { el.value = r.restore; }
    if (r.error) { toast(r.error); }
});
onChange("data-bud", el => setBudget(el.dataset.bud, el.value));
onInput("prm", el => setPrompts(el.checked));
onSubmit("cfm", () => {
    const r = addCategory(document.getElementById("cn").value);
    catErr(r.error || "");
});
onAction("data-showoff", () => { ui.showOff = !ui.showOff; render(); });
onAction("data-ec", el => setHabitColor(el.dataset.ec, el.dataset.c));
onAction("data-arch", el => toggleArchived(el.dataset.arch));
/* two taps: the first arms the delete, the second deletes */
onAction("data-rm", el => {
    const id = el.dataset.rm;
    if (ui.armed === id) {
        ui.armed = null;
        deleteHabit(id);
    }
    else {
        ui.armed = id;
        render();
    }
});
onAction("data-hcc", el => toggleCategoryCollapsed(el.dataset.hcc));
onAction("data-hall", el => setAllCollapsed(el.dataset.hall === "collapse"));
onAction("data-ed", el => toggleWeekday(el.dataset.id, +el.dataset.ed));
onAction("data-hic", el => setHabitIcon(el.dataset.hic, el.dataset.v));
onAction("data-extend", el => {
    const r = extendCycle(el.dataset.extend);
    if (r.ok) { toast(r.habit.name + " now runs until " + fmt(r.until, { day: "numeric", month: "short", year: "numeric" }) + "."); }
});
