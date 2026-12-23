import { TODAY, addDays } from "../time-math.js";

/* social-sample.js: starter friends, messages, and living garden fixtures. */
export function makeSampleFriends(today = TODAY()) {
    return [
        { id: "mira", name: "Mira", emoji: "🪴", style: "curious", line: "No agenda today. We can just look around.", visits: 3, lastSeenAt: addDays(today, -1) },
        { id: "orin", name: "Orin", emoji: "🦊", style: "playful", line: "I found a small detail worth noticing.", visits: 1, lastSeenAt: addDays(today, -4) },
        { id: "sana", name: "Sana", emoji: "🕯️", style: "quiet", line: "You can sit here for a while. Nothing needs fixing.", visits: 2, lastSeenAt: addDays(today, -2) },
    ];
}

export function makeSampleFriendMessages(today = TODAY()) {
    return [
        { id: "msg_sample_1", friendId: "mira", from: "user", text: "I want a quiet evening.", at: `${today}T18:30:00` },
        { id: "msg_sample_2", friendId: "mira", from: "friend", text: "That is worth noticing. What part feels most interesting to you?", at: `${today}T18:30:02` },
    ];
}

export function makeSampleGarden(today = TODAY()) {
    return {
        species: "cherry",
        stage: 9,
        water: 8,
        sunlight: 4,
        nutrients: 5,
        roots: 7,
        lastReason: "A week of steady care and learning",
        lastCareAt: `${today}T08:00:00`,
        history: [
            { kind: "roots", amount: 1, reason: "Recorded a weekly reflection", at: `${today}T08:00:00` },
            { kind: "nutrients", amount: 1, reason: "Applied idea: Active recall", at: addDays(today, -1) + "T18:00:00" },
        ],
        pet: {
            type: "cat",
            name: "Tom",
            emoji: "😾",
            line: "Tom is plotting against the curtains.",
            mood: "content",
            careCount: 4,
        },
    };
}
