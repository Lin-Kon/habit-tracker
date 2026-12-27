import { ui } from "#domain/state.js";
import { dueText, gl, goalColor, goalHistorySummary, goalProg, goalsOrder, objLinked, objProg } from "#domain/goals-logic.js";
import { itemCard, itemGrid } from "#ui/kit/item-grid.js";
import { html } from "#ui/kit/template.js";
import { pageHero, ring } from "#ui/kit/ui-kit.js";
import { scienceNote } from "#ui/kit/science-note.js";


/* view-goals.js: the Goals screen. goals-logic.js measures the goals and orders them; this file draws them. */

export const objText = (o, p) => o.mode === "check" ? (o.done ? "Done" : "Not done yet") : p.v + " of " + p.t + (o.mode === "days" ? " check-ins" : o.unit ? " " + o.unit : o.mode === "time" ? " h" : "");
export const goalForm = g => {
    const p = g ? "xge" : "xg";
    return html`
        <div class="edit" style="--c:var(--moss)">
            <label class="note" for="${p}-name">Goal name</label>
            <input id="${p}-name" maxlength="80" value="${g ? g.name : ""}" placeholder="e.g. Pass the BCS preliminary">
            <label class="note" for="${p}-desc">Why it matters (optional)</label>
            <textarea id="${p}-desc" data-f2 rows="2" maxlength="300" placeholder="Short reminder of why this goal matters to you">${g ? g.desc || "" : ""}</textarea>
            <label class="note" for="${p}-due">Target date (optional)</label>
            <input id="${p}-due" type="date" value="${g ? g.due || "" : ""}">
            <div class="row wrap">${g ? html`
                <button class="add" data-xgeditsave="${g.id}">Save goal</button>
                <button class="btn" data-xgedit="${g.id}">Cancel</button>` : html`
                <button class="add" data-xgsave>Add goal</button>`}
            </div>
        </div>`;
};
export const objForm = (g, o) => {
    const p = o ? "xoe" : "xo", m = o ? o.mode : "time";
    return html`
        <div class="edit" style="--c:var(--moss)">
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
            <div class="row wrap">${o ? html`
                <button class="add" data-xoeditsave="${o.id}">Save objective</button>
                <button class="btn" data-xoedit="${o.id}">Cancel</button>` : html`
                <button class="add" data-xosave="${g.id}">Add objective</button>`}
            </div>
        </div>`;
};
export function objCard(o) {
    if (ui.gObjEdit === o.id) { return objForm(null, o); }
    const p = objProg(o), L = objLinked(o), auto = o.mode === "time" || o.mode === "days";
    const links = auto ? (L.length ? "Linked: " + L.map(x => x.name).join(", ") : "No habits linked yet. Open a habit’s edit panel and choose this objective under “Supports objective”.") : "";
    return html`<div class="obj"><div class="mh"><b>${o.name}</b><span class="meta">${objText(o, p)}</span></div><div class="meter" style="--c:var(--moss)"><i style="width:${p.p}%"></i></div>${o.mode === "num"
        ? html`<input type="number" min="0" step="any" inputmode="decimal" data-xcur="${o.id}" value="${o.cur || ""}" placeholder="Progress so far" aria-label="Progress so far">` : ""}${o.mode === "check"
            ? html`
            <button class="btn" data-xocheck="${o.id}">${o.done ? "Undo done" : "Mark done"}</button>` : ""}
            <div class="meta">${[links, dueText(o.due)].filter(Boolean).join(" · ")}</div>
                <div class="row wrap">
                    <button class="link" data-xoedit="${o.id}">Edit objective</button>
                    <button class="link" data-xodel="${o.id}">${ui.gArm === "o" + o.id ? "Tap again to delete" : "Delete objective"}</button>
                </div>
            </div>`;
}
function goalHistoryDisclosure(g) {
    const hist = goalHistorySummary(g);
    if (!hist.count || !hist.latest) { return ""; }
    return html`<details class="los-disclosure"><summary><b>Change history</b> (${hist.count})</summary><p class="meta">Last change (${hist.latest.at}): replaced ${hist.replacedFields.join(", ")} · carried forward ${hist.carriesForwardCount} objective${hist.carriesForwardCount === 1 ? "" : "s"} at ${hist.latest.carriesForward.progress}% progress. Previous title: “${hist.latest.previous.name}”.</p></details>`;
}
export function goalCard(g, i, viewMode = "list") {
    const p = goalProg(g), open = ui.gOpen === g.id, col = goalColor(i), st = g.status;
    const meta = [st === "done" ? "Done" : st === "paused" ? "Paused" : "", dueText(g.due), g.obj.length + (g.obj.length === 1 ? " objective" : " objectives")].filter(Boolean).join(" · ");
    const panel = open ? html`
        <div class="pnl">${ui.gEdit === g.id ? goalForm(g) : g.desc ? html`
            <p class="desc">${g.desc}</p>` : ""}
            ${g.obj.length ? g.obj.map(objCard) : html`
            <p class="meta">No objectives yet. Add one you can measure.</p>`}
            ${ui.gObjNew === g.id ? objForm(g) : html`
            <button class="btn" data-xonew="${g.id}">+ Add objective</button>`}
            ${goalHistoryDisclosure(g)}
            <div class="row wrap">
                <button class="link" data-xgedit="${g.id}">${ui.gEdit === g.id ? "Cancel edit" : "Edit goal"}</button>
                <button class="link" data-xg="${g.id}" data-xgstat="${st === "paused" ? "active" : "paused"}">${st === "paused" ? "Resume" : "Pause"}</button>
                <button class="link" data-xg="${g.id}" data-xgstat="${st === "done" ? "active" : "done"}">${st === "done" ? "Reopen" : "Mark goal done"}</button>
                <button class="link" data-xgdel="${g.id}">${ui.gArm === "g" + g.id ? "Tap again to delete" : "Delete goal"}</button>
            </div>
        </div>` : "";
    return itemCard({
        viewMode,
        style: `--c:${col}`,
        expanded: open,
        title: html`<span style="display:inline-flex;align-items:center;gap:8px">${ring(p, col, 36, "g:" + g.id)}<span>${g.name}</span></span>`,
        description: meta,
        extra: panel,
        actions: html`<button class="link" data-xgopen="${g.id}">${open ? "Close" : "Open"}</button>`,
    });
}
export function goalsView({ viewMode = "list", showHeaderAction = true } = {}) {
    const goals = gl();
    const newBtn = html`<button type="button" class="add" data-xgnew>${ui.gNew ? "Cancel" : "+ New goal"}</button>`;
    const form = ui.gNew ? goalForm() : "";
    if (!goals.length) {
        return html`${pageHero({
            empty: true,
            icon: "🎯",
            titleId: "goals-empty-title",
            title: "Start with one goal",
            note: "Break an outcome into measurable objectives, then link your habits to them.",
            cta: showHeaderAction ? newBtn : "",
        })}${form}`;
    }
    const active = goals.filter(g => g.status !== "done" && g.status !== "paused");
    const done = goals.filter(g => g.status === "done").length;
    const avgPct = Math.round(goals.reduce((s, g) => s + goalProg(g), 0) / goals.length);
    const doneAll = done === goals.length;
    const hero = pageHero({
        visual: ring(avgPct, doneAll ? "var(--emerald)" : "var(--moss)", 58, "goals-hero"),
        title: "Your goals",
        topAction: showHeaderAction ? newBtn : "",
        note: `${active.length} active · ${done} done · ${goals.length} total`,
        doneAll,
        ariaLabel: "Goals summary",
    });
    return html`${hero}${form}${scienceNote("goalSetting", { label: "Why specific goals work", compact: true })}${itemGrid({ viewMode, items: goalsOrder().map(x => goalCard(x.g, x.i, viewMode)) })}`;
}
