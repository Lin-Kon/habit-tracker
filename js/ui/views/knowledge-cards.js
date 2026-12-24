import { state } from "#domain/state.js";
import { ds } from "#domain/dates.js";
import { formatDate } from "#domain/time-math.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { onAction, onSubmit, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* knowledge-cards.js: Knowledge Bank create, list, apply, delete, and edit cards. */
let showKbForm = false;
let editKbId = null;

export function knowledgeBankCard() {
  const items = state.knowledgeBank || [];
  return html`<section class="los-card knowledge-bank" aria-label="Knowledge Bank"><div class="los-card-head"><div><h3>Knowledge Bank</h3><p class="muted">Keep ideas you want to remember or apply.</p></div><div class="row wrap" style="gap:6px;align-items:center"><span class="los-badge">${items.length} saved</span><button type="button" class="nb" data-kb-new-toggle>${showKbForm ? "Cancel" : "+ Save idea"}</button></div></div>${showKbForm ? html`<form id="knowledge-create-form" class="reflection-form"><input name="title" required placeholder="Idea, technique, or principle" aria-label="Knowledge title"><textarea name="summary" rows="2" placeholder="What does it mean to you?" aria-label="Knowledge summary"></textarea><button type="submit" class="btn primary">Save idea</button></form>` : ""}${items.slice(-5).reverse().map(item => html`<div class="knowledge-item"><div><b>${item.title}</b><p class="muted">${item.summary || item.notes || "No summary yet."}</p>${item.appliedAt ? html`<small class="meta">Applied ${formatDate(ds(new Date(item.appliedAt)))}</small>` : ""}${item.palaceLink ? html`<small class="meta"> · Placed in Memory Palace</small>` : ""}</div><div class="row wrap"><button type="button" class="nb" data-knowledge-edit="${item.id}">${editKbId === item.id ? "Close" : "Edit"}</button><button type="button" class="nb" data-knowledge-apply="${item.id}">Mark applied</button><button type="button" class="nb" data-knowledge-delete="${item.id}">Delete</button></div></div>`)}</section>`;
}

export function knowledgeEditCard() {
  if (!editKbId) { return ""; }
  const item = (state.knowledgeBank || []).find(entry => entry && entry.id === editKbId);
  if (!item) { editKbId = null; return ""; }
  const tagsText = Array.isArray(item.tags) ? item.tags.join(", ") : "";
  const goals = (state.goals || []).filter(g => !g.archived);
  const tasks = (state.tasks || []).filter(t => t && t.status === "open");
  return html`<section class="los-card" aria-label="Edit knowledge item"><div class="los-card-head"><h3>Refine idea</h3><button type="button" class="nb" data-knowledge-edit-cancel>Cancel</button></div><form id="knowledge-edit-form" class="reflection-form" data-knowledge-id="${item.id}"><input name="title" value="${item.title}" required aria-label="Edit knowledge title"><textarea name="summary" rows="2" aria-label="Edit knowledge summary">${item.summary || ""}</textarea><textarea name="notes" rows="2" placeholder="Notes (optional)" aria-label="Edit notes">${item.notes || ""}</textarea><input name="source" value="${item.source || ""}" placeholder="Source (optional)" aria-label="Edit source"><input name="tags" value="${tagsText}" placeholder="Tags, comma-separated" aria-label="Edit tags">${goals.length || tasks.length ? html`<div class="row wrap">${goals.length ? html`<select name="goalId" aria-label="Link goal"><option value="">No linked goal</option>${goals.map(g => html`<option value="${g.id}"${item.goalId === g.id ? " selected" : ""}>Goal: ${g.title || g.name || g.id}</option>`)}</select>` : ""}${tasks.length ? html`<select name="taskId" aria-label="Link task"><option value="">No linked task</option>${tasks.map(t => html`<option value="${t.id}"${item.taskId === t.id ? " selected" : ""}>Task: ${t.title || t.id}</option>`)}</select>` : ""}</div>` : ""}<button type="submit" class="btn">Save changes</button></form>${item.palaceLink ? html`<button type="button" class="btn" data-view="palace">Open Memory Palace</button>` : ""}</section>`;
}

onAction("data-kb-new-toggle", () => { showKbForm = !showKbForm; render(); });
onAction("data-knowledge-edit", el => {
  const id = el.dataset.knowledgeEdit;
  editKbId = editKbId === id ? null : id;
  render();
});
onAction("data-knowledge-edit-cancel", () => { editKbId = null; render(); });

onSubmit("knowledge-create-form", async form => {
  const fd = new FormData(form);
  const res = await dispatch("knowledge/create", { title: fd.get("title"), summary: fd.get("summary"), origin: "user" });
  if (res?.ok) { showKbForm = false; toast("Idea saved."); form.reset(); render(); }
});

onSubmit("knowledge-edit-form", async form => {
  const fd = new FormData(form);
  const tags = String(fd.get("tags") || "").split(",").map(t => t.trim()).filter(Boolean);
  const goalId = String(fd.get("goalId") || "") || null;
  const taskId = String(fd.get("taskId") || "") || null;
  const res = await dispatch("knowledge/update", { id: form.dataset.knowledgeId, title: fd.get("title"), summary: fd.get("summary"), notes: fd.get("notes"), source: fd.get("source"), tags, goalId, taskId });
  if (res?.ok) { editKbId = null; toast("Idea updated."); render(); }
});

onAction("data-knowledge-delete", async el => {
  if (typeof confirm === "function" && !confirm("Delete this knowledge item?")) { return; }
  const res = await dispatch("knowledge/delete", { id: el.dataset.knowledgeDelete });
  if (res?.ok) {
    if (editKbId === el.dataset.knowledgeDelete) { editKbId = null; }
    toast("Idea deleted.");
    render();
  }
});

onAction("data-knowledge-apply", async el => {
  const res = await dispatch("knowledge/recordApplication", { id: el.dataset.knowledgeApply, note: "Applied from Today" });
  if (res?.ok) { toast("Application recorded."); render(); }
});
