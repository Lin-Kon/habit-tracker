/* palace-zones.js: High-density Blueprint / Ledger Workbench for Memory Palace Studio.
   Delegates row/card markup to palace-zones-table.js / palace-zones-cards.js and event
   handlers to palace-zones-events.js / palace-zones-actions.js. */

import { ZONE_TEMPLATES } from "#domain/palace-templates.js";
import { bottomPager } from "#ui/kit/bottom-pager.js";
import { html } from "#ui/kit/template.js";
import { listToolbar } from "#ui/kit/list-toolbar.js";
import { bulkImportDrawer, palaceKnowledgeTab, palaceMoreTab, palaceSettingsCard } from "./palace-zones-bulk.js";
import { getLedgerContext, zoneRail } from "./palace-zones-cards.js";
import { ledgerTableRegion } from "./palace-zones-table.js";
import { ROOM_ACCENTS, uiState } from "./palace-state.js";
import "./palace-zones-events.js";
import "./palace-zones-actions.js";

export { palaceKnowledgeTab, palaceMoreTab, palaceSettingsCard };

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
