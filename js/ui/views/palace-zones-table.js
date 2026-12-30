/* palace-zones-table.js: Desktop ledger table, inline edit row, quick-add row,
   and right-side record inspector drawer for Memory Palace Route Ledger. */

import { html } from "#ui/kit/template.js";
import { batchToolbar } from "./palace-zones-bulk.js";
import {
  mobileQuickAddCard,
  mobileStopCard,
  pagerBar,
  statusBadge,
} from "./palace-zones-cards.js";
import {
  CUE_PROMPTS,
  SENSORY_CHANNELS,
  formatIntervalShort,
  palaceVs,
  uiState,
} from "./palace-state.js";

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

export function ledgerTableRegion(activePalace, ctx, today) {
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
