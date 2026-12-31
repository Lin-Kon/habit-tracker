/* discover-state.js: Shared view state and active-tab accessor for Discover hub sub-views.
   Keeps view-discover.js, discover-clip-lookup.js, discover-library.js, discover-patterns.js,
   and discover-handlers.js completely acyclic. */

import { DISCOVER_ICONS } from "#ui/kit/media-icons.js";

export const LIB_PAGE_OPTIONS = [12, 24, 48, { value: 0, label: "All" }];
export const SAVED_PAGE_OPTIONS = [10, 20, 50, { value: 0, label: "All" }];
export const VALID_DISCOVER_TABS = ["overview", "library", "picks", "saved", "experiments", "patterns"];

let activeDiscoverTab = "overview";

export function getDiscoverTab() {
  return activeDiscoverTab;
}

export function setDiscoverTab(tab = "overview") {
  activeDiscoverTab = VALID_DISCOVER_TABS.includes(tab) ? tab : "overview";
  return activeDiscoverTab;
}

export const discoverState = {
  query: "",
  scope: "all",
  viewMode: "list",
  libraryType: "all",
  libraryStatus: "all",
  libraryPlatform: "all",
  librarySort: "recent",
  libraryPage: 1,
  libraryPageSize: 12,
  savedPicksPage: 1,
  savedPicksPageSize: 10,
  savedNotesPage: 1,
  savedNotesPageSize: 10,
  selectMode: false,
  selectedIds: [],
  activeVideoCardId: "",
  liveQuery: "",
  liveKind: "book",
  liveResults: [],
  liveSource: "",
  liveNote: "",
  liveError: "",
  previewVideoId: "",
  previewIframeActive: false,
  clipMeta: null,
  clipDesc: "",
  clipUrl: "",
  clipType: "wiki",
  clipTitle: "",
  clipProgress: "",
  clipNotes: "",
};

export function discoverTypeIcon(type) {
  return DISCOVER_ICONS[String(type || "").toLowerCase()] || DISCOVER_ICONS.info;
}

export function extractDomain(raw) {
  const s = String(raw || "").trim();
  if (!s) { return ""; }
  try {
    return new URL(s).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}
