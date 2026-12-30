/* palace-zones-events.js: Input, form-submit, delegated change, and keyboard shortcuts
   for Memory Palace Route Ledger. */

import { generateLargeSamplePalace } from "#domain/sample/palace-generator.js";
import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { dispatch } from "#application/dispatcher.js";
import { setPalacePref } from "#application/settings-commands.js";
import { onInput, onSubmit, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { bulkPreviewContent } from "./palace-zones-bulk.js";
import { getActivePalaceAndToday, getLedgerContext, patchRegion, zoneRail } from "./palace-zones-cards.js";
import { ledgerTableRegion } from "./palace-zones-table.js";
import { sceneUi } from "./palace-scene-interactions.js";
import { reportResult, uiState } from "./palace-state.js";

let searchDebounceTimer = null;
let bulkDebounceTimer = null;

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
