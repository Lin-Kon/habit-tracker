import { TODAY } from "./time-math.js";
import { makeSample, makeSampleGoals, makeSampleNotifications } from "./sample/habits-sample.js";
import { makeSampleMemoryPalaces } from "./sample/palace-sample.js";
import {
    makeSampleCooldowns,
    makeSampleKnowledgeBank,
    makeSampleLikings,
    makeSampleMoodLogs,
    makeSamplePeriodPlans,
    makeSamplePeriodReflections,
    makeSampleProfile,
    makeSamplePromises,
    makeSampleReviews,
    makeSampleTasks,
} from "./sample/lifeos-sample.js";
import {
    makeSampleFriendMessages,
    makeSampleFriends,
    makeSampleGarden,
} from "./sample/social-sample.js";

/* sample.js: barrel + slice registry for seeded sample-data fixtures in ./sample/.
 * Every key in DOMAIN_SLICES and LIFE_OS_SLICES must appear in either SAMPLE_BUILDERS
 * or SAMPLE_OMITTED_SLICES (enforced by tools/check-sample.mjs). */
export {
    makeSample,
    makeSampleCooldowns,
    makeSampleFriendMessages,
    makeSampleFriends,
    makeSampleGarden,
    makeSampleGoals,
    makeSampleKnowledgeBank,
    makeSampleLikings,
    makeSampleMemoryPalaces,
    makeSampleMoodLogs,
    makeSampleNotifications,
    makeSamplePeriodPlans,
    makeSamplePeriodReflections,
    makeSampleProfile,
    makeSamplePromises,
    makeSampleReviews,
    makeSampleTasks,
};

export const SAMPLE_BUILDERS = {
    habits: () => makeSample(),
    notifications: () => makeSampleNotifications(),
    memoryPalaces: makeSampleMemoryPalaces,
    tasks: makeSampleTasks,
    knowledgeBank: makeSampleKnowledgeBank,
    friends: makeSampleFriends,
    friendMessages: makeSampleFriendMessages,
    periodReflections: makeSamplePeriodReflections,
    periodPlans: makeSamplePeriodPlans,
    garden: makeSampleGarden,
    reviews: makeSampleReviews,
    moodLogs: makeSampleMoodLogs,
    likings: () => makeSampleLikings(),
    promises: makeSamplePromises,
    cooldowns: makeSampleCooldowns,
    profile: makeSampleProfile,
};

/** Slices intentionally left empty or at defaults when loading sample data. */
export const SAMPLE_OMITTED_SLICES = new Set([
    "badges",
    "plan",
    "reflections",
    "rough",
    "rest",
    "adjLog",
    "periods",
    "focusMode",
    "mentorState",
    "baseProgression",
    "account",
    "circles",
    "routine",
]);

/** Build a complete snapshot of seeded sample slices keyed by state property name. */
export function buildSampleState(today = TODAY()) {
    const out = {};
    for (const [key, builder] of Object.entries(SAMPLE_BUILDERS)) {
        out[key] = builder(today);
    }
    return out;
}
