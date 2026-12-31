import { TODAY } from "./time-math.js";
import { makeSample, makeSampleGoals, makeSampleNotifications } from "./sample/habits-sample.js";
import { makeSampleMemoryPalaces } from "./sample/palace-sample.js";
import {
    makeSampleBaseProgression,
    makeSampleCooldowns,
    makeSampleFocusMode,
    makeSampleKnowledgeBank,
    makeSampleLikings,
    makeSampleMentorState,
    makeSampleMoodLogs,
    makeSamplePeriodPlans,
    makeSamplePeriodReflections,
    makeSampleProfile,
    makeSamplePromises,
    makeSampleReviews,
    makeSampleRoutine,
    makeSampleTasks,
} from "./sample/lifeos-sample.js";
import { makeSampleDiscoverCatalog } from "./sample/discover-sample.js";
import {
    makeSampleFriendMessages,
    makeSampleFriends,
    makeSampleGarden,
} from "./sample/social-sample.js";

export {
    makeSample,
    makeSampleBaseProgression,
    makeSampleCooldowns,
    makeSampleDiscoverCatalog,
    makeSampleFocusMode,
    makeSampleFriendMessages,
    makeSampleFriends,
    makeSampleGarden,
    makeSampleGoals,
    makeSampleKnowledgeBank,
    makeSampleLikings,
    makeSampleMemoryPalaces,
    makeSampleMentorState,
    makeSampleMoodLogs,
    makeSampleNotifications,
    makeSamplePeriodPlans,
    makeSamplePeriodReflections,
    makeSampleProfile,
    makeSamplePromises,
    makeSampleReviews,
    makeSampleRoutine,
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
    routine: () => makeSampleRoutine(),
    mentorState: () => makeSampleMentorState(),
    focusMode: () => makeSampleFocusMode(),
    baseProgression: () => makeSampleBaseProgression(),
};

export const SAMPLE_OMITTED_SLICES = new Set([
    "badges",
    "plan",
    "reflections",
    "rough",
    "rest",
    "adjLog",
    "periods",
    "account",
    "circles",
    "experiments",
    "cosmetics",
    "timeLogs",
]);

export function buildSampleState(today = TODAY()) {
    const out = {};
    for (const [key, builder] of Object.entries(SAMPLE_BUILDERS)) {
        out[key] = builder(today);
    }
    return out;
}
