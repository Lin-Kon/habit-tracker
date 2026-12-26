/* routine.js: Daily routine baseline, time blocks, and proactive window suggestions (pure domain module).
   Reuses state.settings.sleep for wake/sleep anchors so sleep is never duplicated. */
import { formatTimeRange } from "./time-math.js";

export const BLOCK_KINDS = ["fixed", "flex", "social", "rest", "commute"];
export const DEFAULT_DAYS = [0, 1, 2, 3, 4, 5, 6]; // 0 = Sun .. 6 = Sat

const isValidHHMM = v => typeof v === "string" && /^([01]?\d|2[0-3]):[0-5]\d$/.test(v.trim());
const padHHMM = v => {
    const [h, m] = v.trim().split(":");
    return `${String(Number(h)).padStart(2, "0")}:${m}`;
};

const toMinutes = hhmm => {
    if (!isValidHHMM(hhmm)) { return null; }
    const [h, m] = hhmm.trim().split(":").map(Number);
    return h * 60 + m;
};

const makeBlockId = () => `blk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export function defaultRoutineState() {
    return {
        blocks: [],
        bufferPct: 15,
        setupDismissed: false,
    };
}

/** @param {any} [block] */
export function normalizeRoutineBlock(block = {}) {
    if (!block || typeof block !== "object") { return null; }
    const label = String(block.label || "").trim();
    if (!label || !isValidHHMM(block.start) || !isValidHHMM(block.end)) { return null; }
    const kind = BLOCK_KINDS.includes(block.kind) ? block.kind : "fixed";
    const days = Array.isArray(block.days)
        ? [...new Set(block.days.map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b)
        : [...DEFAULT_DAYS];
    return {
        id: typeof block.id === "string" && block.id.trim() ? block.id.trim() : makeBlockId(),
        label,
        kind,
        start: padHHMM(block.start),
        end: padHHMM(block.end),
        days: days.length ? days : [...DEFAULT_DAYS],
    };
}

export function normalizeRoutineState(raw) {
    const base = defaultRoutineState();
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) { return base; }
    const blocks = Array.isArray(raw.blocks)
        ? raw.blocks.map(normalizeRoutineBlock).filter(Boolean)
        : [];
    const bufferPct = Number.isFinite(Number(raw.bufferPct))
        ? Math.min(40, Math.max(0, Math.round(Number(raw.bufferPct))))
        : base.bufferPct;
    return {
        blocks,
        bufferPct,
        setupDismissed: Boolean(raw.setupDismissed),
    };
}

const normKey = value => String(value || "").trim().toLowerCase();

export function findDuplicateRoutineBlock(blocks = [], label, excludeId = null) {
    const key = normKey(label);
    if (!key) { return null; }
    return (Array.isArray(blocks) ? blocks : []).find(
        b => b && b.id !== excludeId && normKey(b.label) === key
    ) || null;
}

const toIntervals = (start, end) => {
    const s = toMinutes(start);
    const e = toMinutes(end);
    if (s === null || e === null) { return []; }
    if (e > s) { return [[s, e]]; }
    if (e < s) { return [[s, 1440], [0, e]]; } // overnight block
    return [[s, s + 1]];
};

export function findOverlappingRoutineBlocks(blocks = [], candidate, excludeId = null) {
    if (!candidate) { return []; }
    const candDays = new Set(Array.isArray(candidate.days) && candidate.days.length ? candidate.days : DEFAULT_DAYS);
    const candRanges = toIntervals(candidate.start, candidate.end);
    if (!candRanges.length) { return []; }
    return (Array.isArray(blocks) ? blocks : []).filter(b => {
        if (!b || b.id === excludeId) { return false; }
        const bDays = Array.isArray(b.days) && b.days.length ? b.days : DEFAULT_DAYS;
        if (!bDays.some(d => candDays.has(d))) { return false; }
        const bRanges = toIntervals(b.start, b.end);
        return candRanges.some(([as, ae]) => bRanges.some(([bs, be]) => as < be && bs < ae));
    });
}

export function formatOverlapWarning(overlaps = []) {
    if (!Array.isArray(overlaps) || !overlaps.length) { return ""; }
    const names = overlaps.map(b => `${b.label} (${formatTimeRange(b.start, b.end)})`).join(", ");
    return `Time overlaps with: ${names}.`;
}

/**
 * Starter routine presets keyed by profile role (matches coach-catalog ROLES).
 * Returns draft blocks the user can review and accept — never written silently.
 */
export function getRoutinePreset(role = "school") {
    if (role === "school") {
        return [
            { id: "preset-school", label: "School", kind: "fixed", start: "08:00", end: "14:00", days: [0, 1, 2, 3, 4] },
            { id: "preset-commute", label: "Commute", kind: "commute", start: "14:00", end: "14:30", days: [0, 1, 2, 3, 4] },
            { id: "preset-social", label: "Friends / Hangout", kind: "social", start: "17:00", end: "18:30", days: [0, 1, 2, 3, 4, 5, 6] },
        ];
    }
    if (role === "uni") {
        return [
            { id: "preset-classes", label: "Classes / Lab", kind: "fixed", start: "09:00", end: "15:00", days: [0, 1, 2, 3, 4] },
            { id: "preset-social", label: "Hangout / Campus chat", kind: "social", start: "16:30", end: "18:00", days: [0, 1, 2, 3, 4, 5, 6] },
        ];
    }
    return [
        { id: "preset-work", label: "Work / Deep focus", kind: "fixed", start: "09:00", end: "17:00", days: [1, 2, 3, 4, 5] },
        { id: "preset-rest", label: "Decompress / Social", kind: "rest", start: "18:00", end: "19:30", days: [1, 2, 3, 4, 5] },
    ];
}

/**
 * Convert `state.routine` + `state.settings.sleep` into the baseline object
 * expected by `scheduler.computeFreeWindows` and `buildAdaptiveSchedule`.
 * Filters blocks to those active on `dayOfWeek` (0 = Sun .. 6 = Sat).
 */
export function routineToBaseline(routine, sleepSettings = {}, dayOfWeek = new Date().getDay()) {
    const norm = normalizeRoutineState(routine);
    const wake = isValidHHMM(sleepSettings?.end) ? padHHMM(sleepSettings.end) : "08:00";
    const sleep = isValidHHMM(sleepSettings?.start) ? padHHMM(sleepSettings.start) : "23:00";
    const blocks = norm.blocks
        .filter(b => !Array.isArray(b.days) || b.days.includes(dayOfWeek))
        .map(b => ({ start: b.start, end: b.end, label: b.label, kind: b.kind }));
    return { wake, sleep, blocks, bufferPct: norm.bufferPct };
}

/**
 * Compute how many minutes of a free window are actually usable after bufferPct.
 */
export function usableWindowMinutes(freeWindows = [], bufferPct = 15) {
    const total = (Array.isArray(freeWindows) ? freeWindows : [])
        .reduce((sum, w) => sum + (Number(w?.minutes) > 0 ? Number(w.minutes) : 0), 0);
    const factor = 1 - Math.min(40, Math.max(0, Number(bufferPct) || 0)) / 100;
    return Math.round(total * factor);
}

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
            // In hot weather, prefer morning or evening slots before midday heat.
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
