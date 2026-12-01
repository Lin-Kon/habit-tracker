/* state.js: all shared mutable state. Modules read and change it through these two objects, never through loose variables.
   state = app data (habits, categories, settings). ui = screen state (which tab is open, selections, etc.). */
export const state = {
  habits: [],
  cats: [],
  settings: { weekStart: 6, weekend: [5, 6], rollover: 4, notify: false, hideDone: false, collapsed: {}, hcollapsed: {}, badges: {}, periods: null, profile: null, plan: {}, reflections: {}, rough: {}, rest: {}, adjLog:[], coachOn: true, promptSeen: false },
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
  gObjNew: null,
  gArm: null,
  roughOpen: false,
  moreOpen: false,
  timerAdjust: null,
};
