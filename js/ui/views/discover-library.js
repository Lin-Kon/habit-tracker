/* discover-library.js: Discover Library cards, pagination, edit/filter dialogs,
   and Saved sub-page views. Shares state via discover-state.js with zero import cycles. */

import { state } from "#domain/state.js";
import {
  CATALOG_STATUSES,
  CATALOG_TYPES,
  catalogTypeMeta,
  detectPlatform,
  normalizeDiscoverCatalog,
  resolveHabitLink,
} from "#domain/discover-catalog.js";
import { openFormDialog } from "#ui/kit/dialog.js";
import { itemCard, itemGrid } from "#ui/kit/item-grid.js";
import { overflowMenu } from "#ui/kit/overflow-menu.js";
import { paginationBar } from "#ui/kit/pagination.js";
import { html } from "#ui/kit/template.js";
import {
  LIB_PAGE_OPTIONS,
  SAVED_PAGE_OPTIONS,
  discoverState,
  discoverTypeIcon,
  extractDomain,
} from "./discover-state.js";

const STATUS_CYCLE = ["planned", "ongoing", "done"];

function statusIconSvg(status) {
  if (status === "done") {
    return html`<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><path d="m6.8 10.2 2.2 2.2 4.3-4.6"/></svg>`;
  }
  if (status === "ongoing") {
    return html`<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><path d="M8.5 7.2v5.6l4.2-2.8z" fill="currentColor" stroke="none"/></svg>`;
  }
  return html`<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/></svg>`;
}

function thumbOverlayBadges(it, { showStatus = false, showRating = false } = {}) {
  const statusMeta = CATALOG_STATUSES.find(s => s.id === it.status) || CATALOG_STATUSES[0];
  const nextId = STATUS_CYCLE[(STATUS_CYCLE.indexOf(statusMeta.id) + 1) % STATUS_CYCLE.length];
  const nextMeta = CATALOG_STATUSES.find(s => s.id === nextId) || CATALOG_STATUSES[0];
  const statusBtn = showStatus && !it.videoId
    ? html`<button type="button" class="disc-cover-status is-${statusMeta.id}" data-disc-lib-status-cycle="${it.id}" data-next-status="${nextId}" aria-label="${statusMeta.label}. Click to mark ${nextMeta.label}" title="${statusMeta.label} (click for ${nextMeta.label})">${statusIconSvg(statusMeta.id)}</button>`
    : "";
  const ratingBadge = showRating && it.rating
    ? html`<span class="disc-cover-rating" aria-label="Rated ${it.rating} out of 5">★ ${it.rating}</span>`
    : "";
  return html`${statusBtn}${ratingBadge}`;
}

function discoverCardVisual(it, isPlaying, { showStatusOverlay = false, showRatingOverlay = false } = {}) {
  const meta = catalogTypeMeta(it.type);
  const thumbCls = it.type === "book" ? "disc-thumb is-book" : (it.videoId || it.type === "movie" || it.type === "show" ? "disc-thumb" : "disc-thumb is-tile");
  if (it.videoId && isPlaying) {
    return html`
          <div class="disc-thumb">
            <iframe
              src="https://www.youtube-nocookie.com/embed/${it.videoId}?rel=0&autoplay=1"
              title="${it.title}"
              referrerpolicy="strict-origin-when-cross-origin"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowfullscreen
            ></iframe>
          </div>`;
  }
  const baseThumb = it.videoId
    ? html`
          <div class="disc-thumb${it.thumbnailUrl ? "" : " is-fallback"}" data-disc-fallback-label="${meta.singular}">
            ${it.thumbnailUrl ? html`<img src="${it.thumbnailUrl}" alt="" loading="lazy" referrerpolicy="no-referrer">` : discoverTypeIcon(it.type)}
            <button type="button" class="disc-play-btn" data-disc-card-play="${it.id}" aria-label="Play ${it.title}">
              <span class="disc-play-pill">▶ Play</span>
            </button>
          </div>`
    : it.thumbnailUrl
      ? html`
          <button type="button" class="${thumbCls} disc-thumb-hit" data-disc-detail="${it.id}" data-disc-fallback-label="${meta.singular}" aria-label="Open ${it.title}">
            <img src="${it.thumbnailUrl}" alt="" loading="lazy" referrerpolicy="no-referrer">
          </button>`
      : html`
          <button type="button" class="${thumbCls} disc-thumb-hit is-fallback" data-disc-detail="${it.id}" aria-label="Open ${it.title}">
            ${discoverTypeIcon(it.type)}
            <span>${meta.singular}</span>
          </button>`;
  if (!showStatusOverlay && !showRatingOverlay) { return baseThumb; }
  const wrapCls = it.type === "book" ? "disc-thumb-wrap is-book" : (it.videoId || it.type === "movie" || it.type === "show" ? "disc-thumb-wrap" : "disc-thumb-wrap is-tile");
  return html`
      <div class="${wrapCls}">
        ${baseThumb}
        ${thumbOverlayBadges(it, { showStatus: showStatusOverlay, showRating: showRatingOverlay })}
      </div>`;
}

function libraryOverflowMenu(it, { onShelf, includeShelf = true } = {}) {
  const items = [
    includeShelf ? { label: onShelf ? "Remove from shelf" : "Add to shelf", attr: "data-disc-shelf-toggle", value: it.id, pressed: onShelf } : null,
    { label: "Add to Plan", attr: "data-disc-to-plan", value: it.title },
    { label: "Save note", attr: "data-disc-lib-save-note", value: it.id },
    { label: "Edit details…", attr: "data-disc-lib-edit", value: it.id },
    { label: "Delete", attr: "data-disc-lib-remove", value: it.id },
  ];
  return overflowMenu({ label: `Actions for ${it.title}`, title: "More actions", items });
}

function libraryStatusSelect(it) {
  return html`
    <select class="disc-status-sel" data-disc-lib-status="${it.id}" aria-label="Status for ${it.title}">
      ${CATALOG_STATUSES.map(s => html`<option value="${s.id}"${it.status === s.id ? " selected" : ""}>${s.label}</option>`)}
    </select>`;
}

function libraryCardMeta(it, { sourceLabel, showPlatform, platform, isPlaying, watchUrl, isCompact = false, isList = false }) {
  const parts = [sourceLabel];
  if (!isList && !isCompact && showPlatform) { parts.push(platform.label); }
  if (!isCompact && it.progress) { parts.push(it.progress); }
  return html`
    <div class="disc-card-meta">
      <span>${parts.join(" · ")}</span>
      ${isPlaying ? html`<button type="button" class="btn-ghost" data-disc-card-stop="1">Close player</button>` : ""}
      ${watchUrl && isPlaying ? html`<a class="btn-ghost" href="${watchUrl}" target="_blank" rel="noopener noreferrer">Open on YouTube ↗</a>` : ""}
    </div>`;
}

function libraryCardActions(it, viewMode, onShelf) {
  if (viewMode !== "cards") { return ""; }
  return html`
    <div class="disc-card-actions is-minimal">
      ${libraryStatusSelect(it)}
      <button type="button" class="nb chip" data-disc-shelf-toggle="${it.id}" aria-pressed="${String(onShelf)}">${onShelf ? "✓ On shelf" : "+ Shelf"}</button>
      ${libraryOverflowMenu(it, { onShelf, includeShelf: false })}
    </div>`;
}

function discoverLibraryCard(it, activeHabits, viewMode = "list", { selectMode = false, selectedSet = new Set() } = {}) {
  const meta = catalogTypeMeta(it.type);
  const isPlaying = Boolean(it.videoId && discoverState.activeVideoCardId === it.id);
  const isSelected = selectMode && selectedSet.has(it.id);
  const isDetails = viewMode === "cards";
  const isCompact = viewMode === "compact";
  const isList = viewMode === "list";
  const onShelf = Array.isArray(state.settings?.discoverShelfItemIds) && state.settings.discoverShelfItemIds.includes(it.id);
  const link = resolveHabitLink(it, activeHabits);
  const sourceLabel = it.creator || it.siteName || extractDomain(it.url) || meta.singular;
  const platform = detectPlatform(it);
  const showPlatform = platform.id !== "local" && platform.label.toLowerCase() !== String(sourceLabel).toLowerCase();
  const tags = Array.isArray(it.tags) ? it.tags.slice(0, 3) : [];
  const desc = it.notes || it.summary || "";
  const watchUrl = it.videoId ? `https://www.youtube.com/watch?v=${encodeURIComponent(it.videoId)}` : "";
  const displayTitle = it.year && !String(it.title || "").includes(`(${it.year})`) ? `${it.title} (${it.year})` : it.title;
  const selectControl = selectMode
    ? html`<input type="checkbox" class="disc-select-chk" data-disc-select-id="${it.id}" aria-label="Select ${it.title}"${isSelected ? " checked" : ""} style="flex:0 0 auto;align-self:center;width:18px;height:18px;cursor:pointer">`
    : "";
  const textContent = html`
    <div class="disc-card-text">
      <div class="disc-card-head">
        <button type="button" class="btn-ghost disc-card-title" data-disc-detail="${it.id}" style="padding:0;text-align:left;justify-content:flex-start;border:0;min-height:0">${displayTitle}</button>
      </div>
      ${libraryCardMeta(it, { sourceLabel, showPlatform, platform, isPlaying, watchUrl, isCompact, isList })}
      ${isDetails && desc ? html`<p class="disc-card-desc">${desc}</p>` : ""}
      ${isDetails && link.habit ? html`<span class="meta">${link.explicit ? `Linked: ${link.habit.name}` : `Suggested: ${link.habit.name}`}</span>` : ""}
      ${isDetails && tags.length ? html`<div class="disc-tags">${tags.map(t => html`<button type="button" class="nb chip" data-tag-open="${t}">#${t}</button>`)}</div>` : ""}
    </div>`;
  return html`
      <article class="los-card disc-card${isPlaying ? " is-playing" : ""}${isSelected ? " is-selected" : ""}">
        <div class="disc-card-main">
          ${selectControl}
          ${discoverCardVisual(it, isPlaying, { showStatusOverlay: !selectMode && (isCompact || isList), showRatingOverlay: isCompact || isList || isDetails })}
          <div class="disc-card-body${isCompact ? " is-compact-row" : ""}">
            ${textContent}
            ${isCompact && !selectMode ? libraryOverflowMenu(it, { onShelf, includeShelf: true }) : ""}
          </div>
          ${isList && !selectMode ? html`<div class="disc-list-end">${libraryOverflowMenu(it, { onShelf, includeShelf: true })}</div>` : ""}
        </div>
        ${selectMode ? "" : libraryCardActions(it, viewMode, onShelf)}
      </article>`;
}

export function openLibraryEditDialog(id) {
  const catalog = normalizeDiscoverCatalog(state.settings?.discoverCatalog);
  const it = catalog.find(item => item.id === id);
  if (!it) { return; }
  const activeHabits = (state.habits || []).filter(h => h && h.type !== "group" && !h.archived && !h.arch);
  const bodyHtml = html`
    <form id="disc-lib-edit-form" class="los-form-panel" data-item-id="${it.id}">
      <label class="disc-edit-field">
        <span>Status</span>
        <select name="status">
          ${CATALOG_STATUSES.map(s => html`<option value="${s.id}"${it.status === s.id ? " selected" : ""}>${s.label}</option>`)}
        </select>
      </label>
      <label class="disc-edit-field">
        <span>Rating</span>
        <select name="rating">
          <option value="">Not rated</option>
          ${[5, 4, 3, 2, 1].map(n => html`<option value="${n}"${it.rating === n ? " selected" : ""}>${n} ★</option>`)}
        </select>
      </label>
      <label class="disc-edit-field">
        <span>Progress</span>
        <input type="text" name="progress" value="${it.progress || ""}" placeholder="Ch. 4, S1 · E3, 12:40">
      </label>
      <label class="disc-edit-field">
        <span>Takeaway note</span>
        <input type="text" name="notes" value="${it.notes || ""}" placeholder="Short takeaway…">
      </label>
      ${activeHabits.length ? html`
        <label class="disc-edit-field">
          <span>Linked habit</span>
          <select name="linkedHabitId">
            <option value="">None</option>
            ${activeHabits.map(h => html`<option value="${h.id}"${it.linkedHabitId === h.id ? " selected" : ""}>${h.name}</option>`)}
          </select>
        </label>` : ""}
      <div class="row wrap" style="justify-content:flex-end;gap:8px;margin-top:6px">
        <button type="button" class="btn-ghost" data-disc-lib-edit-cancel="1">Cancel</button>
        <button type="submit" class="add">Save changes</button>
      </div>
    </form>`;
  openFormDialog({ title: `Edit ${it.title}`, bodyHtml, focusSelector: "input[name='progress']" });
}

function sortLibraryItems(items, sortMode) {
  const list = [...items];
  if (sortMode === "title") { return list.sort((a, b) => String(a.title || "").localeCompare(String(b.title || ""))); }
  if (sortMode === "ongoing") {
    const rank = { ongoing: 0, planned: 1, done: 2 };
    return list.sort((a, b) => (rank[a.status] ?? 3) - (rank[b.status] ?? 3));
  }
  if (sortMode === "most_read") {
    return list.sort((a, b) => {
      const ha = Array.isArray(a.history) ? a.history.length : 0;
      const hb = Array.isArray(b.history) ? b.history.length : 0;
      if (hb !== ha) { return hb - ha; }
      return (b.rating || 0) - (a.rating || 0) || String(a.title || "").localeCompare(String(b.title || ""));
    });
  }
  if (sortMode === "rating") {
    return list.sort((a, b) => (b.rating || 0) - (a.rating || 0) || String(a.title || "").localeCompare(String(b.title || "")));
  }
  if (sortMode === "year") {
    return list.sort((a, b) => (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0) || String(a.title || "").localeCompare(String(b.title || "")));
  }
  return list;
}

export function discoverLibraryView(data) {
  const viewMode = discoverState.viewMode;
  const typeFilter = discoverState.libraryType;
  const statusFilter = discoverState.libraryStatus || "all";
  const platformFilter = discoverState.libraryPlatform || "all";
  const sortMode = discoverState.librarySort || "recent";
  const activeHabits = (state.habits || []).filter(h => h && h.type !== "group" && !h.archived && !h.arch);
  const byType = typeFilter === "all" ? data.catalog : data.catalog.filter(it => it.type === typeFilter);
  const byStatus = statusFilter === "all" ? byType : byType.filter(it => it.status === statusFilter);
  const byPlatform = platformFilter === "all" ? byStatus : byStatus.filter(it => detectPlatform(it).id === platformFilter);
  const items = sortLibraryItems(byPlatform, sortMode);
  const shelfCount = Array.isArray(state.settings?.discoverShelfItemIds) ? state.settings.discoverShelfItemIds.length : 0;
  const activeFilterCount = (statusFilter !== "all" ? 1 : 0) + (platformFilter !== "all" ? 1 : 0) + (sortMode !== "recent" ? 1 : 0);
  const pills = html`
      <div class="disc-type-strip" role="group" aria-label="Filter library by type">
        <button type="button" class="nb chip" data-disc-lib-type="all" aria-pressed="${String(typeFilter === "all")}">All (${data.catalog.length})</button>
        ${CATALOG_TYPES.map(t => {
    const count = data.catalog.filter(it => it.type === t.id).length;
    return html`<button type="button" class="nb chip" data-disc-lib-type="${t.id}" aria-pressed="${String(typeFilter === t.id)}">${t.label} (${count})</button>`;
  })}
      </div>`;
  const statusRow = html`
      <div class="disc-lib-bar">
        <button type="button" class="nb chip" data-disc-lib-filters="1" aria-label="Open filters and sort options">Filters${activeFilterCount ? ` (${activeFilterCount})` : ""}</button>
        <div class="row" style="gap:4px;align-items:center;flex:0 0 auto">
          <button type="button" class="btn-ghost" data-disc-select-toggle="1" aria-pressed="${String(Boolean(discoverState.selectMode))}">${discoverState.selectMode ? "Done" : "Select"}</button>
          <button type="button" class="btn-ghost" data-disc-bulk-add="1" aria-label="Bulk add items to library">Bulk add</button>
          <button type="button" class="btn-ghost" data-view="palace" aria-label="Open My Shelves in Memory Palace">Shelves${shelfCount ? ` (${shelfCount})` : ""}</button>
          <button type="button" class="btn-ghost" data-dtab="overview" aria-label="Add items via Web search and lookup on Discover">+ Add</button>
        </div>
      </div>`;
  const selectMode = Boolean(discoverState.selectMode);
  const selectedSet = new Set(Array.isArray(discoverState.selectedIds) ? discoverState.selectedIds : []);
  const libTotal = items.length;
  const effLibSize = discoverState.libraryPageSize > 0 ? discoverState.libraryPageSize : Math.max(1, libTotal);
  const libTotalPages = Math.max(1, Math.ceil(libTotal / effLibSize));
  discoverState.libraryPage = Math.max(1, Math.min(libTotalPages, discoverState.libraryPage));
  const libStart = (discoverState.libraryPage - 1) * effLibSize;
  const pageItems = discoverState.libraryPageSize > 0 ? items.slice(libStart, libStart + effLibSize) : items;
  const selectBar = selectMode
    ? html`
      <div class="los-card row wrap" role="toolbar" aria-label="Selection actions" style="justify-content:space-between;align-items:center;gap:8px;padding:8px 12px">
        <span class="meta"><b>${selectedSet.size}</b> selected</span>
        <div class="row wrap" style="gap:6px;align-items:center">
          <button type="button" class="btn-ghost" data-disc-select-page="1">Select page (${pageItems.length})</button>
          ${selectedSet.size ? html`<button type="button" class="btn-ghost" data-disc-select-clear="1">Clear</button>` : ""}
          <button type="button" class="add" data-disc-bulk-goal="1"${selectedSet.size ? "" : " disabled"}>Add to Goal</button>
        </div>
      </div>`
    : "";
  const libPager = paginationBar({
    page: discoverState.libraryPage,
    totalPages: libTotalPages,
    total: libTotal,
    summary: libTotal ? `${libStart + 1}–${Math.min(libTotal, libStart + pageItems.length)} of ${libTotal}` : "",
    attr: "data-disc-lib-page",
    label: "Library pagination",
    pageSize: discoverState.libraryPageSize,
    pageSizeOptions: LIB_PAGE_OPTIONS,
    pageSizeAttr: "data-disc-lib-page-size",
    pageSizeLabel: "Items per page",
  });
  return html`
      <div class="los-plan-overview">
        ${pills}
        ${statusRow}
        ${selectBar}
        ${pageItems.length
      ? html`<div class="disc-grid${viewMode === "list" ? " is-list" : (viewMode === "compact" ? " is-compact" : " is-details")}">${pageItems.map(it => discoverLibraryCard(it, activeHabits, viewMode, { selectMode, selectedSet }))}</div>${libPager}`
      : html`<section class="los-card los-plan-card"><p class="empty" style="margin:0">No items match the current filters.</p></section>`}
      </div>`;
}

export function openBulkAddDialog() {
  const goals = (Array.isArray(state.settings?.goals) ? state.settings.goals : []).filter(g => g && g.status !== "done");
  const defaultType = discoverState.libraryType && discoverState.libraryType !== "all" ? discoverState.libraryType : "book";
  const bodyHtml = html`
    <form id="disc-bulk-add-form" class="los-form-panel">
      <label class="disc-edit-field">
        <span>Type</span>
        <select name="type">
          ${CATALOG_TYPES.map(t => html`<option value="${t.id}"${defaultType === t.id ? " selected" : ""}>${t.label}</option>`)}
        </select>
      </label>
      <label class="disc-edit-field">
        <span>Link to Goal / Reading Plan (optional)</span>
        <select name="linkedGoalId">
          <option value="">None</option>
          ${goals.map(g => html`<option value="${g.id}">${g.name}</option>`)}
        </select>
      </label>
      <label class="disc-edit-field">
        <span>Titles (one per line, optional “ — Author”)</span>
        <textarea name="titles" rows="7" placeholder="Atomic Habits — James Clear&#10;Deep Work — Cal Newport&#10;Meditations"></textarea>
      </label>
      <div class="row wrap" style="justify-content:flex-end;gap:8px;margin-top:6px">
        <button type="button" class="btn-ghost" data-disc-lib-edit-cancel="1">Cancel</button>
        <button type="submit" class="add">Add items</button>
      </div>
    </form>`;
  openFormDialog({ title: "Bulk add to Library", bodyHtml, focusSelector: "textarea[name='titles']" });
}

export function openBulkLinkGoalDialog(selectedIds = []) {
  const count = Array.isArray(selectedIds) ? selectedIds.length : 0;
  if (!count) { return; }
  const goals = (Array.isArray(state.settings?.goals) ? state.settings.goals : []).filter(Boolean);
  const bodyHtml = html`
    <form id="disc-bulk-goal-form" class="los-form-panel">
      <p class="meta" style="margin:0">Update the linked Goal for <b>${count}</b> selected ${count === 1 ? "item" : "items"}.</p>
      <label class="disc-edit-field">
        <span>Goal / Reading Plan</span>
        <select name="goalId">
          <option value="">None (unlink)</option>
          ${goals.map(g => html`<option value="${g.id}">${g.name}</option>`)}
        </select>
      </label>
      <div class="row wrap" style="justify-content:flex-end;gap:8px;margin-top:6px">
        <button type="button" class="btn-ghost" data-disc-lib-edit-cancel="1">Cancel</button>
        <button type="submit" class="add">Apply</button>
      </div>
    </form>`;
  openFormDialog({ title: "Link selected to Goal", bodyHtml, focusSelector: "select[name='goalId']" });
}

function paginateDiscoverList(list, pageKey, sizeKey, attr, sizeAttr, label, sizeLabel) {
  const total = list.length;
  const size = discoverState[sizeKey];
  const effSize = size > 0 ? size : Math.max(1, total);
  const totalPages = Math.max(1, Math.ceil(total / effSize));
  discoverState[pageKey] = Math.max(1, Math.min(totalPages, discoverState[pageKey]));
  const start = (discoverState[pageKey] - 1) * effSize;
  const pageItems = size > 0 ? list.slice(start, start + effSize) : list;
  const pager = paginationBar({
    page: discoverState[pageKey],
    totalPages,
    total,
    summary: total ? `${start + 1}–${Math.min(total, start + pageItems.length)} of ${total}` : "",
    attr,
    label,
    pageSize: size,
    pageSizeOptions: SAVED_PAGE_OPTIONS,
    pageSizeAttr: sizeAttr,
    pageSizeLabel: sizeLabel,
  });
  return { pageItems, pager };
}

export function discoverSavedView(data) {
  const viewMode = discoverState.viewMode;
  const savedRecs = data.recs.savedItems || [];
  const notes = data.knowledge || [];
  if (!savedRecs.length && !notes.length) {
    return html`
          <section class="los-card los-plan-card">
            <p class="empty" style="margin:0">Nothing saved yet. Save picks from Curated Picks or jot down ideas in your Knowledge Bank.</p>
          </section>`;
  }
  const recsPaged = paginateDiscoverList(savedRecs, "savedPicksPage", "savedPicksPageSize", "data-disc-sp-page", "data-disc-sp-page-size", "Saved picks pagination", "Saved picks per page");
  const notesPaged = paginateDiscoverList(notes, "savedNotesPage", "savedNotesPageSize", "data-disc-sn-page", "data-disc-sn-page-size", "Knowledge Bank pagination", "Notes per page");
  return html`
      <div class="los-plan-overview">
        ${savedRecs.length ? html`
          <section class="los-plan-overview" style="gap:8px">
            <div class="los-plan-card-head">
              <span class="meta"><b>Saved picks</b> (${savedRecs.length})</span>
              <button type="button" class="btn-ghost" data-dtab="picks">Browse more →</button>
            </div>
            ${itemGrid({
    viewMode,
    items: recsPaged.pageItems.map(s => itemCard({
      viewMode,
      title: s.title,
      meta: s.creatorOrType || "",
      badge: viewMode === "list" ? html`<span class="los-badge">Pick</span>` : "",
      description: viewMode !== "compact" ? (s.summary || "") : "",
      actions: html`<button type="button" class="nb chip" data-disc-to-plan="${s.title}" aria-label="Add ${s.title} to Plan">+ Plan</button><button type="button" class="nb chip" data-disc-to-brain="${s.title}" data-disc-summary="${s.summary || s.creatorOrType || ""}" aria-label="Save ${s.title} to Knowledge Bank">Save note</button><button type="button" class="nb chip" data-rec-save="${s.id}">Remove</button>`,
    })),
  })}
            ${recsPaged.pager}
          </section>` : ""}
        ${notes.length ? html`
          <section class="los-plan-overview" style="gap:8px">
            <span class="meta"><b>Knowledge Bank ideas</b> (${notes.length})</span>
            ${itemGrid({
    viewMode,
    items: notesPaged.pageItems.map(k => itemCard({
      viewMode,
      title: k.title || "Untitled idea",
      meta: k.appliedAt ? "Applied" : "Saved note",
      badge: viewMode === "list" ? html`<span class="los-badge">${k.appliedAt ? "Applied" : "Note"}</span>` : "",
      description: viewMode !== "compact" ? (k.summary || "") : "",
      actions: k.title ? html`<button type="button" class="nb chip" data-disc-to-plan="${k.title}" aria-label="Add ${k.title} to Plan">+ Plan</button>` : "",
    })),
  })}
            ${notesPaged.pager}
          </section>` : ""}
      </div>`;
}
