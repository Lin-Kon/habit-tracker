import { state, getViewState } from "#domain/state.js";
import { selectGoals } from "#domain/selectors.js";
import { ds } from "#domain/dates.js";
import { formatDate } from "#domain/time-math.js";
import { KNOWLEDGE_KINDS, KNOWLEDGE_KIND_LABELS, parseLinkMetadata } from "#domain/knowledge-bank.js";
import { dispatch } from "#application/dispatcher.js";
import { getVault } from "#application/ports.js";
import { html } from "#ui/kit/template.js";
import { onAction, onSubmit, render, runBusy } from "#ui/kit/ui-kit.js";
import { confirmDialog } from "#ui/kit/confirm.js";
import { closeActiveFormDialog } from "#ui/kit/dialog.js";
import { toast } from "#ui/kit/toast.js";
import { voiceButton } from "#ui/kit/voice-input.js";
import { summarizeButton } from "#ui/kit/summarize-button.js";

/* knowledge-cards.js: Knowledge Bank create (with link metadata parsing), search/filter,
   manual list create/assign, show-all toggle, apply, unplace, delete, and edit cards. */
const KB_LIMIT = 5;
const kbUi = () => getViewState("knowledge", { showForm: false, editId: null, query: "", activeList: "", activeSmartList: "", showAll: false, urlPreview: null });

const SMART_LIST_LABELS = {
  "list:stage:inbox": "Inbox",
  "list:stage:memorizing": "Memorizing",
  "list:stage:mastered": "Mastered",
  "list:stage:proven": "Proven",
};

function formatSmartListLabel(id) {
  if (SMART_LIST_LABELS[id]) { return SMART_LIST_LABELS[id]; }
  if (id.startsWith("list:platform:")) {
    const p = id.slice("list:platform:".length);
    return p.charAt(0).toUpperCase() + p.slice(1);
  }
  if (id.startsWith("list:goal:")) {
    const goalId = id.slice("list:goal:".length);
    const goal = selectGoals(state).find(g => g && g.id === goalId);
    return `Goal: ${goal ? (goal.title || goal.name || goalId) : goalId}`;
  }
  return id;
}

function collectManualLists(items) {
  const names = new Set();
  for (const item of Array.isArray(items) ? items : []) {
    for (const id of Array.isArray(item?.listIds) ? item.listIds : []) {
      const clean = String(id || "").trim();
      if (clean) { names.add(clean); }
    }
  }
  return [...names].sort((a, b) => a.localeCompare(b));
}

function collectSmartLists(items) {
  const ids = new Set();
  const activeGoalIds = new Set(selectGoals(state).filter(g => g && !g.archived).map(g => g.id));
  for (const item of Array.isArray(items) ? items : []) {
    for (const id of Array.isArray(item?.autoListIds) ? item.autoListIds : []) {
      if (!id) { continue; }
      if (SMART_LIST_LABELS[id] || id.startsWith("list:platform:")) {
        ids.add(id);
      } else if (id.startsWith("list:goal:") && activeGoalIds.has(id.slice("list:goal:".length))) {
        ids.add(id);
      }
    }
  }
  return [...ids].sort((a, b) => formatSmartListLabel(a).localeCompare(formatSmartListLabel(b)));
}

function parseListInput(raw) {
  return [...new Set(String(raw || "").split(",").map(v => v.trim()).filter(Boolean))];
}

function matchesQuery(item, q, activeList, activeSmartList) {
  if (activeList) {
    const ids = Array.isArray(item.listIds) ? item.listIds : [];
    if (!ids.includes(activeList)) { return false; }
  }
  if (activeSmartList) {
    const autoIds = Array.isArray(item.autoListIds) ? item.autoListIds : [];
    if (!autoIds.includes(activeSmartList)) { return false; }
  }
  if (!q) { return true; }
  const tags = Array.isArray(item.tags) ? item.tags.join(" ") : "";
  const lists = [...(Array.isArray(item.listIds) ? item.listIds : []), ...(Array.isArray(item.autoListIds) ? item.autoListIds : [])].join(" ");
  const vault = getVault();
  const safeNote = vault.fieldGet(item, "notes", vault.kbNoteKey(item));
  const haystack = `${item.title || ""} ${item.summary || ""} ${safeNote} ${item.source || ""} ${item.platform || ""} ${item.domain || ""} ${tags} ${lists}`.toLowerCase();
  return haystack.includes(q);
}

function itemMetaSummary(item) {
  const parts = [];
  if (item.kind && KNOWLEDGE_KIND_LABELS[item.kind]) { parts.push(KNOWLEDGE_KIND_LABELS[item.kind]); }
  if (item.platform) { parts.push(item.platform); }
  if (item.publishedAt) { parts.push(item.publishedAt); }
  if (Array.isArray(item.listIds) && item.listIds.length) { parts.push(`Lists: ${item.listIds.join(", ")}`); }
  if (Array.isArray(item.relatedIds) && item.relatedIds.length) { parts.push(`Linked: ${item.relatedIds.length}`); }
  if (item.recallCount > 0) { parts.push(`Recalled ${item.recallCount}×`); }
  const appCount = Array.isArray(item.applications) ? item.applications.length : (item.appliedAt ? 1 : 0);
  if (appCount > 0) {
    parts.push(`Applied ${appCount}×${item.appliedAt ? ` (${formatDate(ds(new Date(item.appliedAt)))})` : ""}`);
  }
  if (item.palaceLink) { parts.push("In Memory Palace"); }
  return parts.join(" · ");
}

function listFilterPills(lists, smartLists, activeList, activeSmartList) {
  if (!lists.length && !smartLists.length) { return ""; }
  return html`
    <div class="row wrap kb-chip-row">
      <button type="button" class="nb${!activeList && !activeSmartList ? " primary" : ""}" data-kb-list="">All</button>
      ${smartLists.map(id => html`
      <button type="button" class="nb${activeSmartList === id ? " primary" : ""}" data-kb-smart-list="${id}">${formatSmartListLabel(id)}</button>`)}
      ${lists.map(name => html`
      <button type="button" class="nb${activeList === name ? " primary" : ""}" data-kb-list="${name}">${name}</button>`)}
    </div>`;
}

const kindOptions = (selected = "") => KNOWLEDGE_KINDS.map(kind => html`<option value="${kind}"${selected === kind ? " selected" : ""}>${KNOWLEDGE_KIND_LABELS[kind]}</option>`);

export function knowledgeCreateForm(urlPreview) {
  return html`
    <form id="knowledge-create-form" class="reflection-form">
      <label class="note" for="kb-create-url">Web link (optional)</label>
      <input id="kb-create-url" name="url" type="url" placeholder="Paste a link — YouTube, Wikipedia, article…">
      <div id="kb-url-preview" class="row wrap kb-check-row"${urlPreview ? "" : " hidden"}>
        ${urlPreview ? html`<span class="los-badge los-badge-active">${urlPreview.platform}</span><span class="los-badge">${urlPreview.domain}</span><small class="meta">Suggested title: <b>${urlPreview.suggestedTitle}</b></small>` : ""}
      </div>
      <label class="note">Type &amp; title</label>
      <div class="row wrap kb-inline-row">
        <select name="kind" aria-label="Item kind"><option value="">Auto kind</option>${kindOptions()}</select>
        <input name="title" class="kb-search-input" placeholder="Auto-filled from link if left blank" aria-label="Knowledge title">
      </div>
      <div class="row wrap kb-inline-row">
        <label class="note grow" for="kb-create-summary">Summary (1–2 lines)</label>
        ${summarizeButton("kb-create-summary", "Summarize note")}
        ${voiceButton("kb-create-summary", "Dictate summary")}
      </div>
      <textarea id="kb-create-summary" name="summary" rows="2" placeholder="What does this mean to you?"></textarea>
      <label class="note">Tags (optional)</label>
      <input name="tags" placeholder="Comma-separated, e.g. memory, study">
      <label class="note">Manual lists (optional)</label>
      <input name="lists" placeholder="Comma-separated list names">
      <label class="note">Published date (optional)</label>
      <div class="row wrap kb-inline-row">
        <input name="publishedAt" type="date" aria-label="Publication date (optional)">
        <label class="row kb-check-row">
          <input name="autoListEnabled" type="checkbox" checked>
          <span class="meta">Auto-add to smart lists</span>
        </label>
      </div>
      <button type="submit" class="btn primary">Save idea</button>
    </form>`;
}

function manualListsEditor(item, allLists) {
  const assigned = new Set(Array.isArray(item.listIds) ? item.listIds : []);
  return html`
      <div class="row wrap kb-check-row">
        <small class="meta">Lists:</small>
        ${allLists.map(name => html`
        <label class="los-badge kb-check-badge">
          <input type="checkbox" name="listId" value="${name}"${assigned.has(name) ? " checked" : ""}>
          <span>${name}</span>
        </label>`)}
      </div>
      <input name="newList" placeholder="New list name (comma-separated to create multiple)" aria-label="New manual list">`;
}

function relatedItemsEditor(item, allItems) {
  const others = allItems.filter(entry => entry && entry.id !== item.id);
  if (!others.length) { return ""; }
  const linked = new Set(Array.isArray(item.relatedIds) ? item.relatedIds : []);
  const linkedItems = others.filter(entry => linked.has(entry.id));
  const unlinkedItems = others.filter(entry => !linked.has(entry.id)).slice(0, 12);
  const displayed = [...linkedItems, ...unlinkedItems];
  return html`
      <div class="row wrap kb-check-row">
        <small class="meta">Related ideas:</small>
        ${displayed.map(other => html`
        <label class="los-badge kb-check-badge">
          <input type="checkbox" name="relatedId" value="${other.id}"${linked.has(other.id) ? " checked" : ""}>
          <span>${other.title}</span>
        </label>`)}
      </div>`;
}

function applicationsHistory(item) {
  const apps = Array.isArray(item.applications) ? item.applications : [];
  if (!apps.length) { return ""; }
  return html`
      <div class="knowledge-recall">
        <small class="meta">Application history (${apps.length})</small>
        ${apps.slice().reverse().slice(0, 5).map(entry => html`
        <small class="muted">${entry.at ? formatDate(ds(new Date(entry.at))) : "Logged"} — ${entry.note || "Applied"}</small>`)}
      </div>`;
}

export function knowledgeBankCard() {
  const vs = kbUi();
  const items = state.knowledgeBank || [];
  const allLists = collectManualLists(items);
  const smartLists = collectSmartLists(items);
  const q = String(vs.query || "").trim().toLowerCase();
  const activeList = allLists.includes(vs.activeList) ? vs.activeList : "";
  const activeSmartList = smartLists.includes(vs.activeSmartList) ? vs.activeSmartList : "";
  const filtered = items.slice().reverse().filter(item => item && matchesQuery(item, q, activeList, activeSmartList));
  const hasMore = filtered.length > KB_LIMIT;
  const visible = vs.showAll || !hasMore ? filtered : filtered.slice(0, KB_LIMIT);
  const showControls = items.length > KB_LIMIT || Boolean(q);
  return html`
    <section class="los-card knowledge-bank" aria-label="Knowledge Bank">
      <div class="los-card-head">
        <div>
          <h3>Knowledge Bank</h3>
          <p class="muted">Save ideas, articles, or thoughts here—then anchor the best ones in your Memory Palace for spaced recall.</p>
        </div>
        <div class="row wrap kb-check-row">
          <span class="los-badge">${items.length} saved</span>
          <button type="button" class="nb" data-kb-new-toggle>${vs.showForm ? "Cancel" : "+ Save idea"}</button>
        </div>
      </div>
      ${vs.showForm ? knowledgeCreateForm(vs.urlPreview) : ""}
      ${listFilterPills(allLists, smartLists, activeList, activeSmartList)}
      ${showControls ? html`
      <div class="row wrap kb-search-row">
        <input id="kb-search-input" class="kb-search-input" type="search" value="${vs.query || ""}" placeholder="Filter ideas, links, platforms…" aria-label="Filter knowledge ideas">
        ${q ? html`<button type="button" class="nb" data-kb-search-clear>Clear</button>` : ""}
        ${hasMore ? html`<button type="button" class="nb" data-kb-show-all aria-pressed="${String(Boolean(vs.showAll))}">${vs.showAll ? `Show latest ${KB_LIMIT}` : `Show all (${filtered.length})`}</button>` : ""}
      </div>` : ""}
      ${visible.length ? visible.map(item => {
    const metaText = itemMetaSummary(item);
    const vault = getVault();
    const notePreview = vault.fieldLocked(item, "notes")
      ? "🔒 Private note locked"
      : vault.fieldGet(item, "notes", vault.kbNoteKey(item));
    return html`
      <div class="knowledge-item">
        <div>
          <b>${item.title}</b>
          <p class="muted">${item.summary || notePreview || (item.domain ? `Saved from ${item.domain}` : "No summary yet.")}</p>
          ${metaText ? html`<small class="meta">${metaText}</small>` : ""}
        </div>
        <div class="row wrap">
          <button type="button" class="nb" data-knowledge-edit="${item.id}">${vs.editId === item.id ? "Close" : "Edit"}</button>
          ${item.taskId ? "" : html`<button type="button" class="nb" data-knowledge-to-task="${item.id}">To task</button>`}
          <button type="button" class="nb" data-knowledge-apply="${item.id}">Mark applied</button>
          <button type="button" class="nb" data-knowledge-delete="${item.id}">Delete</button>
        </div>
      </div>`;
  }) : (q || activeList || activeSmartList ? html`<p class="hint">No matching ideas.</p>` : "")}
    </section>`;
}

function knowledgeLinksRow(item, goals, tasks) {
  if (!goals.length && !tasks.length) { return ""; }
  return html`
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
    </div>`;
}

export function knowledgeEditCard() {
  const vs = kbUi();
  if (!vs.editId) { return ""; }
  const items = state.knowledgeBank || [];
  const item = items.find(entry => entry && entry.id === vs.editId);
  if (!item) { vs.editId = null; return ""; }
  const allLists = collectManualLists(items);
  const tagsText = Array.isArray(item.tags) ? item.tags.join(", ") : "";
  const goals = selectGoals(state).filter(g => !g.archived);
  const tasks = (state.tasks || []).filter(t => t && t.status === "open");
  return html`
    <section class="los-card" aria-label="Edit knowledge item">
      <div class="los-card-head">
        <h3>Refine idea</h3>
        <button type="button" class="nb" data-knowledge-edit-cancel>Cancel</button>
      </div>
      <form id="knowledge-edit-form" class="reflection-form" data-knowledge-id="${item.id}">
        <div class="row wrap kb-inline-row">
          <select name="kind" aria-label="Edit item kind">${kindOptions(item.kind)}</select>
          <input name="title" class="kb-search-input" value="${item.title}" required aria-label="Edit knowledge title">
        </div>
        <input name="url" type="url" value="${item.url || ""}" placeholder="Web link URL (optional)" aria-label="Edit web link URL">
        <textarea name="summary" rows="2" aria-label="Edit knowledge summary">${item.summary || ""}</textarea>
        ${getVault().fieldLocked(item, "notes")
          ? html`<p class="hint">🔒 Private notes are locked. Unlock the Vault to edit them.</p>`
          : html`<div class="row wrap kb-inline-row"><label class="note grow" for="kb-edit-notes">Private notes (optional)</label>${voiceButton("kb-edit-notes", "Dictate private notes")}</div>
        <textarea id="kb-edit-notes" name="notes" rows="2" placeholder="Private notes (optional)" aria-label="Edit notes">${getVault().fieldGet(item, "notes", getVault().kbNoteKey(item))}</textarea>`}
        <input name="source" value="${item.source || ""}" placeholder="Source (optional)" aria-label="Edit source">
        <div class="row wrap kb-inline-row">
          <input name="publishedAt" type="date" value="${item.publishedAt || ""}" aria-label="Edit publication date">
          <select name="visibility" aria-label="Visibility">
            <option value="private"${item.visibility !== "shareable" ? " selected" : ""}>Private</option>
            <option value="shareable"${item.visibility === "shareable" ? " selected" : ""}>Shareable (Topic Pack)</option>
          </select>
          <label class="row kb-check-row">
            <input name="autoListEnabled" type="checkbox"${item.autoListEnabled !== false ? " checked" : ""}>
            <span class="meta">Auto smart lists</span>
          </label>
        </div>
        <input name="tags" value="${tagsText}" placeholder="Tags, comma-separated" aria-label="Edit tags">
        ${manualListsEditor(item, allLists)}
        ${relatedItemsEditor(item, items)}
        ${knowledgeLinksRow(item, goals, tasks)}
        <button type="submit" class="btn">Save changes</button>
      </form>
      <form id="knowledge-apply-form" class="reflection-form" data-knowledge-id="${item.id}">
        <input name="note" placeholder="Log how you applied this idea…" aria-label="Application note">
        <button type="submit" class="btn primary">Log application</button>
      </form>
      ${applicationsHistory(item)}
      ${item.palaceLink ? html`
      <div class="row wrap kb-palace-actions">
        <button type="button" class="btn" data-view="palace" data-knowledge-open-palace="${item.id}">Open Memory Palace</button>
        <button type="button" class="nb" data-knowledge-unplace="${item.id}">Unlink from Palace</button>
      </div>` : ""}
    </section>`;
}

onAction("data-kb-new-toggle", () => {
  const vs = kbUi();
  vs.showForm = !vs.showForm;
  if (!vs.showForm) { vs.urlPreview = null; }
  render();
});
onAction("data-kb-list", el => {
  const vs = kbUi();
  vs.activeList = el.dataset.kbList || "";
  vs.activeSmartList = "";
  render();
});
onAction("data-kb-smart-list", el => {
  const vs = kbUi();
  const next = el.dataset.kbSmartList || "";
  vs.activeSmartList = vs.activeSmartList === next ? "" : next;
  vs.activeList = "";
  render();
});
onAction("data-kb-show-all", () => {
  const vs = kbUi();
  vs.showAll = !vs.showAll;
  render();
});
onAction("data-kb-search-clear", () => {
  kbUi().query = "";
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
    const url = String(fd.get("url") || "").trim();
    const rawTitle = String(fd.get("title") || "").trim();
    const parsed = url ? parseLinkMetadata(url) : null;
    const kind = String(fd.get("kind") || "").trim() || undefined;
    const tags = parseListInput(fd.get("tags"));
    const listIds = parseListInput(fd.get("lists"));
    const res = await dispatch("knowledge/create", {
      kind,
      title: rawTitle || parsed?.suggestedTitle || "",
      url: url || null,
      summary: fd.get("summary"),
      tags,
      listIds,
      publishedAt: String(fd.get("publishedAt") || "") || null,
      autoListEnabled: fd.get("autoListEnabled") === "on",
      origin: "user",
    });
    if (res?.ok) {
      kbUi().showForm = false;
      kbUi().urlPreview = null;
      closeActiveFormDialog();
      toast(res.item?.platform ? `Saved ${res.item.platform} link.` : "Idea saved.", false, { tone: "ok" });
      form.reset();
      render();
    } else if (res?.error) {
      toast(res.error, false, { tone: "err" });
    }
  });
});

onSubmit("knowledge-edit-form", async form => {
  await runBusy(form, async () => {
    const fd = new FormData(form);
    const tags = String(fd.get("tags") || "").split(",").map(t => t.trim()).filter(Boolean);
    const checkedLists = fd.getAll("listId").map(v => String(v || "").trim()).filter(Boolean);
    const newLists = parseListInput(fd.get("newList"));
    const listIds = [...new Set([...checkedLists, ...newLists])];
    const relatedIds = fd.getAll("relatedId").map(v => String(v || "").trim()).filter(Boolean);
    const goalId = String(fd.get("goalId") || "") || null;
    const taskId = String(fd.get("taskId") || "") || null;
    const res = await dispatch("knowledge/update", {
      id: form.dataset.knowledgeId,
      kind: String(fd.get("kind") || "").trim() || undefined,
      title: fd.get("title"),
      url: String(fd.get("url") || "").trim() || null,
      summary: fd.get("summary"),
      ...(fd.has("notes") ? { notes: fd.get("notes") } : {}),
      source: fd.get("source"),
      publishedAt: String(fd.get("publishedAt") || "") || null,
      visibility: String(fd.get("visibility") || "private"),
      autoListEnabled: fd.get("autoListEnabled") === "on",
      tags,
      listIds,
      relatedIds,
      goalId,
      taskId,
    });
    if (res?.ok) { kbUi().editId = null; toast("Idea updated.", false, { tone: "ok" }); render(); }
    else if (res?.error) { toast(res.error, false, { tone: "err" }); }
  });
});

onSubmit("knowledge-apply-form", async form => {
  await runBusy(form, async () => {
    const fd = new FormData(form);
    const note = String(fd.get("note") || "").trim() || "Applied";
    const res = await dispatch("knowledge/recordApplication", {
      id: form.dataset.knowledgeId,
      note,
    });
    if (res?.ok) {
      form.reset();
      toast("Application logged.", false, { tone: "ok" });
      render();
    } else if (res?.error) {
      toast(res.error, false, { tone: "err" });
    }
  });
});

onAction("data-knowledge-open-palace", el => {
  const item = (state.knowledgeBank || []).find(entry => entry && entry.id === el.dataset.knowledgeOpenPalace);
  if (!item?.palaceLink) { return; }
  const pvs = getViewState("palace", { selectedPalaceId: null, highlightLocusId: null });
  pvs.selectedPalaceId = item.palaceLink.palaceId;
  pvs.highlightLocusId = item.palaceLink.locusId;
});

onAction("data-knowledge-unplace", async el => {
  await runBusy(el, async () => {
    const res = await dispatch("knowledge/unplaceFromPalace", { id: el.dataset.knowledgeUnplace, removeLocus: false });
    if (res?.ok) { toast("Unlinked from Memory Palace.", false, { tone: "info" }); render(); }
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
    const res = await dispatch("knowledge/recordApplication", { id: el.dataset.knowledgeApply, note: "Applied" });
    if (res?.ok) { toast("Application recorded.", false, { tone: "ok" }); render(); }
    else if (res?.error) { toast(res.error, false, { tone: "err" }); }
  });
});

onAction("data-knowledge-to-task", async el => {
  const id = el.dataset.knowledgeToTask;
  const item = (state.knowledgeBank || []).find(entry => entry && entry.id === id);
  if (!item) { return; }
  await runBusy(el, async () => {
    const taskRes = await dispatch("tasks/create", {
      title: item.title,
      notes: item.summary || getVault().fieldGet(item, "notes", getVault().kbNoteKey(item)) || "",
      goalId: item.goalId || null,
    });
    if (!taskRes?.ok) {
      toast(taskRes?.error || "Could not create task.", false, { tone: "err" });
      return;
    }
    const updRes = await dispatch("knowledge/update", { id: item.id, taskId: taskRes.task.id });
    if (updRes?.ok) {
      toast("Task created and linked.", false, { tone: "ok" });
      render();
    } else if (updRes?.error) {
      toast(updRes.error, false, { tone: "err" });
    }
  });
});

if (typeof document !== "undefined" && !document.documentElement.dataset.kbSearchBound) {
  document.documentElement.dataset.kbSearchBound = "1";
  document.addEventListener("input", e => {
    const el = e.target;
    if (!el) { return; }
    if (el.id === "kb-create-url") {
      const parsed = parseLinkMetadata(el.value);
      kbUi().urlPreview = parsed;
      const previewEl = document.getElementById("kb-url-preview");
      if (previewEl) {
        previewEl.hidden = !parsed;
        previewEl.textContent = "";
        if (parsed) {
          const platformBadge = document.createElement("span");
          platformBadge.className = "los-badge los-badge-active";
          platformBadge.textContent = parsed.platform;
          const domainBadge = document.createElement("span");
          domainBadge.className = "los-badge";
          domainBadge.textContent = parsed.domain;
          const hint = document.createElement("small");
          hint.className = "meta";
          hint.append("Suggested title: ");
          const b = document.createElement("b");
          b.textContent = parsed.suggestedTitle;
          hint.append(b);
          previewEl.append(platformBadge, domainBadge, hint);
        }
      }
      return;
    }
    if (el.id !== "kb-search-input") { return; }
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
