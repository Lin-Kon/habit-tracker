/* discover-handlers.js: Event bindings, action handlers, and filter dialog for Discover hub. */

import { state, ui } from "#domain/state.js";
import { CATALOG_STATUSES, detectPlatform, normalizeDiscoverCatalog } from "#domain/discover-catalog.js";
import { dispatch } from "#application/dispatcher.js";
import { addDiscoverCatalogItem, removeDiscoverCatalogItem, toggleDiscoverShelfItem, updateDiscoverCatalogItem } from "#application/settings-commands.js";
import { closeActiveFormDialog, openFormDialog } from "#ui/kit/dialog.js";
import { navigateTo } from "#ui/kit/nav.js";
import { toast } from "#ui/kit/toast.js";
import { html } from "#ui/kit/template.js";
import { onAction, onChange, onSubmit, render } from "#ui/kit/ui-kit.js";
import { openPlanCreator } from "./plan-creator.js";
import { discoverState, setDiscoverTab } from "./discover-state.js";
import { handleClipUrlInput } from "./discover-clip-lookup.js";
import { openLibraryEditDialog } from "./discover-library.js";
import "./discover-bulk-handlers.js";

let discoverSearchTimer = null;

function openLibraryFiltersDialog() {
  const catalog = normalizeDiscoverCatalog(state.settings?.discoverCatalog);
  const platformCounts = new Map();
  for (const it of catalog) {
    const p = detectPlatform(it);
    const cur = platformCounts.get(p.id) || { id: p.id, label: p.label, count: 0 };
    cur.count++;
    platformCounts.set(p.id, cur);
  }
  const platformOptions = [...platformCounts.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const statusFilter = discoverState.libraryStatus || "all";
  const platformFilter = discoverState.libraryPlatform || "all";
  const sortMode = discoverState.librarySort || "recent";
  const bodyHtml = html`
    <form id="disc-lib-filters-form" class="los-form-panel">
      <label class="disc-edit-field">
        <span>Status</span>
        <select name="status">
          <option value="all"${statusFilter === "all" ? " selected" : ""}>All statuses</option>
          <option value="ongoing"${statusFilter === "ongoing" ? " selected" : ""}>Ongoing</option>
          <option value="planned"${statusFilter === "planned" ? " selected" : ""}>Planned</option>
          <option value="done"${statusFilter === "done" ? " selected" : ""}>Done</option>
        </select>
      </label>
      ${platformOptions.length > 1 ? html`
        <label class="disc-edit-field">
          <span>Platform</span>
          <select name="platform">
            <option value="all"${platformFilter === "all" ? " selected" : ""}>All platforms</option>
            ${platformOptions.map(p => html`<option value="${p.id}"${platformFilter === p.id ? " selected" : ""}>${p.label} (${p.count})</option>`)}
          </select>
        </label>` : ""}
      <label class="disc-edit-field">
        <span>Sort by</span>
        <select name="sort">
          <option value="recent"${sortMode === "recent" ? " selected" : ""}>Recently added</option>
          <option value="custom"${sortMode === "custom" ? " selected" : ""}>Custom order</option>
          <option value="ongoing"${sortMode === "ongoing" ? " selected" : ""}>Ongoing first</option>
          <option value="most_read"${sortMode === "most_read" ? " selected" : ""}>Most read / logged</option>
          <option value="rating"${sortMode === "rating" ? " selected" : ""}>Highest rated</option>
          <option value="year"${sortMode === "year" ? " selected" : ""}>Newest year</option>
          <option value="title"${sortMode === "title" ? " selected" : ""}>Title A–Z</option>
        </select>
      </label>
      <div class="row wrap" style="justify-content:space-between;gap:8px;margin-top:6px">
        <button type="button" class="btn-ghost" data-disc-lib-filters-reset="1">Reset</button>
        <button type="submit" class="add">Apply</button>
      </div>
    </form>`;
  openFormDialog({ title: "Filter & sort", bodyHtml });
}

if (typeof document !== "undefined" && !document.documentElement.dataset.discoverSearchBound) {
  document.documentElement.dataset.discoverSearchBound = "1";
  document.addEventListener("error", e => {
    const img = e.target;
    if (!img || img.tagName !== "IMG") { return; }
    const wrap = img.closest(".disc-thumb, .disc-clip-preview-thumb");
    if (!wrap) { return; }
    const fallbackLabel = wrap.dataset.discFallbackLabel || "";
    img.remove();
    wrap.classList.add("is-fallback");
    if (fallbackLabel && !wrap.querySelector(".disc-fallback-lbl")) {
      const span = document.createElement("span");
      span.className = "disc-fallback-lbl";
      span.textContent = fallbackLabel;
      wrap.appendChild(span);
    }
  }, true);
  document.addEventListener("input", e => {
    const el = e.target;
    if (!el) { return; }
    if (el.id === "disc-clip-url") { handleClipUrlInput(el); return; }
    if (el.id === "disc-clip-title") { discoverState.clipTitle = el.value || ""; return; }
    if (el.id === "disc-clip-progress") { discoverState.clipProgress = el.value || ""; return; }
    if (el.id === "disc-clip-notes") { discoverState.clipNotes = el.value || ""; return; }
    if (el.id !== "discover-search") { return; }
    discoverState.query = el.value || "";
    clearTimeout(discoverSearchTimer);
    discoverSearchTimer = setTimeout(() => {
      render();
      const next = document.getElementById("discover-search");
      if (next) {
        next.focus();
        try { next.setSelectionRange(next.value.length, next.value.length); } catch { /* noop */ }
      }
    }, 150);
  });
  document.addEventListener("keydown", e => {
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || ui.view !== "discover") { return; }
    const tag = e.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) { return; }
    const input = document.getElementById("discover-search");
    if (input) {
      e.preventDefault();
      input.focus();
    }
  });
}

onAction("data-dtab", el => {
  setDiscoverTab(el.dataset.dtab || "overview");
  ui.tagDetail = "";
  ui.discoverDetailId = "";
  discoverState.query = "";
  discoverState.scope = "all";
  navigateTo("discover");
});

onAction("data-disc-detail", el => {
  const id = el.dataset.discDetail || "";
  if (!id) { return; }
  setDiscoverTab("library");
  ui.tagDetail = "";
  ui.discoverDetailId = id;
  ui.exploreHome = false;
  navigateTo("discover");
});

onAction("data-disc-detail-back", () => {
  ui.tagDetail = "";
  ui.discoverDetailId = "";
  setDiscoverTab("library");
  navigateTo("discover");
});

onAction("data-disc-lib-type", el => {
  discoverState.libraryType = el.dataset.discLibType || "all";
  discoverState.libraryPage = 1;
  render();
});

onAction("data-disc-open-type", el => {
  const nextType = el.dataset.discOpenType || "all";
  setDiscoverTab("library");
  discoverState.libraryType = nextType;
  discoverState.libraryStatus = "all";
  discoverState.libraryPlatform = "all";
  discoverState.libraryPage = 1;
  discoverState.query = "";
  ui.tagDetail = "";
  ui.discoverDetailId = "";
  navigateTo("discover");
});

onAction("data-disc-shelf-toggle", el => {
  const id = el.dataset.discShelfToggle || "";
  if (!id) { return; }
  const res = toggleDiscoverShelfItem(id);
  if (!res?.ok) { return; }
  const target = res.shelfName || "Shelf 1";
  toast(res.onShelf ? `Added to ${target} in Home palace.` : "Removed from My Shelves.", false, { tone: "ok", duration: 1800 });
  render();
});

onAction("data-disc-lib-status-filter", el => {
  const next = el.dataset.discLibStatusFilter || "all";
  discoverState.libraryStatus = ["all", "ongoing", "planned", "done"].includes(next) ? next : "all";
  discoverState.libraryPage = 1;
  render();
});

onChange("data-disc-lib-sort", el => {
  const next = el.value || "recent";
  discoverState.librarySort = ["recent", "custom", "ongoing", "most_read", "rating", "year", "title"].includes(next) ? next : "recent";
  discoverState.libraryPage = 1;
  render();
});

onChange("data-disc-lib-platform", el => {
  discoverState.libraryPlatform = el.value || "all";
  discoverState.libraryPage = 1;
  render();
});

onAction("data-disc-lib-page", el => {
  discoverState.libraryPage = Math.max(1, Number(el.dataset.discLibPage) || 1);
  render();
});

onChange("data-disc-lib-page-size", el => {
  discoverState.libraryPageSize = Number(el.value);
  discoverState.libraryPage = 1;
  render();
});

onAction("data-disc-sp-page", el => {
  discoverState.savedPicksPage = Math.max(1, Number(el.dataset.discSpPage) || 1);
  render();
});

onChange("data-disc-sp-page-size", el => {
  discoverState.savedPicksPageSize = Number(el.value);
  discoverState.savedPicksPage = 1;
  render();
});

onAction("data-disc-sn-page", el => {
  discoverState.savedNotesPage = Math.max(1, Number(el.dataset.discSnPage) || 1);
  render();
});

onChange("data-disc-sn-page-size", el => {
  discoverState.savedNotesPageSize = Number(el.value);
  discoverState.savedNotesPage = 1;
  render();
});

onAction("data-disc-card-play", el => {
  const id = el.dataset.discCardPlay || "";
  if (!id) { return; }
  discoverState.activeVideoCardId = id;
  render();
});

onAction("data-disc-card-stop", () => {
  discoverState.activeVideoCardId = "";
  render();
});

onChange("data-disc-lib-status", el => {
  const id = el.dataset.discLibStatus;
  if (id) {
    updateDiscoverCatalogItem(id, { status: el.value });
    render();
  }
});

onAction("data-disc-lib-status-cycle", el => {
  const id = el.dataset.discLibStatusCycle;
  const nextStatus = el.dataset.nextStatus;
  if (id && nextStatus) {
    updateDiscoverCatalogItem(id, { status: nextStatus });
    const meta = CATALOG_STATUSES.find(s => s.id === nextStatus);
    if (meta) {
      toast(`Marked as ${meta.label}.`, false, { tone: "ok", duration: 1400 });
    }
    render();
  }
});

onChange("data-disc-lib-habit", el => {
  const id = el.dataset.discLibHabit;
  if (id) {
    updateDiscoverCatalogItem(id, { linkedHabitId: el.value || "" });
    toast(el.value ? "Linked habit updated." : "Habit unlinked.", false, { tone: "ok", duration: 1600 });
    render();
  }
});

onChange("data-disc-lib-progress", el => {
  const id = el.dataset.discLibProgress;
  if (id) {
    updateDiscoverCatalogItem(id, { progress: el.value || "" });
    toast(el.value?.trim() ? "Progress updated." : "Progress cleared.", false, { tone: "ok", duration: 1400 });
    render();
  }
});

onChange("data-disc-lib-rating", el => {
  const id = el.dataset.discLibRating;
  if (!id) { return; }
  const val = el.value === "" ? null : Number(el.value);
  updateDiscoverCatalogItem(id, { rating: val });
  toast(val ? `Rated ${val}/5.` : "Rating cleared.", false, { tone: "ok", duration: 1400 });
  render();
});

onChange("data-disc-lib-notes", el => {
  const id = el.dataset.discLibNotes;
  if (!id) { return; }
  updateDiscoverCatalogItem(id, { notes: el.value || "" });
  toast(el.value?.trim() ? "Note saved." : "Note cleared.", false, { tone: "ok", duration: 1400 });
  render();
});

onAction("data-disc-lib-remove", el => {
  const id = el.dataset.discLibRemove;
  if (!id) { return; }
  const cur = normalizeDiscoverCatalog(state.settings?.discoverCatalog);
  const removed = cur.find(it => it.id === id);
  if (!removed) { return; }
  if (discoverState.activeVideoCardId === id) {
    discoverState.activeVideoCardId = "";
  }
  removeDiscoverCatalogItem(id);
  toast(`Removed “${removed.title}”.`, true, {
    tone: "info",
    duration: 4000,
    onUndo: () => {
      addDiscoverCatalogItem(removed);
      render();
    },
  });
  render();
});

onAction("data-disc-search-clear", () => {
  discoverState.query = "";
  discoverState.scope = "all";
  render();
  document.getElementById("discover-search")?.focus();
});

onAction("data-disc-scope", el => {
  const next = el.dataset.discScope || "all";
  discoverState.scope = ["all", "library", "picks", "saved", "experiments", "patterns"].includes(next) ? next : "all";
  render();
});

onAction("data-disc-view", el => {
  const v = el.dataset.discView;
  discoverState.viewMode = v === "cards" || v === "compact" ? v : "list";
  render();
});

onAction("data-disc-to-plan", el => {
  const title = String(el.dataset.discToPlan || "").trim();
  if (!title) { return; }
  openPlanCreator({ kind: "task", step: 1, title });
});

onAction("data-disc-to-brain", el => {
  const title = String(el.dataset.discToBrain || "").trim();
  if (!title) { return; }
  const summary = String(el.dataset.discSummary || "").trim();
  const res = dispatch("knowledge/create", { title, summary });
  if (res?.ok) {
    toast(`Saved “${title}” to Knowledge Bank.`, false, { tone: "ok", duration: 2000 });
  } else if (res?.error) {
    toast(res.error, false, { tone: "err" });
  }
});

onAction("data-disc-lib-save-note", el => {
  const id = String(el.dataset.discLibSaveNote || "").trim();
  if (!id) { return; }
  const it = normalizeDiscoverCatalog(state.settings?.discoverCatalog).find(item => item.id === id);
  if (!it) { return; }
  const summary = String(it.notes || it.summary || it.creator || "").trim();
  const res = dispatch("knowledge/create", { title: it.title, summary });
  if (res?.ok) {
    toast(`Saved “${it.title}” to Knowledge Bank.`, false, { tone: "ok", duration: 2000 });
  } else if (res?.error) {
    toast(res.error, false, { tone: "err" });
  }
});

onAction("data-disc-lib-edit", el => {
  const id = String(el.dataset.discLibEdit || "").trim();
  if (!id) { return; }
  openLibraryEditDialog(id);
});

onAction("data-disc-lib-edit-cancel", () => {
  closeActiveFormDialog();
});

onAction("data-disc-lib-filters", () => {
  openLibraryFiltersDialog();
});

onAction("data-disc-lib-filters-reset", () => {
  discoverState.libraryStatus = "all";
  discoverState.libraryPlatform = "all";
  discoverState.librarySort = "recent";
  discoverState.libraryPage = 1;
  closeActiveFormDialog();
  render();
});

onSubmit("disc-lib-filters-form", form => {
  const fd = new FormData(form);
  const status = String(fd.get("status") || "all");
  const sort = String(fd.get("sort") || "recent");
  discoverState.libraryStatus = ["all", "ongoing", "planned", "done"].includes(status) ? status : "all";
  discoverState.libraryPlatform = String(fd.get("platform") || "all");
  discoverState.librarySort = ["recent", "custom", "ongoing", "most_read", "rating", "year", "title"].includes(sort) ? sort : "recent";
  discoverState.libraryPage = 1;
  closeActiveFormDialog();
  render();
});

onSubmit("disc-lib-edit-form", form => {
  const id = String(form.dataset.itemId || "").trim();
  if (!id) { return; }
  const fd = new FormData(form);
  const rawRating = String(fd.get("rating") || "").trim();
  const patch = {
    status: String(fd.get("status") || "planned").trim(),
    rating: rawRating ? Number(rawRating) : null,
    progress: String(fd.get("progress") || "").trim(),
    notes: String(fd.get("notes") || "").trim(),
    linkedHabitId: String(fd.get("linkedHabitId") || "").trim(),
  };
  const res = updateDiscoverCatalogItem(id, patch);
  if (!res?.ok) {
    toast(res?.error || "Could not update item.", false, { tone: "err" });
    return;
  }
  closeActiveFormDialog();
  toast("Item updated.", false, { tone: "ok", duration: 1600 });
  render();
});
