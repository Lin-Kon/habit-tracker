import { state, ui } from "./state.js";
import { CAT_ICON, DEFAULT_CATS, PAL, WINDOW, safeColor } from "./habits.js";
import { fixPeriods } from "./schedule-rules.js";
import { compactEntries } from "./stats.js";
import { TODAY, dayDiff } from "./time-math.js";

export const openSec = {};
export const normHooks = [];
export const onNormalize = fn => normHooks.push(fn);

export const AVATAR_SIZES = {
    small: { nav: 32, profile: 56, list: 28 },
    medium: { nav: 36, profile: 72, list: 32 },
    large: { nav: 44, profile: 88, list: 40 },
};

export function avatarSize(context = "nav") {
    const preset = AVATAR_SIZES[state.settings.avatarSize] ? state.settings.avatarSize : "medium";
    const map = AVATAR_SIZES[preset];
    return map[context] ?? map.nav;
}

export function norm() {
    ["collapsed", "hcollapsed", "badges", "plan", "reflections", "rough", "rest", "days", "budgets", "dismissed"].forEach(k => state.settings[k] = state.settings[k] || {});
    state.settings.a11y = Object.assign({ theme: "auto", accent: "moss", contrast: false, motion: "auto", text: 100 }, state.settings.a11y);
    state.settings.sleep = Object.assign({ start: "01:00", end: "09:00", on: true, active: null }, state.settings.sleep);
    state.settings.place = state.settings.place || {};
    state.settings.holOff = state.settings.holOff || {};
    state.settings.holOverride = state.settings.holOverride || {};
    state.settings.grace = state.settings.grace || { max: 6, days: {} };
    if (!Array.isArray(state.settings.weekend)) { state.settings.weekend = new Array(5, 6); }
    fixPeriods();
    if (typeof state.settings.rollover !== "number") { state.settings.rollover = 4; }
    if (!["small", "medium", "large"].includes(state.settings.avatarSize)) { state.settings.avatarSize = "medium"; }
    if (!state.cats.length) { state.cats = DEFAULT_CATS.map(c => ({ ...c })); }
    state.cats.forEach((c, i) => {
        if (c.icon === undefined) { c.icon = CAT_ICON[c.name] || "📁"; }
        c.color = safeColor(c.color, PAL[i % PAL.length]);
    });
    state.habits.forEach((h, i) => {
        h.type = h.type || "yes";
        h.done = h.done || {};
        h.notes = h.notes || {};
        h.color = safeColor(h.color, PAL[i % PAL.length]);
        h.created = h.created || TODAY();
        if (!h.cycles) { h.cycles = Math.max(1, Math.ceil((dayDiff(h.created, TODAY()) + 1) / WINDOW)); }
        if (!state.cats.some(c => c.id === h.cat)) { h.cat = state.cats[state.cats.length - 1].id; }
    });
    if (typeof state.settings.keepDays !== "number") { state.settings.keepDays = 30; }
    if (state.settings.run && !state.habits.some(h => h.id === state.settings.run.id)) { state.settings.run = null; }
    compactEntries();
    normHooks.forEach(fn => fn());
}

/* How the data reaches the disk is not the rules' business: whoever starts the app plugs a function in (app.js does). Until then, saving writes nothing. */
let persistence = () => { };
export const setPersistence = fn => { persistence = fn; };
export const persist = () => persistence({ v: 6, settings: state.settings, cats: state.cats, habits: state.habits });

/* Modules that react to a save (badges) register here, so core never imports them. */
export const saveHooks = [];
export const onSave = fn => saveHooks.push(fn);
export const save = () => { persist(); saveHooks.forEach(fn => fn(ui.badgeQuiet)); };

/* start-up values that depend on functions defined above */
ui.sel = TODAY();
ui.calDate = TODAY();
