/* routine.js: Daily routine baseline, time blocks, presets, and proactive window suggestions (pure domain module).
   Reuses state.settings.sleep for wake/sleep anchors so sleep is never duplicated. */
import { formatTimeRange } from "./time-math.js";
export { suggestHabitPlacements } from "./routine-placements.js";

export const BLOCK_KINDS = ["fixed", "flex", "social", "rest", "commute"];
export const DEFAULT_DAYS = [0, 1, 2, 3, 4, 5, 6]; // 0 = Sun .. 6 = Sat
export const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const DAY_GROUPS = [
    { id: "everyday", label: "Every day", days: [0, 1, 2, 3, 4, 5, 6] },
    { id: "weekdays", label: "Mon–Fri", days: [1, 2, 3, 4, 5] },
    { id: "sunThu", label: "Sun–Thu", days: [0, 1, 2, 3, 4] },
    { id: "weekends", label: "Sat–Sun", days: [0, 6] },
    { id: "friSat", label: "Fri–Sat", days: [5, 6] },
];

export const STARTER_PRESETS = [
    {
        id: "school",
        name: "School Day",
        description: "Classes, commute, and afternoon hangout",
        days: [0, 1, 2, 3, 4],
        bufferPct: 15,
        blocks: [
            { id: "preset-school", label: "School", kind: "fixed", start: "08:00", end: "14:00", days: [0, 1, 2, 3, 4] },
            { id: "preset-commute", label: "Commute", kind: "commute", start: "14:00", end: "14:30", days: [0, 1, 2, 3, 4] },
            { id: "preset-social", label: "Friends / Hangout", kind: "social", start: "17:00", end: "18:30", days: [0, 1, 2, 3, 4, 5, 6] },
        ],
    },
    {
        id: "uni",
        name: "College / Uni",
        description: "Lectures, lab hours, and campus breaks",
        days: [0, 1, 2, 3, 4],
        bufferPct: 15,
        blocks: [
            { id: "preset-classes", label: "Classes / Lab", kind: "fixed", start: "09:00", end: "15:00", days: [0, 1, 2, 3, 4] },
            { id: "preset-social", label: "Hangout / Campus chat", kind: "social", start: "16:30", end: "18:00", days: [0, 1, 2, 3, 4, 5, 6] },
        ],
    },
    {
        id: "work",
        name: "Workday",
        description: "Core work hours and evening wind-down",
        days: [1, 2, 3, 4, 5],
        bufferPct: 15,
        blocks: [
            { id: "preset-work", label: "Work / Deep focus", kind: "fixed", start: "09:00", end: "17:00", days: [1, 2, 3, 4, 5] },
            { id: "preset-rest", label: "Decompress / Social", kind: "rest", start: "18:00", end: "19:30", days: [1, 2, 3, 4, 5] },
        ],
    },
    {
        id: "wfh",
        name: "Work from Home",
        description: "Focused sprints with midday recharge",
        days: [1, 2, 3, 4, 5],
        bufferPct: 20,
        blocks: [
            { id: "preset-wfh-am", label: "Deep work block", kind: "fixed", start: "09:30", end: "12:30", days: [1, 2, 3, 4, 5] },
            { id: "preset-wfh-lunch", label: "Lunch & reset", kind: "rest", start: "12:30", end: "13:30", days: [1, 2, 3, 4, 5] },
            { id: "preset-wfh-pm", label: "Meetings & wrap-up", kind: "flex", start: "13:30", end: "17:00", days: [1, 2, 3, 4, 5] },
        ],
    },
    {
        id: "weekend",
        name: "Weekend Reset",
        description: "Lighter day with errands, rest, and social time",
        days: [0, 6],
        bufferPct: 25,
        blocks: [
            { id: "preset-wk-slow", label: "Slow morning", kind: "rest", start: "09:00", end: "10:30", days: [0, 6] },
            { id: "preset-wk-errands", label: "Errands & chores", kind: "flex", start: "11:00", end: "13:00", days: [0, 6] },
            { id: "preset-wk-social", label: "Family / Friends", kind: "social", start: "16:30", end: "19:00", days: [0, 6] },
        ],
    },
    {
        id: "recovery",
        name: "Recovery Day",
        description: "Extra breathing room for low-energy days",
        days: [0, 1, 2, 3, 4, 5, 6],
        bufferPct: 35,
        blocks: [
            { id: "preset-rec-rest", label: "Quiet rest", kind: "rest", start: "10:00", end: "12:00", days: [0, 1, 2, 3, 4, 5, 6] },
            { id: "preset-rec-light", label: "Light admin", kind: "flex", start: "15:00", end: "16:00", days: [0, 1, 2, 3, 4, 5, 6] },
        ],
    },
];

const isValidHHMM = v => typeof v === "string" && /^([01]?\d|2[0-3]):[0-5]\d$/.test(v.trim());
const padHHMM = v => {
    const [h, m] = v.trim().split(":");
    return `${String(Number(h)).padStart(2, "0")}:${m}`;
};

export const toMinutes = hhmm => {
    if (!isValidHHMM(hhmm)) { return null; }
    const [h, m] = hhmm.trim().split(":").map(Number);
    return h * 60 + m;
};

const toHHMM = min => {
    const norm = ((Math.round(min) % 1440) + 1440) % 1440;
    const h = Math.floor(norm / 60);
    const m = norm % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};

const makeBlockId = () => `blk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const makePresetId = () => `rp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

const normalizeDays = days => {
    if (!Array.isArray(days)) { return [...DEFAULT_DAYS]; }
    const clean = [...new Set(days.map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
    return clean.length ? clean : [...DEFAULT_DAYS];
};

const clampBuffer = value => {
    const num = Number(value);
    return Number.isFinite(num) ? Math.min(40, Math.max(0, Math.round(num))) : 15;
};

export function defaultRoutineState() {
    return {
        blocks: [],
        bufferPct: 15,
        setupDismissed: false,
        presets: [],
        dayPresets: {},
        activePresetId: null,
    };
}

/** @param {any} [block] */
export function normalizeRoutineBlock(block = {}) {
    if (!block || typeof block !== "object") { return null; }
    const label = String(block.label || "").trim();
    if (!label || !isValidHHMM(block.start) || !isValidHHMM(block.end)) { return null; }
    const kind = BLOCK_KINDS.includes(block.kind) ? block.kind : "fixed";
    const days = normalizeDays(block.days);
    return {
        id: typeof block.id === "string" && block.id.trim() ? block.id.trim() : makeBlockId(),
        label,
        kind,
        start: padHHMM(block.start),
        end: padHHMM(block.end),
        days,
    };
}

/** @param {any} [preset] */
export function normalizeRoutinePreset(preset = {}) {
    if (!preset || typeof preset !== "object") { return null; }
    const name = String(preset.name || "").trim();
    if (!name) { return null; }
    const blocks = Array.isArray(preset.blocks)
        ? preset.blocks.map(normalizeRoutineBlock).filter(Boolean)
        : [];
    return {
        id: typeof preset.id === "string" && preset.id.trim() ? preset.id.trim() : makePresetId(),
        name,
        description: String(preset.description || "").trim(),
        days: normalizeDays(preset.days),
        bufferPct: clampBuffer(preset.bufferPct),
        blocks,
    };
}

export function normalizeDayPresets(raw, validPresetIds = null) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) { return {}; }
    const out = {};
    for (let d = 0; d <= 6; d++) {
        const val = raw[d] ?? raw[String(d)];
        if (typeof val === "string" && val.trim()) {
            const id = val.trim();
            if (!validPresetIds || validPresetIds.has(id)) {
                out[d] = id;
            }
        }
    }
    return out;
}

export function normalizeRoutineState(raw) {
    const base = defaultRoutineState();
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) { return base; }
    const blocks = Array.isArray(raw.blocks)
        ? raw.blocks.map(normalizeRoutineBlock).filter(Boolean)
        : [];
    const bufferPct = clampBuffer(raw.bufferPct);
    const presets = Array.isArray(raw.presets)
        ? raw.presets.map(normalizeRoutinePreset).filter(Boolean)
        : [];
    const presetIds = new Set(presets.map(p => p.id));
    const dayPresets = normalizeDayPresets(raw.dayPresets, presetIds);
    const activePresetId = typeof raw.activePresetId === "string" && presetIds.has(raw.activePresetId)
        ? raw.activePresetId
        : null;
    return {
        blocks,
        bufferPct,
        setupDismissed: Boolean(raw.setupDismissed),
        presets,
        dayPresets,
        activePresetId,
    };
}

export function formatDayMask(days = DEFAULT_DAYS) {
    const clean = normalizeDays(days);
    const key = clean.join(",");
    if (key === "0,1,2,3,4,5,6") { return "Every day"; }
    if (key === "1,2,3,4,5") { return "Mon–Fri"; }
    if (key === "0,1,2,3,4") { return "Sun–Thu"; }
    if (key === "0,6") { return "Sat–Sun"; }
    if (key === "5,6") { return "Fri–Sat"; }
    return clean.map(d => DAY_LABELS[d]).join(", ");
}

export function sortRoutineBlocks(blocks = []) {
    return (Array.isArray(blocks) ? blocks : [])
        .slice()
        .sort((a, b) => (toMinutes(a.start) ?? 0) - (toMinutes(b.start) ?? 0) || a.label.localeCompare(b.label));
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
 * Starter routine presets keyed by profile role (matches coach-catalog ROLES plus extended templates).
 * Returns draft blocks the user can review and accept — never written silently.
 */
export function getRoutinePreset(role = "school") {
    const found = STARTER_PRESETS.find(p => p.id === role) || STARTER_PRESETS[0];
    return found.blocks.map(b => ({ ...b, days: [...b.days] }));
}

export function getStarterPresetMeta(role = "school") {
    const found = STARTER_PRESETS.find(p => p.id === role) || STARTER_PRESETS[0];
    return {
        ...found,
        days: [...found.days],
        blocks: found.blocks.map(b => ({ ...b, days: [...b.days] })),
    };
}

/**
 * Return the saved preset assigned to `dayOfWeek` (0 = Sun .. 6 = Sat), or null if using default blocks.
 */
export function resolvePresetForDay(routine, dayOfWeek = new Date().getDay()) {
    const norm = normalizeRoutineState(routine);
    const assignedId = norm.dayPresets?.[dayOfWeek];
    if (!assignedId) { return null; }
    return norm.presets.find(p => p.id === assignedId) || null;
}

/**
 * Resolve the effective blocks and bufferPct for a given weekday.
 */
export function resolveBlocksForDay(routine, dayOfWeek = new Date().getDay()) {
    const norm = normalizeRoutineState(routine);
    const preset = resolvePresetForDay(norm, dayOfWeek);
    if (preset) {
        return {
            preset,
            bufferPct: preset.bufferPct,
            blocks: sortRoutineBlocks(preset.blocks),
        };
    }
    return {
        preset: null,
        bufferPct: norm.bufferPct,
        blocks: sortRoutineBlocks(norm.blocks.filter(b => !Array.isArray(b.days) || b.days.includes(dayOfWeek))),
    };
}

/**
 * Compute busy/free/usable minutes and normalized timeline segments between wake and sleep.
 */
export function computeRoutineDayStats(blocks = [], sleepSettings = {}, bufferPct = 15) {
    const wake = isValidHHMM(sleepSettings?.end) ? padHHMM(sleepSettings.end) : "08:00";
    const sleep = isValidHHMM(sleepSettings?.start) ? padHHMM(sleepSettings.start) : "23:00";
    const wakeMin = toMinutes(wake) ?? 480;
    let sleepMin = toMinutes(sleep) ?? 1380;
    if (sleepMin <= wakeMin) { sleepMin += 1440; }
    const totalMinutes = Math.max(60, sleepMin - wakeMin);

    const byKind = { fixed: 0, flex: 0, commute: 0, social: 0, rest: 0 };
    const clipped = [];

    for (const b of sortRoutineBlocks(blocks)) {
        let s = toMinutes(b.start);
        let e = toMinutes(b.end);
        if (s === null || e === null) { continue; }
        if (e <= s) { e += 1440; }
        // Shift into wake-relative window if needed (e.g. post-midnight blocks)
        if (e <= wakeMin) {
            s += 1440;
            e += 1440;
        }
        const cs = Math.max(wakeMin, s);
        const ce = Math.min(sleepMin, e);
        if (ce > cs) {
            const mins = ce - cs;
            byKind[b.kind] = (byKind[b.kind] || 0) + mins;
            clipped.push({
                id: b.id,
                label: b.label,
                kind: b.kind,
                start: b.start,
                end: b.end,
                startOffset: cs,
                endOffset: ce,
                minutes: mins,
            });
        }
    }

    // Merge overlapping intervals for accurate busyMinutes
    const intervals = clipped.map(c => [c.startOffset, c.endOffset]).sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const [s, e] of intervals) {
        if (!merged.length || s > merged[merged.length - 1][1]) {
            merged.push([s, e]);
        } else {
            merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], e);
        }
    }
    const busyMinutes = merged.reduce((sum, [s, e]) => sum + (e - s), 0);
    const freeMinutes = Math.max(0, totalMinutes - busyMinutes);
    const buf = clampBuffer(bufferPct);
    const usableMinutes = Math.round(freeMinutes * (1 - buf / 100));

    // Build contiguous timeline segments (free + busy) for UI rendering
    const timeline = [];
    let cursor = wakeMin;
    for (const seg of clipped) {
        if (seg.startOffset > cursor) {
            const freeMins = seg.startOffset - cursor;
            timeline.push({
                type: "free",
                kind: "free",
                label: "Open",
                start: toHHMM(cursor),
                end: toHHMM(seg.startOffset),
                minutes: freeMins,
                pct: (freeMins / totalMinutes) * 100,
            });
        }
        const start = Math.max(cursor, seg.startOffset);
        if (seg.endOffset > start) {
            const mins = seg.endOffset - start;
            timeline.push({
                type: "block",
                id: seg.id,
                kind: seg.kind,
                label: seg.label,
                start: toHHMM(start),
                end: toHHMM(seg.endOffset),
                minutes: mins,
                pct: (mins / totalMinutes) * 100,
            });
            cursor = seg.endOffset;
        }
    }
    if (cursor < sleepMin) {
        const freeMins = sleepMin - cursor;
        timeline.push({
            type: "free",
            kind: "free",
            label: "Open",
            start: toHHMM(cursor),
            end: toHHMM(sleepMin),
            minutes: freeMins,
            pct: (freeMins / totalMinutes) * 100,
        });
    }

    return {
        wake,
        sleep,
        totalMinutes,
        busyMinutes,
        freeMinutes,
        usableMinutes,
        bufferPct: buf,
        byKind,
        timeline,
    };
}

/**
 * Convert `state.routine` + `state.settings.sleep` into the baseline object
 * expected by `scheduler.computeFreeWindows` and `buildAdaptiveSchedule`.
 * Respects per-day assigned presets when configured.
 */
export function routineToBaseline(routine, sleepSettings = {}, dayOfWeek = new Date().getDay()) {
    const resolved = resolveBlocksForDay(routine, dayOfWeek);
    const wake = isValidHHMM(sleepSettings?.end) ? padHHMM(sleepSettings.end) : "08:00";
    const sleep = isValidHHMM(sleepSettings?.start) ? padHHMM(sleepSettings.start) : "23:00";
    const blocks = resolved.blocks.map(b => ({ start: b.start, end: b.end, label: b.label, kind: b.kind }));
    return { wake, sleep, blocks, bufferPct: resolved.bufferPct };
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


