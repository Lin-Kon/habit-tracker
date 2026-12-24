/* identity.js: Identity-based profile titles, role badges, and local Year in Review narratives (ENGAGE-008).
   Pure, browser-free domain module. Grounded only in logged local user history. */

import { isDone, totalDone } from "./habits.js";

export const PROFILE_TITLES = [
    { min: 0, level: 1, title: "Beginner" },
    { min: 10, level: 2, title: "Builder" },
    { min: 50, level: 3, title: "Steady Hand" },
    { min: 150, level: 4, title: "Practitioner" },
    { min: 365, level: 5, title: "Architect" },
];

export const ROLE_BADGE_RULES = [
    { id: "role_reader", title: "Reader", icon: "📚", threshold: 10, pattern: /\b(read|book|study|learn|page)/i },
    { id: "role_riser", title: "Early Riser", icon: "🌅", threshold: 10, pattern: /\b(wake|morning|rise|early)/i },
    { id: "role_mover", title: "Mover", icon: "🏃", threshold: 10, pattern: /\b(walk|run|gym|workout|exercise|stretch|yoga)/i },
    { id: "role_reflector", title: "Reflector", icon: "✍️", threshold: 10, pattern: /\b(journal|reflect|meditat|breathe|write)/i },
    { id: "role_maker", title: "Maker", icon: "🛠️", threshold: 10, pattern: /\b(build|code|create|draw|music|practice)/i },
];

/** Return the user's current evolving profile title and next milestone. */
export function profileTitleForTotal(totalCompletions = 0) {
    const total = Math.max(0, Math.floor(Number(totalCompletions) || 0));
    let current = PROFILE_TITLES[0];
    let next = null;
    for (let i = 0; i < PROFILE_TITLES.length; i += 1) {
        if (total >= PROFILE_TITLES[i].min) {
            current = PROFILE_TITLES[i];
            next = PROFILE_TITLES[i + 1] || null;
        }
    }
    return {
        title: current.title,
        level: current.level,
        total,
        nextTitle: next ? next.title : null,
        nextAt: next ? next.min : null,
    };
}

/** Award role-based identity badges from habits matching each role rule. */
export function roleBadgesForHabits(habits = []) {
    const list = Array.isArray(habits) ? habits.filter(h => h && h.type !== "group") : [];
    return ROLE_BADGE_RULES.map(rule => {
        const count = list
            .filter(h => rule.pattern.test(`${h.name || ""} ${h.desc || ""}`))
            .reduce((sum, h) => sum + totalDone(h), 0);
        return {
            id: rule.id,
            title: rule.title,
            icon: rule.icon,
            count,
            threshold: rule.threshold,
            earned: count >= rule.threshold,
        };
    });
}

/**
 * Synthesize a local Year in Review narrative with turning points for `year`.
 * Purely derived from logged habit dates; returns honest empty guidance when no logs exist.
 */
export function yearInReviewNarrative(habits = [], year = String(new Date().getFullYear())) {
    const yr = String(year);
    const prefix = `${yr}-`;
    const list = Array.isArray(habits) ? habits.filter(h => h && h.type !== "group") : [];
    const monthCounts = new Map();
    const habitCounts = new Map();
    let totalCheckIns = 0;

    for (const h of list) {
        const doneObj = h.done && typeof h.done === "object" ? h.done : {};
        let hTotal = 0;
        for (const date of Object.keys(doneObj)) {
            if (!date.startsWith(prefix) || !isDone(h, date)) { continue; }
            const month = date.slice(0, 7);
            monthCounts.set(month, (monthCounts.get(month) || 0) + 1);
            hTotal += 1;
            totalCheckIns += 1;
        }
        if (hTotal > 0) {
            habitCounts.set(h.name || "Habit", hTotal);
        }
    }

    if (!totalCheckIns) {
        return {
            year: yr,
            totalCheckIns: 0,
            activeMonths: 0,
            topHabit: null,
            turningPoint: null,
            paragraphs: [`No check-ins logged for ${yr} yet. Every small start counts when you are ready.`],
        };
    }

    const sortedMonths = [...monthCounts.entries()].sort((a, b) => b[1] - a[1]);
    const turningPoint = { month: sortedMonths[0][0], count: sortedMonths[0][1] };
    const sortedHabits = [...habitCounts.entries()].sort((a, b) => b[1] - a[1]);
    const topHabit = { name: sortedHabits[0][0], count: sortedHabits[0][1] };
    const titleInfo = profileTitleForTotal(totalCheckIns);

    return {
        year: yr,
        totalCheckIns,
        activeMonths: monthCounts.size,
        topHabit,
        turningPoint,
        paragraphs: [
            `In ${yr}, you logged ${totalCheckIns} check-ins across ${monthCounts.size} active month${monthCounts.size === 1 ? "" : "s"}, earning the title "${titleInfo.title}".`,
            `Your strongest anchor was ${topHabit.name} (${topHabit.count} check-ins), and your peak turning point came in ${turningPoint.month} (${turningPoint.count} check-ins).`,
        ],
    };
}
