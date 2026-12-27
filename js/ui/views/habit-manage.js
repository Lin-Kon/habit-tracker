import { state, ui } from "#domain/state.js";
import { openSec } from "#domain/core.js";
import { TEMPLATES } from "#domain/templates.js";
import { addCategory, canDeleteCategory, deleteCategory, setBudget, setCategoryField, setCategoryIcon, setPeriodField, setPrompts } from "#application/settings-commands.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { catErr, onAction, onChange, onInput, onSubmit, render } from "#ui/kit/ui-kit.js";
import { applyTpl } from "../actions.js";
import { ci } from "./view-day.js";

/* habit-manage.js: Shared Habit setup panels (Categories, Templates, Times of day, Daily budgets). */

const categoryRow = (c, iconPicker) => html`
    <div class="crow">
        <button type="button" class="ico" data-cip="${c.id}" aria-label="Change icon of ${c.name}">${c.icon || "＋"}</button>
        <input type="color" data-cf="color" data-cid="${c.id}" value="${c.color}" aria-label="Colour of ${c.name}">
        <input data-cf="name" data-cid="${c.id}" value="${c.name}" maxlength="30" aria-label="Category name">
        <button type="button" class="btn-ghost" data-cdel="${c.id}">${ui.armed === "c" + c.id ? "Tap again" : "Delete"}</button>
    </div>
    ${ui.iconEdit === c.id ? iconPicker(html`data-cic="${c.id}" data-v`, c.icon, false) : ""}`;
const categoriesPanel = iconPicker => html`
    <div class="set-body">
        <div class="los-prefs-panel">
            ${state.cats.map(c => categoryRow(c, iconPicker))}
            <form id="cfm" class="crow">
                <input id="cn" maxlength="30" placeholder="New category" aria-label="New category name">
                <button type="submit" class="btn">Add</button>
            </form>
            <p class="err" id="cerr" role="alert" hidden></p>
            <p class="hint">To change the order of categories and habits, open Reorder from the Habits menu.</p>
        </div>
    </div>`;
const templatesPanel = () => {
    const packs = TEMPLATES.filter(t => t.kind !== "life_area");
    const areas = TEMPLATES.filter(t => t.kind === "life_area");
    return html`
        <div class="set-body">
            <p class="meta"><b>Starter packs</b></p>
            ${packs.map(t => html`
            <button type="button" class="btn tpl" data-tpl="${t.id}">${t.name}<small>${t.desc}</small></button>`)}${areas.length ? html`
            <p class="meta" style="margin-top:8px"><b>Life areas</b></p>
            ${areas.map(t => html`
            <button type="button" class="btn tpl" data-tpl="${t.id}">${t.icon ? `${t.icon} ` : ""}${t.name}
                <small>${t.desc}</small>
            </button>`)}` : ""}
            <p class="hint">A template adds its habits to what you already have and never replaces anything. Targets and frequencies are suggestions, so edit them to suit you.</p>
        </div>`;
};
const periodRow = (p, i) => html`
    <div class="prow">
        <input data-pi="${i}" data-pf="name" value="${p.name}" maxlength="20" aria-label="Period name">
        ${i === 0 ? html`<input type="time" value="00:00" disabled aria-label="Starts at (fixed)">` : html`
        <input type="time" data-pi="${i}" data-pf="from" value="${p.from}" aria-label="Starts at">`}
        <span class="meta">until ${p.to}</span>
    </div>`;
const periodsPanel = () => html`
    <div class="set-body">
        <div class="los-prefs-panel">
            <p class="hint" style="margin:0">Used for “finish by” deadlines. Periods follow each other with no gaps or overlaps (at least 30 min each, from 00:00 to 23:59).</p>
            ${state.periods.map(periodRow)}
        </div>
    </div>`;
const budgetRow = c => html`
    <label class="los-pref-row">
        <span class="los-pref-copy"><b>${ci(c)}${c.name}</b><small>Daily limit in minutes</small></span>
        <input type="number" min="0" step="5" data-bud="${c.id}" value="${(state.settings.budgets || {})[c.id] || ""}" placeholder="No limit" aria-label="Daily minutes for ${c.name}" style="width:120px">
    </label>`;
const budgetsPanel = () => html`
    <div class="set-body">
        <div class="los-prefs-panel">
            <p class="hint" style="margin:0">Going over a daily limit shows a gentle note on the Log tab. Nothing is blocked.</p>
            ${state.cats.map(budgetRow)}
            <label class="los-pref-row">
                <span class="los-pref-copy"><b>Gentle prompts</b><small>Show budget notes on the Log tab.</small></span>
                <input type="checkbox" id="prm"${state.settings.prompts !== false ? " checked" : ""}>
            </label>
        </div>
    </div>`;

/* habit-manage.js: Shared Habit setup panels.
   Categories, Times of day, and Budgets live in Plan -> Settings via planManageSettings().
   Templates stay under Habits via habManagePanel(). */
export function planManageSettings(iconPicker) {
    const budgetCount = Object.values(state.settings.budgets || {}).filter(v => Number(v) > 0).length;
    const tabs = [
        ["cats", "Categories", `${state.cats.length} total`, () => categoriesPanel(iconPicker)],
        ["tod", "Times of day", `${state.periods.length} periods`, periodsPanel],
        ["bud", "Budgets", budgetCount ? `${budgetCount} set` : "No limits", budgetsPanel],
    ];
    return html`
        <div class="cal-setup">
            <h2 class="set-group">Habits &amp; schedule</h2>
            ${tabs.map(([id, label, badge, renderPanel]) => html`
                <details data-sec="pset-${id}"${openSec["pset-" + id] ? " open" : ""}>
                    <summary><span class="set-sum"><span>${label}</span><span class="set-badge">${badge}</span></span></summary>
                    ${renderPanel()}
                </details>`)}
        </div>`;
}

export function habManagePanel() {
    if (!ui.habManage) { return ""; }
    return html`
        <section class="gcard hab-mgr" aria-label="Habit templates">
            <details data-sec="hmg-tpl" open>
                <summary><span class="set-sum"><span>Templates</span></span></summary>
                ${templatesPanel()}
            </details>
        </section>`;
}

onAction("data-habmanage", () => { ui.habManage = ui.habManage ? "" : "tpl"; ui.showNew = false; ui.reorder = false; ui.armed = null; render(); });
onAction("data-hmgtab", (el, e) => { e?.preventDefault(); ui.habManage = el.dataset.hmgtab; ui.armed = null; render(); });
onAction("data-tpl", el => applyTpl(el.dataset.tpl));
onAction("data-cip", el => { ui.iconEdit = ui.iconEdit === el.dataset.cip ? null : el.dataset.cip; render(); });
onAction("data-cic", el => { ui.iconEdit = null; setCategoryIcon(el.dataset.cic, el.dataset.v); toast("Icon updated.", false, { tone: "ok", duration: 1800 }); });
onAction("data-cdel", el => {
    const id = el.dataset.cdel;
    if (!canDeleteCategory()) {
        toast("Keep at least one category.", false, { tone: "warn" });
        return;
    }
    if (ui.armed !== "c" + id) {
        ui.armed = "c" + id;
        render();
        return;
    }
    ui.armed = null;
    deleteCategory(id);
    toast("Category deleted.", false, { tone: "warn" });
});
onChange("data-cf", el => {
    const r = setCategoryField(el.dataset.cid, el.dataset.cf, el.value);
    if (r.restore !== undefined) { el.value = r.restore; }
    if (r.error) { toast(r.error, false, { tone: "err" }); }
    else { toast("Category saved.", false, { tone: "ok", duration: 1800 }); }
});
onChange("data-pi", el => {
    const r = setPeriodField(el.dataset.pi, el.dataset.pf, el.value);
    if (r.restore !== undefined) { el.value = r.restore; }
    if (r.error) { toast(r.error, false, { tone: "err" }); }
    else { toast("Time period saved.", false, { tone: "ok", duration: 1800 }); }
});
onChange("data-bud", el => { setBudget(el.dataset.bud, el.value); toast("Budget saved.", false, { tone: "ok", duration: 1800 }); });
onInput("prm", el => { setPrompts(el.checked); toast(el.checked ? "Gentle prompts enabled." : "Gentle prompts hidden.", false, { duration: 1800 }); });
onSubmit("cfm", () => {
    const r = addCategory(document.getElementById("cn").value);
    catErr(r.error || "");
    if (!r.error) { toast("Category added.", false, { tone: "ok" }); }
});
