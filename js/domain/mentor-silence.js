/* mentor-silence.js: Adaptive mentor familiarity and deliberate silence without changing core identity (MENTOR-002).
   Pure, browser-free domain module. Lets the mentor step back when the user is in flow,
   and lets users inspect or reset retained boundaries and persona preferences. */

export const DEFAULT_MENTOR_BOUNDARIES = {
    deliberateSilence: true,
    quietWhenInFlow: true,
    silenceThreshold: 0.85,
    maxPromptsPerDay: 2,
};

const FAMILIARITY_STAGES = [
    { min: 8, stage: 4, label: "Trusted confidant", note: "Speaks concisely with shared history and candid warmth." },
    { min: 5, stage: 3, label: "Steady ally", note: "Recognizes your rhythms and knows when to step back." },
    { min: 3, stage: 2, label: "Getting acquainted", note: "Checks in lightly while learning your preferred pace." },
    { min: 1, stage: 1, label: "New companion", note: "Clear, supportive prompts while keeping core identity steady." },
];

/** Normalize user-editable mentor boundary settings safely. */
export function normalizeMentorBoundaries(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const thr = Number(src.silenceThreshold);
    const maxP = Number(src.maxPromptsPerDay);
    return {
        deliberateSilence: src.deliberateSilence !== false,
        quietWhenInFlow: src.quietWhenInFlow !== false,
        silenceThreshold: Number.isFinite(thr) ? Math.min(1, Math.max(0.5, Number(thr.toFixed(2)))) : DEFAULT_MENTOR_BOUNDARIES.silenceThreshold,
        maxPromptsPerDay: Number.isFinite(maxP) ? Math.min(6, Math.max(0, Math.round(maxP))) : DEFAULT_MENTOR_BOUNDARIES.maxPromptsPerDay,
    };
}

/** Return a fresh copy of default mentor boundaries. */
export function resetMentorBoundaries() {
    return { ...DEFAULT_MENTOR_BOUNDARIES };
}

/** Map numeric closeness (1..10) to a human-readable familiarity stage. */
export function familiarityStage(closeness = 1) {
    const c = Math.min(10, Math.max(1, Number(closeness) || 1));
    const found = FAMILIARITY_STAGES.find(s => c >= s.min) || FAMILIARITY_STAGES[FAMILIARITY_STAGES.length - 1];
    return { closeness: Math.round(c * 10) / 10, stage: found.stage, label: found.label, note: found.note };
}

/**
 * Determine whether the mentor should stay deliberately silent right now
 * (e.g., user is in flow or Focus Mode) without altering core identity.
 */
export function shouldMentorStaySilent({
    completionRate = 0,
    streakDays = 0,
    focusActive = false,
    boundaries = DEFAULT_MENTOR_BOUNDARIES,
} = {}) {
    const b = normalizeMentorBoundaries(boundaries);
    if (!b.deliberateSilence) {
        return { silent: false, reason: "disabled", label: "Active (silence off)" };
    }
    if (focusActive) {
        return { silent: true, reason: "focus_mode", label: "Deliberate silence (Focus Mode)" };
    }
    const rate = Math.max(0, Math.min(1, Number(completionRate) || 0));
    const sDays = Math.max(0, Number(streakDays) || 0);
    if (b.quietWhenInFlow && (rate >= b.silenceThreshold || sDays >= 7)) {
        return {
            silent: true,
            reason: "in_flow",
            label: "Deliberate silence (in flow)",
        };
    }
    return { silent: false, reason: "available", label: "Available" };
}
