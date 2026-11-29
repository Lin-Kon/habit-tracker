import { html } from "./template.js";
import { dueText, gl, goalProg, goalsOrder, objLinked, objProg } from "./goals-logic.js";
import { ui } from "./state.js";
import { PAL } from "./core.js";
import { ring } from "./ui-kit.js";


/* view-goals.js: the Goals screen. goals-logic.js measures the goals and orders them; this file draws them. */

export const objText = (o, p) => o.mode === "check" ? (o.done ? "Done" : "Not done yet") : p.v + " of " + p.t + (o.mode === "time" ? " h" : o.mode === "days" ? " check-ins" : o.unit ? " " + o.unit : "");
export const goalForm = () => html`<div class="edit" style="--c:var(--moss)"><input id="xg-name" maxlength="80" placeholder="Goal, e.g. Pass the BCS preliminary" aria-label="Goal name"><textarea id="xg-desc" data-f2 rows="2" maxlength="300" placeholder="Why it matters (optional)" aria-label="Goal details"></textarea><label class="note" for="xg-due">Target date (optional)</label><input id="xg-due" type="date"><button class="add" data-xgsave>Add goal</button></div>`;
export const objForm = g => html`<div class="edit" style="--c:var(--moss)"><input id="xo-name" maxlength="80" placeholder="Objective, e.g. Finish the English grammar syllabus" aria-label="Objective name"><select id="xo-mode" aria-label="How to measure"><option value="time">Time from linked habits (hours)</option><option value="days">Check-ins from linked habits (days done)</option><option value="num">A number I update myself</option><option value="check">Simply done or not done</option></select><div class="cols"><div><label class="note">Target (hours, days or amount)</label><input id="xo-target" type="number" min="0" step="any" inputmode="decimal"></div><div><label class="note">Unit (own number only)</label><input id="xo-unit" maxlength="14" placeholder="e.g. mock tests"></div></div><label class="note" for="xo-due">Due date (optional)</label><input id="xo-due" type="date"><button class="add" data-xosave="${g.id}">Add objective</button></div>`;
export function objCard(o) {
    const p = objProg(o), L = objLinked(o), auto = o.mode === "time" || o.mode === "days";
    const links = auto ? (L.length ? "Linked: " + L.map(x => x.name).join(", ") : "No habits linked yet. Open a habit’s edit panel and choose this objective under “Supports objective”.") : "";
    return html`<div class="obj"><div class="mh"><b>${o.name}</b><span class="meta">${objText(o, p)}</span></div><div class="meter" style="--c:var(--moss)"><i style="width:${p.p}%"></i></div>${o.mode === "num"
        ? html`<input type="number" min="0" step="any" inputmode="decimal" data-xcur="${o.id}" value="${o.cur || ""}" placeholder="Progress so far" aria-label="Progress so far">` : ""}${o.mode === "check"
        ? html`<button class="btn" data-xocheck="${o.id}">${o.done ? "Undo done" : "Mark done"}</button>` : ""}<div class="meta">${[links, dueText(o.due)].filter(Boolean).join(" · ")}</div><button class="link" data-xodel="${o.id}">${ui.gArm === "o" + o.id ? "Tap again to delete" : "Delete objective"}</button></div>`;
}
export function goalCard(g, i) {
    const p = goalProg(g), open = ui.gOpen === g.id, col = PAL[i % PAL.length], st = g.status;
    const meta = [st === "done" ? "Done" : st === "paused" ? "Paused" : "", dueText(g.due), g.obj.length + (g.obj.length === 1 ? " objective" : " objectives")].filter(Boolean).join(" · ");
    return html`<section class="habit sm" style="--c:${col}"><div class="top">${ring(p, col, 54, "g:" + g.id)}<div class="grow"><div class="name">${g.name}</div><div class="meta">${meta}</div></div><button class="link" data-xgopen="${g.id}">${open ? "Close" : "Open"}</button></div>${open
        ? html`<div class="pnl">${g.desc ? html`<p class="desc">${g.desc}</p>` : ""}${g.obj.length ? g.obj.map(objCard) : html`<p class="meta">No objectives yet. Add one you can measure.</p>`}${ui.gObjNew === g.id ? objForm(g) : html`<button class="btn" data-xonew="${g.id}">+ Add objective</button>`}<div class="row wrap"><button class="link" data-xg="${g.id}" data-xgstat="${st === "paused" ? "active" : "paused"}">${st === "paused" ? "Resume" : "Pause"}</button><button class="link" data-xg="${g.id}" data-xgstat="${st === "done" ? "active" : "done"}">${st === "done" ? "Reopen" : "Mark goal done"}</button><button class="link" data-xgdel="${g.id}">${ui.gArm === "g" + g.id ? "Tap again to delete" : "Delete goal"}</button></div></div>`
        : ""}</section>`;
}
export function goalsView() {
    const head = html`<div class="nav"><b style="text-align:left;font-size:1.15rem">Your goals</b><button class="add" data-xgnew>${ui.gNew ? "Cancel" : "+ New goal"}</button></div>${ui.gNew ? goalForm() : ""}`;
    if (!gl().length)
        return html`${head}${ui.gNew ? "" : html`<div class="gcard"><b>Start with one goal</b><p class="meta">A goal is the outcome you want, like “Pass the BCS preliminary”. Break it into objectives you can measure, then link your habits to them. Habits work fine without any of this.</p></div>`}`;
    return html`${head}${goalsOrder().map(x => goalCard(x.g, x.i))}`;
}
