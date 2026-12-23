/* friends.js: Authored friend personalities, intent-aware deterministic replies,
   and non-punitive greetings/recommendations (ADR 0007).
   Pure, browser-free domain module. */

export const FRIEND_STYLE_TIPS = {
    curious: "Curious style: gentle questions & exploration",
    playful: "Playful style: light experiments & humor",
    quiet: "Quiet style: calm presence & low pressure",
};

const STYLE_GREETINGS = {
    curious: [
        "Oh, welcome back. I was just wondering what caught your attention lately.",
        "Good to see you. No rush—want to wander or talk through an idea?",
        "Hello again! Every time you stop by, there is something new worth noticing.",
    ],
    playful: [
        "Aha! A visitor appears. Should we celebrate with snacks or a tiny quest?",
        "Welcome back! I saved the good chair and zero lectures for you.",
        "Hey there! I promise my posture is better than Noodle’s today.",
    ],
    quiet: [
        "Welcome back. Sit as long as you like.",
        "I’m glad you’re here. Nothing needs to be solved right now.",
        "Hello. The room is quiet and ready whenever you are.",
    ],
};

const INTENT_REPLIES = {
    curious: {
        rest: [
            "Rest sounds like the smartest move right now. What usually helps your mind unclench?",
            "Taking a slow evening is its own kind of observation. Are you tired in body or mind?",
        ],
        learn: [
            "Ooh, that sounds worth keeping! What is the one part you want to remember a month from now?",
            "Interesting thread—what question opened up when you thought about that?",
        ],
        effort: [
            "Even a small step tells a story. What feels like the kindest next version of that?",
            "Notice what worked, not just what is left. Which part felt most like you?",
        ],
        garden: [
            "The garden keeps everything you tended—even on quiet weeks. Which season feels right today?",
            "I like watching the roots grow slowly. Companions make the waiting feel lighter.",
        ],
        warm: [
            "I’m really glad to hear that. What small detail made it feel good?",
            "Worth savoring! That kind of moment deserves a little extra room.",
        ],
        default: [
            "That is worth noticing. What part feels most interesting to you?",
            "Tell me a little more—what made that come to mind just now?",
        ],
    },
    playful: {
        rest: [
            "Officially declaring this a low-power cozy evening. Pajamas recommended, guilt banned.",
            "Permission granted to do absolutely nothing productive. I’ll guard the to-do list.",
        ],
        learn: [
            "Brain snacks! Save that one before a squirrel steals it.",
            "Plot twist: you learned something cool. Should we give it a dramatic codename?",
        ],
        effort: [
            "Look at you showing up! Five minutes counts as a victory lap in my book.",
            "Tiny dragon poked? Excellent. Celebrate before moving the goalpost.",
        ],
        garden: [
            "The tree approves. Honestly, Biscuit/Tom/Noodle/Peep might be plotting a garden party.",
            "Water, sunlight, snacks, roots—basically the best backyard club in town.",
        ],
        warm: [
            "Filing that under ‘unexpected but excellent’! Keep those coming.",
            "Ten out of ten moment. Would recommend again.",
        ],
        default: [
            "I am filing that under ‘unexpected but excellent’. Tell me more.",
            "Now that’s a fun plot twist. What happens next in the story?",
        ],
    },
    quiet: {
        rest: [
            "Then let it be quiet. You don’t have to earn a soft evening.",
            "Rest is enough. I’ll stay right here while you breathe.",
        ],
        learn: [
            "Some ideas settle slowly. You can keep it gently and return when it feels ready.",
            "There is no hurry to master it. Noticing it once already plants a seed.",
        ],
        effort: [
            "You are allowed to go at the pace of a real day, not an ideal one.",
            "One small honest step is more than enough. We can leave the rest for later.",
        ],
        garden: [
            "A garden doesn’t apologize for resting between seasons. Neither do you.",
            "The roots hold quietly beneath the surface. Everything you built is still here.",
        ],
        warm: [
            "I’m glad that brought a little lightness. Hold onto it gently.",
            "Thank you for sharing a warm moment here.",
        ],
        default: [
            "I’m here with you. We can take this one sentence at a time.",
            "Thank you for telling me. There is no rush to add more.",
        ],
    },
};

export function detectFriendIntent(text = "") {
    const s = String(text || "").toLowerCase();
    if (/(rest|tired|exhaust|sleep|quiet|break|slow|calm|heavy|rough|sad|stress|anxious)/.test(s)) { return "rest"; }
    if (/(learn|idea|book|read|study|remember|palace|note|knowledge|curious)/.test(s)) { return "learn"; }
    if (/(habit|task|goal|plan|finish|focus|work|promise|start|done)/.test(s)) { return "effort"; }
    if (/(garden|tree|root|pet|cat|dog|snake|bird|biscuit|tom|noodle|peep|plant)/.test(s)) { return "garden"; }
    if (/(good|great|happy|thank|proud|nice|love|glad|warm|better|win)/.test(s)) { return "warm"; }
    return "default";
}

function pickVariant(list, seed = 0) {
    if (!Array.isArray(list) || !list.length) { return ""; }
    return list[Math.abs(Math.floor(seed)) % list.length];
}

export function replyAsFriend(friend, text = "", seed = 0) {
    const style = friend?.style && INTENT_REPLIES[friend.style] ? friend.style : "quiet";
    const intent = detectFriendIntent(text);
    const pool = INTENT_REPLIES[style][intent] || INTENT_REPLIES[style].default;
    return {
        intent,
        style,
        text: pickVariant(pool, seed),
    };
}

export function greetAsFriend(friend, visits = 1) {
    const style = friend?.style && STYLE_GREETINGS[friend.style] ? friend.style : "quiet";
    return pickVariant(STYLE_GREETINGS[style], Math.max(0, Number(visits) - 1));
}
