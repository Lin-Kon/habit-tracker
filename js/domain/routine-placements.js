/* routine-placements.js: pure habit/task placement suggestions for free routine windows. */
import { formatTimeRange } from "./time-math.js";

const toMinutes = hhmm => {
    const m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})$/);
    if (!m) { return null; }
    const h = Number(m[1]), min = Number(m[2]);
    if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) { return null; }
    return h * 60 + min;
};

const periodForMinute = min => {
    const m = ((min % 1440) + 1440) % 1440;
    if (m < 5 * 60) { return "late"; }
    if (m < 12 * 60) { return "morning"; }
    if (m < 17 * 60) { return "afternoon"; }
    if (m < 21 * 60) { return "evening"; }
    return "night";
};

/**
 * Suggest draft habit placements inside open free windows (pure, zero mutations).
 * Considers habit `by` period, `tier` ("anchor" | "growth" | "optional"),
 * and optional environment/emotion tags (e.g. "hot", "rain", "anxious").
 */
export function suggestHabitPlacements({
    habits = [],
    tasks = [],
    freeWindows = [],
    bufferPct = 15,
    envTags = [],
} = {}) {
    const tags = new Set((Array.isArray(envTags) ? envTags : []).map(t => String(t).toLowerCase()));
    const isHot = tags.has("hot") || tags.has("heat");
    const TIER_ORDER = { anchor: 0, growth: 1, optional: 2 };
    const PRIORITY_ORDER = { high: 0, normal: 1, low: 2 };

    const active = (Array.isArray(habits) ? habits : [])
        .filter(h => h && h.type !== "group" && !h.archived && !h.arch)
        .sort((a, b) => (TIER_ORDER[a.tier] ?? 1) - (TIER_ORDER[b.tier] ?? 1));

    const openTasks = (Array.isArray(tasks) ? tasks : [])
        .filter(t => t && t.status === "open" && typeof t.estMinutes === "number" && t.estMinutes > 0)
        .sort((a, b) => (PRIORITY_ORDER[a.priority] ?? 1) - (PRIORITY_ORDER[b.priority] ?? 1));

    const remaining = (Array.isArray(freeWindows) ? freeWindows : [])
        .filter(w => w && Number(w.minutes) > 0)
        .map(w => ({
            ...w,
            startMin: toMinutes(w.start) ?? 0,
            usable: Math.max(5, Math.round(w.minutes * (1 - Math.min(40, Math.max(0, Number(bufferPct) || 0)) / 100))),
        }));

    const place = ({ id, name, kind, tier, est, preferred }) => {
        let pick = preferred
            ? remaining.find(w => w.usable >= est && periodForMinute(w.startMin) === preferred)
            : null;
        if (!pick && isHot) {
            pick = remaining.find(w => w.usable >= est && ["morning", "evening"].includes(periodForMinute(w.startMin)));
        }
        if (!pick) {
            pick = remaining.find(w => w.usable >= est);
        }
        if (!pick) {
            return { id, name, kind, slot: null, estMinutes: est, reason: "No open slot fits today." };
        }
        pick.usable -= est;
        return {
            id,
            name,
            kind,
            tier,
            slot: { start: pick.start, end: pick.end },
            estMinutes: est,
            reason: preferred && periodForMinute(pick.startMin) === preferred
                ? `Matches your ${preferred} preference.`
                : isHot && ["morning", "evening"].includes(periodForMinute(pick.startMin))
                    ? "Placed in a cooler part of the day."
                    : `Fits open ${formatTimeRange(pick.start, pick.end)} block.`,
        };
    };

    const suggestions = [];
    for (const h of active) {
        const est = typeof h.estMinutes === "number" && h.estMinutes > 0 ? h.estMinutes : 10;
        const preferred = typeof h.by === "string" && h.by ? h.by.toLowerCase() : null;
        suggestions.push(place({ id: h.id, name: h.name, kind: "habit", tier: h.tier || "growth", est, preferred }));
    }
    for (const t of openTasks) {
        suggestions.push(place({ id: t.id, name: t.title, kind: "task", tier: t.priority || "normal", est: t.estMinutes, preferred: null }));
    }
    return suggestions;
}
