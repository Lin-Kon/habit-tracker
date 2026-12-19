/* mentor.js: Mentor persona, tone (incl. witty dark humor), closeness, shared secrets,
   and adaptive honesty calibration (pure domain module; MENTOR-007). */

export const MENTOR_TONES = ["compassionate", "neutral", "strict", "dark_humor"];

export const DEFAULT_MENTOR_STATE = {
    persona: "stoic_companion",
    tone: "compassionate",
    closeness: 1, // 1 (acquaintance) .. 10 (trusted confidant)
    honesty: 0.6, // 0 (gentle framing) .. 1 (direct candid truth)
    sharedSecretsCount: 0,
    unlockedCompanions: ["default"],
};

const TONE_TEMPLATES = {
    compassionate: {
        missed: "Rough stretch? That's okay — we shrink today's step and keep your story going.",
        win: "You showed up and protected your rhythm. That genuinely counts.",
        plateau: "Progress is quiet before it jumps. Let's inspect one tiny tweak together.",
    },
    neutral: {
        missed: "Target missed. Log the context and choose either a scaled target or tomorrow's reset.",
        win: "Target completed. Evidence logged.",
        plateau: "Metrics have flattened over recent check-ins. Adjust scope or cue timing.",
    },
    strict: {
        missed: "Missed it. Skip the excuses — pick the smallest honest rep you will actually finish today.",
        win: "Good. Keep the standard.",
        plateau: "Comfort zone detected. Raise the bar or tighten the schedule.",
    },
    dark_humor: {
        missed: "Ah yes, the bold strategy of letting your future self deal with it. Bold. Shrink it to 2 minutes before they file a complaint.",
        win: "Look at you, defying entropy for one more day. Don't let it go to your head.",
        plateau: "We have achieved the rare state of aggressively standing still. Want to poke the schedule with a stick?",
    },
};

/**
 * Normalize a mentor state object safely.
 */
export function normalizeMentorState(raw = {}) {
    const tone = MENTOR_TONES.includes(raw.tone) ? raw.tone : DEFAULT_MENTOR_STATE.tone;
    const closeness = Math.min(10, Math.max(1, Math.round(Number(raw.closeness) || 1)));
    const honesty = Number(Math.min(1, Math.max(0, raw.honesty ?? DEFAULT_MENTOR_STATE.honesty)).toFixed(2));
    return {
        persona: typeof raw.persona === "string" && raw.persona.trim() ? raw.persona.trim() : DEFAULT_MENTOR_STATE.persona,
        tone,
        closeness,
        honesty,
        sharedSecretsCount: Math.max(0, Math.round(Number(raw.sharedSecretsCount) || 0)),
        unlockedCompanions: Array.isArray(raw.unlockedCompanions) && raw.unlockedCompanions.length
            ? [...new Set(raw.unlockedCompanions)]
            : ["default"],
    };
}

/**
 * Calibrate honesty based on user reaction to previous candid feedback.
 * reaction: "appreciated" | "too_harsh" | "want_direct"
 */
export function calibrateHonesty(mentorState, reaction) {
    const cur = normalizeMentorState(mentorState);
    let delta = 0;
    if (reaction === "want_direct") { delta = 0.1; }
    else if (reaction === "appreciated") { delta = 0.03; }
    else if (reaction === "too_harsh") { delta = -0.15; }

    return {
        ...cur,
        honesty: Number(Math.min(1, Math.max(0.15, cur.honesty + delta)).toFixed(2)),
    };
}

/**
 * Record meaningful trust interaction (e.g. sharing a reflection or secret).
 */
export function deepenCloseness(mentorState, { sharedSecret = false } = {}) {
    const cur = normalizeMentorState(mentorState);
    const boost = sharedSecret ? 0.5 : 0.15;
    return {
        ...cur,
        closeness: Math.min(10, Number((cur.closeness + boost).toFixed(2))),
        sharedSecretsCount: cur.sharedSecretsCount + (sharedSecret ? 1 : 0),
    };
}

/**
 * Compose a concise mentor prompt message using the active tone and honesty level.
 */
export function composeMentorLine(mentorState, situation = "missed") {
    const cur = normalizeMentorState(mentorState);
    const bucket = TONE_TEMPLATES[cur.tone] || TONE_TEMPLATES.compassionate;
    const base = bucket[situation] || bucket.win;
    const directSuffix = cur.honesty >= 0.8 && situation === "missed"
        ? " Straight truth: momentum prefers tiny action over perfect plans."
        : "";
    return {
        tone: cur.tone,
        honesty: cur.honesty,
        closeness: cur.closeness,
        text: base + directSuffix,
    };
}
