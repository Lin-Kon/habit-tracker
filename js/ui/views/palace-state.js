import { DEFAULT_DEV_LOCALE } from "#domain/memory-palace.js";
import { getViewState, state } from "#domain/state.js";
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
  explore: "High-density route ledger for managing stops, bulk imports, and spaced-repetition metrics.",
  recall: "Active recall sessions with leech warnings, reverse testing, and instant undo.",
  knowledge: "Promote Knowledge Bank entries into palace stops for scheduled review.",
  more: "Settings, offline JSON export/import, topic graph, and palace management.",
};

export const palaceVs = () => getViewState("palace", { selectedPalaceId: null, highlightLocusId: null });

export const uiState = {
  selectedPalaceId: null,
  selectedRoomId: null,
  activeTab: "explore", // "explore" | "recall" | "knowledge" | "more"
  viewMode: "auto", // "auto" | "gallery" | "palace"
  showCreateForm: false,
  selectedTemplate: "home",
  showMetaEdit: false,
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

export function formatIntervalShort(days) {
  const d = Math.max(1, Math.round(Number(days) || 1));
  if (d >= 365) { return `${(d / 365).toFixed(1).replace(/\.0$/, "")}y`; }
  if (d >= 30) { return `${Math.round(d / 30)}mo`; }
  return `${d}d`;
}
