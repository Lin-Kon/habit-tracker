/* palace-zones-actions.js: Button, swipe, sort, bulk-operation, and export action handlers
   for Memory Palace Route Ledger. */

import { exportLociDelimited, getLocusStatus, parseBulkLociInput } from "#domain/memory-palace.js";
import { dispatch } from "#application/dispatcher.js";
import { onSwipe } from "#ui/kit/swipe.js";
import { onAction, onChange, render } from "#ui/kit/ui-kit.js";
import { confirmDialog } from "#ui/kit/confirm.js";
import { toast } from "#ui/kit/toast.js";
import { bulkPreviewContent } from "./palace-zones-bulk.js";
import { getActivePalaceAndToday, getLedgerContext, patchRegion } from "./palace-zones-cards.js";
import { sceneUi } from "./palace-scene-interactions.js";
import { reportResult, uiState } from "./palace-state.js";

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
