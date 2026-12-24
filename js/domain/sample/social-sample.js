import { TODAY, addDays } from "../time-math.js";

export function makeSampleFriends(today = TODAY()) {
    return [
        {
            id: "mira",
            name: "Mira",
            emoji: "🪴",
            style: "curious",
            line: "No agenda today. We can just look around.",
            visits: 6,
            lastSeenAt: `${today}T18:30:02`,
        },
        {
            id: "orin",
            name: "Orin",
            emoji: "🦊",
            style: "playful",
            line: "I found a small detail worth noticing.",
            visits: 4,
            lastSeenAt: addDays(today, -1) + "T16:10:00",
        },
        {
            id: "sana",
            name: "Sana",
            emoji: "🕯️",
            style: "quiet",
            line: "You can sit here for a while. Nothing needs fixing.",
            visits: 5,
            lastSeenAt: addDays(today, -2) + "T21:15:00",
        },
        {
            id: "kael",
            name: "Kael",
            emoji: "🧭",
            style: "grounded",
            line: "Small anchors hold steady even on windy weeks.",
            visits: 2,
            lastSeenAt: addDays(today, -4) + "T09:40:00",
        },
    ];
}

export function makeSampleFriendMessages(today = TODAY()) {
    const yesterday = addDays(today, -1);
    const twoDaysAgo = addDays(today, -2);
    return [
        {
            id: "msg_sample_1",
            friendId: "mira",
            from: "user",
            text: "I finally finished the English grammar chapter today.",
            at: `${yesterday}T19:10:00`,
        },
        {
            id: "msg_sample_2",
            friendId: "mira",
            from: "friend",
            text: "That sounds like a great seed for your Knowledge Bank. What surprised you most about it?",
            at: `${yesterday}T19:10:02`,
        },
        {
            id: "msg_sample_3",
            friendId: "mira",
            from: "user",
            text: "I want a quiet evening.",
            at: `${today}T18:30:00`,
        },
        {
            id: "msg_sample_4",
            friendId: "mira",
            from: "friend",
            text: "That is worth noticing. What part feels most interesting to you?",
            at: `${today}T18:30:02`,
        },
        {
            id: "msg_sample_5",
            friendId: "orin",
            from: "user",
            text: "Kept my streak alive even on a low-energy day.",
            at: `${yesterday}T16:09:30`,
        },
        {
            id: "msg_sample_6",
            friendId: "orin",
            from: "friend",
            text: "Filing that under ‘unexpected but excellent’! Keep those coming.",
            at: `${yesterday}T16:10:00`,
        },
        {
            id: "msg_sample_7",
            friendId: "sana",
            from: "user",
            text: "Feeling a bit stretched thin after back-to-back deadlines.",
            at: `${twoDaysAgo}T21:14:20`,
        },
        {
            id: "msg_sample_8",
            friendId: "sana",
            from: "friend",
            text: "Stepping back often reveals what was crowding the table. What can safely wait until tomorrow?",
            at: `${twoDaysAgo}T21:15:00`,
        },
    ];
}

export function makeSampleGarden(today = TODAY()) {
    return {
        species: "cherry",
        stage: 9,
        water: 12,
        sunlight: 7,
        nutrients: 8,
        roots: 10,
        petBondPoints: 9,
        lastReason: "Completed habit: Deep work",
        lastCareAt: `${today}T10:30:00`,
        history: [
            { kind: "water", amount: 1, reason: "Completed habit: Deep work", at: `${today}T10:30:00` },
            { kind: "roots", amount: 1, reason: "Recorded a weekly reflection", at: `${today}T08:00:00` },
            { kind: "nutrients", amount: 1, reason: "Applied idea: Active recall", at: addDays(today, -1) + "T18:00:00" },
            { kind: "sunlight", amount: 1, reason: "Completed memory palace recall session", at: addDays(today, -1) + "T09:20:00`".replace("`", "") },
            { kind: "water", amount: 1, reason: "Completed habit: English grammar", at: addDays(today, -2) + "T11:15:00" },
            { kind: "roots", amount: 1, reason: "Kept promise: Morning run three times", at: addDays(today, -3) + "T07:45:00" },
        ],
        pet: {
            type: "cat",
            name: "Tom",
            emoji: "😾",
            line: "Tom is plotting against the curtains.",
            mood: "content",
            careCount: 6,
            history: [
                { action: "pet", mood: "content", line: "Tom tolerates your presence with a slow blink.", at: `${today}T08:10:00` },
                { action: "treat", mood: "playful", line: "Tom batted a paper ball under the bookshelf.", at: addDays(today, -1) + "T19:30:00" },
            ],
        },
    };
}
