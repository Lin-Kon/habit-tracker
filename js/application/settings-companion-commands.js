/* settings-companion-commands.js: Companion, intensity, narrative, onboarding, unlock,
   presence, recommendation, support-preference, mentor-outcome, and self-discovery commands.
   Re-exported by settings-commands.js for backward compatibility. */

import { state } from "#domain/state.js";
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
import { commit } from "./commit.js";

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
