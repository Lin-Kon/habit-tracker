import { state, getViewState } from "#domain/state.js";
import { ds } from "#domain/dates.js";
import { formatDate } from "#domain/time-math.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { onAction, onSubmit, render, runBusy } from "#ui/kit/ui-kit.js";
import { confirmDialog } from "#ui/kit/confirm.js";
import { toast } from "#ui/kit/toast.js";

/* knowledge-cards.js: Knowledge Bank create, search/filter, show-all toggle, list, apply, delete, and edit cards. */
const KB_LIMIT = 5;
const kbUi = () => getViewState("knowledge", { showForm: false, editId: null, query: "", showAll: false });

function matchesQuery(item, q) {
  if (!q) { return true; }
  const tags = Array.isArray(item.tags) ? item.tags.join(" ") : "";
  const haystack = `${item.title || ""} ${item.summary || ""} ${item.notes || ""} ${item.source || ""} ${tags}`.toLowerCase();
  return haystack.includes(q);
}

export function knowledgeBankCard() {
  const vs = kbUi();
  const items = state.knowledgeBank || [];
  const q = String(vs.query || "").trim().toLowerCase();
  const filtered = items.slice().reverse().filter(item => item && matchesQuery(item, q));
  const hasMore = filtered.length > KB_LIMIT;
  const visible = vs.showAll || !hasMore ? filtered : filtered.slice(0, KB_LIMIT);
  const showControls = items.length > KB_LIMIT || Boolean(q);
  return html`
    <section class="los-card knowledge-bank" aria-label="Knowledge Bank">
      <div class="los-card-head">
        <div>
          <h3>Knowledge Bank</h3>
          <p class="muted">Keep ideas you want to remember or apply.</p>
        </div>
        <div class="row wrap" style="gap:6px;align-items:center">
        <span class="los-badge">${items.length} saved</span>
        <button type="button" class="nb" data-kb-new-toggle>${vs.showForm ? "Cancel" : "+ Save idea"}</button>
      </div>
    </div>
    ${vs.showForm ? html`
    <form id="knowledge-create-form" class="reflection-form">
      <input name="title" required placeholder="Idea, technique, or principle" aria-label="Knowledge title">
      <textarea name="summary" rows="2" placeholder="What does it mean to you?" aria-label="Knowledge summary"></textarea>
      <button type="submit" class="btn primary">Save idea</button>
    </form>` : ""}
    ${showControls ? html`
    <div class="row wrap" style="gap:6px;align-items:center;margin-bottom:8px">
      <input id="kb-search-input" type="search" value="${vs.query || ""}" placeholder="Filter ideas…" aria-label="Filter knowledge ideas" style="flex:1;min-width:140px">
      ${q ? html`
      <button type="button" class="nb" data-kb-search-clear>Clear</button>` : ""}
      ${hasMore ? html`
      <button type="button" class="nb" data-kb-show-all aria-pressed="${String(Boolean(vs.showAll))}">${vs.showAll ? `Show latest ${KB_LIMIT}` : `Show all (${filtered.length})`}</button>` : ""}
    </div>` : ""}${visible.length ? visible.map(item => html`
    <div class="knowledge-item">
      <div>
        <b>${item.title}</b>
        <p class="muted">${item.summary || item.notes || "No summary yet."}</p>
        ${item.appliedAt ? html`
        <small class="meta">Applied ${formatDate(ds(new Date(item.appliedAt)))}</small>` : ""}
        ${item.palaceLink ? html`
        <small class="meta"> · Placed in Memory Palace</small>` : ""}
      </div>
      <div class="row wrap">
        <button type="button" class="nb" data-knowledge-edit="${item.id}">${vs.editId === item.id ? "Close" : "Edit"}</button>
        <button type="button" class="nb" data-knowledge-apply="${item.id}">Mark applied</button>
        <button type="button" class="nb" data-knowledge-delete="${item.id}">Delete</button>
      </div>
    </div>`) : (q ? html`
    <p class="hint">No matching ideas.</p>` : "")}
  </section>`;
}

export function knowledgeEditCard() {
  const vs = kbUi();
  if (!vs.editId) { return ""; }
  const item = (state.knowledgeBank || []).find(entry => entry && entry.id === vs.editId);
  if (!item) { vs.editId = null; return ""; }
  const tagsText = Array.isArray(item.tags) ? item.tags.join(", ") : "";
  const goals = (state.goals || []).filter(g => !g.archived);
  const tasks = (state.tasks || []).filter(t => t && t.status === "open");
  return html`
    <section class="los-card" aria-label="Edit knowledge item">
      <div class="los-card-head">
        <h3>Refine idea</h3>
        <button type="button" class="nb" data-knowledge-edit-cancel>Cancel</button>
      </div>
      <form id="knowledge-edit-form" class="reflection-form" data-knowledge-id="${item.id}">
        <input name="title" value="${item.title}" required aria-label="Edit knowledge title">
        <textarea name="summary" rows="2" aria-label="Edit knowledge summary">${item.summary || ""}</textarea>
        <textarea name="notes" rows="2" placeholder="Notes (optional)" aria-label="Edit notes">${item.notes || ""}</textarea>
        <input name="source" value="${item.source || ""}" placeholder="Source (optional)" aria-label="Edit source">
        <input name="tags" value="${tagsText}" placeholder="Tags, comma-separated" aria-label="Edit tags">
        ${goals.length || tasks.length ? html`
        <div class="row wrap">
          ${goals.length ? html`
          <select name="goalId" aria-label="Link goal">
            <option value="">No linked goal</option>
            ${goals.map(g => html`
            <option value="${g.id}"${item.goalId === g.id ? " selected" : ""}>Goal: ${g.title || g.name || g.id}</option>`)}
          </select>` : ""}
          ${tasks.length ? html`
          <select name="taskId" aria-label="Link task">
            <option value="">No linked task</option>
            ${tasks.map(t => html`
            <option value="${t.id}"${item.taskId === t.id ? " selected" : ""}>Task: ${t.title || t.id}</option>`)}
          </select>` : ""}
        </div>` : ""}
        <button type="submit" class="btn">Save changes</button>
      </form>
      ${item.palaceLink ? html`
      <button type="button" class="btn" data-view="palace">Open Memory Palace</button>` : ""}
    </section>`;
}

onAction("data-kb-new-toggle", () => {
  const vs = kbUi();
  vs.showForm = !vs.showForm;
  render();
});
onAction("data-kb-show-all", () => {
  const vs = kbUi();
  vs.showAll = !vs.showAll;
  render();
});
onAction("data-kb-search-clear", () => {
  const vs = kbUi();
  vs.query = "";
  render();
});
onAction("data-knowledge-edit", el => {
  const vs = kbUi();
  const id = el.dataset.knowledgeEdit;
  vs.editId = vs.editId === id ? null : id;
  render();
});
onAction("data-knowledge-edit-cancel", () => {
  kbUi().editId = null;
  render();
});

onSubmit("knowledge-create-form", async form => {
  await runBusy(form, async () => {
    const fd = new FormData(form);
    const res = await dispatch("knowledge/create", { title: fd.get("title"), summary: fd.get("summary"), origin: "user" });
    if (res?.ok) { kbUi().showForm = false; toast("Idea saved.", false, { tone: "ok" }); form.reset(); render(); }
    else if (res?.error) { toast(res.error, false, { tone: "err" }); }
  });
});

onSubmit("knowledge-edit-form", async form => {
  await runBusy(form, async () => {
    const fd = new FormData(form);
    const tags = String(fd.get("tags") || "").split(",").map(t => t.trim()).filter(Boolean);
    const goalId = String(fd.get("goalId") || "") || null;
    const taskId = String(fd.get("taskId") || "") || null;
    const res = await dispatch("knowledge/update", { id: form.dataset.knowledgeId, title: fd.get("title"), summary: fd.get("summary"), notes: fd.get("notes"), source: fd.get("source"), tags, goalId, taskId });
    if (res?.ok) { kbUi().editId = null; toast("Idea updated.", false, { tone: "ok" }); render(); }
    else if (res?.error) { toast(res.error, false, { tone: "err" }); }
  });
});

onAction("data-knowledge-delete", async el => {
  const ok = await confirmDialog("Delete this knowledge item? This can't be undone.", {
    title: "Delete idea?",
    confirmLabel: "Delete",
    tone: "danger",
  });
  if (!ok) { return; }
  await runBusy(el, async () => {
    const res = await dispatch("knowledge/delete", { id: el.dataset.knowledgeDelete });
    if (res?.ok) {
      const vs = kbUi();
      if (vs.editId === el.dataset.knowledgeDelete) { vs.editId = null; }
      toast("Idea deleted.", false, { tone: "warn" });
      render();
    } else if (res?.error) {
      toast(res.error, false, { tone: "err" });
    }
  });
});

onAction("data-knowledge-apply", async el => {
  await runBusy(el, async () => {
    const res = await dispatch("knowledge/recordApplication", { id: el.dataset.knowledgeApply, note: "Applied from Today" });
    if (res?.ok) { toast("Application recorded.", false, { tone: "ok" }); render(); }
    else if (res?.error) { toast(res.error, false, { tone: "err" }); }
  });
});

if (typeof document !== "undefined" && !document.documentElement.dataset.kbSearchBound) {
  document.documentElement.dataset.kbSearchBound = "1";
  document.addEventListener("input", e => {
    const el = e.target;
    if (!el || el.id !== "kb-search-input") { return; }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    kbUi().query = el.value;
    render();
    const next = document.getElementById("kb-search-input");
    if (next && document.activeElement !== next) {
      next.focus({ preventScroll: true });
      try { if (typeof start === "number" && typeof end === "number" && typeof next.setSelectionRange === "function") { next.setSelectionRange(start, end); } } catch { /* ignore */ }
    }
  });
}
