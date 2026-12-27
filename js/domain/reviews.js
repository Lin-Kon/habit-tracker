/* reviews.js: Weekly / Monthly / Yearly Wrapped-style reviews (REVIEW-001).
   Pure, browser-free domain module. Synthesizes wins, blind spots, and effort patterns
   into concrete, user-approvable schedule and goal revision proposals. */

const PERIOD_DAYS = {
    weekly: 7,
    monthly: 30,
    yearly: 365,
};

/**
 * Generate a Wrapped-style narrative review with proposed plan revisions.
 * @param {{ period?: "weekly" | "monthly" | "yearly", habits?: Array, moodEntries?: Array, roughDays?: number, label?: string }} input
 */
export function generateWrappedReview({
    period = "weekly",
    habits = [],
    moodEntries = [],
    roughDays = 0,
    label = "",
} = {}) {
    const kind = PERIOD_DAYS[period] ? period : "weekly";
    const windowDays = PERIOD_DAYS[kind];
    const activeHabits = (Array.isArray(habits) ? habits : []).filter(h => h && h.type !== "group");

    const habitSummaries = activeHabits.map(h => {
        const doneCount = h.done && typeof h.done === "object" ? Object.keys(h.done).length : 0;
        const rate = Number(Math.min(1, doneCount / windowDays).toFixed(2));
        return { id: h.id, name: h.name, doneCount, rate, target: h.target ?? 1 };
    });

    const wins = habitSummaries
        .filter(h => h.doneCount > 0)
        .sort((a, b) => b.rate - a.rate)
        .slice(0, 3);

    const blindSpots = habitSummaries
        .filter(h => h.rate < 0.35)
        .sort((a, b) => a.rate - b.rate)
        .slice(0, 3);

    const avgMood = Array.isArray(moodEntries) && moodEntries.length
        ? Number((moodEntries.reduce((s, e) => s + (Number(e.mood) || 3), 0) / moodEntries.length).toFixed(2))
        : null;

    const proposals = [];
    for (const spot of blindSpots) {
        if (spot.target && spot.target >= 4) {
            proposals.push({
                id: `rev_scale_${spot.id}`,
                kind: "scale_down_target",
                habitId: spot.id,
                title: `Lower target for "${spot.name}"`,
                reason: `Completed at ${Math.round(spot.rate * 100)}% this ${kind.replace("ly", "")}; a smaller baseline builds momentum.`,
                suggestedTarget: Math.max(1, Math.round(spot.target * 0.7)),
                status: "pending",
            });
        } else {
            proposals.push({
                id: `rev_slot_${spot.id}`,
                kind: "simplify_habit",
                habitId: spot.id,
                title: `Add a 2-minute fallback for "${spot.name}"`,
                reason: `Low completion (${Math.round(spot.rate * 100)}%). Keep the habit alive with a micro-effort version.`,
                suggestedTarget: 1,
                status: "pending",
            });
        }
    }

    if (wins.length > 0 && wins[0].rate >= 0.85) {
        proposals.push({
            id: `rev_stretch_${wins[0].id}`,
            kind: "optional_stretch",
            habitId: wins[0].id,
            title: `Optional stretch for "${wins[0].name}"`,
            reason: `Strong consistency (${Math.round(wins[0].rate * 100)}%). You have room to level up if it feels exciting.`,
            suggestedTarget: Math.max(1, Math.round((wins[0].target || 1) * 1.15)),
            status: "pending",
        });
    }

    const totalCompletions = habitSummaries.reduce((s, h) => s + h.doneCount, 0);
    const headline = wins.length
        ? `${totalCompletions} logged check-ins led by "${wins[0].name}".`
        : totalCompletions > 0
            ? `${totalCompletions} effort check-ins logged this period.`
            : "Fresh slate — pick one tiny win to kick off the next period.";

    const now = new Date().toISOString();
    return {
        id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        period: kind,
        label: label || kind,
        headline,
        totalCompletions,
        roughDays: Number(roughDays) || 0,
        avgMood,
        wins,
        blindSpots,
        proposals,
        createdAt: now,
        updatedAt: now,
    };
}

/**
 * Mark a review proposal as "approved" or "dismissed".
 */
export function decideProposal(review, proposalId, decision) {
    if (!review || !Array.isArray(review.proposals)) {
        return { ok: false, error: "Invalid review." };
    }
    if (decision !== "approved" && decision !== "dismissed") {
        return { ok: false, error: `Invalid decision: ${decision}` };
    }
    let updated = null;
    const proposals = review.proposals.map(p => {
        if (p.id !== proposalId) { return p; }
        updated = { ...p, status: decision };
        return updated;
    });
    if (!updated) {
        return { ok: false, error: `Proposal not found: ${proposalId}` };
    }
    return { ok: true, proposal: updated, review: { ...review, proposals } };
}
