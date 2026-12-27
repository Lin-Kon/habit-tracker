/* pack-commands.js: Lazy runtime loaders for sample and dialogue packs with
   automatic offline fallback to the bundled pure-data domain modules. */

import { getMedia } from "./ports.js";
import {
    makeSample,
    makeSampleBaseProgression,
    makeSampleCooldowns,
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
} from "#domain/sample.js";
import {
    FRIEND_RECOMMENDATIONS,
    FRIEND_STYLE_TIPS,
    INTENT_REPLIES,
    STYLE_GREETINGS,
} from "#domain/dialogue/friend-dialogue.js";
import { PET_PROFILES, PROACTIVE_PET_LINES } from "#domain/dialogue/pet-dialogue.js";

const SAMPLE_FALLBACKS = {
    "sample-habits": () => ({
        habits: makeSample(),
        goals: makeSampleGoals(),
        notifications: makeSampleNotifications(),
    }),
    "sample-lifeos": () => ({
        tasks: makeSampleTasks(),
        knowledgeBank: makeSampleKnowledgeBank(),
        periodReflections: makeSamplePeriodReflections(),
        periodPlans: makeSamplePeriodPlans(),
        reviews: makeSampleReviews(),
        moodLogs: makeSampleMoodLogs(),
        likings: makeSampleLikings(),
        promises: makeSamplePromises(),
        cooldowns: makeSampleCooldowns(),
        profile: makeSampleProfile(),
        routine: makeSampleRoutine(),
        mentorState: makeSampleMentorState(),
        focusMode: makeSampleFocusMode(),
        baseProgression: makeSampleBaseProgression(),
    }),
    "sample-palace": () => ({
        memoryPalaces: makeSampleMemoryPalaces(),
    }),
    "sample-social": () => ({
        friends: makeSampleFriends(),
        friendMessages: makeSampleFriendMessages(),
        garden: makeSampleGarden(),
    }),
};

const DIALOGUE_FALLBACKS = {
    "locale-friend-dialogue": () => ({
        styleTips: FRIEND_STYLE_TIPS,
        styleGreetings: STYLE_GREETINGS,
        intentReplies: INTENT_REPLIES,
        recommendations: FRIEND_RECOMMENDATIONS,
    }),
    "locale-pet-cat": () => ({
        profile: PET_PROFILES.cat,
        proactiveLines: PROACTIVE_PET_LINES.cat,
    }),
    "locale-pet-dog": () => ({
        profile: PET_PROFILES.dog,
        proactiveLines: PROACTIVE_PET_LINES.dog,
    }),
    "locale-pet-snake": () => ({
        profile: PET_PROFILES.snake,
        proactiveLines: PROACTIVE_PET_LINES.snake,
    }),
    "locale-pet-bird": () => ({
        profile: PET_PROFILES.bird,
        proactiveLines: PROACTIVE_PET_LINES.bird,
    }),
};

async function loadWithFallback(id, fallbacks, opts = {}) {
    const fallback = fallbacks[id];
    const media = opts.media || getMedia();
    if (typeof media?.loadPackById === "function") {
        try {
            const res = await media.loadPackById(id, opts);
            if (res && res.ok) {
                return res;
            }
            if (fallback) {
                return {
                    ok: true,
                    source: "fallback",
                    id,
                    data: fallback(),
                    fallbackReason: res?.error || "Pack unavailable.",
                };
            }
            return res || { ok: false, error: `Pack unavailable: ${id}` };
        } catch (err) {
            if (fallback) {
                return {
                    ok: true,
                    source: "fallback",
                    id,
                    data: fallback(),
                    fallbackReason: err?.message || "Pack load failed.",
                };
            }
            return { ok: false, error: err?.message || "Pack load failed." };
        }
    }
    if (fallback) {
        return { ok: true, source: "fallback", id, data: fallback() };
    }
    return { ok: false, error: `Unknown pack id: ${id}` };
}

/** Lazy-load a sample pack by ID, falling back to the bundled JS builder when offline or unavailable. */
export function loadSamplePackWithFallback(id, opts = {}) {
    return loadWithFallback(id, SAMPLE_FALLBACKS, opts);
}

/** Lazy-load a dialogue locale pack by ID, falling back to the bundled JS dialogue module when offline or unavailable. */
export function loadDialoguePackWithFallback(id, opts = {}) {
    return loadWithFallback(id, DIALOGUE_FALLBACKS, opts);
}
