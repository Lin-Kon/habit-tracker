/* palace-zones-cards.js: Shared ledger query, status badges, zone selector rail,
   pager bar, and mobile stop cards for Memory Palace Route Ledger. */

import { getLocusStatus, isLeechLocus } from "#domain/memory-palace.js";
import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { html } from "#ui/kit/template.js";
import { paginationBar } from "#ui/kit/pagination.js";
import { render } from "#ui/kit/ui-kit.js";
import { ROOM_ACCENTS, formatIntervalShort, uiState } from "./palace-state.js";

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

const PAGE_SIZES = [
  { value: 50, label: "50 / page" },
  { value: 100, label: "100 / page" },
  { value: 250, label: "250 / page" },
  { value: 0, label: "All" },
];

export function patchRegion(id, templateResult) {
  const el = typeof document !== "undefined" ? document.getElementById(id) : null;
  if (!el) { render(); return; }
  const doc = new DOMParser().parseFromString(String(templateResult), "text/html");
  const next = doc.body.firstElementChild;
  if (next) { el.replaceWith(next); } else { render(); }
}

export function getActivePalaceAndToday() {
  const vm = buildLifeOsViewModel();
  const palaces = vm.palaces || [];
  const activePalace = palaces.find(p => p.id === uiState.selectedPalaceId) || palaces[0] || null;
  return { activePalace, today: vm.today };
}

export function statusBadge(locus, today) {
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

export function getLedgerContext(activePalace, today) {
  const allPalaces = buildLifeOsViewModel().palaces || (activePalace ? [activePalace] : []);
  const rooms = activePalace?.rooms || [];
  const activeRoomId = rooms.some(r => r.id === uiState.selectedRoomId) ? uiState.selectedRoomId : "all";
  const targetRoom = activeRoomId !== "all" ? rooms.find(r => r.id === activeRoomId) : (rooms[0] || null);
  const scopedRows = collectScopedRows(activePalace, allPalaces, activeRoomId);
  const shownRows = filterAndSortRows(scopedRows, today);
  const paging = paginateRows(shownRows);
  return { allPalaces, rooms, activeRoomId, targetRoom, scopedRows, shownRows, paging };
}

export function zoneRail(rooms, activeRoomId, today) {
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

export function pagerBar(paging, totalShown) {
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

export function mobileStopCard(row, today, highlightId, canReorder) {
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

export function mobileQuickAddCard(activePalace, targetRoom) {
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
