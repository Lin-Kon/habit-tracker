import { state, ui } from "#domain/state.js";
import { openSec } from "#domain/core.js";
import { periodOf } from "#domain/schedule-rules.js";
import { gl } from "#domain/goals-logic.js";
import { ICONS, PAL, WINDOW, act, buildNewHabit, cycleEnd, dayNo, daysLeft, freq, freqLabel, habitFieldPlan, hasSlots, kids, nearEnd, newHabitFields, safeColor, startWindow } from "#domain/habits.js";
import { habitsGroups, habitsOrder } from "#domain/habits-logic.js";
import { TODAY, WD, fmt, wdOrder } from "#domain/time-math.js";

import { addHabit, deleteHabit, extendCycle, setAllCollapsed, setHabitColor, setHabitField, setHabitFlag, setHabitIcon, setHabitsSort, setHabitsViewMode, setSlotDeadline, toggleArchived, toggleCategoryCollapsed, toggleWeekday } from "#application/habit-commands.js";

import { itemCard, itemGrid } from "#ui/kit/item-grid.js";
import { html, markup } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { formErr, onAction, onChange, onInput, onSubmit, pageHero, render, runBusy } from "#ui/kit/ui-kit.js";
import { scienceNote } from "#ui/kit/science-note.js";
import { ci, ic, typeLabel } from "./view-day.js";
import { aiBuilder, aiEditPreview, aiNewPreview, applyAiBuilderToHabit } from "./habit-ai-builder.js";
import { habManagePanel } from "./habit-manage.js";

/* view-habits.js: the Habits tab (compact grouped list, inline edit panel, new-habit form, reorder mode) plus shared pickers, drawn with html templates.
   habits-logic.js decide what is shown; this file draws it. The pickers take attr as attribute markup: a string, or a template result. */

/* ---- shared pickers */
export const swatches = (attr, cur) => html`<div class="sw">${PAL.map(c => html`<button type="button" ${markup(attr)}="${c}" style="--c:${c}" aria-pressed="${String(c === cur)}" aria-label="Colour ${c}"></button>`)}</div>`;
export const catSel = (attr, cur) => html`<select ${markup(attr)} aria-label="Category">${state.cats.map(c => html`<option value="${c.id}"${c.id === cur ? " selected" : ""}>${c.name}</option>`)}</select>`;
export const iconPicker = (attr, cur, none) => html`<div class="ip">${none ? html`<button type="button" ${markup(attr)}="" aria-pressed="${String(!cur)}" aria-label="No icon">∅</button>` : ""}${ICONS.map(i => html`<button type="button" ${markup(attr)}="${i}" aria-pressed="${String(i === cur)}">${i}</button>`)}</div>`;
export const periodSel = (attr, cur) => html`<select ${markup(attr)} aria-label="Finish by"><option value="">No deadline</option>${state.periods.map(p => html`<option value="${p.id}"${p.id === cur ? " selected" : ""}>${p.name} (by ${p.to})</option>`)}</select>`;
export const TIERS = [["anchor", "Anchor (essential)"], ["growth", "Growth (default)"], ["optional", "Optional"]];
export const tierSel = (attr, cur = "growth") => html`<select ${markup(attr)} aria-label="Priority tier">${TIERS.map(([v, l]) => html`<option value="${v}"${(cur || "growth") === v ? " selected" : ""}>${l}</option>`)}</select>`;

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
    return html`
        <label class="note">Several times a day? Type session names separated by commas, e.g. Morning, Afternoon, Night. Names must be different. 
            Leave empty for once a day.</label>
        <input data-f="slots" data-id="${x.id}" value="${(x.slots || []).map(s => s.name).join(", ")}" placeholder="Morning, Afternoon, Night">${hasSlots(x) ? html`
        <div class="slrows">${x.slots.map(s => slotRow(x, s))}</div>
        ${x.type === "yes" ? html`
        <label class="note">Sessions needed per day</label>
        <input data-f="need" data-id="${x.id}" type="number" min="1" max="${x.slots.length}" value="${x.need || x.slots.length}">` : ""}` : ""}`;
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
    const { preview, status } = aiNewPreview();
    return html`
        <form id="f" novalidate>
            <input id="n" maxlength="60" placeholder="Habit name or e.g. 'Read 20 pages every weekday morning'" aria-label="Habit name" autocomplete="off">
            <div class="ai-row">
                <button type="button" class="btn-ai" data-ai-parse="1"${aiBuilder.busy ? " disabled" : ""}>
                ${aiBuilder.busy === "parse" ? "⏳ Parsing…" : "✨ Parse (AI)"}</button>
                <button type="button" class="btn-ai" data-ai-subtasks="1"${aiBuilder.busy ? " disabled" : ""}>
                ${aiBuilder.busy === "subtasks" ? "⏳ Generating…" : "✨ Break into sub-habits (AI)"}</button>
            </div>
            ${status}${preview}
            <p class="err" id="ferr" role="alert" hidden></p>
            ${catSel('id="cat"', state.cats[0].id)}
            <label class="note" for="tier">Priority tier</label>
            ${tierSel('id="tier"', "growth")}
            <select id="t" aria-label="Habit type">
                <option value="yes">Yes or no</option>
                <option value="num">A number (minutes, glasses, pages…)</option>
                <option value="time">A time of day (wake up, meals…)</option>
                <option value="group">Group (checklist of sub-habits)</option>
            </select>
            <div class="row" id="numopts" hidden>
                <input id="u" maxlength="14" placeholder="Unit, e.g. minutes" aria-label="Unit">
                <input id="g" type="number" min="0" step="any" inputmode="decimal" placeholder="Daily goal (optional)" aria-label="Daily goal">
            </div>
            <div id="timeopts" hidden>
                <label class="note" for="tt">On or before (optional)</label>
                <input id="tt" type="time">
            </div>
            <div id="sdwrap">
                <label class="note" for="sd">Start date. Set once, up to 7 days back (to fill in the past) or 7 days ahead. It can’t be changed after the habit is added.</label>
                <input id="sd" type="date" value="${TODAY()}" min="${w.min}" max="${w.max}">
            </div>
            <p class="note">After adding, the edit panel opens so you can set how often, several sessions a day, a finish-by time, details and more.</p>
            <button class="add">Add habit</button>
        </form>`;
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

const cueField = x => html`<label class="note">Cue trigger (optional)</label><input data-f="cue" data-id="${x.id}" maxlength="140" value="${x.cue || ""}" placeholder="After I make coffee, I will..." aria-label="Cue trigger">`;

function editPanelOptions(x, P) {
    return html`
        ${!P.group ? cueField(x) : ""}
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
        ${panelActions(x)}`;
}

export function editPanel(x) {
    const P = habitFieldPlan(x);
    const { editSub, aiLabel } = aiEditPreview(x.id);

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
            ${!P.group ? html`<div><label class="note">Priority tier</label>${tierSel(html`data-f="tier" data-id="${x.id}"`, x.tier || "growth")}</div>` : ""}
            ${editPanelOptions(x, P)}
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
const hrow = (x, kid, viewMode = "list") => {
    const isEditing = ui.editing === x.id;
    return itemCard({
        viewMode,
        className: kid ? "kid" : "",
        style: `--c:${safeColor(x.color)}`,
        expanded: isEditing,
        title: html`${ic(x)}${x.name}`,
        description: habitMeta(x),
        extra: isEditing ? editPanel(x) : "",
        actions: html`${nearEnd(x) ? html`<button class="link" data-extend="${x.id}">Add 66 days</button>` : ""}<button class="link" data-edit="${x.id}">${isEditing ? "Close" : "Edit"}</button>`,
    });
};
const withKids = (b, viewMode = "list") => [hrow(b.habit, false, viewMode), ...b.kids.map(k => hrow(k, true, viewMode))];
const listSection = (key, icon, name, color, items, viewMode = "list") => {
    const col = state.settings.hcollapsed[key];
    return html`<button class="cat" data-hcc="${key}" aria-expanded="${String(!col)}"><i style="background:${color}"></i>${icon}${name}<small>${items.length} ${col ? "▸" : "▾"}</small></button>${col ? "" : itemGrid({ viewMode, items: items.flatMap(b => withKids(b, viewMode)) })}`;
};
export function habitsView(all = state.habits, viewMode = "list") {
    const newBtn = ui.reorder ? "" : html`<button type="button" class="add" data-newtoggle>${ui.showNew ? "Cancel" : "+ New habit"}</button>`;
    const actions = html`<span class="row"><button type="button" class="nb" data-habmanage aria-expanded="${String(!!ui.habManage)}">${ui.habManage ? "Done" : "Templates"}</button><button type="button" class="nb" data-reorder>${ui.reorder ? "Done" : "Reorder"}</button></span>`;
    const activeCount = all.filter(h => h.type !== "group" && !h.archived && !h.arch).length;
    const archivedCount = all.filter(h => h.type !== "group" && (h.archived || h.arch)).length;
    const hero = !all.length && !ui.reorder
        ? pageHero({
            empty: true,
            icon: "＋",
            titleId: "habits-empty-title",
            title: "Start with one small habit",
            note: "Add a habit below or start from a template under Templates.",
            cta: newBtn,
        })
        : pageHero({
            visual: html`<span class="page-hero-icon" aria-hidden="true">✓</span>`,
            title: "Your habits",
            topAction: actions,
            note: `${activeCount} active${archivedCount ? ` · ${archivedCount} archived` : ""}`,
            ariaLabel: "Habits summary",
        });
    if (ui.reorder) { return html`${hero}${reorderView()}`; }
    const mgr = habManagePanel();
    const form = ui.showNew ? newForm() : "";
    const model = habitsGroups(all);
    if (!all.length) { return html`${hero}${mgr}${form}<p class="empty">No habits yet. Use the button above, or start from a template under Manage.</p>`; }
    const anyOpen = state.cats.some(c => !state.settings.hcollapsed[c.id]);
    const archived = model.find(s => s.key === "_arch");
    const note = scienceNote("habitFormation", { label: "Why consistency beats perfection", compact: true });
    const expandAll = html`<p style="text-align:right;margin:0"><button class="link" data-hall="${anyOpen ? "collapse" : "expand"}">${anyOpen ? "Collapse all" : "Expand all"}</button></p>`;
    const groups = model.filter(s => s.key !== "_arch").map(s => listSection(s.key, ci(s.category), s.category.name, safeColor(s.category.color), s.items, viewMode));
    return html`${hero}${mgr}${form}${note}${expandAll}${groups}${archived ? listSection("_arch", "", "Archived", "var(--mute)", archived.items, viewMode) : ""}`;
}
/* ---- Habits: view modes and sorting (sorting only changes the order shown; the saved manual order is untouched) */
export const HV_SORTS = [["manual", "Manual order"], ["az", "A to Z"], ["time", "Time of day"], ["spent", "Most time, last 30 days"], ["streak", "Best streak"], ["new", "Newest first"]];
export const HV_MODES = [["list", "List"], ["cards", "Cards"], ["compact", "Compact"]];
/* Habits screen: sort bar + list driven by the universal Plan view mode (falls back to saved hv.mode). */
export function habitsScreen({ viewMode = "" } = {}) {
    if (ui.reorder) { return habitsView(); }
    const hv = state.settings.hv, list = habitsOrder(state.habits, hv);
    const mode = viewMode || hv.mode || "list";
    return html`<div class="hvbar" style="justify-content:flex-end"><select id="hvsort" aria-label="Sort habits">${HV_SORTS.map(([v, l]) => html`<option value="${v}"${hv.sort === v ? " selected" : ""}>${l}</option>`)}</select></div>${habitsView(list, mode)}`;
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
    await runBusy(el, async () => {
        const { dispatch } = await import("#application/dispatcher.js");
        const out = dispatch("account/setHabitVisibility", { habitId: el.dataset.hvis, visibility: el.value });
        const res = await out?.result;
        toast(res?.ok ? `Visibility set to ${res.visibility}.` : (res?.error || "Could not update visibility."), false, { tone: res?.ok ? "ok" : "err" });
        render();
    });
});

onAction("data-hpub", async el => {
    await runBusy(el, async () => {
        const { dispatch } = await import("#application/dispatcher.js");
        const out = dispatch("account/publishHabit", { habitId: el.dataset.hpub });
        const res = await out?.result;
        toast(res?.ok ? "Published habit template to community feed." : (res?.error || "Publish failed."), false, { tone: res?.ok ? "ok" : "err" });
        render();
    });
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
    if (r.error) { toast(r.error, false, { tone: "err" }); }
    else if (r.notice) { toast(r.notice, false, { tone: "warn" }); }
    else { toast("Saved.", false, { tone: "ok", duration: 1500 }); }
    if (r.redraw) { render(); }
});
onChange("data-slby", el => {
    setSlotDeadline(el.dataset.id, el.dataset.slby, el.value);
    toast("Deadline saved.", false, { tone: "ok", duration: 1600 });
});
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
    const tierEl = document.getElementById("tier");
    if (tierEl && ["anchor", "growth", "optional"].includes(tierEl.value)) { made.habit.tier = tierEl.value; }
    applyAiBuilderToHabit(made.habit);
    ui.editing = made.habit.id;
    ui.showNew = false;
    addHabit(made.habit);
    const el = document.querySelector(".edit");
    if (el) { el.scrollIntoView({ block: "center" }); }
    toast("Added. Set how often, several sessions a day, a finish-by time and more below.", false, { tone: "ok" });
});
/* ---- what is open, armed or shown is the screen's own state; the rest are commands */
onAction("data-edit", el => { const id = el.dataset.edit; ui.editing = ui.editing === id ? null : id; ui.armed = null; render(); });
onAction("data-newtoggle", () => { ui.showNew = !ui.showNew; ui.habManage = ""; render(); });
onAction("data-reorder", () => { ui.reorder = !ui.reorder; ui.showNew = false; ui.habManage = ""; render(); });
onAction("data-showoff", () => { ui.showOff = !ui.showOff; render(); });
onAction("data-ec", el => {
    setHabitColor(el.dataset.ec, el.dataset.c);
    toast("Colour updated.", false, { tone: "ok", duration: 1500 });
});
onAction("data-arch", el => {
    const h = state.habits.find(x => x.id === el.dataset.arch);
    const wasArch = Boolean(h && h.arch);
    toggleArchived(el.dataset.arch);
    toast(wasArch ? "Habit restored." : "Habit archived.", false, { tone: "ok", duration: 2200 });
});
/* two taps: the first arms the delete, the second deletes */
onAction("data-rm", el => {
    const id = el.dataset.rm;
    if (ui.armed === id) {
        ui.armed = null;
        deleteHabit(id);
        toast("Habit deleted.", false, { tone: "warn" });
    }
    else {
        ui.armed = id;
        render();
    }
});
onAction("data-hcc", el => toggleCategoryCollapsed(el.dataset.hcc));
onAction("data-hall", el => setAllCollapsed(el.dataset.hall === "collapse"));
onAction("data-ed", el => {
    toggleWeekday(el.dataset.id, +el.dataset.ed);
    toast("Schedule updated.", false, { tone: "ok", duration: 1500 });
});
onAction("data-hic", el => {
    setHabitIcon(el.dataset.hic, el.dataset.v);
    toast("Icon updated.", false, { tone: "ok", duration: 1500 });
});
onAction("data-extend", el => {
    const r = extendCycle(el.dataset.extend);
    if (r.ok) { toast(r.habit.name + " now runs until " + fmt(r.until, { day: "numeric", month: "short", year: "numeric" }) + ".", false, { tone: "ok" }); }
});
