import { TODAY, addDays } from "../time-math.js";

export function makeSampleTasks(today = TODAY()) {
    return [
        {
            id: "task_sample_grammar_mock",
            title: "Complete 50-question BCS English syntax drill",
            notes: "Time yourself for 35 minutes and flag tricky preposition rules.",
            dueAt: `${today}T18:00:00`,
            estMinutes: 40,
            priority: "high",
            goalId: "sg1",
            lifeArea: "learning",
            subtasks: [
                { id: "sub_g1", title: "Review conditional clauses summary", done: true },
                { id: "sub_g2", title: "Complete 50-question timed set", done: false },
                { id: "sub_g3", title: "Log missed rules in Knowledge Bank", done: false },
            ],
            status: "open",
            createdAt: addDays(today, -2),
            updatedAt: addDays(today, -1),
            completedAt: null,
        },
        {
            id: "task_sample_read",
            title: "Read one chapter & synthesize 3 key takeaways",
            notes: "Capture one useful idea afterward and test active recall.",
            dueAt: `${today}T21:00:00`,
            estMinutes: 30,
            priority: "high",
            goalId: "sg1",
            lifeArea: "learning",
            subtasks: [
                { id: "sub_r1", title: "Read 20 pages distraction-free", done: true },
                { id: "sub_r2", title: "Write 3 bullet takeaways from memory", done: false },
            ],
            status: "open",
            createdAt: addDays(today, -2),
            updatedAt: addDays(today, -2),
            completedAt: null,
        },
        {
            id: "task_sample_arch_doc",
            title: "Draft offline storage migration checklist",
            notes: "Verify IndexedDB slice boundaries and backup encryption round-trip.",
            dueAt: `${addDays(today, 2)}T17:00:00`,
            estMinutes: 45,
            priority: "normal",
            goalId: "sg3",
            lifeArea: "career",
            subtasks: [
                { id: "sub_a1", title: "Audit state slices in core.js", done: true },
                { id: "sub_a2", title: "Verify legacy single-row fallback", done: true },
                { id: "sub_a3", title: "Run integration test suite", done: false },
            ],
            status: "open",
            createdAt: addDays(today, -3),
            updatedAt: addDays(today, -1),
            completedAt: null,
        },
        {
            id: "task_sample_shoes",
            title: "Rotate running shoes & prep morning gear",
            notes: "Set out water bottle and timer before 22:30.",
            dueAt: `${addDays(today, 1)}T22:00:00`,
            estMinutes: 10,
            priority: "low",
            goalId: "sg2",
            lifeArea: "health",
            subtasks: [],
            status: "open",
            createdAt: addDays(today, -1),
            updatedAt: addDays(today, -1),
            completedAt: null,
        },
        {
            id: "task_sample_review",
            title: "Review weekly direction & recalibrate targets",
            notes: "Choose one sustainable adjustment based on energy logs.",
            dueAt: null,
            estMinutes: 20,
            priority: "normal",
            goalId: "sg1",
            lifeArea: "planning",
            subtasks: [
                { id: "sub_rev1", title: "Inspect 7-day mood & energy curve", done: true },
                { id: "sub_rev2", title: "Approve or dismiss review proposals", done: true },
            ],
            status: "completed",
            createdAt: addDays(today, -4),
            updatedAt: addDays(today, -1),
            completedAt: addDays(today, -1),
        },
        {
            id: "task_sample_declutter",
            title: "Archive old browser reading tabs",
            notes: "Move reference links into Knowledge Bank.",
            dueAt: null,
            estMinutes: 15,
            priority: "low",
            goalId: null,
            lifeArea: "other",
            subtasks: [],
            status: "deferred",
            createdAt: addDays(today, -6),
            updatedAt: addDays(today, -2),
            completedAt: null,
        },
    ];
}

export function makeSampleKnowledgeBank(today = TODAY()) {
    return [
        {
            id: "kb_sample_active_recall",
            kind: "link",
            title: "Active recall + spacing",
            summary: "Close the notes and retrieve the answer before checking.",
            notes: "Testing yourself before re-reading strengthens long-term retention far more than highlighting.",
            source: "Make It Stick",
            url: "https://en.wikipedia.org/wiki/Testing_effect",
            platform: "wikipedia",
            domain: "en.wikipedia.org",
            publishedAt: "2024-03-10",
            tags: ["learning", "memory", "study"],
            relatedIds: ["kb_sample_if_then", "kb_sample_subjunctive"],
            listIds: [],
            autoListIds: ["list:platform:wikipedia", "list:stage:proven", "list:goal:sg1"],
            visibility: "shareable",
            origin: "user",
            goalId: "sg1",
            taskId: "task_sample_read",
            createdAt: addDays(today, -12),
            updatedAt: addDays(today, -1),
            recallCount: 4,
            lastRecalledAt: addDays(today, -1),
            lastRecallQuality: 5,
            applications: [
                { at: addDays(today, -1), note: "Used during evening chapter synthesis.", goalId: "sg1", taskId: "task_sample_read" },
            ],
            appliedAt: addDays(today, -1),
            applicationNote: "Used during evening chapter synthesis.",
            palaceLink: { palaceId: "mp_sample_home", roomId: "rm_sample_study", locusId: "loc_sample_4" },
        },
        {
            id: "kb_sample_if_then",
            kind: "link",
            title: "If–Then implementation intention",
            summary: "After an existing daily anchor, execute one tiny 2-minute step.",
            notes: "Format: 'After [pouring morning coffee], I will [open my grammar workbook to page 1].'",
            source: "Peter Gollwitzer",
            url: "https://en.wikipedia.org/wiki/Implementation_intention",
            platform: "wikipedia",
            domain: "en.wikipedia.org",
            publishedAt: "2023-08-22",
            tags: ["habits", "execution", "planning"],
            relatedIds: ["kb_sample_active_recall", "kb_sample_min_viable"],
            listIds: [],
            autoListIds: ["list:platform:wikipedia", "list:stage:proven", "list:goal:sg1"],
            visibility: "shareable",
            origin: "coach",
            goalId: "sg1",
            taskId: "task_sample_grammar_mock",
            createdAt: addDays(today, -9),
            updatedAt: addDays(today, -2),
            recallCount: 3,
            lastRecalledAt: addDays(today, -2),
            lastRecallQuality: 5,
            applications: [
                { at: addDays(today, -2), note: "Paired morning tea with 10-minute grammar warm-up.", goalId: "sg1", taskId: "task_sample_grammar_mock" },
            ],
            appliedAt: addDays(today, -2),
            applicationNote: "Paired morning tea with 10-minute grammar warm-up.",
            palaceLink: { palaceId: "mp_sample_home", roomId: "rm_sample_kitchen", locusId: "loc_sample_6" },
        },
        {
            id: "kb_sample_min_viable",
            kind: "idea",
            title: "Minimum viable floor (rough-day rule)",
            summary: "Scale down to 10–20% effort on low-energy days instead of zero.",
            notes: "Preserves habit identity and streak continuity during deadlines or illness.",
            source: "LifeOS Field Guide",
            url: null,
            platform: null,
            domain: null,
            publishedAt: null,
            tags: ["resilience", "habits", "energy"],
            relatedIds: ["kb_sample_if_then"],
            listIds: [],
            autoListIds: ["list:stage:proven", "list:goal:sg2"],
            visibility: "shareable",
            origin: "coach",
            goalId: "sg2",
            taskId: null,
            createdAt: addDays(today, -7),
            updatedAt: addDays(today, -4),
            recallCount: 2,
            lastRecalledAt: addDays(today, -4),
            lastRecallQuality: 4,
            applications: [
                { at: addDays(today, -4), note: "Did a 10-minute run instead of 30 on deadline day.", goalId: "sg2", taskId: null },
            ],
            appliedAt: addDays(today, -4),
            applicationNote: "Did a 10-minute run instead of 30 on deadline day.",
            palaceLink: { palaceId: "mp_sample_home", roomId: "rm_sample_door", locusId: "loc_sample_2" },
        },
        {
            id: "kb_sample_subjunctive",
            kind: "link",
            title: "Subjunctive mood in formal English",
            summary: "Use 'were' instead of 'was' in contrary-to-fact conditional clauses.",
            notes: "Example: 'If I were responsible for the audit, I would verify every slice.'",
            source: "BCS English Grammar Notes",
            url: "https://en.wikipedia.org/wiki/English_subjunctive",
            platform: "wikipedia",
            domain: "en.wikipedia.org",
            publishedAt: "2024-01-15",
            tags: ["english", "grammar", "bcs"],
            relatedIds: ["kb_sample_active_recall"],
            listIds: [],
            autoListIds: ["list:platform:wikipedia", "list:stage:memorizing", "list:goal:sg1"],
            visibility: "private",
            origin: "user",
            goalId: "sg1",
            taskId: "task_sample_grammar_mock",
            createdAt: addDays(today, -5),
            updatedAt: addDays(today, -5),
            recallCount: 1,
            lastRecalledAt: addDays(today, -5),
            lastRecallQuality: 3,
            applications: [],
            appliedAt: null,
            applicationNote: "",
            palaceLink: { palaceId: "mp_sample_library", roomId: "rm_sample_foyer", locusId: "loc_sample_8" },
        },
        {
            id: "kb_sample_layer_rule",
            kind: "idea",
            title: "Strict 4-layer dependency direction",
            summary: "domain -> application -> infrastructure -> ui (never import upward).",
            notes: "Keeping domain pure JS ensures 100% deterministic Node unit testing with zero DOM mocks.",
            source: "Architecture Notes",
            url: null,
            platform: null,
            domain: null,
            publishedAt: null,
            tags: ["architecture", "engineering", "clean-code"],
            relatedIds: [],
            listIds: [],
            autoListIds: ["list:stage:inbox", "list:goal:sg3"],
            visibility: "private",
            origin: "user",
            goalId: "sg3",
            taskId: "task_sample_arch_doc",
            createdAt: addDays(today, -3),
            updatedAt: addDays(today, -3),
            recallCount: 0,
            lastRecalledAt: null,
            lastRecallQuality: null,
            applications: [],
            appliedAt: null,
            applicationNote: "",
            palaceLink: null,
        },
    ];
}

export function makeSamplePeriodReflections(today = TODAY()) {
    return [
        {
            id: "reflection_sample_week",
            period: "weekly",
            periodKey: today,
            text: "I returned to steady reading and grammar drills after a mid-week deadline rush.",
            whatMattered: "Using the minimum viable floor on Thursday kept my momentum intact without burnout.",
            learned: "Starting with a 10-minute timer removes almost all friction.",
            next: "Protect the 09:00–11:00 deep work block before checking messages.",
            goalId: "sg1",
            taskId: "task_sample_read",
            habitId: "s10",
            createdAt: addDays(today, -1),
            updatedAt: addDays(today, -1),
        },
        {
            id: "reflection_sample_prev_week",
            period: "weekly",
            periodKey: addDays(today, -7),
            text: "Morning runs felt effortless once I laid out gear the night before.",
            whatMattered: "Reducing morning decisions saved 20 minutes of hesitation.",
            learned: "Evening wind-down directly drives morning energy.",
            next: "Keep bedtime anchored before 23:15 on weekdays.",
            goalId: "sg2",
            taskId: "task_sample_review",
            habitId: "s7",
            createdAt: addDays(today, -7),
            updatedAt: addDays(today, -7),
        },
    ];
}

export function makeSamplePeriodPlans(today = TODAY()) {
    return [
        {
            id: "plan_sample_week",
            period: "weekly",
            periodKey: today,
            title: "Steady BCS Syntax & Deep Work Sprint",
            priorities: [
                "Complete 50-question syntax drill",
                "Read 20 pages daily",
                "4 morning runs before 08:00",
            ],
            notes: "Protect recovery windows after high-focus blocks and keep entry steps small.",
            goalIds: ["sg1", "sg3"],
            taskIds: ["task_sample_grammar_mock", "task_sample_read"],
            habitIds: ["s1", "s10", "s11"],
            knowledgeIds: ["kb_sample_active_recall", "kb_sample_if_then"],
            status: "active",
            createdAt: addDays(today, -2),
            updatedAt: addDays(today, -1),
        },
        {
            id: "plan_sample_month",
            period: "monthly",
            periodKey: today.slice(0, 7),
            title: "Quarter Milestone: Grammar Mastery & Portfolio Architecture",
            priorities: [
                "60h BCS English syllabus",
                "40h Systems deep work",
                "Zero skipped sleep anchors",
            ],
            notes: "Review weekly every Friday evening and adjust targets based on actual completion evidence.",
            goalIds: ["sg1", "sg2", "sg3"],
            taskIds: ["task_sample_arch_doc"],
            habitIds: ["s1", "s2", "s11"],
            knowledgeIds: ["kb_sample_min_viable"],
            status: "draft",
            createdAt: addDays(today, -10),
            updatedAt: addDays(today, -3),
        },
    ];
}

export function makeSampleReviews(today = TODAY()) {
    const lastWeek = addDays(today, -7);
    return [
        {
            id: `rev_weekly_${today}`,
            period: "weekly",
            label: "This Week",
            headline: "24 logged check-ins led by \"Deep work\" and \"English grammar\".",
            totalCompletions: 24,
            roughDays: 1,
            avgMood: 3.9,
            wins: [
                { id: "s9", name: "Deep work", doneCount: 5, rate: 1.0, target: 90 },
                { id: "s1", name: "English grammar", doneCount: 5, rate: 1.0, target: 45 },
                { id: "s7", name: "Drink water", doneCount: 6, rate: 0.86, target: 8 },
            ],
            blindSpots: [
                { id: "s6", name: "Morning run", doneCount: 1, rate: 0.25, target: 4 },
                { id: "s11", name: "Journal", doneCount: 1, rate: 0.33, target: 3 },
            ],
            proposals: [
                {
                    id: "rev_scale_s6",
                    kind: "scale_down_target",
                    habitId: "s6",
                    title: "Lower target for \"Morning run\" from 4 to 3/week",
                    reason: "Completed 1 of 4 sessions this week; a 3x baseline builds consistency without skipping recovery.",
                    suggestedTarget: 3,
                    status: "pending",
                },
                {
                    id: "rev_anchor_s11",
                    kind: "reschedule_window",
                    habitId: "s11",
                    title: "Anchor \"Journal\" right after \"Bedtime\" wind-down",
                    reason: "Evening logs succeeded 80% more often than afternoon attempts.",
                    suggestedBy: "evening",
                    status: "pending",
                },
            ],
            createdAt: `${today}T08:15:00.000Z`,
        },
        {
            id: `rev_weekly_${lastWeek}`,
            period: "weekly",
            label: "Last Week",
            headline: "21 logged check-ins with steady weekday momentum.",
            totalCompletions: 21,
            roughDays: 0,
            avgMood: 4.2,
            wins: [
                { id: "s8", name: "Read", doneCount: 6, rate: 0.86, target: 20 },
                { id: "s10", name: "Meditate", doneCount: 5, rate: 0.71, target: 1 },
            ],
            blindSpots: [
                { id: "s2", name: "English literature", doneCount: 2, rate: 0.4, target: 30 },
            ],
            proposals: [
                {
                    id: "rev_tiny_s2",
                    kind: "enable_minimum_floor",
                    habitId: "s2",
                    title: "Add a 10-minute minimum floor to \"English literature\"",
                    reason: "Two sessions were skipped on high-workload afternoons; a 10-minute floor keeps the streak intact.",
                    suggestedTiny: 10,
                    status: "approved",
                },
            ],
            createdAt: `${lastWeek}T08:15:00.000Z`,
        },
    ];
}

export function makeSampleMoodLogs(today = TODAY()) {
    const days = [
        { offset: -13, mood: 4, energy: 4, tags: ["focused"], note: "Strong start to the two-week sprint." },
        { offset: -12, mood: 4, energy: 3, tags: [], note: "Cleared grammar chapter early." },
        { offset: -11, mood: 3, energy: 3, tags: ["tired"], note: "Light afternoon slump; kept water intake up." },
        { offset: -10, mood: 5, energy: 5, tags: ["walk", "focused"], note: "Morning run + 90m deep work clicked." },
        { offset: -9, mood: 4, energy: 4, tags: [], note: "Steady pace across study blocks." },
        { offset: -8, mood: 3, energy: 4, tags: ["social"], note: "Met study group; less solo reading." },
        { offset: -7, mood: 4, energy: 3, tags: ["free_day"], note: "Quiet Sunday reset and weekly review." },
        { offset: -6, mood: 4, energy: 4, tags: ["walk"], note: "Quiet morning walk helped reset." },
        { offset: -5, mood: 3, energy: 3, tags: [], note: "Steady pace, hit minimum floor on literature." },
        { offset: -4, mood: 2, energy: 2, tags: ["rush", "tired"], note: "Tight deadline day; switched to minimum viable floor." },
        { offset: -3, mood: 4, energy: 3, tags: ["rested"], note: "Recovered after a full night's sleep." },
        { offset: -2, mood: 4, energy: 4, tags: ["focused"], note: "Deep work session clicked without phone distractions." },
        { offset: -1, mood: 5, energy: 4, tags: ["win"], note: "Finished the chapter and reviewed memory palace loci." },
        {
            offset: 0,
            mood: 4,
            energy: 4,
            tags: ["calm", "focused"],
            note: "Clear head after morning meditation.",
            extraCheckIns: [
                { hour: "14:15:00.000Z", mood: 3, energy: 3, tags: ["afternoon_dip"] },
            ],
        },
    ];

    return days.map(({ offset, mood, energy, tags, note, extraCheckIns = [] }) => {
        const date = addDays(today, offset);
        const primaryAt = `${date}T09:15:00.000Z`;
        const checkIns = [
            { at: primaryAt, mood, energy, tags },
            ...extraCheckIns.map(c => ({
                at: `${date}T${c.hour}`,
                mood: c.mood,
                energy: c.energy,
                tags: c.tags,
            })),
        ];
        return {
            date,
            at: primaryAt,
            mood,
            energy,
            tags,
            note,
            checkIns,
        };
    });
}

export function makeSampleLikings() {
    return [
        { id: "lk_sample_coffee", category: "comfort", label: "Pour-over coffee before deep work", weight: 5 },
        { id: "lk_sample_walk", category: "recovery", label: "20-minute evening neighborhood walk", weight: 5 },
        { id: "lk_sample_lofi", category: "focus", label: "Rain & instrumental lo-fi", weight: 4 },
        { id: "lk_sample_tea", category: "reward", label: "Masala chai after finishing grammar drills", weight: 4 },
        { id: "lk_sample_stretch", category: "recovery", label: "5-minute floor stretch between study rounds", weight: 3 },
        { id: "lk_sample_library", category: "environment", label: "Quiet corner desk by natural daylight", weight: 5 },
    ];
}

export function makeSamplePromises(today = TODAY()) {
    return [
        {
            id: "prm_sample_read",
            title: "Read 20 pages five times this week",
            target: 5,
            progress: 4,
            periodDays: 7,
            startDate: addDays(today, -4),
            endDate: addDays(today, 3),
            consequenceType: "habit_cooldown",
            consequenceLabel: "1-week new-habit creation cooldown",
            consequenceDays: 7,
            consentAcknowledged: true,
            status: "active",
            evidenceSnapshot: { maxTarget: 5, baselineEffort: 4.2, sampleSize: 14, evidenceLevel: "strong" },
        },
        {
            id: "prm_sample_deepwork",
            title: "Complete 4 weekday deep work blocks (90m)",
            target: 4,
            progress: 3,
            periodDays: 7,
            startDate: addDays(today, -3),
            endDate: addDays(today, 4),
            consequenceType: "timer_freeze",
            consequenceLabel: "1-day timer freeze",
            consequenceDays: 1,
            consentAcknowledged: true,
            status: "active",
            evidenceSnapshot: { maxTarget: 5, baselineEffort: 3.8, sampleSize: 14, evidenceLevel: "strong" },
        },
        {
            id: "prm_sample_walk",
            title: "Morning run three times",
            target: 3,
            progress: 3,
            periodDays: 7,
            startDate: addDays(today, -10),
            endDate: addDays(today, -3),
            consequenceType: "timer_freeze",
            consequenceLabel: "1-day timer freeze",
            consequenceDays: 1,
            consentAcknowledged: true,
            status: "kept",
            evidenceSnapshot: { maxTarget: 3, baselineEffort: 2.5, sampleSize: 7, evidenceLevel: "moderate" },
        },
        {
            id: "prm_sample_bedtime",
            title: "Unplugged bedtime by 23:00 five nights",
            target: 5,
            progress: 3,
            periodDays: 7,
            startDate: addDays(today, -25),
            endDate: addDays(today, -18),
            consequenceType: "timer_freeze",
            consequenceLabel: "1-day timer freeze",
            consequenceDays: 1,
            consentAcknowledged: true,
            status: "missed",
            evidenceSnapshot: { maxTarget: 5, baselineEffort: 4.0, sampleSize: 10, evidenceLevel: "moderate" },
        },
    ];
}

export function makeSampleCooldowns(today = TODAY()) {
    return [
        {
            type: "timer_freeze",
            label: "1-day timer freeze",
            startsOn: addDays(today, -18),
            endsOn: addDays(today, -17),
            reason: "Missed promise: Unplugged bedtime by 23:00 five nights",
        },
    ];
}

export function makeSampleProfile(today = TODAY()) {
    return {
        name: "Sam",
        age: "23-29",
        role: "grad",
        focus: ["career", "skills", "move", "body", "fun"],
        rel: "",
        kids: "",
        money: "",
        tone: "warm",
        at: addDays(today, -30),
    };
}

export function makeSampleRoutine() {
    return {
        blocks: [
            { id: "blk_sample_work", label: "Deep Study & Classes", kind: "fixed", start: "09:00", end: "13:00", days: [1, 2, 3, 4, 5] },
            { id: "blk_sample_lunch", label: "Lunch & Midday Reset", kind: "rest", start: "13:00", end: "14:00", days: [0, 1, 2, 3, 4, 5, 6] },
            { id: "blk_sample_commute", label: "Evening Walk / Errands", kind: "commute", start: "17:30", end: "18:30", days: [1, 2, 3, 4, 5] },
            { id: "blk_sample_social", label: "Study Group & Friends", kind: "social", start: "19:00", end: "20:30", days: [5, 6] },
        ],
        bufferPct: 15,
        setupDismissed: true,
    };
}

export function makeSampleMentorState() {
    return {
        persona: "stoic_companion",
        tone: "compassionate",
        closeness: 3.4,
        honesty: 0.72,
        sharedSecretsCount: 2,
        unlockedCompanions: ["default", "philosopher"],
    };
}

export function makeSampleFocusMode() {
    return {
        active: false,
        until: null,
        label: "",
        allowUrgent: true,
    };
}

export function makeSampleBaseProgression() {
    return {
        xp: 165,
        level: 3,
        upgrades: ["warm_desk", "bookshelf"],
        unlocks: ["promises", "memory_palace", "focus_mode", "wrapped_reviews"],
    };
}
