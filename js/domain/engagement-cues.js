/* engagement-cues.js: Cue-action triggers, endowed onboarding progress, and daily closure cues (ENGAGE-005).
   Pure, browser-free domain module. */

export const ENDOWED_START_PCT = 15;

/** Trim and cap an optional "After I ___, I will ___" cue-action trigger string. */
export function normalizeCue(raw) {
    return String(raw || "").trim().slice(0, 140);
}

/**
 * Compute onboarding progress percentage starting at 15% endowed progress (10-20% range)
 * so new users begin with visible momentum before answering step 1.
 */
export function onboardingProgressPct(step, maxStep = 6) {
    const safeMax = Math.max(1, Number(maxStep) || 6);
    const clamped = Math.max(0, Math.min(safeMax, Number(step) || 0));
    return Math.min(100, Math.round(ENDOWED_START_PCT + (clamped / safeMax) * (100 - ENDOWED_START_PCT)));
}

/** Return a concise daily closure label to pair with the day progress ring. */
export function dailyClosureLabel(done, total) {
    const t = Math.max(0, Math.floor(Number(total) || 0));
    const d = Math.max(0, Math.min(t, Math.floor(Number(done) || 0)));
    const left = t - d;
    if (!t) { return ""; }
    return left === 0 ? "All done today" : `${left} left today`;
}
