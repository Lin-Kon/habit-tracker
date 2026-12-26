/* motivational-levers.js: Local motivational lever scoring, escalating interrupts,
   and global burnout vs. selective avoidance detection (ENGAGE-006).
   Pure, browser-free domain module. No network calls or fabricated peer stats. */

export const MOTIVATIONAL_LEVERS = ["ego", "loss_aversion", "curiosity", "identity"];

export const INTERRUPT_ROTATION = {
    1: { stage: 1, key: "visual_cooling", label: "Visual cooling" },
    2: { stage: 2, key: "micro_rep", label: "60-second micro-rep" },
    3: { stage: 3, key: "anchor_prompt", label: "Candid anchor prompt" },
};

/** Normalize a local lever conversion ledger. */
export function normalizeLeverLedger(raw) {
    const out = {};
    for (const lever of MOTIVATIONAL_LEVERS) {
        const entry = raw && typeof raw === "object" && raw[lever] ? raw[lever] : {};
        const shown = Math.max(0, Math.floor(Number(entry.shown) || 0));
        const converted = Math.max(0, Math.min(shown, Math.floor(Number(entry.converted) || 0)));
        out[lever] = {
            shown,
            converted,
            rate: shown > 0 ? Math.round((converted / shown) * 100) / 100 : 0,
        };
    }
    return out;
}

/** Record whether a motivational prompt led to a check-in vs. dismissal. */
export function recordLeverOutcome(rawLedger, lever, converted) {
    const ledger = normalizeLeverLedger(rawLedger);
    if (!MOTIVATIONAL_LEVERS.includes(lever)) { return ledger; }
    const cur = ledger[lever];
    const shown = cur.shown + 1;
    const conv = cur.converted + (converted ? 1 : 0);
    ledger[lever] = {
        shown,
        converted: conv,
        rate: Math.round((conv / shown) * 100) / 100,
    };
    return ledger;
}

/** Choose the best lever from local conversion data (preferring least-shown on ties). */
export function pickBestLever(rawLedger) {
    const ledger = normalizeLeverLedger(rawLedger);
    let best = MOTIVATIONAL_LEVERS[0];
    for (const lever of MOTIVATIONAL_LEVERS.slice(1)) {
        const a = ledger[lever];
        const b = ledger[best];
        if (a.rate > b.rate || (a.rate === b.rate && a.shown < b.shown)) {
            best = lever;
        }
    }
    return best;
}

/**
 * Rotate Day 1-3 pattern interrupts across consecutive missed days
 * so reminders do not repeat identically.
 */
export function interruptForMissedDays(consecutiveMissedDays) {
    const n = Math.floor(Number(consecutiveMissedDays) || 0);
    if (n <= 0) { return null; }
    if (n === 1) { return INTERRUPT_ROTATION[1]; }
    if (n === 2) { return INTERRUPT_ROTATION[2]; }
    return INTERRUPT_ROTATION[3];
}

/**
 * Detect whether recent patterns indicate global burnout (shift to Supportive)
 * vs. selective avoidance on one habit (shift to Challenging).
 * @param {{ dueCount?: number, missedCount?: number, globalDropRatio?: number, selectiveAvoidanceCount?: number }} [opts]
 */
export function detectIntensityShift({
    dueCount = 0,
    missedCount = 0,
    globalDropRatio,
    selectiveAvoidanceCount = 0,
} = {}) {
    const due = Math.max(0, Number(dueCount) || 0);
    const missed = Math.max(0, Number(missedCount) || 0);
    const drop = globalDropRatio !== undefined
        ? Number(globalDropRatio) || 0
        : (due > 0 ? missed / due : 0);

    if ((due >= 3 && drop >= 0.7) || (globalDropRatio !== undefined && drop >= 0.6)) {
        return { tier: "supportive", reason: "global_burnout", dropRatio: Math.round(drop * 100) / 100 };
    }
    if (Number(selectiveAvoidanceCount) >= 2 && drop < 0.5) {
        return { tier: "challenging", reason: "selective_avoidance", dropRatio: Math.round(drop * 100) / 100 };
    }
    return { tier: null, reason: "steady", dropRatio: Math.round(drop * 100) / 100 };
}
