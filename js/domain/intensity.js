/* intensity.js: Guidance intensity calibration across Supportive, Balanced, and Challenging tiers (ENGAGE-002).
   Pure, browser-free domain module. Intensity adjusts coaching tone and visual pressure without erasing lifetime history
   and stays separate from the user's selected mentor identity. */

export const INTENSITY_TIERS = ["supportive", "balanced", "challenging"];
export const DEFAULT_INTENSITY = "balanced";

export const DEFAULT_GUIDANCE_INTENSITY_STATE = {
    tier: DEFAULT_INTENSITY,
    locked: false,
    updatedAt: null,
};

export const INTENSITY_META = {
    supportive: {
        id: "supportive",
        label: "Supportive",
        summary: "Warm, low-friction recovery; cooling visuals suppressed.",
        visualPressure: "low",
        suppressCooling: true,
        recommendedMentor: "Cooperative Companion or Silas",
        exampleCopy: "Missed yesterday? Do a 60-second check-in to keep the thread alive.",
        copy: {
            rough: "Today feels heavy. A tiny step or real rest both count—nothing is lost.",
            back: "Welcome back. Start with one gentle 60-second check-in whenever you're ready.",
            all: "Every step today is done. Rest easy—you kept the thread alive.",
        },
    },
    balanced: {
        id: "balanced",
        label: "Balanced",
        summary: "Energizing, momentum-focused; standard vitality states visible.",
        visualPressure: "medium",
        suppressCooling: false,
        recommendedMentor: "Cooperative Companion or Dr. Aris Vane",
        exampleCopy: "3 days in a row—your momentum is warm. 2 habits left today.",
        copy: {},
    },
    challenging: {
        id: "challenging",
        label: "Challenging",
        summary: "Direct, accountability-driven; full cooling visuals active.",
        visualPressure: "high",
        suppressCooling: false,
        recommendedMentor: "Kael (when unlocked)",
        exampleCopy: "You've lowered this target twice this month. Hold the line or reset your pact.",
        copy: {
            rough: "Low energy is real—pick your non-negotiable minimum and hold the line.",
            back: "You've been away a few days. Log one real rep today and restart momentum.",
            all: "Target met. Lock in this standard and keep the streak honest tomorrow.",
        },
    },
};

/** Normalize a settings object into a safe guidance intensity state.
 * @param {any} [settings]
 */
export function normalizeIntensity(settings = {}) {
    const raw = settings && typeof settings === "object" ? settings.guidanceIntensity : null;
    const tier = raw && INTENSITY_TIERS.includes(raw.tier) ? raw.tier : DEFAULT_INTENSITY;
    return {
        tier,
        locked: Boolean(raw && raw.locked),
        updatedAt: raw && typeof raw.updatedAt === "string" ? raw.updatedAt : null,
    };
}

/** Return metadata for the given tier (falling back to balanced). */
export function getIntensityMeta(tier) {
    return INTENSITY_META[tier] || INTENSITY_META[DEFAULT_INTENSITY];
}

/** Compute DOM-facing intensity attributes without referencing the DOM. */
export function getIntensityAttributes(settings = {}) {
    const { tier } = normalizeIntensity(settings);
    const meta = getIntensityMeta(tier);
    return {
        intensity: tier,
        visualPressure: meta.visualPressure,
        suppressCooling: meta.suppressCooling,
    };
}

/**
 * Adjust a coach message for the active guidance intensity tier.
 * Balanced leaves the base tone message untouched.
 */
export function adjustToneForIntensity(kind, baseText, settings = {}) {
    const { tier } = normalizeIntensity(settings);
    const meta = getIntensityMeta(tier);
    if (tier === "balanced") {
        return baseText;
    }
    return (meta.copy && meta.copy[kind]) ? meta.copy[kind] : baseText;
}
