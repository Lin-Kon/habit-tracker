/* state.js: all shared mutable state. Modules read and change it through these two objects, never through loose variables.
   state = app data (habits, categories, settings). ui = screen state (which tab is open, selections, etc.). */
export const state = {
  habits: [],
  cats: [],
  settings: { 
    periods: null, profile: null, 
    notify: false, hideDone: false, coachOn: true, promptSeen: false,
    weekStart: 6, weekend: [5, 6], rollover: 4, avatarSize: "medium",
    collapsed: {}, hcollapsed: {}, 
    badges: {}, plan: {}, reflections: {}, rough: {}, rest: {}, adjLog: [] 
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
};
