/* Starter offline Conversation Prep topic packs demonstrating Life OS's
   thinking subtypes: topic, theory, argument, belief, question, allegory,
   advice, and quote. Pure, browser-free domain module. */

export const CONVERSATION_PREP_PACKS = [
    {
        id: "clear-thinking",
        title: "Clear Thinking Under Pressure",
        description: "Steelmanning, updatable beliefs, and staying calm when people disagree.",
        items: [
            {
                kind: "topic",
                title: "Clear Thinking Under Pressure",
                summary: "How to examine disagreement honestly instead of defending ego.",
                tags: ["thinking", "conversation", "steelman", "bias"],
                listIds: ["Conversation Prep"],
            },
            {
                kind: "theory",
                title: "Hanlon's Razor",
                summary: "Never attribute to malice what is adequately explained by mistake, fatigue, or missing context.",
                tags: ["thinking", "mental-model", "judgment"],
                listIds: ["Conversation Prep"],
            },
            {
                kind: "argument",
                title: "Steelman before critiquing",
                summary: "Claim: restating the strongest version of an opponent's view improves both fairness and accuracy. Counter: under time pressure, summarizing every nuance can slow action.",
                tags: ["conversation", "argument", "steelman"],
                listIds: ["Conversation Prep"],
            },
            {
                kind: "belief",
                title: "Changing my mind is strength, not defeat",
                summary: "Confidence: high. Would change my mind if: frequent updating caused chronic indecision on low-stakes choices.",
                tags: ["belief", "humility", "thinking"],
                listIds: ["Conversation Prep"],
            },
            {
                kind: "question",
                title: "What evidence would change my mind?",
                summary: "An open check to ask both yourself and someone arguing firmly for a position.",
                tags: ["question", "conversation", "clarity"],
                listIds: ["Conversation Prep"],
            },
            {
                kind: "allegory",
                title: "The map is not the territory",
                summary: "Our mental model is a sketched map—useful for navigating, never identical to the living terrain itself.",
                source: "Alfred Korzybski (paraphrased concept)",
                tags: ["allegory", "mental-model", "perspective"],
                listIds: ["Conversation Prep"],
            },
            {
                kind: "advice",
                title: "Pause one breath before replying",
                summary: "When a remark stings, name the reaction silently before choosing your sentence.",
                tags: ["advice", "conversation", "calm"],
                listIds: ["Conversation Prep"],
            },
            {
                kind: "quote",
                title: "Two ears, one mouth",
                summary: "We have two ears and one mouth so that we can listen twice as much as we speak.",
                source: "Attributed to Epictetus / Zeno of Citium (traditional)",
                tags: ["quote", "listening", "stoicism"],
                listIds: ["Conversation Prep"],
            },
        ],
    },
    {
        id: "attention-noise",
        title: "Attention & Quiet in a Noisy World",
        description: "Talking clearly about focus, digital noise, rest, and solitude.",
        items: [
            {
                kind: "topic",
                title: "Attention & Quiet in a Noisy World",
                summary: "Key ideas for discussing why constant input erodes clarity and presence.",
                tags: ["attention", "quiet", "devices", "solitude"],
                listIds: ["Conversation Prep"],
            },
            {
                kind: "argument",
                title: "Idle time feeds original thinking",
                summary: "Claim: unstructured quiet lets the mind integrate scattered experiences. Counter: too much isolation without real-world feedback can trap you in rumination.",
                tags: ["argument", "solitude", "creativity"],
                listIds: ["Conversation Prep"],
            },
            {
                kind: "question",
                title: "Am I resting, or just switching screens?",
                summary: "A quick question for distinguishing true recovery from passive stimulation.",
                tags: ["question", "rest", "attention"],
                listIds: ["Conversation Prep"],
            },
            {
                kind: "belief",
                title: "Not everything worth noticing is urgent",
                summary: "Confidence: steady. Would change my mind if: ignoring urgent practical alerts began harming people who rely on me.",
                tags: ["belief", "attention", "priorities"],
                listIds: ["Conversation Prep"],
            },
            {
                kind: "allegory",
                title: "Muddy water clears when left still",
                summary: "Stirring a cloudy glass harder never clears it; setting it down lets the silt settle on its own.",
                tags: ["allegory", "stillness", "clarity"],
                listIds: ["Conversation Prep"],
            },
            {
                kind: "advice",
                title: "Leave one ordinary errand audio-free",
                summary: "Walk, wash dishes, or make tea without podcasts so your own thoughts get a turn.",
                tags: ["advice", "quiet", "daily"],
                listIds: ["Conversation Prep"],
            },
        ],
    },
    {
        id: "social-strategy-books",
        title: "Psychology, Socializing & Power (Applied)",
        description: "Core ideas from classic psychology books—paired with small real-world experiments so reading turns into behavior.",
        items: [
            {
                kind: "topic",
                title: "Socializing, Influence & Power",
                summary: "How to turn psychology books into real judgment, warmth, and boundaries instead of passive reading.",
                tags: ["psychology", "socializing", "power", "applied"],
                listIds: ["Conversation Prep", "Applied Books"],
            },
            {
                kind: "theory",
                title: "Reciprocity & social proof (Influence)",
                summary: "People tend to return favors and look to others' behavior under uncertainty. Apply: offer genuine help or credit first in one conversation today and notice the shift.",
                source: "Robert Cialdini — Influence: The Psychology of Persuasion",
                tags: ["psychology", "persuasion", "socializing", "book"],
                listIds: ["Conversation Prep", "Applied Books"],
            },
            {
                kind: "advice",
                title: "Ask about their world before pitching yours",
                summary: "Genuine curiosity outperforms trying to sound impressive. Apply: ask two follow-up questions about what someone cares about before sharing your own story.",
                source: "Dale Carnegie — How to Win Friends and Influence People (core principle)",
                tags: ["socializing", "listening", "advice", "book"],
                listIds: ["Conversation Prep", "Applied Books"],
            },
            {
                kind: "theory",
                title: "Defensive power awareness (48 Laws of Power)",
                summary: "Treat power dynamics as pattern recognition—not a script to manipulate people. Apply: notice once this week when someone reacts to status or insecurity, and stay composed instead of escalating.",
                source: "Robert Greene — The 48 Laws of Power (defensive lens)",
                tags: ["power", "socializing", "boundaries", "book"],
                listIds: ["Conversation Prep", "Applied Books"],
            },
            {
                kind: "argument",
                title: "Tactical empathy beats arguing logic alone",
                summary: "Claim: labeling what the other person feels lowers defensiveness before problem-solving. Counter: overuse sounds scripted if you don't actually care. Apply: reflect one emotion back accurately in a tense talk.",
                source: "Chris Voss — Never Split the Difference (concept)",
                tags: ["negotiation", "empathy", "argument", "book"],
                listIds: ["Conversation Prep", "Applied Books"],
            },
            {
                kind: "belief",
                title: "A book isn't learned until I've tested one idea",
                summary: "Reading feels productive, but application creates judgment. Would change my mind if: a purely conceptual idea changed how I interpret something without needing an action step.",
                tags: ["belief", "applied", "learning"],
                listIds: ["Conversation Prep", "Applied Books"],
            },
            {
                kind: "question",
                title: "Where did I use this idea—and what actually happened?",
                summary: "Post-conversation check for moving a concept from memory into lived evidence via Mark applied.",
                tags: ["question", "applied", "reflection"],
                listIds: ["Conversation Prep", "Applied Books"],
            },
            {
                kind: "theory",
                title: "System 1 vs. System 2 (fast vs. slow thinking)",
                summary: "Quick intuition runs on shortcuts; deliberate reasoning catches blind spots. Apply: pause on one snap judgment this week and check what assumption drove it.",
                source: "Daniel Kahneman — Thinking, Fast and Slow",
                tags: ["psychology", "thinking", "bias", "book"],
                listIds: ["Conversation Prep", "Applied Books"],
            },
        ],
    },
];

/**
 * Return cloned knowledge/create payloads for a starter Conversation Prep pack.
 * @param {string} packId
 */
export function buildConversationPrepEntries(packId) {
    const pack = CONVERSATION_PREP_PACKS.find(p => p.id === packId);
    if (!pack) { return []; }
    return pack.items.map(item => ({
        ...item,
        tags: [...(item.tags || [])],
        listIds: [...(item.listIds || [])],
        origin: "sample",
    }));
}
