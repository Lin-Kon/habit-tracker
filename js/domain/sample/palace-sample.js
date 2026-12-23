import { TODAY, addDays } from "../time-math.js";

/* palace-sample.js: starter Memory Palace sample fixtures. */
export function makeSampleMemoryPalaces(today = TODAY()) {
    return [
        {
            id: "mp_sample_home",
            name: "Childhood Home",
            theme: "home",
            createdAt: addDays(today, -14),
            rooms: [
                {
                    id: "rm_sample_door",
                    name: "Front Porch & Door",
                    loci: [
                        {
                            id: "loc_sample_1",
                            anchor: "Brass Doorknob",
                            cue: "👁️ A glowing neon key spinning mid-air and shooting sparks when touched",
                            fact: "SM-2 spaced repetition: quality < 3 resets reps to 0 and interval to 1 day; quality >= 3 scales interval by ease factor.",
                            intervalDays: 1,
                            ease: 2.5,
                            reps: 0,
                            nextReview: today,
                            lastReview: null,
                            attempts: 0,
                        },
                        {
                            id: "loc_sample_2",
                            anchor: "Coir Welcome Mat",
                            cue: "✋ Warm golden sand pouring upward from the bristles into your shoes",
                            fact: "Minimum Viable Floor: logging even 1–2 reps or 2 minutes on rough days preserves habit identity without breaking continuity.",
                            intervalDays: 1,
                            ease: 2.36,
                            reps: 1,
                            nextReview: addDays(today, -1),
                            lastReview: addDays(today, -2),
                            attempts: 2,
                        },
                    ],
                },
                {
                    id: "rm_sample_study",
                    name: "Study Desk",
                    loci: [
                        {
                            id: "loc_sample_3",
                            anchor: "Green Banker's Lamp",
                            cue: "🔊 Vibrating and humming like a giant brass tuning fork on the oak desk",
                            fact: "Dependency rule: domain -> application -> infrastructure -> ui (domain stays pure JS with zero DOM or browser APIs).",
                            intervalDays: 3,
                            ease: 2.6,
                            reps: 2,
                            nextReview: today,
                            lastReview: addDays(today, -3),
                            attempts: 2,
                        },
                        {
                            id: "loc_sample_4",
                            anchor: "Wall Bookshelf",
                            cue: "📚 Leather-bound books flapping like birds and dropping bookmarks like feathers",
                            fact: "Active Recall + Spacing: closing notes to retrieve an answer strengthens memory traces far more than passive re-reading.",
                            intervalDays: 8,
                            ease: 2.7,
                            reps: 3,
                            nextReview: addDays(today, 4),
                            lastReview: addDays(today, -4),
                            attempts: 3,
                        },
                    ],
                },
                {
                    id: "rm_sample_kitchen",
                    name: "Kitchen Counter",
                    loci: [
                        {
                            id: "loc_sample_5",
                            anchor: "Whistling Kettle",
                            cue: "👃 Sharp smell of roasted coffee beans erupting from the spout in purple steam",
                            fact: "If-Then Implementation Intention: 'After [existing daily anchor], I will do [tiny 2-minute step].'",
                            intervalDays: 14,
                            ease: 2.8,
                            reps: 4,
                            nextReview: addDays(today, 10),
                            lastReview: addDays(today, -4),
                            attempts: 4,
                        },
                    ],
                },
            ],
        },
        {
            id: "mp_sample_library",
            name: "Grand Reading Hall",
            theme: "library",
            createdAt: addDays(today, -7),
            rooms: [
                {
                    id: "rm_sample_foyer",
                    name: "Marble Entrance",
                    loci: [
                        {
                            id: "loc_sample_6",
                            anchor: "Stone Lion Statue",
                            cue: "🦁 Roaring Shakespearean sonnets while juggling flaming fountain pens",
                            fact: "Subjunctive mood: use 'were' instead of 'was' for hypothetical or contrary-to-fact wishes (e.g., 'If I were you').",
                            intervalDays: 1,
                            ease: 2.5,
                            reps: 0,
                            nextReview: today,
                            lastReview: null,
                            attempts: 0,
                        },
                        {
                            id: "loc_sample_7",
                            anchor: "Grandfather Clock",
                            cue: "⏰ Pendulum swinging a giant silver semicolon back and forth",
                            fact: "Semicolon usage: joins two closely related independent clauses without a coordinating conjunction.",
                            intervalDays: 3,
                            ease: 2.5,
                            reps: 2,
                            nextReview: today,
                            lastReview: addDays(today, -3),
                            attempts: 2,
                        },
                    ],
                },
            ],
        },
    ];
}
