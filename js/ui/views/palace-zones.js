import { exportLociDelimited, getLocusStatus, isLeechLocus, normalizeSrsConfig, parseBulkLociInput } from "#domain/memory-palace.js";
import { ZONE_TEMPLATES } from "#domain/palace-templates.js";
import { SAMPLE_PRESETS, generateLargeSamplePalace } from "#domain/sample/palace-generator.js";
import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { state } from "#domain/state.js";
import { dispatch } from "#application/dispatcher.js";
import { setPalacePref } from "#application/settings-commands.js";
import { bottomPager } from "#ui/kit/bottom-pager.js";
import { html } from "#ui/kit/template.js";
import { listToolbar } from "#ui/kit/list-toolbar.js";
import { paginationBar } from "#ui/kit/pagination.js";
import { onSwipe } from "#ui/kit/swipe.js";
import { onAction, onChange, onInput, onSubmit, render } from "#ui/kit/ui-kit.js";
import { confirmDialog } from "#ui/kit/confirm.js";
import { toast } from "#ui/kit/toast.js";
import { palaceShareCard } from "./palace-share-card.js";
import { sceneUi } from "./palace-scene-interactions.js";
import {
  CUE_PROMPTS,
  ROOM_ACCENTS,
  SENSORY_CHANNELS,
  formatIntervalShort,
  palaceVs,
  reportResult,
  uiState,
} from "./palace-state.js";

/* palace-zones.js: High-density Blueprint / Ledger Workbench for Memory Palace Studio.
   Supports pagination (50/100/250/All), debounced surgical search, sticky headers,
   select-page vs select-all-matching, compact inline edit & right-side inspector drawer,
   density & column toggles, searchable zone navigation (>6 zones), CSV/TSV import+export,
   duplicate detection, keyboard shortcuts (/, j/k, e, x, Esc), and per-palace SRS limits. */

const STATUS_LABELS = {
  new: "New",
  due: "Due",
  overdue: "Overdue",
  learning: "Learning",
  mastered: "Mastered",
  suspended: "Suspended",
};

const STATUS_ORDER = {
  overdue: 0,
  due: 1,
  new: 2,
  learning: 3,
  mastered: 4,
  suspended: 5,
};

const FILTER_OPTIONS = [
  { id: "all", label: "All" },
  { id: "due", label: "Due" },
  { id: "overdue", label: "Overdue" },
  { id: "new", label: "New" },
  { id: "learning", label: "Learning" },
  { id: "mastered", label: "Mastered" },
  { id: "leech", label: "Leech" },
  { id: "suspended", label: "Suspended" },
];

const SORT_OPTIONS = [
  ["order", "Route order"],
  ["anchor", "Anchor"],
  ["fact", "Fact"],
  ["status", "Status"],
  ["interval", "Interval"],
  ["ease", "Ease"],
  ["reps", "Reps"],
  ["nextReview", "Next review"],
];

const OPTIONAL_COLUMNS = [
  { id: "cue", label: "Cue" },
  { id: "status", label: "Status" },
  { id: "interval", label: "Int" },
  { id: "ease", label: "Ease" },
  { id: "reps", label: "Reps" },
  { id: "nextReview", label: "Next Review" },
];

const PAGE_SIZES = [
  { value: 50, label: "50 / page" },
  { value: 100, label: "100 / page" },
  { value: 250, label: "250 / page" },
  { value: 0, label: "All" },
];

let searchDebounceTimer = null;
let bulkDebounceTimer = null;

function patchRegion(id, templateResult) {
  const el = typeof document !== "undefined" ? document.getElementById(id) : null;
  if (!el) { render(); return; }
  const doc = new DOMParser().parseFromString(String(templateResult), "text/html");
  const next = doc.body.firstElementChild;
  if (next) { el.replaceWith(next); } else { render(); }
}

function getVisibleColCount() {
  const vc = uiState.visibleCols || {};
  let count = 4; // check, #, anchor, fact
  if (vc.cue !== false) { count += 1; }
  if (vc.status !== false) { count += 1; }
  if (vc.interval !== false) { count += 1; }
  if (vc.ease !== false) { count += 1; }
  if (vc.reps !== false) { count += 1; }
  if (vc.nextReview !== false) { count += 1; }
  count += 1; // actions
  return count;
}

export function palaceKnowledgeTab(knowledge, palaces) {
  const populated = palaces.filter(p => (p.rooms || []).length);
  if (!knowledge.length) {
    return html`
      <div class="los-card mp-empty-state mp-deck-empty">
        <div class="mp-inspector-title">No unplaced notes</div>
        <p class="muted">Save notes into your Knowledge Bank to anchor them into any palace zone for spaced recall.</p>
        <button type="button" class="btn primary" data-mp-tab="explore">Back to Ledger</button>
      </div>`;
  }
  if (!populated.length) {
    return html`
      <div class="los-card mp-empty-state mp-deck-empty">
        <div class="mp-inspector-title">Add a zone first</div>
        <p class="muted">Create at least one zone inside a palace to place your ${knowledge.length} saved notes.</p>
        <button type="button" class="btn primary" data-mp-tab="explore">Open Ledger</button>
      </div>`;
  }
  return html`
    <div class="los-card mp-kb-tab">
      <div class="mp-head">
        <div>
          <h3>Knowledge Bank</h3>
          <p class="muted mp-subtitle">Assign saved notes to palace zones to schedule active recall.</p>
        </div>
        <span class="los-badge los-badge-active">${knowledge.length} ready</span>
      </div>
      <div class="mp-kb-list">
        ${knowledge.slice(0, 24).map(item => html`
          <form class="kb-place-form row wrap" data-kb-id="${item.id}">
            <b>${item.title}</b>
            <select name="target" aria-label="Choose palace and zone">${populated.map(p => html`
              <optgroup label="${p.name}">${(p.rooms || []).map(room => html`
                <option value="${p.id}::${room.id}">${p.name} · ${room.name}</option>`)}
              </optgroup>`)}
            </select>
            <button type="submit" class="btn primary">Place</button>
          </form>`)}
      </div>
    </div>`;
}

function statusBadge(locus, today) {
  const st = getLocusStatus(locus, today);
  const leech = isLeechLocus(locus);
  const cls = st === "overdue" ? "mp-st-overdue"
    : st === "due" ? "mp-st-due"
    : st === "mastered" ? "mp-st-mastered"
    : st === "suspended" ? "mp-st-suspended"
    : st === "new" ? "mp-st-new"
    : "mp-st-learning";
  return html`<span class="mp-st-pill ${cls}">${STATUS_LABELS[st] || st}</span>${leech ? html` <span class="mp-st-pill mp-st-leech" title="Repeated lapses or ease below 2.0">Leech</span>` : ""}`;
}

function collectScopedRows(activePalace, allPalaces, activeRoomFilter) {
  const isGlobal = uiState.searchScope === "all";
  const palaces = isGlobal ? allPalaces : (activePalace ? [activePalace] : []);
  const rows = [];
  for (const p of palaces) {
    const rooms = p.rooms || [];
    for (const r of rooms) {
      if (!isGlobal && activeRoomFilter !== "all" && r.id !== activeRoomFilter) { continue; }
      const roomLoci = r.loci || [];
      for (let i = 0; i < roomLoci.length; i++) {
        rows.push({
          ...roomLoci[i],
          palaceId: p.id,
          palaceName: p.name,
          roomId: r.id,
          roomName: r.name,
          roomOrder: i + 1,
          globalOrder: rows.length + 1,
          roomTotal: roomLoci.length,
        });
      }
    }
  }
  return rows;
}

function filterAndSortRows(rows, today) {
  const q = uiState.searchQuery.trim().toLowerCase();
  const f = uiState.filter || "all";
  const filtered = rows.filter(row => {
    const st = getLocusStatus(row, today);
    if (f === "due" && st !== "due" && st !== "overdue" && st !== "new") { return false; }
    if (f === "overdue" && st !== "overdue") { return false; }
    if (f === "new" && st !== "new") { return false; }
    if (f === "learning" && st !== "learning") { return false; }
    if (f === "mastered" && st !== "mastered") { return false; }
    if (f === "suspended" && st !== "suspended") { return false; }
    if (f === "leech" && !isLeechLocus(row)) { return false; }
    if (q) {
      const hay = `${row.anchor} ${row.fact} ${row.cue || ""} ${row.roomName || ""} ${row.palaceName || ""}`.toLowerCase();
      if (!hay.includes(q)) { return false; }
    }
    return true;
  });

  const col = uiState.sortCol || "order";
  const dir = uiState.sortDir === "desc" ? -1 : 1;
  return filtered.sort((a, b) => {
    if (col === "order") { return (a.globalOrder - b.globalOrder) * dir; }
    if (col === "anchor") { return String(a.anchor || "").localeCompare(String(b.anchor || "")) * dir; }
    if (col === "fact") { return String(a.fact || "").localeCompare(String(b.fact || "")) * dir; }
    if (col === "status") {
      const sa = STATUS_ORDER[getLocusStatus(a, today)] ?? 9;
      const sb = STATUS_ORDER[getLocusStatus(b, today)] ?? 9;
      return (sa - sb) * dir;
    }
    if (col === "interval") { return ((Number(a.intervalDays) || 1) - (Number(b.intervalDays) || 1)) * dir; }
    if (col === "ease") { return ((Number(a.ease) || 2.5) - (Number(b.ease) || 2.5)) * dir; }
    if (col === "reps") { return ((Number(a.reps) || 0) - (Number(b.reps) || 0)) * dir; }
    if (col === "nextReview") { return String(a.nextReview || "").localeCompare(String(b.nextReview || "")) * dir; }
    return 0;
  });
}

function paginateRows(shownRows) {
  const total = shownRows.length;
  const size = Number(uiState.pageSize);
  if (!size || size <= 0) {
    uiState.page = 1;
    return { pageRows: shownRows, page: 1, totalPages: 1, start: total ? 1 : 0, end: total, size: 0 };
  }
  const totalPages = Math.max(1, Math.ceil(total / size));
  const page = Math.max(1, Math.min(totalPages, Number(uiState.page) || 1));
  uiState.page = page;
  const startIdx = (page - 1) * size;
  const pageRows = shownRows.slice(startIdx, startIdx + size);
  return {
    pageRows,
    page,
    totalPages,
    start: total ? startIdx + 1 : 0,
    end: startIdx + pageRows.length,
    size,
  };
}

function getLedgerContext(activePalace, today) {
  const allPalaces = buildLifeOsViewModel().palaces || (activePalace ? [activePalace] : []);
  const rooms = activePalace?.rooms || [];
  const activeRoomId = rooms.some(r => r.id === uiState.selectedRoomId) ? uiState.selectedRoomId : "all";
  const targetRoom = activeRoomId !== "all" ? rooms.find(r => r.id === activeRoomId) : (rooms[0] || null);
  const scopedRows = collectScopedRows(activePalace, allPalaces, activeRoomId);
  const shownRows = filterAndSortRows(scopedRows, today);
  const paging = paginateRows(shownRows);
  return { allPalaces, rooms, activeRoomId, targetRoom, scopedRows, shownRows, paging };
}

function sortHeaderCell(col, label, extraCls = "") {
  const active = uiState.sortCol === col;
  const arrow = active ? (uiState.sortDir === "desc" ? " ↓" : " ↑") : "";
  return html`
    <th class="${extraCls}" scope="col">
      <button type="button" class="mp-th-btn${active ? " on" : ""}" data-mp-sort="${col}">${label}${arrow}</button>
    </th>`;
}

function inlineEditRow(row, colSpan) {
  return html`
    <tr class="mp-tr-edit" data-mp-locus-id="${row.id}">
      <td class="mp-td-check" aria-hidden="true">✎</td>
      <td class="mp-td-num mp-tabular">${row.roomOrder}</td>
      <td colspan="${colSpan - 2}">
        <form class="mp-inline-edit-single" data-mp-edit-locus="${row.id}" data-mp-palace-id="${row.palaceId}" data-mp-room-id="${row.roomId}">
          <input name="anchor" type="text" value="${row.anchor}" placeholder="Anchor" aria-label="Edit anchor" required>
          <input name="fact" type="text" value="${row.fact}" placeholder="Fact / Target" aria-label="Edit fact" required>
          <input name="cue" type="text" value="${row.cue || ""}" placeholder="Cue (optional)" aria-label="Edit cue">
          <div class="mp-controls">
            <button type="submit" class="btn primary mp-act-btn">Save</button>
            <button type="button" class="btn-ghost mp-act-btn" data-mp-edit-locus-cancel>Esc</button>
          </div>
        </form>
      </td>
    </tr>`;
}

function ledgerRowActions(row, canReorder) {
  return html`
    <td class="mp-td-act">
      <span class="mp-row-actions">
        ${uiState.searchScope !== "all" ? html`<button type="button" class="btn-ghost mp-act-btn" title="Locate on Room Map" aria-label="Locate ${row.anchor} on map" data-mp-locate-pin="${row.id}" data-mp-locate-room="${row.roomId}">Map</button>` : ""}
        ${canReorder ? html`
          <button type="button" class="btn-ghost mp-act-btn" title="Move up" aria-label="Move ${row.anchor} up" data-mp-move-locus="${row.id}" data-mp-move-p="${row.palaceId}" data-mp-move-r="${row.roomId}" data-mp-move-dir="-1"${row.roomOrder <= 1 ? " disabled" : ""}>↑</button>
          <button type="button" class="btn-ghost mp-act-btn" title="Move down" aria-label="Move ${row.anchor} down" data-mp-move-locus="${row.id}" data-mp-move-p="${row.palaceId}" data-mp-move-r="${row.roomId}" data-mp-move-dir="1"${row.roomOrder >= row.roomTotal ? " disabled" : ""}>↓</button>
        ` : ""}
        <button type="button" class="btn-ghost mp-act-btn" data-mp-edit-locus-open="${row.id}" aria-label="Edit ${row.anchor}">Edit</button>
        <button type="button" class="btn-ghost mp-act-btn mp-zone-delete" data-mp-rm-locus="${row.id}" data-mp-rm-locus-p="${row.palaceId}" data-mp-rm-locus-r="${row.roomId}" aria-label="Delete ${row.anchor}" title="Delete">×</button>
      </span>
    </td>`;
}

function ledgerRowMetricCells(row, today, vc, easeVal) {
  return html`
      ${vc.cue !== false ? html`<td class="mp-td-cue muted">${row.cue || "—"}</td>` : ""}
      ${vc.status !== false ? html`<td class="mp-td-status">${statusBadge(row, today)}</td>` : ""}
      ${vc.interval !== false ? html`<td class="mp-td-num mp-tabular">${formatIntervalShort(row.intervalDays)}</td>` : ""}
      ${vc.ease !== false ? html`<td class="mp-td-num mp-tabular${Number(easeVal) < 2.0 ? " mp-ease-low" : ""}">${easeVal}</td>` : ""}
      ${vc.reps !== false ? html`<td class="mp-td-num mp-tabular">${row.reps || 0}</td>` : ""}
      ${vc.nextReview !== false ? html`<td class="mp-td-date mp-tabular">${row.suspended ? "Paused" : (row.nextReview || today)}</td>` : ""}`;
}

function ledgerRow(row, rowIdx, today, highlightId, canReorder, colSpan) {
  if (!uiState.showInspector && uiState.editingLocusId === row.id) {
    return inlineEditRow(row, colSpan);
  }
  const vc = uiState.visibleCols || {};
  const checked = uiState.selectedLocusIds.has(row.id);
  const focused = uiState.focusedRowIndex === rowIdx;
  const inspected = uiState.showInspector && uiState.editingLocusId === row.id;
  const isGlobal = uiState.searchScope === "all";
  const showZoneBadge = isGlobal || !uiState.selectedRoomId || uiState.selectedRoomId === "all";
  const easeVal = (Number(row.ease) || 2.5).toFixed(2);
  const rowCls = `mp-tr${checked ? " selected" : ""}${focused ? " focused" : ""}${inspected ? " inspecting" : ""}${row.suspended ? " suspended" : ""}${highlightId === row.id ? " highlighted" : ""}`;
  return html`
    <tr class="${rowCls}" data-mp-locus-id="${row.id}" data-mp-row-idx="${rowIdx}">
      <td class="mp-td-check"><input type="checkbox" data-mp-row-check="${row.id}" aria-label="Select ${row.anchor}"${checked ? " checked" : ""}></td>
      <td class="mp-td-num mp-tabular">${row.roomOrder}</td>
      <td class="mp-td-anchor">
        <button type="button" class="mp-cell-link" data-mp-edit-locus-open="${row.id}" title="Click to edit or inspect">${row.anchor}</button>
        ${showZoneBadge ? html`<span class="mp-row-loc">${isGlobal ? `${row.palaceName} / ` : ""}${row.roomName}</span>` : ""}
      </td>
      <td class="mp-td-fact">${row.fact}</td>
      ${ledgerRowMetricCells(row, today, vc, easeVal)}
      ${ledgerRowActions(row, canReorder)}
    </tr>`;
}

function quickAddRow(activePalace, targetRoom, colSpan) {
  if (!activePalace || !targetRoom) { return ""; }
  return html`
    <tr class="mp-tr-add">
      <td class="mp-td-check" aria-hidden="true">+</td>
      <td class="mp-td-num mp-tabular">${(targetRoom.loci || []).length + 1}</td>
      <td colspan="${colSpan - 2}">
        <form id="mp-quick-add-form" class="mp-quick-add-form" data-mp-palace-id="${activePalace.id}" data-mp-room-id="${targetRoom.id}">
          <input id="mp-qa-anchor" name="anchor" type="text" placeholder="Anchor (Tab → Fact)" aria-label="New anchor" required>
          <input id="mp-qa-fact" name="fact" type="text" placeholder="Fact / Target (Tab → Cue)" aria-label="New fact" required>
          <input id="mp-qa-cue" name="cue" type="text" placeholder="Cue / [Cloze] / [Source] (Enter saves)" aria-label="New cue">
          <button type="submit" class="btn primary mp-qa-btn">Add</button>
        </form>
      </td>
    </tr>`;
}

function inspectorDrawer(row, today) {
  if (!uiState.showInspector) { return ""; }
  if (!row) {
    return html`
      <aside class="mp-inspector-drawer" aria-label="Record inspector">
        <div class="mp-head">
          <h4>Inspector</h4>
          <button type="button" class="btn-ghost mp-act-btn" data-mp-toggle-inspector aria-label="Close inspector" title="Close">×</button>
        </div>
        <p class="muted mp-subtitle">Select any row (click Edit or press <kbd>e</kbd>) to inspect SM-2 metadata and edit without expanding the table.</p>
      </aside>`;
  }
  return html`
    <aside class="mp-inspector-drawer" aria-label="Editing ${row.anchor}">
      <div class="mp-head">
        <div>
          <h4>${row.anchor}</h4>
          <p class="muted mp-subtitle">${row.roomName} · Stop #${row.roomOrder}</p>
        </div>
        <button type="button" class="btn-ghost mp-act-btn" data-mp-edit-locus-cancel aria-label="Close editor" title="Close">×</button>
      </div>
      <div class="mp-insp-stats mp-tabular">
        <span>${statusBadge(row, today)}</span>
        <span class="meta">Int ${formatIntervalShort(row.intervalDays)} · Ease ${(Number(row.ease) || 2.5).toFixed(2)} · Reps ${row.reps || 0} · Lapses ${row.lapses || 0}</span>
      </div>
      <form class="mp-insp-form" data-mp-edit-locus="${row.id}" data-mp-palace-id="${row.palaceId}" data-mp-room-id="${row.roomId}">
        <label class="mp-field">
          <span class="mp-field-label">Anchor</span>
          <input name="anchor" type="text" value="${row.anchor}" required>
        </label>
        <label class="mp-field">
          <span class="mp-field-label">Fact / Target</span>
          <textarea name="fact" rows="3" required>${row.fact}</textarea>
        </label>
        <label class="mp-field">
          <span class="mp-field-label">Cue <span class="mp-field-opt">(optional)</span></span>
          <input name="cue" type="text" value="${row.cue || ""}" placeholder="Optional structural or retrieval cue">
        </label>
        <div class="mp-cue-chips" role="group" aria-label="Cue tag templates">
          ${CUE_PROMPTS.map(p => html`<button type="button" class="mp-prop-chip" data-mp-cue-chip="${p.prefix}">+ ${p.label}</button>`)}
        </div>
        <div class="mp-cue-chips" role="group" aria-label="Optional sensory channel tags">
          ${SENSORY_CHANNELS.map(ch => html`<button type="button" class="mp-prop-chip" data-mp-cue-chip="[${ch}] ">#${ch}</button>`)}
        </div>
        <div class="mp-form-actions">
          <button type="button" class="btn" data-mp-edit-locus-cancel>Cancel</button>
          <button type="submit" class="btn primary">Save Stop</button>
        </div>
      </form>
    </aside>`;
}

function batchToolbar(activePalace, rooms, shownRows, paging) {
  const count = uiState.selectedLocusIds.size;
  if (!count || !activePalace || uiState.searchScope === "all") { return ""; }
  const pageAllChecked = paging.pageRows.length > 0 && paging.pageRows.every(r => uiState.selectedLocusIds.has(r.id));
  const canExpandSelection = pageAllChecked && shownRows.length > paging.pageRows.length && count < shownRows.length;
  return html`
    <div class="mp-batch-bar" role="region" aria-label="Batch actions">
      <div class="mp-batch-info">
        <span class="mp-batch-count mp-tabular"><b>${count}</b> selected</span>
        ${canExpandSelection ? html`
          <button type="button" class="mp-select-all-link" data-mp-select-all-matching>Select all ${shownRows.length} matching stops</button>
        ` : (count >= shownRows.length && shownRows.length > paging.pageRows.length ? html`<span class="meta">All ${shownRows.length} matching stops selected</span>` : "")}
      </div>
      <div class="mp-controls">
        ${rooms.length > 1 ? html`
          <form id="mp-batch-move-form" class="mp-batch-move" data-mp-palace-id="${activePalace.id}">
            <select name="targetRoomId" aria-label="Target zone">
              ${rooms.map(r => html`<option value="${r.id}">${r.name}</option>`)}
            </select>
            <button type="submit" class="nb">Move</button>
          </form>` : ""}
        <button type="button" class="nb" data-mp-batch-suspend="1" data-mp-palace-id="${activePalace.id}">Suspend</button>
        <button type="button" class="nb" data-mp-batch-suspend="0" data-mp-palace-id="${activePalace.id}">Resume</button>
        <button type="button" class="nb" data-mp-batch-reset="${activePalace.id}">Reset SM-2</button>
        <button type="button" class="nb mp-zone-delete" data-mp-batch-delete="${activePalace.id}">Delete</button>
        <button type="button" class="btn-ghost" data-mp-batch-clear>Clear</button>
      </div>
    </div>`;
}

function bulkPreviewHeader(activePalace, targetRoomId, parsed, mode, willProcess) {
  const btnLabel = mode === "update" && parsed.duplicateCount
    ? `Import / Update ${parsed.rows.length}`
    : `Import ${parsed.newCount} Stop${parsed.newCount === 1 ? "" : "s"}`;
  return html`
      <div class="mp-head">
        <span class="mp-section-label mp-tabular">
          ${parsed.newCount} new
          ${parsed.duplicateCount ? ` · ${parsed.duplicateCount} duplicate${parsed.duplicateCount === 1 ? "" : "s"}` : ""}
          ${parsed.skipped.length ? ` · ${parsed.skipped.length} invalid` : ""}
        </span>
        <div class="mp-controls">
          ${parsed.duplicateCount ? html`
            <select id="mp-bulk-dup-mode" aria-label="Duplicate handling">
              <option value="skip"${mode === "skip" ? " selected" : ""}>Skip duplicates</option>
              <option value="update"${mode === "update" ? " selected" : ""}>Update existing cues</option>
            </select>` : ""}
          <button type="button" class="btn primary" data-mp-bulk-commit="${activePalace.id}" data-mp-bulk-target="${targetRoomId}"${willProcess ? "" : " disabled"}>${btnLabel}</button>
        </div>
      </div>`;
}

function bulkPreviewTable(rows) {
  if (!rows.length) { return ""; }
  return html`
      <div class="mp-table-scroll mp-bulk-table-wrap">
        <table class="mp-ledger mp-ledger-compact">
          <thead><tr><th>#</th><th>Anchor</th><th>Fact / Target</th><th>Cue</th></tr></thead>
          <tbody>
            ${rows.slice(0, 20).map((r, idx) => html`
              <tr><td class="mp-td-num mp-tabular">${idx + 1}</td><td>${r.anchor}</td><td>${r.fact}</td><td class="muted">${r.cue || "—"}</td></tr>`)}
          </tbody>
        </table>
        ${rows.length > 20 ? html`<p class="muted mp-bulk-more">…and ${rows.length - 20} more rows ready.</p>` : ""}
      </div>`;
}

function bulkPreviewContent(activePalace, targetRoomId) {
  if (!uiState.bulkImportText.trim()) {
    return html`<div id="mp-bulk-preview-region"></div>`;
  }
  const existingLoci = (activePalace.rooms || []).flatMap(r => r.loci || []);
  const parsed = parseBulkLociInput(uiState.bulkImportText, { existingLoci });
  const shownErrors = uiState.bulkShowAllErrors ? parsed.skipped : parsed.skipped.slice(0, 6);
  const mode = uiState.bulkDuplicateMode || "skip";
  const willProcess = mode === "update" ? parsed.rows.length : parsed.newCount;
  return html`
    <div id="mp-bulk-preview-region" class="mp-bulk-preview">
      ${bulkPreviewHeader(activePalace, targetRoomId, parsed, mode, willProcess)}
      ${bulkPreviewTable(parsed.rows)}
      ${parsed.skipped.length ? html`
        <div class="mp-bulk-errors">
          <p class="mp-bulk-warn">Invalid line${parsed.skipped.length === 1 ? "" : "s"} (${parsed.skipped.length}): ${shownErrors.map(s => `#${s.line} (${s.reason})`).join(" · ")}</p>
          ${parsed.skipped.length > 6 ? html`
            <button type="button" class="btn-ghost mp-act-btn" data-mp-bulk-toggle-errors>${uiState.bulkShowAllErrors ? "Show fewer" : `Show all ${parsed.skipped.length} errors`}</button>` : ""}
        </div>` : ""}
    </div>`;
}

function bulkImportDrawer(activePalace, rooms, defaultRoomId) {
  if (!uiState.showBulkImport || !activePalace || !rooms.length) { return ""; }
  const targetRoomId = rooms.some(r => r.id === uiState.bulkTargetRoomId) ? uiState.bulkTargetRoomId : (defaultRoomId || rooms[0].id);
  return html`
    <div class="mp-bulk-drawer">
      <div class="mp-head">
        <div>
          <h4>Bulk Import (CSV / TSV / Markdown)</h4>
          <p class="muted mp-subtitle">Paste rows or upload a <code>.csv</code> / <code>.tsv</code> file: <code>Anchor | Fact | Cue</code>. Duplicates are checked by Anchor + Fact.</p>
        </div>
        <button type="button" class="btn-ghost" data-mp-toggle-bulk aria-label="Close bulk import" title="Close">×</button>
      </div>
      <div class="mp-bulk-controls">
        <label class="mp-inline-field">Target zone
          <select id="mp-bulk-room" aria-label="Bulk import target zone">
            ${rooms.map(r => html`<option value="${r.id}"${r.id === targetRoomId ? " selected" : ""}>${r.name}</option>`)}
          </select>
        </label>
        <div class="mp-controls">
          <label class="mp-prop-chip mp-photo-upload">
            Upload .csv / .tsv
            <input id="mp-bulk-file" type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain" hidden>
          </label>
          <button type="button" class="mp-prop-chip" data-mp-bulk-sample>Load example</button>
        </div>
      </div>
      <textarea id="mp-bulk-input" class="mp-bulk-textarea" rows="5" placeholder="Anchor | Fact / Target | Optional Cue&#10;Front Gate | Vagus nerve (CN X) — parasympathetic | [Cloze] Rest-and-digest&#10;Main Stairs | Accessory nerve (CN XI) — SCM & trapezius | [Contrast] Shrug shoulders">${uiState.bulkImportText}</textarea>
      ${bulkPreviewContent(activePalace, targetRoomId)}
    </div>`;
}

function zoneRail(rooms, activeRoomId, today) {
  if (!rooms.length || uiState.searchScope === "all") { return ""; }
  const isAll = !activeRoomId || activeRoomId === "all";
  const totalPins = rooms.reduce((sum, r) => sum + (r.loci || []).length, 0);
  const totalDue = rooms.reduce((sum, r) => sum + (r.loci || []).filter(l => !l.suspended && (!l.nextReview || l.nextReview <= today)).length, 0);

  if (rooms.length > 6) {
    const q = uiState.zoneSearch.trim().toLowerCase();
    const filteredRooms = q ? rooms.filter(r => String(r.name || "").toLowerCase().includes(q)) : rooms;
    const curIdx = isAll ? -1 : rooms.findIndex(r => r.id === activeRoomId);
    return html`
      <div class="mp-zone-picker-row" data-mp-zone-swipe role="region" aria-label="Zone selector">
        <input id="mp-zone-search" class="mp-zone-filter-input" type="search" placeholder="Filter zones..." value="${uiState.zoneSearch}" aria-label="Filter zone list">
        <select id="mp-zone-select" class="mp-zone-select" aria-label="Active zone">
          <option value="all"${isAll ? " selected" : ""}>All zones (${totalDue} due / ${totalPins})</option>
          ${filteredRooms.map(r => {
            const rl = r.loci || [];
            const rDue = rl.filter(l => !l.suspended && (!l.nextReview || l.nextReview <= today)).length;
            return html`<option value="${r.id}"${!isAll && r.id === activeRoomId ? " selected" : ""}>${r.name} (${rDue} due / ${rl.length})</option>`;
          })}
        </select>
        <div class="mp-stepper">
          <button type="button" class="btn-ghost mp-act-btn" data-mp-zone-step="-1"${curIdx <= 0 ? " disabled" : ""} aria-label="Previous zone" title="Previous zone">‹</button>
          <button type="button" class="btn-ghost mp-act-btn" data-mp-zone-step="1"${curIdx >= rooms.length - 1 ? " disabled" : ""} aria-label="Next zone" title="Next zone">›</button>
        </div>
      </div>`;
  }

  return html`
    <div class="mp-zone-rail" data-mp-zone-swipe role="group" aria-label="Filter by zone">
      <button type="button" aria-pressed="${String(isAll)}" class="mp-zone-pill${isAll ? " on" : ""}" data-mp-select-room="all">
        All zones <span class="mp-tabular mp-pill-cnt">${totalDue ? `${totalDue}/${totalPins}` : totalPins}</span>
      </button>
      ${rooms.map(r => {
        const rl = r.loci || [];
        const rDue = rl.filter(l => !l.suspended && (!l.nextReview || l.nextReview <= today)).length;
        const on = !isAll && r.id === activeRoomId;
        return html`
          <button type="button" aria-pressed="${String(on)}" class="mp-zone-pill${on ? " on" : ""}" style="--c:${ROOM_ACCENTS[r.color || "indigo"] || ROOM_ACCENTS.indigo}" data-mp-select-room="${r.id}">
            <span class="mp-room-dot" aria-hidden="true"></span>
            <span>${r.name}</span>
            <span class="mp-tabular mp-pill-cnt">${rDue ? `${rDue}/${rl.length}` : rl.length}</span>
          </button>`;
      })}
    </div>`;
}

function ledgerHeader(rooms, allPalaces, shownCount, scopedCount, showAddRoom) {
  const scopeNote = uiState.searchScope === "all" ? ` across ${allPalaces.length} palace${allPalaces.length === 1 ? "" : "s"}` : "";
  return html`
    <div class="mp-head">
      <div>
        <h3>Route Ledger</h3>
        <p class="muted mp-subtitle mp-tabular">${shownCount} of ${scopedCount} stops · ${rooms.length} zone${rooms.length === 1 ? "" : "s"}${scopeNote}</p>
      </div>
      <div class="mp-controls">
        ${rooms.length ? html`
          <button type="button" class="btn-ghost${uiState.showBulkImport ? " on" : ""}" data-mp-toggle-bulk aria-expanded="${String(uiState.showBulkImport)}">Bulk Import</button>
          <button type="button" class="btn-ghost" data-mp-export="csv" title="Export current filtered view as CSV">CSV</button>
          <button type="button" class="btn-ghost" data-mp-export="tsv" title="Export current filtered view as TSV">TSV</button>
          <button type="button" class="btn-ghost${uiState.showSchematic ? " on" : ""}" data-mp-toggle-schematic aria-expanded="${String(uiState.showSchematic)}">${uiState.showSchematic ? "Hide Map" : "Map"}</button>
        ` : ""}
        <button type="button" class="btn" data-mp-toggle-add-room aria-expanded="${String(showAddRoom)}">${showAddRoom ? "Close" : "+ Zone"}</button>
      </div>
    </div>`;
}

function ledgerToolbar() {
  const vc = uiState.visibleCols || {};
  return html`
    ${listToolbar({
      className: "mp-toolbar",
      label: "Search, filter, sort, and view stops",
      search: {
        id: "mp-search",
        value: uiState.searchQuery,
        placeholder: "Search anchor, fact, cue, or zone...",
        ariaLabel: "Search stops",
        attr: "data-mp-search",
        clearAttr: "data-mp-clear-search",
        clearLabel: "Clear stop search",
      },
      filter: {
        label: "Filter by SRS status",
        title: "Filter stops",
        activeCount: uiState.filter !== "all" ? 1 : 0,
        attr: "data-mp-filter",
        resetAttr: "data-mp-filter-reset",
        resetLabel: "Show all stops",
        items: FILTER_OPTIONS.map(opt => ({
          value: opt.id,
          label: opt.label,
          active: uiState.filter === opt.id,
        })),
      },
      sort: {
        value: uiState.sortCol || "order",
        options: SORT_OPTIONS,
        ariaLabel: "Sort stops",
        attr: "data-mp-sort-select",
      },
      view: {
        value: uiState.density === "compact" ? "compact" : "list",
        ariaLabel: "Row density",
        attr: "data-mp-density",
        options: [
          { value: "list", label: "Normal rows" },
          { value: "compact", label: "Compact rows" },
        ],
      },
      extra: html`
        <button type="button" class="btn-ghost${uiState.searchScope === "all" ? " on" : ""}" data-mp-search-scope aria-pressed="${String(uiState.searchScope === "all")}" title="Toggle between active palace and global library search">${uiState.searchScope === "all" ? "All palaces" : "This palace"}</button>
        <button type="button" class="btn-ghost${uiState.showInspector ? " on" : ""}" data-mp-toggle-inspector title="Toggle side record inspector">Inspector</button>
        <button type="button" class="btn-ghost${uiState.showColsMenu ? " on" : ""}" data-mp-toggle-cols aria-expanded="${String(uiState.showColsMenu)}">Columns</button>`,
    })}
    ${uiState.showColsMenu ? html`
      <div class="mp-cols-bar" role="group" aria-label="Toggle visible columns">
        ${OPTIONAL_COLUMNS.map(col => html`
          <label class="mp-col-check">
            <input type="checkbox" data-mp-col-toggle="${col.id}"${vc[col.id] !== false ? " checked" : ""}>
            <span>${col.label}</span>
          </label>`)}
      </div>` : ""}`;
}

function pagerBar(paging, totalShown) {
  if (!totalShown) { return ""; }
  return paginationBar({
    page: paging.page,
    totalPages: paging.totalPages,
    total: totalShown,
    summary: `Showing ${paging.start}–${paging.end} of ${totalShown}`,
    attr: "data-mp-page",
    label: "Table pagination",
    pageSize: uiState.pageSize,
    pageSizeOptions: PAGE_SIZES,
    pageSizeId: "mp-page-size",
    pageSizeLabel: "Rows per page",
  });
}

function mobileStopEditCard(row, cardCls) {
  return html`
      <article class="${cardCls} editing" data-mp-locus-id="${row.id}">
        <form class="mp-insp-form" data-mp-edit-locus="${row.id}" data-mp-palace-id="${row.palaceId}" data-mp-room-id="${row.roomId}">
          <label class="mp-field">
            <span class="mp-field-label">Anchor</span>
            <input name="anchor" type="text" value="${row.anchor}" required>
          </label>
          <label class="mp-field">
            <span class="mp-field-label">Fact / Target</span>
            <textarea name="fact" rows="2" required>${row.fact}</textarea>
          </label>
          <label class="mp-field">
            <span class="mp-field-label">Cue (optional)</span>
            <input name="cue" type="text" value="${row.cue || ""}">
          </label>
          <div class="mp-form-actions">
            <button type="button" class="btn" data-mp-edit-locus-cancel>Cancel</button>
            <button type="submit" class="btn primary">Save</button>
          </div>
        </form>
      </article>`;
}

function mobileStopActions(row, canReorder) {
  return html`
        <div class="mp-row-actions">
          ${uiState.searchScope !== "all" ? html`<button type="button" class="btn-ghost mp-act-btn" title="Locate on Room Map" data-mp-locate-pin="${row.id}" data-mp-locate-room="${row.roomId}">Map</button>` : ""}
          ${canReorder ? html`
            <button type="button" class="btn-ghost mp-act-btn" aria-label="Move ${row.anchor} up" title="Move up" data-mp-move-locus="${row.id}" data-mp-move-p="${row.palaceId}" data-mp-move-r="${row.roomId}" data-mp-move-dir="-1"${row.roomOrder <= 1 ? " disabled" : ""}>↑</button>
            <button type="button" class="btn-ghost mp-act-btn" aria-label="Move ${row.anchor} down" title="Move down" data-mp-move-locus="${row.id}" data-mp-move-p="${row.palaceId}" data-mp-move-r="${row.roomId}" data-mp-move-dir="1"${row.roomOrder >= row.roomTotal ? " disabled" : ""}>↓</button>
          ` : ""}
          <button type="button" class="btn-ghost mp-act-btn" data-mp-edit-locus-open="${row.id}">Edit</button>
          <button type="button" class="btn-ghost mp-act-btn mp-zone-delete" data-mp-rm-locus="${row.id}" data-mp-rm-locus-p="${row.palaceId}" data-mp-rm-locus-r="${row.roomId}" aria-label="Delete ${row.anchor}" title="Delete">×</button>
        </div>`;
}

function mobileStopCard(row, today, highlightId, canReorder) {
  const checked = uiState.selectedLocusIds.has(row.id);
  const isEditing = !uiState.showInspector && uiState.editingLocusId === row.id;
  const easeVal = (Number(row.ease) || 2.5).toFixed(2);
  const cardCls = `mp-stop-card${checked ? " selected" : ""}${row.suspended ? " suspended" : ""}${highlightId === row.id ? " highlighted" : ""}`;
  if (isEditing) { return mobileStopEditCard(row, cardCls); }
  return html`
    <article class="${cardCls}" data-mp-locus-id="${row.id}">
      <div class="mp-sc-head">
        <label class="mp-sc-check-wrap">
          <input type="checkbox" data-mp-row-check="${row.id}" aria-label="Select ${row.anchor}"${checked ? " checked" : ""}>
          <span class="mp-sc-num mp-tabular">#${row.roomOrder}</span>
        </label>
        <button type="button" class="mp-sc-title" data-mp-edit-locus-open="${row.id}">${row.anchor}</button>
        <span class="mp-sc-badges">${statusBadge(row, today)}</span>
      </div>
      <div class="mp-sc-zone muted">${row.roomName}</div>
      <div class="mp-sc-fact">${row.fact}</div>
      ${row.cue ? html`<div class="mp-sc-cue muted">${row.cue}</div>` : ""}
      <div class="mp-sc-foot">
        <span class="mp-sc-meta mp-tabular">Int ${formatIntervalShort(row.intervalDays)} · Ease ${easeVal} · Reps ${row.reps || 0} · ${row.suspended ? "Paused" : (row.nextReview || today)}</span>
        ${mobileStopActions(row, canReorder)}
      </div>
    </article>`;
}

function mobileQuickAddCard(activePalace, targetRoom) {
  if (!activePalace || !targetRoom || uiState.searchScope === "all") { return ""; }
  return html`
    <form class="mp-stop-card mp-sc-add" data-mp-palace-id="${activePalace.id}" data-mp-room-id="${targetRoom.id}">
      <div class="mp-sc-zone muted">Quick add to <b>${targetRoom.name}</b></div>
      <input name="anchor" type="text" placeholder="Anchor" aria-label="New anchor" required>
      <input name="fact" type="text" placeholder="Fact / Target" aria-label="New fact" required>
      <input name="cue" type="text" placeholder="Cue (optional)" aria-label="New cue">
      <button type="submit" class="btn primary mp-full-btn">+ Add Stop</button>
    </form>`;
}

function ledgerTableRegion(activePalace, ctx, today) {
  const { rooms, activeRoomId, targetRoom, shownRows, paging } = ctx;
  const highlightId = palaceVs().highlightLocusId;
  const vc = uiState.visibleCols || {};
  const colSpan = getVisibleColCount();
  const pageAllChecked = paging.pageRows.length > 0 && paging.pageRows.every(r => uiState.selectedLocusIds.has(r.id));
  const canReorder = uiState.searchScope !== "all" && activeRoomId !== "all" && uiState.sortCol === "order" && uiState.sortDir === "asc" && !uiState.searchQuery.trim() && uiState.filter === "all";
  const inspectedRow = uiState.showInspector && uiState.editingLocusId
    ? ctx.scopedRows.find(r => r.id === uiState.editingLocusId) || null
    : null;
  const tableCls = `mp-ledger${uiState.density === "compact" ? " mp-ledger-compact" : ""}`;
  return html`
    <div id="mp-ledger-region" class="mp-ledger-region${uiState.showInspector ? " with-inspector" : ""}">
      <div class="mp-ledger-main">
        ${batchToolbar(activePalace, rooms, shownRows, paging)}
        <div class="mp-table-desktop mp-table-scroll mp-table-sticky">
          <table class="${tableCls}" aria-label="Memory palace route table">
            <thead>
              <tr>
                <th class="mp-th-check" scope="col">
                  <input type="checkbox" data-mp-select-all aria-label="Select all stops on this page"${pageAllChecked ? " checked" : ""}>
                </th>
                ${sortHeaderCell("order", "#", "mp-th-num")}
                ${sortHeaderCell("anchor", "Anchor")}
                ${sortHeaderCell("fact", "Fact / Target")}
                ${vc.cue !== false ? html`<th scope="col">Cue</th>` : ""}
                ${vc.status !== false ? sortHeaderCell("status", "Status") : ""}
                ${vc.interval !== false ? sortHeaderCell("interval", "Int", "mp-th-num") : ""}
                ${vc.ease !== false ? sortHeaderCell("ease", "Ease", "mp-th-num") : ""}
                ${vc.reps !== false ? sortHeaderCell("reps", "Reps", "mp-th-num") : ""}
                ${vc.nextReview !== false ? sortHeaderCell("nextReview", "Next Review") : ""}
                <th class="mp-th-act" scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${paging.pageRows.map((row, idx) => ledgerRow(row, idx, today, highlightId, canReorder, colSpan))}
              ${uiState.searchScope !== "all" && targetRoom ? quickAddRow(activePalace, targetRoom, colSpan) : ""}
            </tbody>
          </table>
        </div>
        <div class="mp-card-list" role="list" aria-label="Memory palace stops">
          ${paging.pageRows.map(row => mobileStopCard(row, today, highlightId, canReorder))}
          ${mobileQuickAddCard(activePalace, targetRoom)}
        </div>
        ${shownRows.length === 0 ? html`<p class="muted mp-empty-hint">No stops match this search or filter. Clear filters or add rows above.</p>` : ""}
        ${pagerBar(paging, shownRows.length)}
        <p class="mp-kbd-hint mp-ledger-kbd">Keys: <kbd>/</kbd> search · <kbd>j</kbd>/<kbd>k</kbd> move · <kbd>e</kbd> edit · <kbd>x</kbd> select · <kbd>Esc</kbd> close</p>
      </div>
      ${inspectorDrawer(inspectedRow, today)}
    </div>`;
}

export function palaceZonesSection(activePalace, allLoci, today) {
  if (!activePalace) { return ""; }
  const ctx = getLedgerContext(activePalace, today);
  const { allPalaces, rooms, activeRoomId, targetRoom, scopedRows, shownRows } = ctx;
  const showAddRoom = rooms.length === 0 || uiState.showAddRoomForm;
  const showZoneFooter = activeRoomId !== "all" && targetRoom && uiState.searchScope !== "all";
  const curIdx = activeRoomId !== "all" ? rooms.findIndex(r => r.id === activeRoomId) : -1;
  const zonePager = curIdx >= 0 && rooms.length >= 2 && uiState.searchScope !== "all" ? bottomPager({
    label: "zones",
    index: curIdx,
    total: rooms.length,
    prevAttrs: 'data-mp-zone-step="-1"',
    nextAttrs: 'data-mp-zone-step="1"',
    prevTitle: curIdx > 0 ? rooms[curIdx - 1].name : "",
    nextTitle: curIdx < rooms.length - 1 ? rooms[curIdx + 1].name : "",
    hasPrev: curIdx > 0,
    hasNext: curIdx < rooms.length - 1,
  }) : "";

  return html`
    <div class="los-card mp-workbench">
      ${ledgerHeader(rooms, allPalaces, shownRows.length, scopedRows.length, showAddRoom)}
      ${showAddRoom ? html`
        <div class="mp-add-zone-drawer">
          <form id="mp-room-form" data-mp-palace-id="${activePalace.id}" class="los-inline-form">
            <input name="name" type="text" placeholder="Zone name (e.g. Ward A, Anterior Triangle, Chapter 4)" aria-label="New zone name" required>
            <button type="submit" class="btn primary">+ Add Zone</button>
          </form>
          <div class="mp-zone-tpl-strip" role="group" aria-label="Pre-furnished zone templates">
            <span class="mp-variant-lbl">Or template:</span>
            ${ZONE_TEMPLATES.map(z => html`
              <button type="button" class="mp-prop-chip" title="${z.description}" data-mp-add-zone-tpl="${z.id}">+ ${z.name}</button>`)}
          </div>
        </div>` : ""}
      ${bulkImportDrawer(activePalace, rooms, targetRoom?.id)}
      ${ledgerToolbar()}
      ${zoneRail(rooms, activeRoomId, today)}
      ${rooms.length ? html`
        ${ledgerTableRegion(activePalace, ctx, today)}
        ${showZoneFooter ? html`
          <div class="mp-zone-footer">
            <div class="mp-swatches" role="group" aria-label="Zone accent color">
              <span class="mp-field-label">Color</span>
              ${Object.keys(ROOM_ACCENTS).map(c => html`
                <button type="button" class="mp-swatch" title="${c}" aria-label="Zone color ${c}" aria-pressed="${String((targetRoom.color || "indigo") === c)}" data-mp-room-color="${targetRoom.id}" data-mp-palace-color="${activePalace.id}" data-mp-color-val="${c}" style="--c:${ROOM_ACCENTS[c]}"></button>`)}
            </div>
            <span class="muted mp-subtitle">Quick-add inserts into <b>${targetRoom.name}</b></span>
            <button type="button" class="nb mp-zone-delete" data-mp-rm-room="${targetRoom.id}" data-mp-rm-room-p="${activePalace.id}" data-mp-rm-room-name="${targetRoom.name}">Delete zone "${targetRoom.name}"</button>
          </div>` : ""}
        ${zonePager}
      ` : html`<p class="muted mp-empty-hint">Add your first zone above to start building your route ledger.</p>`}
    </div>`;
}

function palaceDangerCard(activePalace) {
  return html`
    <div class="los-card mp-danger-card">
      <div class="mp-head">
        <div>
          <h3>Danger Zone</h3>
          <p class="muted mp-subtitle">Permanently delete ${activePalace.name}, its zones, and all stops.</p>
        </div>
        <button type="button" class="btn btn-danger" data-mp-rm-palace="${activePalace.id}" data-mp-rm-palace-name="${activePalace.name}">Delete</button>
      </div>
    </div>`;
}

function palaceSrsCard(activePalace) {
  const srs = normalizeSrsConfig(activePalace?.srsConfig);
  return html`
    <form id="mp-srs-form" class="mp-prefs-panel" data-mp-palace-id="${activePalace.id}">
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>New cards per day</b><small>0 = unlimited. Applied to "${activePalace.name}" review queue.</small></span>
        <input name="newPerDay" type="number" min="0" max="5000" step="1" value="${srs.newPerDay}" class="mp-num-input">
      </label>
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Max reviews per day</b><small>0 = unlimited. Caps daily review cards so backlogs stay manageable.</small></span>
        <input name="maxReviewsPerDay" type="number" min="0" max="10000" step="1" value="${srs.maxReviewsPerDay}" class="mp-num-input">
      </label>
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Queue order</b><small>Choose review priority for this palace.</small></span>
        <select name="queueOrder" aria-label="Queue order">
          <option value="overdue"${srs.queueOrder === "overdue" ? " selected" : ""}>Overdue → Due → New</option>
          <option value="ease"${srs.queueOrder === "ease" ? " selected" : ""}>Lowest ease first</option>
          <option value="route"${srs.queueOrder === "route" ? " selected" : ""}>Route order (1 → N)</option>
        </select>
      </label>
      <div class="mp-form-actions">
        <button type="submit" class="btn primary">Save SRS Limits</button>
      </div>
    </form>`;
}

export function palaceSettingsCard() {
  const prefs = state.settings?.palacePrefs || { showRoutePath: true, showLegend: true, recallScope: "all" };
  return html`
    <div class="mp-prefs-panel">
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Schematic route path</b><small>Draw the connecting line between stops in order (1 → N) on the schematic overlay.</small></span>
        <input type="checkbox" data-mp-pref="showRoutePath"${prefs.showRoutePath !== false ? " checked" : ""}>
      </label>
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Pin status legend</b><small>Show the Due / Learning / Mastered key under the schematic overlay.</small></span>
        <input type="checkbox" data-mp-pref="showLegend"${prefs.showLegend !== false ? " checked" : ""}>
      </label>
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Discover book shelf</b><small>Display saved and ongoing Discover books on a compact shelf inside each room map.</small></span>
        <input type="checkbox" data-mp-pref="showDiscoverShelf"${prefs.showDiscoverShelf !== false ? " checked" : ""}>
      </label>
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Illustrated room backdrop</b><small>Use the illustrated SVG room instead of the clean monochrome grid on the schematic overlay.</small></span>
        <input type="checkbox" data-mp-pref="useIllustratedBackdrop"${prefs.useIllustratedBackdrop !== false ? " checked" : ""}>
      </label>
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Recall deck scope</b><small>Review only the open palace or combine due items across all palaces.</small></span>
        <select data-mp-pref="recallScope" aria-label="Recall deck scope">
          <option value="all"${prefs.recallScope !== "active" ? " selected" : ""}>All palaces</option>
          <option value="active"${prefs.recallScope === "active" ? " selected" : ""}>Active palace only</option>
        </select>
      </label>
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Template naming style</b><small>Choose familiar names (Romanized Bangla, Bangla script, or English).</small></span>
        <select data-mp-pref="localeStyle" aria-label="Template naming style">
          <option value="bn-roman"${(prefs.localeStyle || "bn-roman") === "bn-roman" ? " selected" : ""}>Romanized Bangla (Uthan, Bagan)</option>
          <option value="bn"${prefs.localeStyle === "bn" ? " selected" : ""}>Bangla script (উঠান, বাগান)</option>
          <option value="en"${prefs.localeStyle === "en" ? " selected" : ""}>English (Courtyard, Garden)</option>
        </select>
      </label>
      <div class="mp-pref-row">
        <span class="mp-pref-copy"><b>Coach AI prompt</b><small>Copies structured bulk-import prompt using only your active palace context.</small></span>
        <button type="button" class="btn-ghost" data-mp-copy-coach>Copy prompt</button>
      </div>
    </div>`;
}

function palaceGeneratorCard() {
  return html`
    <form id="mp-gen-sample-form" class="mp-prefs-panel">
      <div class="mp-inline-edit-single">
        <select name="preset" aria-label="Sample deck preset">
          ${Object.entries(SAMPLE_PRESETS).map(([id, spec]) => html`<option value="${id}">${spec.label}</option>`)}
        </select>
        <select name="totalStops" aria-label="Number of stops">
          <option value="250">250 stops</option>
          <option value="500" selected>500 stops</option>
          <option value="1000">1,000 stops</option>
        </select>
        <select name="zoneCount" aria-label="Number of zones">
          <option value="8">8 zones</option>
          <option value="15" selected>15 zones</option>
          <option value="24">24 zones</option>
        </select>
        <button type="submit" class="btn primary">Generate Deck</button>
      </div>
      <p class="muted mp-subtitle">Generates realistic zones, anchors, cues, cloze facts, and mixed SRS states (new, overdue, due, learning, mastered, leeches, suspended) procedurally.</p>
    </form>`;
}

export function palaceMoreTab(activePalace, onImported) {
  return html`
    <div class="mp-more-grid">
      <details class="los-card mp-tool-card" open>
        <summary class="mp-tool-sum">
          <span class="mp-tool-copy"><b>SRS Deck Limits &amp; Queue Order</b><small class="muted">Configure daily caps and review priority for ${activePalace.name}</small></span>
          <span class="mp-lt-chev" aria-hidden="true">▾</span>
        </summary>
        <div class="mp-tool-body">${palaceSrsCard(activePalace)}</div>
      </details>
      <details class="los-card mp-tool-card">
        <summary class="mp-tool-sum">
          <span class="mp-tool-copy"><b>Sample Deck Generator</b><small class="muted">Generate 250–1,000 procedural stops for stress-testing without bloating data files</small></span>
          <span class="mp-lt-chev" aria-hidden="true">▾</span>
        </summary>
        <div class="mp-tool-body">${palaceGeneratorCard()}</div>
      </details>
      <details class="los-card mp-tool-card">
        <summary class="mp-tool-sum">
          <span class="mp-tool-copy"><b>Palace Settings</b><small class="muted">Configure schematic overlay, backdrop style, and recall scope</small></span>
          <span class="mp-lt-chev" aria-hidden="true">▾</span>
        </summary>
        <div class="mp-tool-body">${palaceSettingsCard()}</div>
      </details>
      <details class="los-card mp-tool-card">
        <summary class="mp-tool-sum">
          <span class="mp-tool-copy"><b>Share &amp; Import</b><small class="muted">Export or import a .json palace copy offline</small></span>
          <span class="mp-lt-chev" aria-hidden="true">▾</span>
        </summary>
        <div class="mp-tool-body">${palaceShareCard(activePalace, onImported)}</div>
      </details>
      ${palaceDangerCard(activePalace)}
    </div>`;
}

function getActivePalaceAndToday() {
  const vm = buildLifeOsViewModel();
  const palaces = vm.palaces || [];
  const activePalace = palaces.find(p => p.id === uiState.selectedPalaceId) || palaces[0] || null;
  return { activePalace, today: vm.today };
}

function triggerFileDownload(filename, content, mime) {
  try {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`Exported ${filename}`, false, { tone: "ok" });
  } catch {
    toast("Export failed in this browser.", false, { tone: "err" });
  }
}

onInput("mp-search", el => {
  uiState.searchQuery = el.value || "";
  uiState.page = 1;
  uiState.focusedRowIndex = -1;
  if (uiState.activeTab !== "explore" && uiState.searchQuery.trim()) {
    uiState.activeTab = "explore";
    render();
    const next = document.getElementById("mp-search");
    if (next) { next.focus(); next.setSelectionRange(next.value.length, next.value.length); }
    return;
  }
  clearTimeout(searchDebounceTimer);
  searchDebounceTimer = setTimeout(() => {
    const { activePalace, today } = getActivePalaceAndToday();
    if (!activePalace) { return; }
    const ctx = getLedgerContext(activePalace, today);
    patchRegion("mp-ledger-region", ledgerTableRegion(activePalace, ctx, today));
  }, 150);
});

onInput("mp-zone-search", el => {
  uiState.zoneSearch = el.value || "";
  const { activePalace, today } = getActivePalaceAndToday();
  if (!activePalace) { return; }
  const nextHtml = zoneRail(activePalace.rooms || [], uiState.selectedRoomId || "all", today);
  const existing = document.querySelector(".mp-zone-picker-row");
  const sel = existing?.querySelector("#mp-zone-select");
  if (!sel) { render(); return; }
  const q = uiState.zoneSearch.trim().toLowerCase();
  const rooms = activePalace.rooms || [];
  const filtered = q ? rooms.filter(r => String(r.name || "").toLowerCase().includes(q)) : rooms;
  const totalPins = rooms.reduce((sum, r) => sum + (r.loci || []).length, 0);
  const totalDue = rooms.reduce((sum, r) => sum + (r.loci || []).filter(l => !l.suspended && (!l.nextReview || l.nextReview <= today)).length, 0);
  const isAll = !uiState.selectedRoomId || uiState.selectedRoomId === "all";
  const allOpt = document.createElement("option");
  allOpt.value = "all";
  allOpt.selected = isAll;
  allOpt.textContent = `All zones (${totalDue} due / ${totalPins})`;
  const nodes = [allOpt];
  for (const r of filtered) {
    const rl = r.loci || [];
    const rDue = rl.filter(l => !l.suspended && (!l.nextReview || l.nextReview <= today)).length;
    const opt = document.createElement("option");
    opt.value = r.id;
    opt.selected = !isAll && r.id === uiState.selectedRoomId;
    opt.textContent = `${r.name} (${rDue} due / ${rl.length})`;
    nodes.push(opt);
  }
  sel.replaceChildren(...nodes);
  void nextHtml;
});

onInput("mp-bulk-input", el => {
  uiState.bulkImportText = el.value || "";
  clearTimeout(bulkDebounceTimer);
  bulkDebounceTimer = setTimeout(() => {
    const { activePalace } = getActivePalaceAndToday();
    if (!activePalace) { return; }
    const rooms = activePalace.rooms || [];
    const targetRoomId = rooms.some(r => r.id === uiState.bulkTargetRoomId) ? uiState.bulkTargetRoomId : (rooms[0]?.id || "");
    patchRegion("mp-bulk-preview-region", bulkPreviewContent(activePalace, targetRoomId));
  }, 150);
});

onSubmit("mp-room-form", async form => {
  const fd = new FormData(form);
  const res = await dispatch("palace/addRoom", {
    palaceId: form.dataset.mpPalaceId,
    name: String(fd.get("name") || "").trim(),
  });
  reportResult(res, "Zone added.");
  if (res && res.ok) {
    if (res.room?.id) {
      uiState.selectedRoomId = res.room.id;
      uiState.page = 1;
      const vs = sceneUi();
      vs.roomFilter = res.room.id;
      vs.selectedLocusId = null;
      vs.revealedId = null;
      vs.selectedPropId = null;
    }
    uiState.showAddRoomForm = false;
    render();
  }
});

onSubmit("mp-quick-add-form", async form => {
  const fd = new FormData(form);
  const anchor = String(fd.get("anchor") || "").trim();
  const fact = String(fd.get("fact") || "").trim();
  const cue = String(fd.get("cue") || "").trim();
  if (!anchor || !fact) { return; }
  const res = await dispatch("palace/addLocus", {
    palaceId: form.dataset.mpPalaceId,
    roomId: form.dataset.mpRoomId,
    anchor,
    fact,
    cue,
  });
  reportResult(res, "Stop added.");
  if (res && res.ok) {
    render();
    document.getElementById("mp-qa-anchor")?.focus();
  }
});

onSubmit("mp-batch-move-form", async form => {
  const fd = new FormData(form);
  const targetRoomId = String(fd.get("targetRoomId") || "");
  const ids = Array.from(uiState.selectedLocusIds);
  if (!targetRoomId || !ids.length) { return; }
  const res = await dispatch("palace/moveLoci", {
    palaceId: form.dataset.mpPalaceId,
    locusIds: ids,
    targetRoomId,
  });
  reportResult(res, `Moved ${res?.count || ids.length} stops.`);
  if (res && res.ok) {
    uiState.selectedLocusIds.clear();
    uiState.selectAllMatching = false;
    render();
  }
});

onSubmit("mp-srs-form", async form => {
  const fd = new FormData(form);
  const res = await dispatch("palace/updateMeta", {
    palaceId: form.dataset.mpPalaceId,
    srsConfig: {
      newPerDay: Math.max(0, Math.round(Number(fd.get("newPerDay")) || 0)),
      maxReviewsPerDay: Math.max(0, Math.round(Number(fd.get("maxReviewsPerDay")) || 0)),
      queueOrder: String(fd.get("queueOrder") || "overdue"),
    },
  });
  reportResult(res, "SRS deck limits saved.");
  if (res && res.ok) { render(); }
});

onSubmit("mp-gen-sample-form", async form => {
  const fd = new FormData(form);
  const vm = buildLifeOsViewModel();
  const preset = String(fd.get("preset") || "anatomy");
  const totalStops = Math.max(50, Math.min(2000, Number(fd.get("totalStops")) || 500));
  const zoneCount = Math.max(1, Math.min(50, Number(fd.get("zoneCount")) || 15));
  const generated = generateLargeSamplePalace({ preset, totalStops, zoneCount, today: vm.today });
  const res = await dispatch("palace/create", generated);
  reportResult(res, `Generated ${totalStops} stops across ${zoneCount} zones.`);
  if (res && res.ok && res.palace) {
    uiState.selectedPalaceId = res.palace.id;
    uiState.selectedRoomId = "all";
    uiState.page = 1;
    uiState.searchQuery = "";
    uiState.filter = "all";
    uiState.selectedLocusIds.clear();
    uiState.activeTab = "explore";
    render();
  }
});

if (typeof document !== "undefined" && !document.documentElement.dataset.mpZonesBound) {
  document.documentElement.dataset.mpZonesBound = "1";
  document.addEventListener("change", e => {
    const el = e.target;
    if (!el) { return; }
    if (el.id === "mp-bulk-room") {
      uiState.bulkTargetRoomId = el.value || null;
      render();
      return;
    }
    if (el.id === "mp-bulk-dup-mode") {
      uiState.bulkDuplicateMode = el.value === "update" ? "update" : "skip";
      const { activePalace } = getActivePalaceAndToday();
      if (activePalace) {
        const rooms = activePalace.rooms || [];
        const targetRoomId = rooms.some(r => r.id === uiState.bulkTargetRoomId) ? uiState.bulkTargetRoomId : (rooms[0]?.id || "");
        patchRegion("mp-bulk-preview-region", bulkPreviewContent(activePalace, targetRoomId));
      }
      return;
    }
    if (el.id === "mp-bulk-file" && el.files && el.files[0]) {
      const file = el.files[0];
      const reader = new FileReader();
      reader.onload = () => {
        uiState.bulkImportText = String(reader.result || "");
        uiState.bulkShowAllErrors = false;
        render();
        toast(`Loaded ${file.name}`, false, { tone: "ok", duration: 1800 });
      };
      reader.readAsText(file);
      return;
    }
    if (el.id === "mp-zone-select") {
      const roomId = el.value || "all";
      uiState.selectedRoomId = roomId;
      uiState.page = 1;
      uiState.focusedRowIndex = -1;
      uiState.selectedLocusIds.clear();
      const vs = sceneUi();
      vs.roomFilter = roomId;
      uiState.scenePinPage = 1;
      render();
      return;
    }
    if (el.id === "mp-page-size") {
      uiState.pageSize = Number(el.value) || 0;
      uiState.page = 1;
      uiState.focusedRowIndex = -1;
      render();
      return;
    }
    if (el.dataset && el.dataset.mpColToggle) {
      const col = el.dataset.mpColToggle;
      uiState.visibleCols = { ...(uiState.visibleCols || {}), [col]: el.checked };
      render();
      return;
    }
    if (el.dataset && el.dataset.mpRowCheck) {
      const id = el.dataset.mpRowCheck;
      if (el.checked) { uiState.selectedLocusIds.add(id); }
      else { uiState.selectedLocusIds.delete(id); uiState.selectAllMatching = false; }
      render();
      return;
    }
    if (el.dataset && el.dataset.mpSelectAll !== undefined) {
      const boxes = document.querySelectorAll("input[data-mp-row-check]");
      if (el.checked) {
        for (const box of boxes) { uiState.selectedLocusIds.add(box.dataset.mpRowCheck); }
      } else {
        for (const box of boxes) { uiState.selectedLocusIds.delete(box.dataset.mpRowCheck); }
        uiState.selectAllMatching = false;
      }
      render();
      return;
    }
    if (el.dataset && el.dataset.mpPref) {
      const key = el.dataset.mpPref;
      const val = el.type === "checkbox" ? el.checked : el.value;
      setPalacePref(key, val);
      toast("Palace setting saved.", false, { tone: "ok", duration: 1400 });
      render();
    }
  });
  document.addEventListener("submit", async e => {
    const form = e.target;
    if (form && form.classList && form.classList.contains("mp-sc-add")) {
      e.preventDefault();
      const fd = new FormData(form);
      const anchor = String(fd.get("anchor") || "").trim();
      const fact = String(fd.get("fact") || "").trim();
      const cue = String(fd.get("cue") || "").trim();
      if (!anchor || !fact) { return; }
      const res = await dispatch("palace/addLocus", {
        palaceId: form.dataset.mpPalaceId,
        roomId: form.dataset.mpRoomId,
        anchor,
        fact,
        cue,
      });
      reportResult(res, "Stop added.");
      if (res && res.ok) { render(); }
      return;
    }
    if (form && form.classList && form.classList.contains("kb-place-form")) {
      e.preventDefault();
      const fd = new FormData(form);
      const target = String(fd.get("target") || "");
      const [palaceId = "", roomId = ""] = target.split("::");
      const res = await dispatch("knowledge/placeInPalace", { id: form.dataset.kbId, palaceId, roomId });
      reportResult(res, "Saved note placed in Memory Palace.");
      if (res && res.ok) { render(); }
      return;
    }
    if (form && form.dataset && form.dataset.mpEditLocus) {
      e.preventDefault();
      const fd = new FormData(form);
      const res = await dispatch("palace/updateLocus", {
        palaceId: form.dataset.mpPalaceId,
        roomId: form.dataset.mpRoomId,
        locusId: form.dataset.mpEditLocus,
        anchor: String(fd.get("anchor") || "").trim(),
        cue: String(fd.get("cue") || "").trim(),
        fact: String(fd.get("fact") || "").trim(),
      });
      reportResult(res, "Stop updated.");
      if (res && res.ok) {
        if (!uiState.showInspector) { uiState.editingLocusId = null; }
        render();
      }
    }
  });
  document.addEventListener("keydown", e => {
    if (e.metaKey || e.ctrlKey || e.altKey) { return; }
    if (uiState.activeTab !== "explore" || uiState.tourActive) { return; }
    if (!document.getElementById("mp-ledger-region")) { return; }
    if (e.key === "Escape" && (uiState.editingLocusId || uiState.showColsMenu)) {
      uiState.editingLocusId = null;
      uiState.showColsMenu = false;
      render();
      return;
    }
    const tag = e.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) { return; }
    if (e.key === "/") {
      e.preventDefault();
      document.getElementById("mp-search")?.focus();
      return;
    }
    const rows = document.querySelectorAll("tr.mp-tr[data-mp-row-idx]");
    if (!rows.length) { return; }
    if (e.key === "j" || e.key === "k") {
      e.preventDefault();
      const delta = e.key === "j" ? 1 : -1;
      const next = Math.max(0, Math.min(rows.length - 1, uiState.focusedRowIndex + delta));
      uiState.focusedRowIndex = next;
      rows.forEach((tr, i) => tr.classList.toggle("focused", i === next));
      rows[next]?.scrollIntoView({ block: "nearest" });
      return;
    }
    if (uiState.focusedRowIndex >= 0 && uiState.focusedRowIndex < rows.length) {
      const targetRow = rows[uiState.focusedRowIndex];
      const locusId = targetRow.dataset.mpLocusId;
      if (!locusId) { return; }
      if (e.key === "e") {
        e.preventDefault();
        uiState.editingLocusId = locusId;
        render();
      } else if (e.key === "x") {
        e.preventDefault();
        if (uiState.selectedLocusIds.has(locusId)) { uiState.selectedLocusIds.delete(locusId); }
        else { uiState.selectedLocusIds.add(locusId); }
        render();
      }
    }
  });
}

onAction("data-mp-toggle-add-room", () => {
  uiState.showAddRoomForm = !uiState.showAddRoomForm;
  render();
});

onAction("data-mp-toggle-bulk", () => {
  uiState.showBulkImport = !uiState.showBulkImport;
  render();
});

onAction("data-mp-toggle-schematic", () => {
  uiState.showSchematic = !uiState.showSchematic;
  render();
});

onAction("data-mp-locate-pin", el => {
  const locusId = el.dataset.mpLocatePin || "";
  const roomId = el.dataset.mpLocateRoom || "";
  uiState.showSchematic = true;
  uiState.mobileExplorePane = "map";
  const vs = sceneUi();
  if (roomId) { vs.roomFilter = roomId; }
  vs.selectedLocusId = locusId || null;
  vs.revealedId = null;
  const { activePalace } = getActivePalaceAndToday();
  const room = activePalace?.rooms?.find(r => r.id === (roomId || vs.roomFilter))
    || activePalace?.rooms?.find(r => (r.loci || []).some(l => l.id === locusId));
  if (room && locusId) {
    if (!roomId) { vs.roomFilter = room.id; }
    const idx = (room.loci || []).findIndex(l => l.id === locusId);
    uiState.scenePinPage = idx >= 0 ? Math.floor(idx / 24) + 1 : 1;
  } else {
    uiState.scenePinPage = 1;
  }
  render();
});

onAction("data-mp-toggle-density", () => {
  uiState.density = uiState.density === "compact" ? "normal" : "compact";
  render();
});

onAction("data-mp-toggle-inspector", () => {
  uiState.showInspector = !uiState.showInspector;
  render();
});

onAction("data-mp-toggle-cols", () => {
  uiState.showColsMenu = !uiState.showColsMenu;
  render();
});

onAction("data-mp-page", el => {
  uiState.page = Math.max(1, Number(el.dataset.mpPage) || 1);
  uiState.focusedRowIndex = -1;
  render();
});

onAction("data-mp-select-all-matching", () => {
  const { activePalace, today } = getActivePalaceAndToday();
  if (!activePalace) { return; }
  const ctx = getLedgerContext(activePalace, today);
  for (const r of ctx.shownRows) { uiState.selectedLocusIds.add(r.id); }
  uiState.selectAllMatching = true;
  render();
});

function stepActiveZone(delta) {
  const { activePalace } = getActivePalaceAndToday();
  const rooms = activePalace?.rooms || [];
  if (!rooms.length) { return; }
  const curIdx = rooms.findIndex(r => r.id === uiState.selectedRoomId);
  const nextIdx = curIdx < 0 ? 0 : Math.max(0, Math.min(rooms.length - 1, curIdx + delta));
  if (curIdx >= 0 && nextIdx === curIdx) { return; }
  uiState.selectedRoomId = rooms[nextIdx].id;
  uiState.page = 1;
  uiState.focusedRowIndex = -1;
  uiState.selectedLocusIds.clear();
  render();
}

onAction("data-mp-zone-step", el => {
  stepActiveZone(Number(el.dataset.mpZoneStep) || 0);
});

onSwipe("[data-mp-zone-swipe]", {
  onLeft: () => stepActiveZone(1),
  onRight: () => stepActiveZone(-1),
});

onAction("data-mp-export", el => {
  const fmt = el.dataset.mpExport === "tsv" ? "tsv" : "csv";
  const { activePalace, today } = getActivePalaceAndToday();
  if (!activePalace) { return; }
  const ctx = getLedgerContext(activePalace, today);
  const rowsWithStatus = ctx.shownRows.map(r => ({ ...r, status: getLocusStatus(r, today) }));
  const content = exportLociDelimited(rowsWithStatus, fmt);
  const slug = String(activePalace.name || "palace").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "palace";
  triggerFileDownload(`${slug}-loci.${fmt}`, content, fmt === "tsv" ? "text/tab-separated-values;charset=utf-8" : "text/csv;charset=utf-8");
});

onAction("data-mp-bulk-sample", () => {
  uiState.bulkImportText = [
    "Anchor | Fact | Cue",
    "Front Gate | Vagus nerve (CN X) — parasympathetic | [Cloze] Rest-and-digest gate",
    "Entry Desk | Accessory nerve (CN XI) — SCM & trapezius | [Contrast] Shrug shoulders",
    "Bookshelf | Hypoglossal nerve (CN XII) — tongue motor | [Source] Ch. 12 Table 4",
  ].join("\n");
  render();
});

onAction("data-mp-bulk-toggle-errors", () => {
  uiState.bulkShowAllErrors = !uiState.bulkShowAllErrors;
  const { activePalace } = getActivePalaceAndToday();
  if (!activePalace) { return; }
  const rooms = activePalace.rooms || [];
  const targetRoomId = rooms.some(r => r.id === uiState.bulkTargetRoomId) ? uiState.bulkTargetRoomId : (rooms[0]?.id || "");
  patchRegion("mp-bulk-preview-region", bulkPreviewContent(activePalace, targetRoomId));
});

onAction("data-mp-bulk-commit", async el => {
  const palaceId = el.dataset.mpBulkCommit;
  const roomId = el.dataset.mpBulkTarget;
  const parsed = parseBulkLociInput(uiState.bulkImportText);
  if (!palaceId || !roomId || !parsed.rows.length) { return; }
  const duplicateMode = uiState.bulkDuplicateMode || "skip";
  const res = await dispatch("palace/bulkAddLoci", { palaceId, roomId, entries: parsed.rows, duplicateMode });
  const parts = [];
  if (res?.count) { parts.push(`imported ${res.count}`); }
  if (res?.updatedCount) { parts.push(`updated ${res.updatedCount}`); }
  if (res?.skippedCount) { parts.push(`skipped ${res.skippedCount} duplicate${res.skippedCount === 1 ? "" : "s"}`); }
  reportResult(res, parts.length ? parts.join(", ") + "." : "Import complete.");
  if (res && res.ok) {
    uiState.bulkImportText = "";
    uiState.showBulkImport = false;
    uiState.bulkShowAllErrors = false;
    uiState.selectedRoomId = roomId;
    uiState.page = 1;
    render();
  }
});

onAction("data-mp-select-room", el => {
  const roomId = el.dataset.mpSelectRoom || "all";
  uiState.selectedRoomId = roomId;
  uiState.page = 1;
  uiState.focusedRowIndex = -1;
  uiState.selectedLocusIds.clear();
  uiState.selectAllMatching = false;
  const vs = sceneUi();
  vs.roomFilter = roomId;
  vs.selectedLocusId = null;
  vs.revealedId = null;
  vs.selectedPropId = null;
  uiState.scenePinPage = 1;
  render();
});

onAction("data-mp-search-scope", () => {
  uiState.searchScope = uiState.searchScope === "all" ? "palace" : "all";
  uiState.page = 1;
  uiState.focusedRowIndex = -1;
  uiState.selectedLocusIds.clear();
  uiState.selectAllMatching = false;
  render();
});

onAction("data-mp-clear-search", () => {
  uiState.searchQuery = "";
  uiState.page = 1;
  uiState.focusedRowIndex = -1;
  render();
  document.getElementById("mp-search")?.focus();
});

onAction("data-mp-filter", el => {
  uiState.filter = el.dataset.mpFilter || "all";
  uiState.page = 1;
  uiState.focusedRowIndex = -1;
  render();
});

onAction("data-mp-filter-reset", () => {
  uiState.filter = "all";
  uiState.page = 1;
  uiState.focusedRowIndex = -1;
  render();
});

onAction("data-mp-density", el => {
  uiState.density = el.dataset.mpDensity === "compact" ? "compact" : "normal";
  render();
});

onChange("data-mp-sort-select", el => {
  uiState.sortCol = el.value || "order";
  uiState.page = 1;
  render();
});

onAction("data-mp-sort", el => {
  const col = el.dataset.mpSort || "order";
  if (uiState.sortCol === col) {
    uiState.sortDir = uiState.sortDir === "asc" ? "desc" : "asc";
  } else {
    uiState.sortCol = col;
    uiState.sortDir = "asc";
  }
  uiState.page = 1;
  render();
});

onAction("data-mp-batch-clear", () => {
  uiState.selectedLocusIds.clear();
  uiState.selectAllMatching = false;
  render();
});

onAction("data-mp-batch-suspend", async el => {
  const ids = Array.from(uiState.selectedLocusIds);
  if (!ids.length) { return; }
  const suspended = el.dataset.mpBatchSuspend === "1";
  const res = await dispatch("palace/setLociSuspended", {
    palaceId: el.dataset.mpPalaceId,
    locusIds: ids,
    suspended,
  });
  reportResult(res, `${suspended ? "Suspended" : "Resumed"} ${res?.count || ids.length} stops.`);
  if (res && res.ok) {
    uiState.selectedLocusIds.clear();
    uiState.selectAllMatching = false;
    render();
  }
});

onAction("data-mp-batch-reset", async el => {
  const ids = Array.from(uiState.selectedLocusIds);
  if (!ids.length) { return; }
  const ok = await confirmDialog(`Reset SM-2 intervals and reps for ${ids.length} selected stops?`, {
    title: "Reset progress?",
    confirmLabel: "Reset",
    tone: "danger",
  });
  if (!ok) { return; }
  const res = await dispatch("palace/resetLociProgress", {
    palaceId: el.dataset.mpBatchReset,
    locusIds: ids,
  });
  reportResult(res, `Reset progress for ${res?.count || ids.length} stops.`);
  if (res && res.ok) {
    uiState.selectedLocusIds.clear();
    uiState.selectAllMatching = false;
    render();
  }
});

onAction("data-mp-batch-delete", async el => {
  const ids = Array.from(uiState.selectedLocusIds);
  if (!ids.length) { return; }
  const ok = await confirmDialog(`Delete ${ids.length} selected stops permanently?`, {
    title: "Delete selected stops?",
    confirmLabel: "Delete",
    tone: "danger",
  });
  if (!ok) { return; }
  const res = await dispatch("palace/deleteLociBulk", {
    palaceId: el.dataset.mpBatchDelete,
    locusIds: ids,
  });
  reportResult(res, `Deleted ${res?.count || ids.length} stops.`);
  if (res && res.ok) {
    uiState.selectedLocusIds.clear();
    uiState.selectAllMatching = false;
    render();
  }
});

onAction("data-mp-move-locus", async el => {
  const res = await dispatch("palace/reorderLocus", {
    palaceId: el.dataset.mpMoveP,
    roomId: el.dataset.mpMoveR,
    locusId: el.dataset.mpMoveLocus,
    direction: Number(el.dataset.mpMoveDir) || 0,
  });
  reportResult(res, "Route order updated.");
  if (res && res.ok) { render(); }
});

onAction("data-mp-edit-locus-open", el => {
  uiState.editingLocusId = el.dataset.mpEditLocusOpen || null;
  render();
});

onAction("data-mp-edit-locus-cancel", () => {
  uiState.editingLocusId = null;
  render();
});

onAction("data-mp-rm-locus", async el => {
  const ok = await confirmDialog("Delete this stop? Any linked Knowledge Bank note will be unlinked.", {
    title: "Delete stop?",
    confirmLabel: "Delete",
    tone: "danger",
  });
  if (!ok) { return; }
  const res = await dispatch("palace/deleteLocus", {
    palaceId: el.dataset.mpRmLocusP,
    roomId: el.dataset.mpRmLocusR,
    locusId: el.dataset.mpRmLocus,
  });
  reportResult(res, "Stop removed.");
  if (res && res.ok) {
    uiState.selectedLocusIds.delete(el.dataset.mpRmLocus);
    render();
  }
});

onAction("data-mp-room-color", async el => {
  const res = await dispatch("palace/setRoomColor", {
    palaceId: el.dataset.mpPalaceColor,
    roomId: el.dataset.mpRoomColor,
    color: el.dataset.mpColorVal,
  });
  reportResult(res, "");
  if (res && res.ok) { render(); }
});

onAction("data-mp-rm-room", async el => {
  const name = el.dataset.mpRmRoomName || "this zone";
  const ok = await confirmDialog(`Delete "${name}" and all its stops?`, {
    title: "Delete zone?",
    confirmLabel: "Delete",
    tone: "danger",
  });
  if (!ok) { return; }
  const res = await dispatch("palace/deleteRoom", {
    palaceId: el.dataset.mpRmRoomP,
    roomId: el.dataset.mpRmRoom,
  });
  reportResult(res, "Zone removed.");
  if (res && res.ok) {
    if (uiState.selectedRoomId === el.dataset.mpRmRoom) { uiState.selectedRoomId = null; }
    const vs = sceneUi();
    if (vs.roomFilter === el.dataset.mpRmRoom) {
      vs.roomFilter = "all";
      vs.selectedLocusId = null;
      vs.revealedId = null;
      vs.selectedPropId = null;
    }
    render();
  }
});

onAction("data-mp-rm-palace", async el => {
  const name = el.dataset.mpRmPalaceName || "this palace";
  const ok = await confirmDialog(`Delete "${name}" and all its zones and stops?`, {
    title: "Delete palace?",
    confirmLabel: "Delete",
    tone: "danger",
  });
  if (!ok) { return; }
  const res = await dispatch("palace/deletePalace", { palaceId: el.dataset.mpRmPalace });
  reportResult(res, "Palace removed.");
  if (res && res.ok) {
    if (uiState.selectedPalaceId === el.dataset.mpRmPalace) { uiState.selectedPalaceId = null; }
    render();
  }
});

onAction("data-mp-cue-chip", el => {
  const prefix = el.dataset.mpCueChip;
  const input = el.closest("form")?.querySelector('input[name="cue"]');
  if (!prefix || !input) { return; }
  const cur = input.value.trim();
  input.value = cur ? `${cur} ${prefix}` : prefix;
  input.focus();
});
