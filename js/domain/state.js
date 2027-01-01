/* state.js: all shared mutable state. Modules read and change it through these two objects, never through loose variables.
   state = app data (habits, categories, settings). ui = screen state (which tab is open, selections, etc.). */

import { defaultAccountState, defaultCirclesState } from "#domain/account-rules.js";
import { normalizeInventory } from "#domain/cosmetics.js";
import { createDefaultFriends } from "#domain/friends.js";

export const STATE_VERSION = 8;
export const DOMAIN_MAP_SLICES = ["badges", "plan", "reflections", "rough", "rest"];
export const DOMAIN_SLICES = [...DOMAIN_MAP_SLICES, "adjLog", "periods", "profile"];
export const FEATURE_ARRAY_SLICES = ["moodLogs", "likings", "promises", "cooldowns", "memoryPalaces", "reviews", "notifications", "tasks", "knowledgeBank", "friends", "friendMessages", "periodReflections", "periodPlans", "experiments", "timeLogs"];
export const FEATURE_OBJECT_SLICES = ["focusMode", "mentorState", "baseProgression", "account", "circles", "garden", "routine", "cosmetics"];
export const FEATURE_SLICES = [...FEATURE_ARRAY_SLICES, ...FEATURE_OBJECT_SLICES];

export const state = {
  v: STATE_VERSION,
  habits: [],
  cats: [],
  badges: {},
  plan: {},
  reflections: {},
  rough: {},
  rest: {},
  adjLog: [],
  periods: null,
  profile: null,
  // Feature module top-level slices
  moodLogs: [],
  likings: [],
  promises: [],
  cooldowns: [],
  memoryPalaces: [],
  reviews: [],
  notifications: [],
  tasks: [],
  knowledgeBank: [],
  /** @type {Array<{ id: string, name: string, emoji: string, style: string, line: string, visits?: number, lastSeenAt?: string, createdAt?: string, updatedAt?: string }>} */
  friends: createDefaultFriends(),
  friendMessages: [],
  periodReflections: [],
  periodPlans: [],
  experiments: [],
  timeLogs: [],
  garden: { species: "oak", stage: 0, water: 0, sunlight: 0, nutrients: 0, roots: 0, lastReason: "A seed waiting for care", history: [], pet: { type: "cat", name: "Tom", mood: "resting", careCount: 0 } },
  focusMode: { active: false, until: null, label: "", allowUrgent: true },
  mentorState: {
    persona: "stoic_companion",
    tone: "compassionate",
    closeness: 1,
    honesty: 0.6,
    sharedSecretsCount: 0,
    unlockedCompanions: ["default"],
  },
  baseProgression: { xp: 0, level: 1, upgrades: [], unlocks: [] },
  account: defaultAccountState(),
  circles: defaultCirclesState(),
  routine: { blocks: [], bufferPct: 15, setupDismissed: false },
  cosmetics: normalizeInventory(),
  /** @type {Record<string, any>} */
  settings: {
    notify: false, hideDone: false, coachOn: true, promptSeen: false,
    weekStart: 6, weekend: [5, 6], rollover: 4, timeFormat: "12h", dateFormat: "short", avatarSize: "medium",
    collapsed: {}, hcollapsed: {}, selectedFriendId: "mira",
    quietHours: { enabled: false, start: "22:00", end: "07:00" },
    presencePaused: false,
    place: { country: "BD" },
    scienceNotesPausedUntil: null,
    scienceNoteState: {},
    palacePrefs: { showRoutePath: true, showLegend: true, showDiscoverShelf: true, recallScope: "all", localeStyle: "bn-roman", maxPalaces: 3 },
    discoverPrefs: { liveLookupEnabled: false, provider: "open-library-wikipedia" },
    voice: { engine: "auto", lang: null, enabledLangs: ["en", "bn"], autoDetectInstalled: false },
    guidanceIntensity: { tier: "balanced", locked: false, updatedAt: null }
  },
};

export const ui = {
  armed: null,
  view: "home",
  rng: 30,
  sel: null, // set after startup: TODAY()
  repScope: "all",
  snap: null,
  calMode: "week",
  calScope: "all",
  calDate: null, // set after startup: TODAY()
  calPick: null,
  editing: null,
  showNew: false,
  habManage: "",
  showOff: false,
  reorder: false,
  noteOpen: {},
  iconEdit: null,
  badgeQuiet: false,
  storeReady: false,
  ovStop: null,
  ovTimer: null,
  vaultRecovery: "",
  gOpen: null,
  gEdit: null,
  gObjNew: null,
  gObjEdit: null,
  gArm: null,
  roughOpen: false,
  moreOpen: false,
  timerAdjust: null,
  views: {},
  modals: {},
  exploreHome: false,
};

/** Return a scoped state bag for a specific view under `ui.views[name]`. */
export function getViewState(name, defaults = {}) {
  if (!ui.views || typeof ui.views !== "object") { ui.views = {}; }
  if (!ui.views[name] || typeof ui.views[name] !== "object") {
    ui.views[name] = { ...defaults };
  }
  return ui.views[name];
}

/** Return a scoped state bag for a specific modal/dialog under `ui.modals[name]`. */
export function getModalState(name, defaults = {}) {
  if (!ui.modals || typeof ui.modals !== "object") { ui.modals = {}; }
  if (!ui.modals[name] || typeof ui.modals[name] !== "object") {
    ui.modals[name] = { ...defaults };
  }
  return ui.modals[name];
}
