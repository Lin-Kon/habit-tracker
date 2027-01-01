import { state } from "#domain/state.js";
import { save } from "#domain/core.js";
import {
    ALLOWED_MAX_PALACES,
    ALLOWED_MAX_SHELVES,
    ALLOWED_MAX_ZONES_PER_PALACE,
} from "#domain/memory-palace.js";
import { catNameTaken, safeColor, PAL } from "#domain/habits.js";
import { manualOff } from "#domain/holidays.js";
import { setOffDay, periodNameError, periodStartError, fixTo } from "#domain/schedule-rules.js";
import { compactEntries } from "#domain/stats.js";
import { TODAY, addDays, dayDiff, span } from "#domain/time-math.js";
import { PLAN_LIMIT_DEFAULTS, PLAN_LIMIT_OPTIONS, RETENTION_DAY_OPTIONS, findExpiredRecords, normalizePlanPrefs } from "#domain/plan-agenda.js";
import { computeSciencePauseUntil, markScienceNoteRead, snoozeScienceNote } from "#domain/science-notes.js";
import {
    DEFAULT_VOICE_SETTINGS,
    VOICE_ENGINES,
    normalizeEnabledVoiceLangs,
    normalizeVoiceLangCode,
} from "#domain/voice-prefs.js";
import { commit } from "./commit.js";

export {
    addDiscoveryExperiment,
    answerSupportCalibration,
    correctPatternObservation,
    dismissPatternObservation,
    dismissRecommendation,
    logDiscoveryObservation,
    logMentorOutcome,
    markOnboardingBeatSeen,
    recordCompanionInteraction,
    recordSupportFeedback,
    removeDiscoveryExperiment,
    resetGuidanceIntensity,
    resetMentorBoundariesState,
    resetMentorOutcomesState,
    resetMentorPresenceExpression,
    resetOnboardingNarrative,
    resetSupportPreferences,
    restoreDismissedRecommendations,
    restoreMentorPresenceExpression,
    restorePatternObservations,
    selectNarrativeMentor,
    selectUnlockedCompanion,
    setGuidanceIntensity,
    setGuidanceIntensityLocked,
    setMentorBoundaries,
    setMentorPresencePaused,
    setNarrativeMode,
    setOnboardingNarrativeMuted,
    setPresencePaused,
    setRecommendationInterests,
    setRecommendationTopicCorrection,
    setSupportAxisOverride,
    skipOnboardingBeat,
    toggleSavedRecommendation,
    updateDiscoveryLearning,
} from "./settings-companion-commands.js";

export {
    addCustomSvgTemplate,
    addDiscoverCatalogHistory,
    addDiscoverCatalogItem,
    applyDiscoverShelfPreset,
    createDiscoverShelf,
    deleteDiscoverShelf,
    deleteDiscoverShelfPreset,
    ensureDefaultHomePalace,
    getDiscoverShelfCap,
    getDiscoverTypeCap,
    getPalaceZoneCap,
    moveDiscoverCatalogItem,
    moveDiscoverShelfItemToShelf,
    normalizeDiscoverShelves,
    removeCustomSvgTemplate,
    removeDiscoverCatalogHistory,
    removeDiscoverCatalogItem,
    renameDiscoverShelf,
    resetDiscoverCatalog,
    saveDiscoverShelfPreset,
    setDiscoverPref,
    setDiscoverShelfZone,
    setDiscoverTypeCap,
    toggleDiscoverShelfItem,
    updateDiscoverCatalogItem,
} from "./settings-discover-commands.js";

export {
    bulkAddDiscoverCatalogItems,
    bulkLinkDiscoverCatalogToGoal,
} from "./discover-bulk-commands.js";

/* settings-commands.js: what a person can change in Settings, as functions. No screen, no element, no toast: each one changes the data, saves it, and returns a plain result.
   The result is { ok } and, when there is something to show: error (why the change was refused), restore (the text the field should show again),
   shrunk (setKeepDays: older entries were merged), count (addOffDays: how many days were added).
   Typing in a name field saves without telling the screen to redraw (a redraw would take the cursor away); choices, boxes and buttons commit, which redraws.
   The off-day functions are also used by the Log, which has a button to mark a day off and one to remove an off day. */
const dupCategory = dup => "A category named “" + dup.name + "” already exists. Category names must be different.";

/* ---- preferences */
export function setWeekStart(n) { state.settings.weekStart = +n; commit(); }
/* csv is the weekend days as numbers, e.g. "5,6". */
export function setWeekend(csv) { state.settings.weekend = String(csv).split(",").map(Number); commit(); }
export function setRollover(hour) { state.settings.rollover = +hour; commit(); }
export function setTimeFormat(fmt) { state.settings.timeFormat = fmt === "24h" ? "24h" : "12h"; commit(); }
export function setDateFormat(fmt) { state.settings.dateFormat = fmt === "long" ? "long" : "short"; commit(); }
export function setGraceMax(n) { state.settings.grace.max = +n; commit(); }
/* Minutes of inactivity before the reflections/notes vault locks automatically. */
export function setIdleMinutes(n) { state.settings.lockMins = +n; commit(); }
/* How many days timer entries keep their start times; older ones are merged into one total per day. shrunk says whether the number went down. */
export function setSleep(field, value) {
    if (!["start", "end", "on"].includes(field)) { return; }
    state.settings.sleep = Object.assign({ start: "01:00", end: "09:00", on: true, active: null }, state.settings.sleep);
    state.settings.sleep[field] = value;
    commit();
}
export function setKeepDays(days) {
    const before = state.settings.keepDays || 30;
    state.settings.keepDays = +days;
    compactEntries();
    commit();
    return { ok: true, shrunk: +days < before };
}
export function setCoachTone(tone) { state.profile.tone = tone; commit(); }
export function toggleCoach() { state.settings.coachOn = state.settings.coachOn === false; commit(); }
export function setPrompts(on) { state.settings.prompts = on; commit(); }
export function setNotifications(on) { state.settings.notify = on; commit(); }
export function setAvatarSize(size) {
    state.settings.avatarSize = ["small", "medium", "large"].includes(size) ? size : "medium";
    commit();
}
export function pauseScienceNotes(days) {
    state.settings.scienceNotesPausedUntil = computeSciencePauseUntil(days);
    commit();
    return { ok: true, until: state.settings.scienceNotesPausedUntil };
}
export function resumeScienceNotes() {
    state.settings.scienceNotesPausedUntil = null;
    commit();
    return { ok: true };
}
export function markSingleScienceNoteRead(paperId) {
    state.settings.scienceNoteState = markScienceNoteRead(state.settings.scienceNoteState, paperId, TODAY());
    save();
    return { ok: true };
}
export function snoozeSingleScienceNote(paperId, days = null) {
    const res = snoozeScienceNote(state.settings.scienceNoteState, paperId, { days });
    state.settings.scienceNoteState = res.nextState;
    commit();
    return { ok: true, until: res.until, days: res.days };
}
export function resumeSingleScienceNote(paperId) {
    if (state.settings.scienceNoteState && state.settings.scienceNoteState[paperId]) {
        const next = { ...state.settings.scienceNoteState };
        next[paperId] = { ...next[paperId], pausedUntil: null };
        state.settings.scienceNoteState = next;
    }
    commit();
    return { ok: true };
}
export function resumeAllSingleScienceNotes() {
    if (state.settings.scienceNoteState) {
        const next = {};
        for (const [id, entry] of Object.entries(state.settings.scienceNoteState)) {
            next[id] = { ...entry, pausedUntil: null };
        }
        state.settings.scienceNoteState = next;
    }
    state.settings.scienceNotesPausedUntil = null;
    commit();
    return { ok: true };
}
export function setPlanPref(key, value) {
    const cur = normalizePlanPrefs(state.settings.planPrefs);
    if (Object.prototype.hasOwnProperty.call(PLAN_LIMIT_OPTIONS, key)) {
        const n = Number(value);
        const allowed = PLAN_LIMIT_OPTIONS[key];
        state.settings.planPrefs = { ...cur, [key]: allowed.includes(n) ? n : PLAN_LIMIT_DEFAULTS[key] };
        commit();
        return { ok: true, value: state.settings.planPrefs[key] };
    }
    if (key === "retentionNoiseDays" || key === "retentionClosedDays") {
        const n = Number(value);
        state.settings.planPrefs = { ...cur, [key]: RETENTION_DAY_OPTIONS.includes(n) ? n : 0 };
        commit();
        return { ok: true, value: state.settings.planPrefs[key] };
    }
    return { ok: false, error: `Unknown plan preference: ${key}` };
}
export function pruneExpiredRecords(today = TODAY()) {
    const preview = findExpiredRecords(state, state.settings.planPrefs, today);
    if (!preview.total) {
        return { ok: true, removed: preview.counts, total: 0 };
    }
    if (preview.counts.notifications > 0) {
        const drop = new Set(preview.notifications);
        state.notifications = (state.notifications || []).filter(n => !drop.has(n));
    }
    if (preview.counts.adjLog > 0) {
        const drop = new Set(preview.adjLog);
        state.adjLog = (state.adjLog || []).filter(entry => !drop.has(entry));
    }
    if (preview.counts.completedTasks > 0) {
        const drop = new Set(preview.completedTasks);
        state.tasks = (state.tasks || []).filter(t => !drop.has(t));
    }
    if (preview.counts.closedPromises > 0) {
        const drop = new Set(preview.closedPromises);
        state.promises = (state.promises || []).filter(p => !drop.has(p));
    }
    commit();
    return { ok: true, removed: preview.counts, total: preview.total };
}
export function setPalacePref(key, value) {
    const cur = state.settings.palacePrefs || { showRoutePath: true, showLegend: true, showDiscoverShelf: true, useIllustratedBackdrop: true, recallScope: "all", localeStyle: "bn-roman", homePalaceId: null };
    if (key === "showRoutePath" || key === "showLegend" || key === "showDiscoverShelf" || key === "useIllustratedBackdrop") {
        state.settings.palacePrefs = { ...cur, [key]: Boolean(value) };
        commit();
        return { ok: true };
    }
    if (key === "homePalaceId") {
        const nextId = value ? String(value).trim() : null;
        state.settings.palacePrefs = { ...cur, homePalaceId: nextId };
        commit();
        return { ok: true };
    }
    if (key === "recallScope") {
        state.settings.palacePrefs = { ...cur, recallScope: value === "active" ? "active" : "all" };
        commit();
        return { ok: true };
    }
    if (key === "localeStyle") {
        const nextStyle = ["bn-roman", "bn", "en"].includes(value) ? value : "bn-roman";
        state.settings.palacePrefs = { ...cur, localeStyle: nextStyle };
        commit();
        return { ok: true };
    }
    if (key === "maxPalaces") {
        const parsed = Number(value);
        const nextMax = ALLOWED_MAX_PALACES.includes(parsed) ? parsed : ALLOWED_MAX_PALACES[0];
        state.settings.palacePrefs = { ...cur, maxPalaces: nextMax };
        commit();
        return { ok: true, value: nextMax };
    }
    if (key === "maxZonesPerPalace") {
        const parsed = Number(value);
        const nextMax = ALLOWED_MAX_ZONES_PER_PALACE.includes(parsed) ? parsed : 12;
        state.settings.palacePrefs = { ...cur, maxZonesPerPalace: nextMax };
        commit();
        return { ok: true, value: nextMax };
    }
    if (key === "maxShelves") {
        const parsed = Number(value);
        const nextMax = ALLOWED_MAX_SHELVES.includes(parsed) ? parsed : 10;
        state.settings.palacePrefs = { ...cur, maxShelves: nextMax };
        commit();
        return { ok: true, value: nextMax };
    }
    return { ok: false };
}

export function setVoicePref(key, value) {
    const cur = { ...DEFAULT_VOICE_SETTINGS, ...(state.settings.voice || {}) };
    if (key === "engine") {
        const next = VOICE_ENGINES.includes(value) ? value : DEFAULT_VOICE_SETTINGS.engine;
        state.settings.voice = { ...cur, engine: next };
        commit();
        return { ok: true, value: next };
    }
    if (key === "lang") {
        const next = value === null || value === "" ? null : (normalizeVoiceLangCode(value) || null);
        state.settings.voice = { ...cur, lang: next };
        commit();
        return { ok: true, value: next };
    }
    if (key === "enabledLangs") {
        const next = normalizeEnabledVoiceLangs(value);
        state.settings.voice = { ...cur, enabledLangs: next };
        commit();
        return { ok: true, value: next };
    }
    if (key === "autoDetectInstalled") {
        const next = Boolean(value);
        state.settings.voice = { ...cur, autoDetectInstalled: next };
        commit();
        return { ok: true, value: next };
    }
    return { ok: false };
}

export function setLifePhase(label) {
    const v = String(label || "").trim().slice(0, 60);
    if (v) { state.settings.lifePhase = v; }
    else { delete state.settings.lifePhase; }
    commit();
}
/* field: theme (auto/light/dark), accent (moss/ocean/plum/terracotta/slate), contrast and patterns and dyslexic (on or off), motion (a word), text (a size in percent). */
export function setAccessibility(field, value) {
    if (!["theme", "surface", "accent", "contrast", "motion", "text", "patterns", "dyslexic"].includes(field)) { return { ok: false }; }
    state.settings.a11y = state.settings.a11y || {};
    state.settings.a11y[field] = field === "text" ? +value : value;
    commit();
    return { ok: true };
}

/* ---- holidays. kind is "country" (the current country) or "home". */
export function setPlace(kind, code) {
    state.settings.place = state.settings.place || {};
    state.settings.place[kind] = code;
    commit();
}
/* key is "<country>|<holiday>". A holiday that is switched off is remembered; switching it on forgets it. */
export function setHolidayOn(key, on) {
    state.settings.holOff = state.settings.holOff || {};
    if (on) { delete state.settings.holOff[key]; }
    else { state.settings.holOff[key] = 1; }
    commit();
}
/* key is "<country>|<holiday>|<year>": a date typed for a holiday that moves with the moon. A date in another year, or none, removes it. */
export function setHolidayDate(key, value) {
    const [code, id, y] = key.split("|");
    state.settings.holOverride = state.settings.holOverride || {};
    const k = code + "|" + id + "|" + y;
    if (value && value.slice(0, 4) === y) { state.settings.holOverride[k] = value; }
    else { delete state.settings.holOverride[k]; }
    commit();
}

/* ---- times of day: the name or the start of one period. The periods follow each other with no gaps or overlaps, so changing a start also moves the previous end. */
export function setPeriodField(index, field, text) {
    const idx = +index, p = state.periods[idx], v = String(text).trim();
    if (!p) { return { ok: false }; }
    if (field === "name") {
        const err = periodNameError(idx, v);
        if (err) { return { ok: false, error: err, restore: p.name }; }
        p.name = v;
        commit();
        return { ok: true };
    }
    if (field === "from") {
        const err = periodStartError(idx, v);
        if (err) { return { ok: false, error: err, restore: p.from }; }
        p.from = v;
        fixTo();
        commit();
        return { ok: true };
    }
    return { ok: false };
}

/* ---- categories */
export function setCategoryIcon(id, icon) {
    const c = state.cats.find(x => x.id === id);
    if (!c) { return { ok: false }; }
    c.icon = icon;
    commit();
    return { ok: true };
}
/* field: name (must be there and unused) or color. */
export function setCategoryField(id, field, text) {
    const c = state.cats.find(x => x.id === id);
    if (!c) { return { ok: false }; }
    if (field === "name") {
        const v = String(text).trim();
        if (!v) { return { ok: false, error: "A category needs a name.", restore: c.name }; }
        const dup = catNameTaken(v, c.id);
        if (dup) { return { ok: false, error: dupCategory(dup), restore: c.name }; }
        c.name = v;
    }
    else { c.color = safeColor(text, c.color); }
    save();
    return { ok: true };
}

export function addCategory(name) {
    const v = String(name).trim();
    if (!v) { return { ok: false, error: "Enter a name for the category." }; }
    const dup = catNameTaken(v);
    if (dup) { return { ok: false, error: dupCategory(dup) }; }
    state.cats.push({ id: "c" + Date.now().toString(36), name: v, color: PAL[state.cats.length % PAL.length], icon: "📁" });
    commit();
    return { ok: true };
}
/* There is always at least one category. */
export const canDeleteCategory = () => state.cats.length >= 2;
/* The habits of a deleted category move to the first category that is left. */
export function deleteCategory(id) {
    if (!canDeleteCategory()) { return { ok: false }; }
    const keep = state.cats.find(c => c.id !== id).id;
    state.habits.forEach(h => {
        if (h.cat === id) { h.cat = keep; }
    });
    state.cats = state.cats.filter(c => c.id !== id);
    commit();
    return { ok: true };
}
/* A daily limit in minutes for a category; no number, or zero or less, removes the limit. */
export function setBudget(categoryId, text) {
    state.settings.budgets = state.settings.budgets || {};
    const v = parseFloat(text);
    if (v > 0) { state.settings.budgets[categoryId] = v; }
    else { delete state.settings.budgets[categoryId]; }
    commit();
}

/* ---- off days. kind is "off" (a personal off-day) or "holiday". */
/* From the first date to the last (the same date for one day). Up to 31 days, within the next year. */
export function addOffDays(first, last, kind, name) {
    const problem = !first ? "Pick a date." : !last ? "Pick an end date." : last < first ? "The end date must be after the start date." : last > addDays(TODAY(), 366) ? "Pick dates within the next year." : dayDiff(first, last) + 1 > 31 ? "A range can be up to 31 days." : "";
    if (problem) { return { ok: false, error: problem }; }
    const days = span(first, last);
    days.forEach(x => setOffDay(x, kind, name));
    commit();
    return { ok: true, count: days.length };
}
export function removeOffDay(date) { setOffDay(date, null); commit(); }
/* The Log's button: make a day a personal off-day, or a working day again. */
export function toggleOffDay(date) { setOffDay(date, manualOff(date) ? null : "off", ""); commit(); }
/* Today screen preferences: sort order and active category filter. */
export function setTodaySort(sort) { (state.settings.today ||= { sort: "smart", cat: "" }).sort = sort; commit(); }
export function setTodayCategory(cat) { (state.settings.today ||= { sort: "smart", cat: "" }).cat = cat; commit(); }

export function setQuietHours(field, value) {
    if (!["enabled", "start", "end"].includes(field)) { return { ok: false }; }
    state.settings.quietHours = Object.assign(
        { enabled: false, start: "22:00", end: "07:00" },
        state.settings.quietHours
    );
    state.settings.quietHours[field] = field === "enabled" ? Boolean(value) : String(value || "");
    commit();
    return { ok: true };
}

