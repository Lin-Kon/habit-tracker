import { TODAY, addDays } from "../time-math.js";

/* lifeos-sample.js: starter tasks, knowledge bank, reflections, plans, reviews, mood, likings, promises, cooldowns, and profile fixtures. */
export function makeSampleTasks(today = TODAY()) {
    return [
        { id: "task_sample_read", title: "Read one chapter", notes: "Capture one useful idea afterward.", dueAt: `${today}T19:00:00`, goalId: "g1", lifeArea: "learning", status: "open", createdAt: addDays(today, -2), updatedAt: addDays(today, -2), completedAt: null },
        { id: "task_sample_review", title: "Review weekly direction", notes: "Choose one sustainable adjustment.", dueAt: null, goalId: "g1", lifeArea: "planning", status: "completed", createdAt: addDays(today, -4), updatedAt: addDays(today, -1), completedAt: addDays(today, -1) },
    ];
}

export function makeSampleKnowledgeBank(today = TODAY()) {
    return [
        { id: "kb_sample_active_recall", title: "Active recall", summary: "Close the notes and retrieve the answer before checking.", notes: "Use for study sessions.", source: "Sample learning note", tags: ["learning", "memory"], origin: "user", goalId: "g1", taskId: "task_sample_read", createdAt: addDays(today, -5), updatedAt: addDays(today, -1), recallCount: 2, appliedAt: addDays(today, -1), applicationNote: "Used during the chapter review.", palaceLink: { palaceId: "mp_sample_home", roomId: "rm_sample_study", locusId: "loc_sample_4" } },
        { id: "kb_sample_if_then", title: "If-Then intention", summary: "After an existing anchor, take one tiny next step.", notes: "Keep the step easy to start.", source: "Sample technique", tags: ["habits", "planning"], origin: "coach", goalId: "g1", taskId: null, createdAt: addDays(today, -3), updatedAt: addDays(today, -3), recallCount: 0, appliedAt: null, palaceLink: null },
    ];
}

export function makeSamplePeriodReflections(today = TODAY()) {
    return [
        { id: "reflection_sample_week", period: "weekly", periodKey: today, text: "I returned to reading after a difficult week.", whatMattered: "Returning gently mattered.", learned: "Small starts reduce resistance.", next: "Keep one short reading session.", goalId: "g1", taskId: "task_sample_read", habitId: "r", createdAt: addDays(today, -1), updatedAt: addDays(today, -1) },
    ];
}

export function makeSamplePeriodPlans(today = TODAY()) {
    return [
        { id: "plan_sample_week", period: "weekly", periodKey: today, title: "A steady reading week", priorities: ["One chapter"], notes: "Protect recovery time and keep the first step small.", goalIds: ["g1"], taskIds: ["task_sample_read"], habitIds: ["r"], knowledgeIds: ["kb_sample_active_recall"], status: "draft", createdAt: addDays(today, -1), updatedAt: addDays(today, -1) },
    ];
}

export function makeSampleReviews(today = TODAY()) {
    return [{
        id: `rev_weekly_${today}`,
        period: "weekly",
        label: "Sample Week",
        headline: "18 logged check-ins led by \"Deep Work\".",
        totalCompletions: 18,
        roughDays: 1,
        avgMood: 4.1,
        wins: [{ id: "h_s1", name: "Deep Work", doneCount: 6, rate: 0.86, target: 1 }],
        blindSpots: [{ id: "h_s2", name: "Evening Stretch", doneCount: 1, rate: 0.14, target: 4 }],
        proposals: [{
            id: "rev_scale_h_s2",
            kind: "scale_down_target",
            habitId: "h_s2",
            title: "Lower target for \"Evening Stretch\"",
            reason: "Completed at 14% this week; a smaller baseline builds momentum.",
            suggestedTarget: 3,
            status: "pending",
        }],
        createdAt: new Date().toISOString(),
    }];
}

export function makeSampleMoodLogs(today = TODAY()) {
    const entries = [
        { offset: -6, mood: 4, energy: 4, tags: ["free_day"], note: "Quiet morning walk helped reset." },
        { offset: -5, mood: 3, energy: 3, tags: [], note: "Steady pace." },
        { offset: -4, mood: 2, energy: 2, tags: ["rush"], note: "Tight deadline day." },
        { offset: -3, mood: 4, energy: 3, tags: [], note: "Recovered after a full night's sleep." },
        { offset: -2, mood: 4, energy: 4, tags: [], note: "Deep work session clicked." },
        { offset: -1, mood: 5, energy: 4, tags: [], note: "Finished the chapter and reviewed notes." },
        { offset: 0, mood: 4, energy: 4, tags: [], note: "Clear head and calm start." },
    ];
    return entries.map(({ offset, mood, energy, tags, note }) => {
        const date = addDays(today, offset);
        const at = `${date}T09:30:00.000Z`;
        return {
            date,
            at,
            mood,
            energy,
            tags,
            note,
            checkIns: [{ at, mood, energy, tags }],
        };
    });
}

export function makeSampleLikings() {
    return [
        { id: "lk_sample_coffee", category: "comfort", label: "Pour-over coffee", weight: 5 },
        { id: "lk_sample_walk", category: "recovery", label: "Evening neighborhood walk", weight: 4 },
        { id: "lk_sample_lofi", category: "focus", label: "Rain & instrumental lo-fi", weight: 4 },
        { id: "lk_sample_tea", category: "reward", label: "Masala chai after study", weight: 3 },
    ];
}

export function makeSamplePromises(today = TODAY()) {
    return [
        {
            id: "prm_sample_read",
            title: "Read 20 pages five times this week",
            target: 5,
            progress: 3,
            periodDays: 7,
            startDate: addDays(today, -3),
            endDate: addDays(today, 4),
            consequenceType: "habit_cooldown",
            consequenceLabel: "1-week new-habit creation cooldown",
            consequenceDays: 7,
            consentAcknowledged: true,
            status: "active",
            evidenceSnapshot: { maxTarget: 5, baselineEffort: 4.2, sampleSize: 14, evidenceLevel: "strong" },
        },
        {
            id: "prm_sample_walk",
            title: "Morning walk three times",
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
    ];
}

export function makeSampleCooldowns(today = TODAY()) {
    // Past (expired) cooldown so history renders without blocking sample actions today.
    return [
        {
            type: "timer_freeze",
            label: "1-day timer freeze",
            startsOn: addDays(today, -18),
            endsOn: addDays(today, -17),
            reason: "Missed promise: Unplugged bedtime by 23:00",
        },
    ];
}

export function makeSampleProfile(today = TODAY()) {
    return { name: "Sam", age: "23-29", role: "grad", focus: ["career", "skills", "move", "body", "fun"], rel: "", kids: "", money: "", tone: "warm", at: today };
}
