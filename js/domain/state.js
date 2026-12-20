/* state.js: all shared mutable state. Modules read and change it through these two objects, never through loose variables.
   state = app data (habits, categories, settings). ui = screen state (which tab is open, selections, etc.). */

import { defaultAccountState, defaultCirclesState } from "#domain/account-rules.js";

export const STATE_VERSION = 7;
export const DOMAIN_MAP_SLICES = ["badges", "plan", "reflections", "rough", "rest"];
export const DOMAIN_SLICES = [...DOMAIN_MAP_SLICES, "adjLog", "periods", "profile"];
export const LIFE_OS_ARRAY_SLICES = ["moodLogs", "likings", "promises", "cooldowns", "memoryPalaces", "reviews", "notifications"];
export const LIFE_OS_OBJECT_SLICES = ["focusMode", "mentorState", "baseProgression", "account", "circles"];
export const LIFE_OS_SLICES = [...LIFE_OS_ARRAY_SLICES, ...LIFE_OS_OBJECT_SLICES];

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
  // Phase 3 & 4 Life OS top-level slices
  moodLogs: [],
  likings: [],
  promises: [],
  cooldowns: [],
  memoryPalaces: [],
  reviews: [],
  notifications: [],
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
  settings: {
    notify: false, hideDone: false, coachOn: true, promptSeen: false,
    weekStart: 6, weekend: [5, 6], rollover: 4, avatarSize: "medium",
    collapsed: {}, hcollapsed: {},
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
  recvFin: null,
  viaLan: false,
  vaultRecovery: "",
  gOpen: null,
  gNew: false,
  gEdit: null,
  gObjNew: null,
  gObjEdit: null,
  gArm: null,
  roughOpen: false,
  moreOpen: false,
  timerAdjust: null,
  views: {},
  modals: {},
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
