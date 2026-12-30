/* vitality.js: Habit vitality feature re-export of the canonical habit-vitality contract.
   Cross-feature callers (such as domain/intelligence/*) import from ./contracts/habit-vitality.js. */
export {
    SHIELD_MILESTONE_DAYS,
    VITALITY_STATES,
    earnedStreakShields,
    habitVitality,
    vitalityLabel,
} from "./contracts/habit-vitality.js";
