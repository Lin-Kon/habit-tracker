import { ALLOWED_MAX_PALACES, DEFAULT_DEV_LOCALE } from "#domain/memory-palace.js";
import { getViewState, state } from "#domain/state.js";
import { openFormDialog } from "#ui/kit/dialog.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";

/* palace-state.js: Shared transient UI state, accent palette, and pure view helpers
   for the split Memory Palace view modules (view-memory-palace, palace-recall, palace-zones). */

export const ROOM_ACCENTS = {
  indigo: "var(--indigo)",
  emerald: "var(--emerald)",
  amber: "var(--amber)",
  pink: "var(--pink)",
  moss: "var(--moss)",
};

export const SENSORY_CHANNELS = ["Visual", "Sound", "Smell", "Touch", "Motion"];

export const CUE_PROMPTS = [
  { label: "Cloze", prefix: "[Cloze] " },
  { label: "Acronym", prefix: "[Acronym] " },
  { label: "Contrast", prefix: "[Contrast] " },
  { label: "Mechanism", prefix: "[Mechanism] " },
  { label: "Source", prefix: "[Source] " },
  { label: "Peg", prefix: "[Peg] " },
];

export const MODE_DESCRIPTIONS = {
  explore: "Pick a zone to view, add, or edit stops. Tap Review when cards are due.",
  recall: "Test yourself from memory, then rate how well you knew it to schedule the next review.",
  knowledge: "Move saved notes into a palace zone so they show up in your review queue.",
  more: "Adjust daily review caps, generate sample decks, or export and import your palaces.",
};

export const palaceVs = () => getViewState("palace", { selectedPalaceId: null, highlightLocusId: null });

export const uiState = {
  selectedPalaceId: null,
  selectedRoomId: null,
  activeTab: "explore", // "explore" | "recall" | "knowledge" | "more"
  viewMode: "auto", // "auto" | "gallery" | "palace"
  showCreateForm: false,
  selectedTemplate: "home",
  createStoryText: "",
  createNameText: "",
  createSubtitleText: "",
  createPreview: null,
  showMetaEdit: false,
  showGallerySettings: false,
  showPalacePicker: false,
  showAddRoomForm: false,
  showSchematic: true,
  mobileExplorePane: "map", // "map" | "list" (mobile < 960px switcher)
  showBulkImport: false,
  bulkImportText: "",
  bulkTargetRoomId: null,
  openLocusRoomIds: new Set(),
  expandedLoci: new Set(),
  revealedLoci: new Set(),
  hintedLoci: new Set(),
  selectedLocusIds: new Set(),
  recallIndex: 0,
  recallFilter: "due", // "due" | "overdue" | "leech" | "zone"
  recallReverse: false,
  forecastDays: 7, // 7 | 30
  showForecast: false,
  lastRecallUndo: null,
  sessionReviewed: 0,
  sessionGood: 0,
  showRecallList: false,
  filter: "all", // "all" | "due" | "overdue" | "new" | "learning" | "mastered" | "leech" | "suspended"
  searchQuery: "",
  searchScope: "palace", // "palace" | "all"
  sortCol: "order", // "order" | "anchor" | "fact" | "status" | "interval" | "ease" | "reps" | "nextReview"
  sortDir: "asc", // "asc" | "desc"
  tourActive: false,
  tourIndex: 0,
  tourReverse: false,
  editingLocusId: null,
  showGuide: false,
  page: 1,
  pageSize: 50, // 50 | 100 | 250 | 0 (All)
  selectAllMatching: false,
  density: "normal", // "normal" | "compact"
  showColsMenu: false,
  visibleCols: { cue: true, status: true, interval: true, ease: true, reps: true, nextReview: true },
  showInspector: false,
  focusedRowIndex: -1,
  zoneSearch: "",
  bulkDuplicateMode: "skip", // "skip" | "update"
  bulkShowAllErrors: false,
  buriedLocusIds: new Set(),
  reviewedDate: "",
  reviewedNewToday: 0,
  reviewedReviewsToday: 0,
  ignoreDailyCaps: false,
  scenePinPage: 1,
  gallerySearch: "",
  searchScopeFilter: "all", // "all" | "palaces" | "scenarios" | "zones" | "svg"
  galleryFilter: "all", // "all" | "home" | "due" | "mastered"
  gallerySort: "name", // "name" | "due" | "stops" | "mastery"
  galleryView: "compact", // "cards" | "compact" | "list"
  studioTab: "palaces", // "palaces" | "templates"
  tplTab: "scenarios", // "scenarios" | "zones" | "svg"
  tplFilter: "all",
  tplSort: "name", // "name" | "name-desc" | "items"
};

export function reportResult(res, okMsg) {
  if (res && res.ok) {
    if (okMsg) { toast(okMsg, false, { tone: "ok" }); }
  } else if (res && res.error) {
    toast(res.error, false, { tone: "err" });
  }
}

export function palaceStats(palace, today) {
  const rooms = palace?.rooms || [];
  const loci = rooms.flatMap(r => r.loci || []);
  const active = loci.filter(l => !l.suspended);
  const mastered = active.filter(l => (l.reps || 0) >= 3).length;
  const due = active.filter(l => !l.nextReview || l.nextReview <= today).length;
  const pct = active.length ? Math.round((mastered / active.length) * 100) : 0;
  return { rooms: rooms.length, loci: loci.length, mastered, due, pct };
}

export function getPalaceLocaleOpts() {
  return {
    country: state.settings?.place?.country || DEFAULT_DEV_LOCALE,
    style: state.settings?.palacePrefs?.localeStyle || "bn-roman",
  };
}

export function getMaxPalaces() {
  const raw = Number(state.settings?.palacePrefs?.maxPalaces);
  return ALLOWED_MAX_PALACES.includes(raw) ? raw : ALLOWED_MAX_PALACES[0];
}

export function formatIntervalShort(days) {
  const d = Math.max(1, Math.round(Number(days) || 1));
  if (d >= 365) { return `${(d / 365).toFixed(1).replace(/\.0$/, "")}y`; }
  if (d >= 30) { return `${Math.round(d / 30)}mo`; }
  return `${d}d`;
}

/**
 * Open a modal picker letting the user choose an existing palace (and optionally a zone,
 * or "+ New palace") instead of silently targeting an arbitrary default.
 */
function resolvePickerDefaults(palaces, requireZone) {
  const defaultPalaceId = palaces.some(p => p.id === uiState.selectedPalaceId)
    ? uiState.selectedPalaceId
    : (palaces[0]?.id || "__new__");
  const defaultPalace = palaces.find(p => p.id === defaultPalaceId) || null;
  const defaultRooms = defaultPalace?.rooms || [];
  const defaultRoomId = defaultRooms.some(r => r.id === uiState.selectedRoomId)
    ? uiState.selectedRoomId
    : (defaultRooms[0]?.id || "");
  const initialBlocked = requireZone && defaultPalaceId !== "__new__" && !defaultRooms.length;
  return { defaultPalaceId, defaultRooms, defaultRoomId, initialBlocked };
}

function pickerDialogHtml({ description, confirmLabel, palaces, requireZone, allowNewPalace, defaults }) {
  const { defaultPalaceId, defaultRooms, defaultRoomId, initialBlocked } = defaults;
  return html`
    <form class="mp-picker-form" style="display:grid;gap:12px">
      ${description ? html`<p class="muted mp-subtitle" style="margin:0">${description}</p>` : ""}
      <label class="mp-field">
        <span class="mp-section-label">Palace</span>
        <select name="palaceId" required>
          ${allowNewPalace ? html`<option value="__new__">+ Create a new palace</option>` : ""}
          ${palaces.map(p => html`<option value="${p.id}"${p.id === defaultPalaceId ? " selected" : ""}>${p.name}</option>`)}
        </select>
      </label>
      ${requireZone ? html`
        <label class="mp-field">
          <span class="mp-section-label">Zone</span>
          <select name="roomId" required${defaultRooms.length ? "" : " disabled"}>
            ${defaultRooms.length
              ? defaultRooms.map(r => html`<option value="${r.id}"${r.id === defaultRoomId ? " selected" : ""}>${r.name}</option>`)
              : html`<option value="">No zones in this palace</option>`}
          </select>
        </label>` : ""}
      <div class="mp-form-actions" style="display:flex;justify-content:flex-end;gap:8px">
        <button type="button" class="btn-ghost" data-mp-picker-cancel>Cancel</button>
        <button type="submit" class="btn primary"${initialBlocked ? " disabled" : ""}>${confirmLabel}</button>
      </div>
    </form>`;
}

function bindPickerZoneSync(palaces, palaceSel, roomSel, submitBtn) {
  palaceSel.addEventListener("change", () => {
    const rooms = palaces.find(p => p.id === palaceSel.value)?.rooms || [];
    roomSel.replaceChildren();
    const options = rooms.length ? rooms.map(r => [r.id, r.name]) : [["", "No zones in this palace"]];
    for (const [val, label] of options) {
      const opt = document.createElement("option");
      opt.value = val;
      opt.textContent = label;
      roomSel.appendChild(opt);
    }
    const disabled = !rooms.length;
    roomSel.disabled = disabled;
    if (submitBtn) { submitBtn.disabled = disabled; }
  });
}

export function openTargetPickerDialog({
  title = "Choose destination",
  description = "",
  confirmLabel = "Apply",
  palaces = [],
  requireZone = false,
  allowNewPalace = false,
  onConfirm,
} = {}) {
  if (!palaces.length && !allowNewPalace) { return; }
  const defaults = resolvePickerDefaults(palaces, requireZone);
  const bodyHtml = pickerDialogHtml({ description, confirmLabel, palaces, requireZone, allowNewPalace, defaults });
  const close = openFormDialog({ title, bodyHtml, focusSelector: "select" });
  const form = document.querySelector(".los-form-dialog .mp-picker-form");
  if (!form) { return; }

  const palaceSel = form.querySelector('select[name="palaceId"]');
  const roomSel = form.querySelector('select[name="roomId"]');
  const submitBtn = form.querySelector('button[type="submit"]');
  if (requireZone && palaceSel && roomSel) {
    bindPickerZoneSync(palaces, palaceSel, roomSel, submitBtn);
  }
  form.querySelector("[data-mp-picker-cancel]")?.addEventListener("click", () => close());
  form.addEventListener("submit", e => {
    e.preventDefault();
    const palaceId = palaceSel?.value || "";
    const roomId = roomSel?.value || "";
    close();
    if (typeof onConfirm === "function") {
      onConfirm({
        isNewPalace: palaceId === "__new__",
        palaceId: palaceId === "__new__" ? null : palaceId,
        roomId: roomId || null,
      });
    }
  });
}
