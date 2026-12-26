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

export const SENSORY_CHANNELS = ["👁️ Visual", "🔊 Sound", "👃 Smell", "✋ Touch", "⚡ Motion"];

export const MODE_DESCRIPTIONS = {
  explore: "Walk through your illustrated room, add zones, and manage your memory pins.",
  recall: "Test your memory with flip cards. Rate each recall to schedule the next review.",
  knowledge: "Turn saved notes from your Knowledge Bank into memory pins inside a palace.",
  more: "Share your palace offline, view topic connections, or manage palace settings.",
};

export const palaceVs = () => getViewState("palace", { selectedPalaceId: null, highlightLocusId: null });

export const uiState = {
  selectedPalaceId: null,
  selectedRoomId: null,
  activeTab: "explore", // "explore" | "recall" | "knowledge" | "more"
  showCreateForm: false,
  selectedTemplate: "home",
  showMetaEdit: false,
  showPalacePicker: false,
  showAddRoomForm: false,
  openLocusRoomIds: new Set(),
  expandedLoci: new Set(),
  revealedLoci: new Set(),
  recallIndex: 0,
  showRecallList: false,
  filter: "all", // "all" | "due" | "mastered"
  searchQuery: "",
  tourActive: false,
  tourIndex: 0,
  editingLocusId: null,
  showGuide: false,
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
  const mastered = loci.filter(l => (l.reps || 0) >= 3).length;
  const due = loci.filter(l => !l.nextReview || l.nextReview <= today).length;
  const pct = loci.length ? Math.round((mastered / loci.length) * 100) : 0;
  return { rooms: rooms.length, loci: loci.length, mastered, due, pct };
}

export function getPalaceLocaleOpts() {
  return {
    country: state.settings?.place?.country || DEFAULT_DEV_LOCALE,
    style: state.settings?.palacePrefs?.localeStyle || "bn-roman",
  };
}
