/* friends.js: Intent-aware deterministic friend replies and greetings (ADR 0007).
   Pure, browser-free domain module. */
import { FRIEND_RECOMMENDATIONS, INTENT_REPLIES, STYLE_GREETINGS } from "./dialogue/friend-dialogue.js";

export function detectFriendIntent(text = "") {
    const s = String(text || "").toLowerCase();
    if (/(rest|tired|exhaust|sleep|quiet|break|slow|calm|heavy|rough|sad|stress|anxious)/.test(s)) { return "rest"; }
    if (/(learn|idea|book|read|study|remember|palace|note|knowledge|curious)/.test(s)) { return "learn"; }
    if (/(habit|task|goal|plan|finish|focus|work|promise|start|done)/.test(s)) { return "effort"; }
    if (/(garden|tree|root|pet|cat|dog|snake|bird|biscuit|tom|noodle|peep|plant)/.test(s)) { return "garden"; }
    if (/(good|great|happy|thank|proud|nice|love|glad|warm|better|win)/.test(s)) { return "warm"; }
    return "default";
}

function pickVariant(list, seed = 0, recentLines = []) {
    if (!Array.isArray(list) || !list.length) { return ""; }
    const start = Math.abs(Math.floor(seed)) % list.length;
    const blocked = new Set(recentLines.filter(Boolean));
    for (let offset = 0; offset < list.length; offset++) {
        const candidate = list[(start + offset) % list.length];
        if (!blocked.has(candidate)) {
            return candidate;
        }
    }
    return list[start];
}

export function replyAsFriend(friend, text = "", seed = 0, recentLines = []) {
    const style = friend?.style && INTENT_REPLIES[friend.style] ? friend.style : "quiet";
    const intent = detectFriendIntent(text);
    const pool = INTENT_REPLIES[style][intent] || INTENT_REPLIES[style].default;
    const avoid = recentLines.length ? recentLines : [friend?.line];
    return {
        intent,
        style,
        text: pickVariant(pool, seed, avoid),
    };
}

export function greetAsFriend(friend, visits = 1, recentLines = []) {
    const style = friend?.style && STYLE_GREETINGS[friend.style] ? friend.style : "quiet";
    const avoid = recentLines.length ? recentLines : [friend?.line];
    return pickVariant(STYLE_GREETINGS[style], Math.max(0, Number(visits) - 1), avoid);
}

export function recommendAsFriend(friend) {
    const style = friend?.style && FRIEND_RECOMMENDATIONS[friend.style] ? friend.style : "quiet";
    return {
        style,
        ideas: [...FRIEND_RECOMMENDATIONS[style]],
        note: "Optional draft — you choose whether to use any of these.",
    };
}
