/* Pure offline catalog of screen-free solo prompts for Step Away mode.
   Zero screen, zero cost, doable alone. No streaks, timers, or XP fields. */

export const STEP_AWAY_CATEGORIES = [
    { id: "notice", label: "Notice the world" },
    { id: "stillness", label: "Stillness" },
    { id: "body", label: "Body & hands" },
    { id: "inner", label: "Inner check-in" },
];

export const STEP_AWAY_PROMPTS = [
    {
        id: "notice-three-sounds",
        category: "notice",
        title: "Three sounds",
        prompt: "Step near a doorway or outside and name three sounds you normally tune out.",
        settingHint: "anywhere",
    },
    {
        id: "notice-above-eye",
        category: "notice",
        title: "Above eye level",
        prompt: "Walk a familiar room or street and notice only things above eye level.",
        settingHint: "outdoor",
    },
    {
        id: "notice-light",
        category: "notice",
        title: "Watch the light",
        prompt: "Watch how light and shadow sit across one wall or table for a few quiet minutes.",
        settingHint: "indoor",
    },
    {
        id: "still-drink",
        category: "stillness",
        title: "Quiet drink",
        prompt: "Drink tea or water standing still, with no audio and nowhere to rush.",
        settingHint: "indoor",
    },
    {
        id: "still-floor",
        category: "stillness",
        title: "Unclench",
        prompt: "Lie flat or sit back for a few minutes and let your jaw and shoulders drop.",
        settingHint: "low_energy",
    },
    {
        id: "still-boredom",
        category: "stillness",
        title: "Meet the quiet",
        prompt: "Sit without reaching for anything when boredom shows up. Just notice it.",
        settingHint: "anywhere",
    },
    {
        id: "body-water",
        category: "body",
        title: "Cool water",
        prompt: "Wash your face slowly with cool water and pause for a breath before drying.",
        settingHint: "indoor",
    },
    {
        id: "body-stretch",
        category: "body",
        title: "Follow the pull",
        prompt: "Stretch whatever feels stiff right now—no routine, just follow the pull.",
        settingHint: "low_energy",
    },
    {
        id: "body-surface",
        category: "body",
        title: "One small surface",
        prompt: "Tidy one small surface with slow, deliberate movements.",
        settingHint: "indoor",
    },
    {
        id: "inner-question",
        category: "inner",
        title: "One honest question",
        prompt: "Write one honest question on paper without rushing to answer it.",
        settingHint: "anywhere",
    },
    {
        id: "inner-avoiding",
        category: "inner",
        title: "What's underneath",
        prompt: "Ask yourself: \"What am I actually avoiding right now?\" and wait quietly.",
        settingHint: "anywhere",
    },
    {
        id: "inner-not-yours",
        category: "inner",
        title: "Set one thing down",
        prompt: "Name one thing you are carrying today that isn't yours to fix.",
        settingHint: "low_energy",
    },
];

/**
 * Pick one offline Step Away prompt, avoiding immediate repeats when possible.
 * @param {{ excludeId?: string | null, category?: string | null, settingHint?: string | null, rng?: () => number }} [opts]
 */
export function pickStepAwayPrompt({ excludeId = null, category = null, settingHint = null, rng = Math.random } = {}) {
    let pool = STEP_AWAY_PROMPTS;
    if (category) {
        const byCat = pool.filter(p => p.category === category);
        if (byCat.length) { pool = byCat; }
    }
    if (settingHint) {
        const byHint = pool.filter(p => p.settingHint === settingHint || p.settingHint === "anywhere");
        if (byHint.length) { pool = byHint; }
    }
    if (excludeId && pool.length > 1) {
        pool = pool.filter(p => p.id !== excludeId);
    }
    const r = typeof rng === "function" ? rng() : Math.random();
    const idx = Math.max(0, Math.min(pool.length - 1, Math.floor(r * pool.length)));
    return pool[idx];
}
