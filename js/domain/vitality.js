/* vitality.js: Habit momentum vitality states and earned streak shields (ENGAGE-003).
   Pure, browser-free domain module. Maps habit momentum across Radiant, Warm, Cooling,
   and Dormant states and awards protective streak shields through consistency.
   Respects guidance intensity suppression (Supportive hides cooling/dormant pressure). */

import { isDone, isDue, isWeekly, skipped, streak } from "./habits.js";
import { addDays } from "./time-math.js";
import { getIntensityAttributes } from "./intensity.js";

export const VITALITY_STATES = ["radiant", "warm", "cooling", "dormant"];
export const SHIELD_MILESTONE_DAYS = 7;

const VITALITY_LABELS = {
    radiant: "Radiant",
    warm: "Warm",
    cooling: "Cooling",
    dormant: "Dormant",
};

/** Return the display label for a vitality state. */
export function vitalityLabel(state) {
    return VITALITY_LABELS[state] || VITALITY_LABELS.warm;
}

/** Earned protective streak shields from streak consistency (1 per 7 days). */
export function earnedStreakShields(streakDays) {
    const n = Math.max(0, Math.floor(Number(streakDays) || 0));
    return Math.floor(n / SHIELD_MILESTONE_DAYS);
}

/**
 * Count recent consecutive unprotected due misses immediately preceding `day`
 * (checking up to 2 prior days so weekly/unscheduled days do not penalize).
 */
function recentMissedCount(habit, day) {
    if (!habit || !day || isWeekly(habit)) { return 0; }
    let missed = 0;
    for (let i = 1; i <= 2; i += 1) {
        const prev = addDays(day, -i);
        if (habit.created && prev < habit.created) { break; }
        if (!isDue(habit, prev) || skipped(habit, prev)) { continue; }
        if (!isDone(habit, prev)) { missed += 1; } else { break; }
    }
    return missed;
}

/**
 * Compute a habit's living momentum state and earned streak shields for `day`.
 * Pure and safe for unit tests via optional overrides.
 * @param {any} habit
 * @param {string} day
 * @param {{ settings?: any, streakDays?: number, doneToday?: boolean, skippedToday?: boolean, missedCount?: number }} [opts]
 */
export function habitVitality(habit, day, {
    settings = {},
    streakDays,
    doneToday,
    skippedToday,
    missedCount,
} = {}) {
    const sDays = streakDays !== undefined ? Math.max(0, Number(streakDays) || 0) : (habit ? streak(habit) : 0);
    const done = doneToday !== undefined ? Boolean(doneToday) : Boolean(habit && day && isDone(habit, day));
    const sk = skippedToday !== undefined ? Boolean(skippedToday) : Boolean(habit && day && skipped(habit, day));
    const misses = missedCount !== undefined ? Math.max(0, Number(missedCount) || 0) : (done || sk ? 0 : recentMissedCount(habit, day));
    const shields = earnedStreakShields(sDays);

    let rawState = "warm";
    if (sDays >= SHIELD_MILESTONE_DAYS || (done && sDays >= 5)) {
        rawState = "radiant";
    } else if (!done && !sk && misses >= 2) {
        rawState = "dormant";
    } else if (!done && !sk && misses === 1) {
        rawState = "cooling";
    }

    const { suppressCooling } = getIntensityAttributes(settings);
    const coolingSuppressed = Boolean(suppressCooling && (rawState === "cooling" || rawState === "dormant"));
    const state = coolingSuppressed ? "warm" : rawState;

    return {
        state,
        rawState,
        label: vitalityLabel(state),
        streakDays: sDays,
        shields,
        coolingSuppressed,
    };
}
