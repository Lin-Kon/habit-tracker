import { DOMAIN_MAP_SLICES, DOMAIN_SLICES, FEATURE_ARRAY_SLICES, FEATURE_SLICES, STATE_VERSION, state, ui } from "./state.js";
import { CAT_ICON, DEFAULT_CATS, PAL, WINDOW, safeColor } from "./habits.js";
import { fixPeriods } from "./schedule-rules.js";
import { compactEntries } from "./stats.js";
import { TODAY, dayDiff } from "./time-math.js";
import { normalizeAccountState, normalizeCirclesState, normalizeHabitVisibility } from "./account-rules.js";
import { normalizeInventory } from "./cosmetics.js";
import { normalizeRoutineState } from "./routine.js";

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

/**
 * Upgrade a saved/imported state payload from v6 (slices nested in `settings`)
 * or v7 (`settings.account` local sync ID) to v8 (`settings.syncAccount`).
 * Pure and idempotent.
 */
export function migrateState(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
        return data;
    }
    const out = { ...data };
    const settings = data.settings && typeof data.settings === "object" && !Array.isArray(data.settings)
        ? { ...data.settings }
        : {};
    for (const key of DOMAIN_SLICES) {
        if (out[key] === undefined && Object.prototype.hasOwnProperty.call(settings, key)) {
            out[key] = settings[key];
        }
        delete settings[key];
    }
    if (Object.prototype.hasOwnProperty.call(settings, "account")) {
        if (settings.syncAccount === undefined && settings.account && typeof settings.account === "object" && !Array.isArray(settings.account)) {
            settings.syncAccount = settings.account;
        }
        delete settings.account;
    }
    out.settings = settings;
    out.v = STATE_VERSION;
    return out;
}

/** Move any stray domain slices or legacy settings.account from `state.settings` onto canonical targets. */
function hoistLegacySlices() {
    for (const key of DOMAIN_SLICES) {
        if (Object.prototype.hasOwnProperty.call(state.settings, key)) {
            const legacyVal = state.settings[key];
            const cur = state[key];
            const isEmpty = cur === undefined || cur === null
                || (Array.isArray(cur) && cur.length === 0)
                || (typeof cur === "object" && !Array.isArray(cur) && Object.keys(cur).length === 0);
            if (legacyVal !== undefined && isEmpty) {
                state[key] = legacyVal;
            }
            delete state.settings[key];
        }
    }
    if (Object.prototype.hasOwnProperty.call(state.settings, "account")) {
        const legacySyncAcct = state.settings.account;
        if (state.settings.syncAccount === undefined && legacySyncAcct && typeof legacySyncAcct === "object" && !Array.isArray(legacySyncAcct)) {
            state.settings.syncAccount = legacySyncAcct;
        }
        delete state.settings.account;
    }
}

export function norm() {
    state.account = /** @type {any} */ (normalizeAccountState(state.account));
    state.circles = normalizeCirclesState(state.circles);
    hoistLegacySlices();
    DOMAIN_MAP_SLICES.forEach(k => { state[k] = state[k] && typeof state[k] === "object" && !Array.isArray(state[k]) ? state[k] : {}; });
    if (!Array.isArray(state.adjLog)) { state.adjLog = []; }
    if (state.periods === undefined) { state.periods = null; }
    if (state.profile === undefined) { state.profile = null; }
    FEATURE_ARRAY_SLICES.forEach(k => { if (!Array.isArray(state[k])) { state[k] = []; } });
    if (!state.focusMode || typeof state.focusMode !== "object") {
        state.focusMode = { active: false, until: null, label: "", allowUrgent: true };
    }
    if (!state.mentorState || typeof state.mentorState !== "object") {
        state.mentorState = { persona: "stoic_companion", tone: "compassionate", closeness: 1, honesty: 0.6, sharedSecretsCount: 0, unlockedCompanions: ["default"] };
    }
    if (!state.baseProgression || typeof state.baseProgression !== "object") {
        state.baseProgression = { xp: 0, level: 1, upgrades: [], unlocks: [] };
    }
    state.routine = normalizeRoutineState(state.routine);
    state.cosmetics = normalizeInventory(state.cosmetics);
    ["collapsed", "hcollapsed", "days", "budgets", "dismissed"].forEach(k => state.settings[k] = state.settings[k] || {});
    state.settings.a11y = Object.assign(
        { theme: "auto", surface: "bento", accent: "moss", contrast: false, motion: "auto", text: 100 },
        state.settings.a11y
    );
    state.settings.sleep = Object.assign({ start: "01:00", end: "09:00", on: true, active: null }, state.settings.sleep);
    state.settings.quietHours = Object.assign(
        { enabled: false, start: "22:00", end: "07:00" },
        state.settings.quietHours
    );
    if (typeof state.settings.presencePaused !== "boolean") {
        state.settings.presencePaused = false;
    }
    state.settings.place = /** @type {any} */ (state.settings.place || {});
    state.settings.holOff = state.settings.holOff || {};
    state.settings.holOverride = state.settings.holOverride || {};
    state.settings.grace = state.settings.grace || { max: 6, days: {} };
    if (!Array.isArray(state.settings.weekend)) { state.settings.weekend = new Array(5, 6); }
    fixPeriods();
    if (typeof state.settings.rollover !== "number" || !Number.isFinite(state.settings.rollover)) { state.settings.rollover = 4; }
    if (!["12h", "24h"].includes(state.settings.timeFormat)) { state.settings.timeFormat = "12h"; }
    if (!["short", "long"].includes(state.settings.dateFormat)) { state.settings.dateFormat = "short"; }
    if (!["small", "medium", "large"].includes(state.settings.avatarSize)) { state.settings.avatarSize = "medium"; }
    if (!state.cats.length) { state.cats = DEFAULT_CATS.map(c => ({ ...c })); }
    state.cats.forEach((c, i) => {
        if (c.icon === undefined) { c.icon = CAT_ICON[c.name] || "📁"; }
        c.color = safeColor(c.color, PAL[i % PAL.length]);
    });
    if (Array.isArray(state.habits)) {
        state.habits.forEach((h, i) => {
            if (!h || typeof h !== "object") { return; }
            h.type = h.type || "yes";
            h.done = h.done || {};
            h.notes = h.notes || {};
            h.color = safeColor(h.color, PAL[i % PAL.length]);
            h.created = h.created || TODAY();
            h.tier = ["anchor", "growth", "optional"].includes(h.tier) ? h.tier : "growth";
            h.visibility = normalizeHabitVisibility(h.visibility);
            if (!h.cycles) { h.cycles = Math.max(1, Math.ceil((dayDiff(h.created, TODAY()) + 1) / WINDOW)); }
            if (!state.cats.some(c => c.id === h.cat)) { h.cat = state.cats[state.cats.length - 1].id; }
        });
    }
    if (typeof state.settings.keepDays !== "number" || !Number.isFinite(state.settings.keepDays)) { state.settings.keepDays = 30; }
    if (state.settings.run) {
        const t = state.settings.run.target;
        const isHabit = !t || t.kind === "habit";
        const hid = isHabit ? (t?.id ?? state.settings.run.id) : null;
        if (isHabit && (!hid || !state.habits.some(h => h.id === hid))) {
            state.settings.run = null;
        }
    }
    compactEntries();
    normHooks.forEach(fn => fn());
}

/* How the data reaches the disk is not the rules' business: whoever starts the app plugs a function in (app.js does). Until then, saving writes nothing. */
/** @type {(snap: any, dirtyKeys?: Iterable<string> | null) => void} */
let persistence = () => { };
export const setPersistence = fn => { persistence = fn; };
export const snapshotState = () => {
    const out = {
        v: STATE_VERSION,
        settings: state.settings,
        cats: state.cats,
        habits: state.habits,
    };
    for (const key of [...DOMAIN_SLICES, ...FEATURE_SLICES]) {
        out[key] = state[key];
    }
    return out;
};

/** @param {Iterable<string> | null} [dirtyKeys] */
export const persist = (dirtyKeys = null) => persistence(snapshotState(), dirtyKeys);

/* Modules that react to a save (badges) register here, so core never imports them. */
export const saveHooks = [];
export const onSave = fn => saveHooks.push(fn);
/** @param {Iterable<string> | null} [dirtyKeys] */
export const save = (dirtyKeys = null) => { persist(dirtyKeys); saveHooks.forEach(fn => fn(ui.badgeQuiet)); };

/* start-up values that depend on functions defined above */
ui.sel = TODAY();
ui.calDate = TODAY();
