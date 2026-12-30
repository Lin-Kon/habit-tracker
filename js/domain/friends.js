import { FRIEND_RECOMMENDATIONS, INTENT_REPLIES, STYLE_GREETINGS } from "./dialogue/friend-dialogue.js";
import { gardenStageLabel } from "./garden.js";
import { PET_PROFILES } from "./dialogue/pet-dialogue.js";

export const DEFAULT_FRIENDS = Object.freeze([
    Object.freeze({ id: "mira", name: "Mira", emoji: "🪴", style: "curious", line: "No agenda today. We can just look around." }),
    Object.freeze({ id: "orin", name: "Orin", emoji: "🦊", style: "playful", line: "I found a small detail worth noticing." }),
    Object.freeze({ id: "sana", name: "Sana", emoji: "🕯️", style: "quiet", line: "You can sit here for a while. Nothing needs fixing." }),
]);

export function createDefaultFriends(now = new Date().toISOString()) {
    return DEFAULT_FRIENDS.map(friend => ({ ...friend, createdAt: now, updatedAt: now }));
}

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

/** @param {any} [context] */
function resolveContext(context = {}) {
    if (!context || typeof context !== "object") { return { petName: "", stageLabel: "", seasonKey: "", regime: "" }; }
    const garden = context.garden && typeof context.garden === "object" ? context.garden : null;
    const petType = garden?.pet?.type;
    const rawPetName = context.petName || garden?.pet?.name || (petType && PET_PROFILES[petType]?.name) || "";
    const petName = String(rawPetName || "").trim();
    const hasStage = typeof context.gardenStage === "string"
        ? context.gardenStage.trim().length > 0
        : garden && Number.isFinite(Number(garden.stage));
    const stageLabel = typeof context.gardenStage === "string" && context.gardenStage.trim()
        ? context.gardenStage.trim()
        : hasStage
            ? gardenStageLabel(Number(garden.stage))
            : "";
    const seasonKey = String(context.seasonKey || "").trim();
    const regime = String(context.regime || "").trim();
    return { petName, stageLabel, seasonKey, regime };
}

function buildContextTail(style, intent, context) {
    const { petName, stageLabel, seasonKey, regime } = resolveContext(context);
    if ((regime === "burnout_risk" || seasonKey === "solstice_rest") && (intent === "effort" || intent === "default")) {
        if (style === "playful") { return " We can keep things cozy today — no dramatic quests required."; }
        if (style === "curious") { return " The garden is in a quiet rest season; soft steps or pausing both count."; }
        return " Rest is part of the rhythm right now. Nothing needs pushing.";
    }
    if (intent !== "garden" && intent !== "warm") { return ""; }
    if (!petName && !stageLabel) { return ""; }
    const stagePhrase = stageLabel ? `your ${stageLabel.toLowerCase()}` : "";

    if (intent === "garden") {
        if (style === "curious") {
            if (petName && stagePhrase) { return ` Even ${petName} seems curious how ${stagePhrase} is settling in.`; }
            if (petName) { return ` How is ${petName} liking the pace today?`; }
            return ` Looking at ${stagePhrase}, what kind of care feels natural right now?`;
        }
        if (style === "playful") {
            if (petName && stagePhrase) { return ` ${petName} is already supervising ${stagePhrase} like a tiny groundskeeper.`; }
            if (petName) { return ` ${petName} definitely votes for extra snacks in the shade.`; }
            return ` ${stageLabel} status is looking extra cozy today!`;
        }
        if (petName && stagePhrase) { return ` ${petName} and ${stagePhrase} are right here with you.`; }
        if (petName) { return ` ${petName} is content just keeping you company.`; }
        return ` ${stageLabel} grows at its own unhurried pace.`;
    }

    // intent === "warm"
    if (style === "curious") {
        if (petName) { return ` I bet ${petName} would appreciate that calm energy too.`; }
        return ` It suits the steady care you have been giving ${stagePhrase}.`;
    }
    if (style === "playful") {
        if (petName) { return ` ${petName} would definitely approve of this plot development!`; }
        return ` Even ${stagePhrase} seems to be rooting for you!`;
    }
    if (petName) { return ` ${petName} is quietly glad to share the room with you.`; }
    return ` That warmth sits gently alongside ${stagePhrase}.`;
}

export function replyAsFriend(friend, text = "", seed = 0, recentLines = [], context = undefined) {
    const style = friend?.style && INTENT_REPLIES[friend.style] ? friend.style : "quiet";
    const intent = detectFriendIntent(text);
    const pool = INTENT_REPLIES[style][intent] || INTENT_REPLIES[style].default;
    const avoid = recentLines.length ? recentLines : [friend?.line];
    const tail = buildContextTail(style, intent, context);
    const candidatePool = tail ? pool.map(line => `${line}${tail}`) : pool;
    return {
        intent,
        style,
        text: pickVariant(candidatePool, seed, avoid),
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
