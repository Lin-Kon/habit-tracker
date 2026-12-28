import { state } from "#domain/state.js";
import { save } from "#domain/core.js";
import { ALLOWED_MAX_PALACES } from "#domain/memory-palace.js";
import { catNameTaken, safeColor, PAL } from "#domain/habits.js";
import { manualOff } from "#domain/holidays.js";
import { setOffDay, periodNameError, periodStartError, fixTo } from "#domain/schedule-rules.js";
import { compactEntries } from "#domain/stats.js";
import { DEFAULT_INTENSITY, INTENSITY_TIERS, normalizeIntensity } from "#domain/intensity.js";
import { normalizeMentorBoundaries, resetMentorBoundaries } from "#domain/mentor-silence.js";
import { NARRATIVE_MENTOR_IDS, normalizeNarrativeState } from "#domain/narrative-mentors.js";
import { ONBOARDING_BEAT_IDS, normalizeOnboardingNarrativeState } from "#domain/onboarding-beats.js";
import {
    DEFAULT_FRIEND_ID,
    DEFAULT_MENTOR_ID,
    computeCompanionPoints,
    evaluateCompanionUnlocks,
    normalizeCompanionUnlockState,
    recordCompanionBond,
} from "#domain/companion-unlocks.js";
import { normalizePresenceState } from "#domain/mentor-presence.js";
import { RECOMMENDATION_CATALOG, normalizeRecommendationPrefs } from "#domain/mentor-recommendations.js";
import {
    CATALOG_STATUSES,
    buildDiscoverCatalogEntry,
    normalizeCatalogItem,
    normalizeDiscoverCatalog,
    normalizeHistoryEntry,
} from "#domain/discover-catalog.js";
import { makeSampleDiscoverCatalog } from "#domain/sample/discover-sample.js";
import {
    applySupportFeedback,
    normalizeSupportModel,
    overrideSupportAxis,
    resetSupportModel,
} from "#domain/support-preferences.js";
import { recordMentorOutcomeEvent, resetMentorOutcomes } from "#domain/mentor-outcomes.js";
import {
    addExperimentObservation,
    createExperiment,
    deleteExperiment,
    normalizeObservationPrefs,
    setExperimentLearning,
} from "#domain/self-discovery.js";
import { TODAY, addDays, dayDiff, span } from "#domain/time-math.js";
import { PLAN_LIMIT_DEFAULTS, PLAN_LIMIT_OPTIONS, RETENTION_DAY_OPTIONS, findExpiredRecords, normalizePlanPrefs } from "#domain/plan-agenda.js";
import { computeSciencePauseUntil, markScienceNoteRead, snoozeScienceNote } from "#domain/science-notes.js";
import { commit } from "./commit.js";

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
        return { ok: true };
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

export function setPresencePaused(paused) {
    state.settings.presencePaused = Boolean(paused);
    commit();
    return { ok: true, paused: state.settings.presencePaused };
}

/* ---- guidance intensity calibration (ENGAGE-002). Does not erase lifetime history. */
export function setGuidanceIntensity(tier, { force = false } = {}) {
    if (!INTENSITY_TIERS.includes(tier)) {
        return { ok: false, error: `Unknown intensity tier: ${tier}` };
    }
    const cur = normalizeIntensity(state.settings);
    if (cur.locked && !force) {
        return { ok: false, error: "Guidance intensity is locked. Unlock it in Settings to change tiers.", state: cur };
    }
    state.settings.guidanceIntensity = {
        tier,
        locked: cur.locked,
        updatedAt: new Date().toISOString(),
    };
    commit();
    return { ok: true, state: { ...state.settings.guidanceIntensity } };
}

export function setGuidanceIntensityLocked(locked) {
    const cur = normalizeIntensity(state.settings);
    state.settings.guidanceIntensity = {
        ...cur,
        locked: Boolean(locked),
        updatedAt: new Date().toISOString(),
    };
    commit();
    return { ok: true, locked: state.settings.guidanceIntensity.locked, state: { ...state.settings.guidanceIntensity } };
}

export function resetGuidanceIntensity() {
    state.settings.guidanceIntensity = {
        tier: DEFAULT_INTENSITY,
        locked: false,
        updatedAt: new Date().toISOString(),
    };
    commit();
    return { ok: true, state: { ...state.settings.guidanceIntensity } };
}

/* ---- mentor familiarity & deliberate silence boundaries (MENTOR-002) */
export function setMentorBoundaries(patch = {}) {
    const cur = normalizeMentorBoundaries(state.settings.mentorBoundaries);
    state.settings.mentorBoundaries = normalizeMentorBoundaries({ ...cur, ...patch });
    commit();
    return { ok: true, boundaries: { ...state.settings.mentorBoundaries } };
}

export function resetMentorBoundariesState() {
    state.settings.mentorBoundaries = resetMentorBoundaries();
    commit();
    return { ok: true, boundaries: { ...state.settings.mentorBoundaries } };
}

/* ---- narrative mode personas & opt-out toggle (MENTOR-003) */
export function setNarrativeMode(enabled) {
    const cur = normalizeNarrativeState(state.settings.narrative, NARRATIVE_MENTOR_IDS);
    state.settings.narrative = { ...cur, enabled: Boolean(enabled) };
    commit();
    return { ok: true, narrative: { ...state.settings.narrative } };
}

export function selectNarrativeMentor(personaId, unlockedIds = NARRATIVE_MENTOR_IDS) {
    const allowed = new Set(["companion", ...(Array.isArray(unlockedIds) ? unlockedIds : [])]);
    if (!allowed.has(personaId)) {
        return { ok: false, error: "This mentor persona is not unlocked yet." };
    }
    const cur = normalizeNarrativeState(state.settings.narrative, [...allowed]);
    state.settings.narrative = { ...cur, selectedPersona: personaId };
    commit();
    return { ok: true, narrative: { ...state.settings.narrative } };
}

/* ---- trigger-based first-week onboarding narrative beats (MENTOR-005) */
export function setOnboardingNarrativeMuted(muted) {
    const cur = normalizeOnboardingNarrativeState(state.settings.onboardingNarrative);
    state.settings.onboardingNarrative = { ...cur, muted: Boolean(muted) };
    commit();
    return { ok: true, onboardingNarrative: { ...state.settings.onboardingNarrative } };
}

export function skipOnboardingBeat(beatId) {
    if (!ONBOARDING_BEAT_IDS.includes(beatId)) {
        return { ok: false, error: `Unknown onboarding beat: ${beatId}` };
    }
    const cur = normalizeOnboardingNarrativeState(state.settings.onboardingNarrative);
    const skippedBeatIds = cur.skippedBeatIds.includes(beatId)
        ? cur.skippedBeatIds
        : [...cur.skippedBeatIds, beatId];
    state.settings.onboardingNarrative = { ...cur, skippedBeatIds };
    commit();
    return { ok: true, onboardingNarrative: { ...state.settings.onboardingNarrative } };
}

export function markOnboardingBeatSeen(beatId) {
    if (!ONBOARDING_BEAT_IDS.includes(beatId)) {
        return { ok: false, error: `Unknown onboarding beat: ${beatId}` };
    }
    const cur = normalizeOnboardingNarrativeState(state.settings.onboardingNarrative);
    const seenBeatIds = cur.seenBeatIds.includes(beatId)
        ? cur.seenBeatIds
        : [...cur.seenBeatIds, beatId];
    state.settings.onboardingNarrative = { ...cur, seenBeatIds };
    commit();
    return { ok: true, onboardingNarrative: { ...state.settings.onboardingNarrative } };
}

export function resetOnboardingNarrative() {
    state.settings.onboardingNarrative = normalizeOnboardingNarrativeState({
        muted: false,
        skippedBeatIds: [],
        seenBeatIds: [],
    });
    commit();
    return { ok: true, onboardingNarrative: { ...state.settings.onboardingNarrative } };
}

/* ---- effort-based mentor & friend companion unlocks (MENTOR-006) */
export function selectUnlockedCompanion(kind, id) {
    const pts = computeCompanionPoints(state);
    const evalRes = evaluateCompanionUnlocks(pts, state.settings.companionUnlocks);
    const cur = normalizeCompanionUnlockState(state.settings.companionUnlocks);
    const isMentor = kind === "mentor";
    const allowedIds = isMentor ? evalRes.unlockedMentorIds : evalRes.unlockedFriendIds;
    const isDefault = id === (isMentor ? DEFAULT_MENTOR_ID : DEFAULT_FRIEND_ID);

    if (!isDefault && !allowedIds.includes(id)) {
        return { ok: false, error: "This companion is still locked. Keep logging habits or keeping promises to unlock it." };
    }

    const unlockedIds = [...new Set([...cur.unlockedIds, ...evalRes.unlockedIds])];
    state.settings.companionUnlocks = {
        ...cur,
        unlockedIds,
        selectedMentorId: isMentor ? id : cur.selectedMentorId,
        selectedFriendId: isMentor ? cur.selectedFriendId : id,
    };
    if (isMentor) {
        const nav = normalizeNarrativeState(state.settings.narrative, evalRes.unlockedMentorIds);
        state.settings.narrative = { ...nav, selectedPersona: id };
    } else {
        state.settings.selectedFriendId = id;
    }
    commit();
    return { ok: true, companionUnlocks: { ...state.settings.companionUnlocks } };
}

export function recordCompanionInteraction(companionId, boost = 0.25) {
    const pts = computeCompanionPoints(state);
    const evalRes = evaluateCompanionUnlocks(pts, state.settings.companionUnlocks);
    const updated = recordCompanionBond(
        { ...normalizeCompanionUnlockState(state.settings.companionUnlocks), unlockedIds: evalRes.unlockedIds },
        companionId,
        boost
    );
    state.settings.companionUnlocks = updated;
    commit();
    return { ok: true, companionUnlocks: { ...updated } };
}

/* ---- mentor visual presence growth controls (MENTOR-008). Never erases bond data. */
export function setMentorPresencePaused(paused, currentStageId = null) {
    const cur = normalizePresenceState(state.settings.mentorPresence);
    state.settings.mentorPresence = normalizePresenceState({
        ...cur,
        paused: Boolean(paused),
        pausedAtStage: paused ? currentStageId : null,
    });
    commit();
    return { ok: true, mentorPresence: { ...state.settings.mentorPresence } };
}

export function resetMentorPresenceExpression(currentCloseness = 1) {
    const offset = Math.max(0, Math.min(9, (Number(currentCloseness) || 1) - 1));
    state.settings.mentorPresence = normalizePresenceState({
        paused: false,
        pausedAtStage: null,
        resetOffset: offset,
    });
    commit();
    return { ok: true, mentorPresence: { ...state.settings.mentorPresence } };
}

export function restoreMentorPresenceExpression() {
    state.settings.mentorPresence = normalizePresenceState({
        paused: false,
        pausedAtStage: null,
        resetOffset: 0,
    });
    commit();
    return { ok: true, mentorPresence: { ...state.settings.mentorPresence } };
}

/* ---- mentor-shaped interest & learning recommendations (MENTOR-009) */
export function setRecommendationInterests(text) {
    const cur = normalizeRecommendationPrefs(state.settings.mentorRecommendations);
    state.settings.mentorRecommendations = normalizeRecommendationPrefs({
        ...cur,
        interestsText: String(text || ""),
    });
    commit();
    return { ok: true, prefs: { ...state.settings.mentorRecommendations } };
}

export function dismissRecommendation(id) {
    if (!RECOMMENDATION_CATALOG.some(r => r.id === id)) {
        return { ok: false, error: `Unknown recommendation: ${id}` };
    }
    const cur = normalizeRecommendationPrefs(state.settings.mentorRecommendations);
    state.settings.mentorRecommendations = {
        ...cur,
        dismissedIds: [...new Set([...cur.dismissedIds, id])],
    };
    commit();
    return { ok: true, prefs: { ...state.settings.mentorRecommendations } };
}

export function restoreDismissedRecommendations() {
    const cur = normalizeRecommendationPrefs(state.settings.mentorRecommendations);
    state.settings.mentorRecommendations = { ...cur, dismissedIds: [] };
    commit();
    return { ok: true, prefs: { ...state.settings.mentorRecommendations } };
}

export function toggleSavedRecommendation(id) {
    if (!RECOMMENDATION_CATALOG.some(r => r.id === id)) {
        return { ok: false, error: `Unknown recommendation: ${id}` };
    }
    const cur = normalizeRecommendationPrefs(state.settings.mentorRecommendations);
    const exists = cur.savedIds.includes(id);
    const savedIds = exists ? cur.savedIds.filter(x => x !== id) : [...cur.savedIds, id];
    state.settings.mentorRecommendations = { ...cur, savedIds };
    commit();
    return { ok: true, saved: !exists, prefs: { ...state.settings.mentorRecommendations } };
}

export function setRecommendationTopicCorrection(topic, mode) {
    const cleanTopic = String(topic || "").trim().toLowerCase();
    if (!cleanTopic) { return { ok: false }; }
    const cur = normalizeRecommendationPrefs(state.settings.mentorRecommendations);
    let boosted = cur.boostedTopics.filter(t => t !== cleanTopic);
    let muted = cur.mutedTopics.filter(t => t !== cleanTopic);
    if (mode === "boost") { boosted = [...boosted, cleanTopic]; }
    else if (mode === "mute") { muted = [...muted, cleanTopic]; }
    state.settings.mentorRecommendations = { ...cur, boostedTopics: boosted, mutedTopics: muted };
    commit();
    return { ok: true, prefs: { ...state.settings.mentorRecommendations } };
}

/* ---- correctable local support-preference model (COACH-003) */
export function setSupportAxisOverride(axis, choice) {
    state.settings.supportPreferences = overrideSupportAxis(state.settings.supportPreferences, axis, choice);
    commit();
    return { ok: true, supportPreferences: state.settings.supportPreferences };
}

export function recordSupportFeedback(axis, delta, note = "") {
    state.settings.supportPreferences = applySupportFeedback(state.settings.supportPreferences, {
        axis,
        delta,
        source: "feedback",
        note,
    });
    commit();
    return { ok: true, supportPreferences: state.settings.supportPreferences };
}

export function answerSupportCalibration(questionId, axis, choice, delta) {
    const updated = applySupportFeedback(state.settings.supportPreferences, {
        axis,
        delta,
        source: "calibration",
        note: choice,
    });
    const norm = normalizeSupportModel(updated);
    norm.calibrationAnswers[questionId] = choice;
    state.settings.supportPreferences = norm;
    commit();
    return { ok: true, supportPreferences: state.settings.supportPreferences };
}

export function resetSupportPreferences() {
    state.settings.supportPreferences = resetSupportModel();
    commit();
    return { ok: true, supportPreferences: state.settings.supportPreferences };
}

/* ---- local user-centered mentor usefulness outcomes (COACH-004) */
export function logMentorOutcome(event) {
    state.settings.mentorOutcomes = recordMentorOutcomeEvent(state.settings.mentorOutcomes, event);
    commit();
    return { ok: true, mentorOutcomes: state.settings.mentorOutcomes };
}

export function resetMentorOutcomesState() {
    state.settings.mentorOutcomes = resetMentorOutcomes();
    commit();
    return { ok: true, mentorOutcomes: state.settings.mentorOutcomes };
}

/* ---- self-discovery experiments (DISC-001) & pattern observations (DISC-002) */
export function addDiscoveryExperiment(question, idea = "") {
    const res = createExperiment(state.experiments, { question, idea });
    if (!res.ok) { return res; }
    state.experiments = res.list;
    commit();
    return { ok: true, experiment: res.experiment };
}

export function logDiscoveryObservation(experimentId, text, energy = "", date = "") {
    const res = addExperimentObservation(state.experiments, experimentId, { text, energy, date });
    if (!res.ok) { return res; }
    state.experiments = res.list;
    commit();
    return { ok: true };
}

export function updateDiscoveryLearning(experimentId, learning, status) {
    const res = setExperimentLearning(state.experiments, experimentId, { learning, status });
    if (!res.ok) { return res; }
    state.experiments = res.list;
    commit();
    return { ok: true };
}

export function removeDiscoveryExperiment(experimentId) {
    state.experiments = deleteExperiment(state.experiments, experimentId);
    commit();
    return { ok: true };
}

export function dismissPatternObservation(obsId) {
    const cur = normalizeObservationPrefs(state.settings.observationPrefs);
    state.settings.observationPrefs = {
        ...cur,
        dismissedIds: [...new Set([...cur.dismissedIds, String(obsId || "")].filter(Boolean))],
    };
    commit();
    return { ok: true };
}

export function correctPatternObservation(obsId, note) {
    const cur = normalizeObservationPrefs(state.settings.observationPrefs);
    const corrections = { ...cur.corrections };
    const clean = String(note || "").trim().slice(0, 200);
    if (clean) { corrections[obsId] = clean; }
    else { delete corrections[obsId]; }
    state.settings.observationPrefs = { ...cur, corrections };
    commit();
    return { ok: true };
}

export function restorePatternObservations() {
    const cur = normalizeObservationPrefs(state.settings.observationPrefs);
    state.settings.observationPrefs = { ...cur, dismissedIds: [] };
    commit();
    return { ok: true };
}

/* ---- custom Memory Palace SVG templates */
export function addCustomSvgTemplate(template) {
    if (!template || typeof template !== "object" || !template.id) {
        return { ok: false, error: "Invalid custom SVG template." };
    }
    const existing = Array.isArray(state.settings.customSvgTemplates) ? state.settings.customSvgTemplates : [];
    state.settings.customSvgTemplates = [template, ...existing.filter(t => t && t.id !== template.id)];
    commit();
    return { ok: true, template };
}

export function removeCustomSvgTemplate(id) {
    const cleanId = String(id || "").trim();
    if (!cleanId) {
        return { ok: false, error: "Template id is required." };
    }
    const existing = Array.isArray(state.settings.customSvgTemplates) ? state.settings.customSvgTemplates : [];
    state.settings.customSvgTemplates = existing.filter(t => t && t.id !== cleanId);
    commit();
    return { ok: true };
}

/* ---- Discover unified library catalog (Admin dev seeder & habit links) */
const VALID_CATALOG_STATUS = new Set(CATALOG_STATUSES.map(s => s.id));

export function addDiscoverCatalogItem(input = {}) {
    const cur = normalizeDiscoverCatalog(state.settings.discoverCatalog);
    const ids = new Set(cur.map(it => it.id));
    const res = buildDiscoverCatalogEntry(input, ids);
    if (!res.ok) { return res; }
    state.settings.discoverCatalog = [res.item, ...cur];
    commit();
    return { ok: true, item: res.item };
}

export function updateDiscoverCatalogItem(id, patch = {}) {
    const cleanId = String(id || "").trim();
    if (!cleanId) { return { ok: false, error: "Item id is required." }; }
    const cur = normalizeDiscoverCatalog(state.settings.discoverCatalog);
    let found = false;
    state.settings.discoverCatalog = cur.map(it => {
        if (it.id !== cleanId) { return it; }
        found = true;
        return normalizeCatalogItem({
            ...it,
            type: patch.type !== undefined ? patch.type : it.type,
            title: patch.title !== undefined ? patch.title : it.title,
            creator: patch.creator !== undefined ? patch.creator : it.creator,
            summary: patch.summary !== undefined ? patch.summary : it.summary,
            tags: patch.tags !== undefined ? patch.tags : it.tags,
            status: VALID_CATALOG_STATUS.has(patch.status) ? patch.status : it.status,
            progress: patch.progress !== undefined ? patch.progress : it.progress,
            linkedHabitId: patch.linkedHabitId !== undefined ? patch.linkedHabitId : it.linkedHabitId,
            linkedGoalId: patch.linkedGoalId !== undefined ? patch.linkedGoalId : it.linkedGoalId,
            url: patch.url !== undefined ? patch.url : it.url,
            thumbnailUrl: patch.thumbnailUrl !== undefined ? patch.thumbnailUrl : it.thumbnailUrl,
            videoId: patch.videoId !== undefined ? patch.videoId : it.videoId,
            year: patch.year !== undefined ? patch.year : it.year,
            siteName: patch.siteName !== undefined ? patch.siteName : it.siteName,
            rating: patch.rating !== undefined ? patch.rating : it.rating,
            notes: patch.notes !== undefined ? patch.notes : it.notes,
            history: patch.history !== undefined ? patch.history : it.history,
        }) || it;
    });
    if (!found) { return { ok: false, error: "Catalog item not found." }; }
    commit();
    return { ok: true };
}

export function addDiscoverCatalogHistory(id, entryInput = {}) {
    const cleanId = String(id || "").trim();
    if (!cleanId) { return { ok: false, error: "Item id is required." }; }
    const entry = normalizeHistoryEntry({
        date: entryInput.date || TODAY(),
        note: entryInput.note || "",
        progress: entryInput.progress || "",
        id: `hist_${Math.random().toString(36).slice(2, 9)}`,
    });
    if (!entry) { return { ok: false, error: "Add a note or progress milestone." }; }
    const cur = normalizeDiscoverCatalog(state.settings.discoverCatalog);
    let found = false;
    state.settings.discoverCatalog = cur.map(it => {
        if (it.id !== cleanId) { return it; }
        found = true;
        const nextHistory = [entry, ...(Array.isArray(it.history) ? it.history : [])].slice(0, 100);
        return normalizeCatalogItem({
            ...it,
            progress: entry.progress || it.progress,
            history: nextHistory,
        }) || it;
    });
    if (!found) { return { ok: false, error: "Catalog item not found." }; }
    commit();
    return { ok: true, entry };
}

export function removeDiscoverCatalogHistory(id, entryId) {
    const cleanId = String(id || "").trim();
    const cleanEntryId = String(entryId || "").trim();
    if (!cleanId || !cleanEntryId) { return { ok: false, error: "Item and entry ids are required." }; }
    const cur = normalizeDiscoverCatalog(state.settings.discoverCatalog);
    let found = false;
    state.settings.discoverCatalog = cur.map(it => {
        if (it.id !== cleanId) { return it; }
        found = true;
        const nextHistory = (Array.isArray(it.history) ? it.history : []).filter(e => e.id !== cleanEntryId);
        return normalizeCatalogItem({ ...it, history: nextHistory }) || it;
    });
    if (!found) { return { ok: false, error: "Catalog item not found." }; }
    commit();
    return { ok: true };
}

export function removeDiscoverCatalogItem(id) {
    const cleanId = String(id || "").trim();
    const cur = normalizeDiscoverCatalog(state.settings.discoverCatalog);
    state.settings.discoverCatalog = cur.filter(it => it.id !== cleanId);
    commit();
    return { ok: true };
}

export function resetDiscoverCatalog() {
    state.settings.discoverCatalog = makeSampleDiscoverCatalog(state.habits || [], state.goals || []);
    commit();
    return { ok: true };
}

export function setDiscoverPref(key, value) {
    const cur = state.settings.discoverPrefs || { liveLookupEnabled: false, provider: "open-library-wikipedia", ogProxyUrl: "" };
    if (key === "liveLookupEnabled") {
        state.settings.discoverPrefs = { ...cur, liveLookupEnabled: Boolean(value) };
        commit();
        return { ok: true, state: state.settings.discoverPrefs };
    }
    if (key === "provider") {
        const next = value === "open-library-wikipedia" ? "open-library-wikipedia" : "offline-sample";
        state.settings.discoverPrefs = { ...cur, provider: next };
        commit();
        return { ok: true, state: state.settings.discoverPrefs };
    }
    if (key === "ogProxyUrl") {
        const raw = String(value || "").trim();
        if (!raw) {
            state.settings.discoverPrefs = { ...cur, ogProxyUrl: "" };
            commit();
            return { ok: true, state: state.settings.discoverPrefs };
        }
        try {
            const parsed = new URL(raw);
            if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
                return { ok: false, error: "Proxy URL must start with http:// or https://." };
            }
            const clean = parsed.href.replace(/\/+$/, "");
            state.settings.discoverPrefs = { ...cur, ogProxyUrl: clean };
            commit();
            return { ok: true, state: state.settings.discoverPrefs };
        } catch {
            return { ok: false, error: "Invalid proxy URL." };
        }
    }
    return { ok: false };
}
