/* discoveries.js: Self-echoes, data-backed weekLetter discoveries, and unannounced milestones (ENGAGE-007).
   Pure, browser-free domain module. Grounded only in logged user data; never fabricates patterns. */

import { isDone } from "./habits.js";
import { WD, parse } from "./time-math.js";

const HIDDEN_MILESTONES = [
    { key: "small_7", label: "Steady Floor", detail: "7 small steps logged on hard days.", test: s => s.smallSteps === 7 },
    { key: "streak_11", label: "Eleven Straight", detail: "An 11-day streak built quietly.", test: s => s.longestStreak === 11 },
    { key: "total_13", label: "Lucky Thirteen", detail: "13 total check-ins logged.", test: s => s.totalCompletions === 13 },
    { key: "total_23", label: "Quiet Momentum", detail: "23 check-ins completed.", test: s => s.totalCompletions === 23 },
    { key: "total_42", label: "The Answer", detail: "42 check-ins completed.", test: s => s.totalCompletions === 42 },
];

/**
 * Echo a habit's user-written purpose or description back on a hard day.
 * Returns null when the user has not written one.
 */
export function selfEchoLine(habit) {
    if (!habit || typeof habit !== "object") { return null; }
    const raw = String(habit.purpose || habit.desc || "").trim();
    if (!raw) { return null; }
    const clipped = raw.length > 120 ? `${raw.slice(0, 117)}…` : raw;
    return `Your own reason: "${clipped}"`;
}

/**
 * Identify the weekday with the highest completion count across `days`.
 * Requires at least 3 total completions so patterns are data-backed.
 */
export function weekdayPeakDiscovery(habits = [], days = []) {
    const counts = new Map();
    let total = 0;
    for (const d of days) {
        const dt = new Date(parse(d));
        if (Number.isNaN(dt.getTime())) { continue; }
        const wd = dt.getDay();
        for (const h of habits) {
            if (!h || h.type === "group") { continue; }
            if (isDone(h, d)) {
                counts.set(wd, (counts.get(wd) || 0) + 1);
                total += 1;
            }
        }
    }
    if (total < 3 || !counts.size) { return null; }
    let bestWd = null;
    let bestCount = 0;
    for (const [wd, count] of counts.entries()) {
        if (count > bestCount) {
            bestWd = wd;
            bestCount = count;
        }
    }
    const dayName = WD[bestWd] || "that day";
    return {
        weekday: bestWd,
        dayName,
        count: bestCount,
        total,
        text: `Your consistency peaked on ${dayName} (${bestCount} of ${total} check-ins).`,
    };
}

/**
 * Return a sporadic hidden breakthrough milestone when exact thresholds are hit,
 * complementing deterministic badges.
 */
export function unannouncedMilestone({ totalCompletions = 0, longestStreak = 0, smallSteps = 0 } = {}) {
    const snap = {
        totalCompletions: Math.max(0, Math.floor(Number(totalCompletions) || 0)),
        longestStreak: Math.max(0, Math.floor(Number(longestStreak) || 0)),
        smallSteps: Math.max(0, Math.floor(Number(smallSteps) || 0)),
    };
    const match = HIDDEN_MILESTONES.find(m => m.test(snap));
    return match ? { key: match.key, label: match.label, detail: match.detail } : null;
}
