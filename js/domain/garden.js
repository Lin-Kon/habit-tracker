import {
    computeEcologySnapshot,
    getZoneEvidence,
    normalizeGarden,
    recordEcologyEvidence,
} from "./garden-ecology.js";

export { computeEcologySnapshot, getZoneEvidence, normalizeGarden, recordEcologyEvidence };

/* Persistent visual care state for the user's living garden. */
const CARE_KEYS = new Set(["water", "sunlight", "nutrients", "roots"]);

export const DEFAULT_GARDEN = {
    species: "oak",
    stage: 0,
    water: 0,
    sunlight: 0,
    nutrients: 0,
    roots: 0,
    lastReason: "A seed waiting for care",
    history: [],
    lastCareAt: null,
};

export function recordGardenCare(garden = DEFAULT_GARDEN, kind = "water", amount = 1, reason = "", now = new Date().toISOString()) {
    const next = {
        ...DEFAULT_GARDEN,
        ...garden,
        history: Array.isArray(garden.history) ? [...garden.history] : [],
    };
    const key = CARE_KEYS.has(kind) ? kind : "water";
    const step = Math.max(1, Number(amount) || 1);

    next[key] = Math.max(0, Number(next[key] || 0) + step);
    next.stage = Math.floor((next.water + next.sunlight + next.nutrients + next.roots) / 5);
    next.lastReason = reason || `Garden received ${key}`;
    next.lastCareAt = now;
    next.history = [{ kind: key, amount: step, reason: next.lastReason, at: now }, ...next.history].slice(0, 30);
    return next;
}

export const gardenStageLabel = stage =>
    stage < 1 ? "Seed"
        : stage < 3 ? "Sprout"
            : stage < 8 ? "Sapling"
                : stage < 15 ? "Young tree"
                    : "Established tree";

export function ecologyStageLabel(stage) {
    return computeEcologySnapshot({ stage: Math.max(0, Math.floor(Number(stage) || 0)), legacyStageFloor: Math.max(0, Math.floor(Number(stage) || 0)) }).stageLabel;
}

export function gardenProgress(garden = DEFAULT_GARDEN) {
    const water = Math.max(0, Number(garden?.water || 0));
    const sunlight = Math.max(0, Number(garden?.sunlight || 0));
    const nutrients = Math.max(0, Number(garden?.nutrients || 0));
    const roots = Math.max(0, Number(garden?.roots || 0));
    const totalCare = water + sunlight + nutrients + roots;
    const stage = Math.floor(totalCare / 5);
    const progressIntoStage = totalCare % 5;
    const pct = Math.min(100, Math.round((progressIntoStage / 5) * 100));
    const rootsNote = roots >= 5
        ? "Deep roots: sustained recovery, reflection, and returning."
        : roots >= 1
            ? "Roots are taking hold through rest and reflection."
            : "Roots grow slowly from recovery, reflection, and returning.";

    return {
        water,
        sunlight,
        nutrients,
        roots,
        totalCare,
        stage,
        progressIntoStage,
        careToNext: 5 - progressIntoStage,
        pct,
        label: gardenStageLabel(stage),
        rootsNote,
    };
}

export function gardenSeason(garden = DEFAULT_GARDEN, nowMs = Date.now()) {
    const last = garden?.lastCareAt ? Date.parse(garden.lastCareAt) : NaN;
    if (!Number.isFinite(last)) {
        return { key: "resting", label: "Resting season", description: "Waiting quietly whenever you are ready." };
    }
    const days = Math.max(0, (nowMs - last) / 86400000);
    if (days >= 7) {
        return { key: "resting", label: "Resting season", description: "Quietly holding everything you grew." };
    }
    return { key: "growing", label: "Growing season", description: "Recently tended with your care." };
}

export function summarizeGardenEvidence(garden = DEFAULT_GARDEN) {
    const history = Array.isArray(garden?.history) ? garden.history : [];
    const counts = { water: 0, sunlight: 0, nutrients: 0, roots: 0 };
    const recentReasons = { water: [], sunlight: [], nutrients: [], roots: [] };

    for (const item of history) {
        if (!item || !CARE_KEYS.has(item.kind)) { continue; }
        counts[item.kind] += Math.max(1, Number(item.amount) || 1);
        if (item.reason && recentReasons[item.kind].length < 2 && !recentReasons[item.kind].includes(item.reason)) {
            recentReasons[item.kind].push(item.reason);
        }
    }

    return {
        counts,
        recentReasons,
        totalEntries: history.length,
    };
}

export function detectHomeAbsence(garden = DEFAULT_GARDEN, options = {}) {
    const nowMs = Number.isFinite(options.nowMs) ? options.nowMs : Date.now();
    const thresholdDays = Math.max(1, Number(options.thresholdDays) || 3);
    const paused = Boolean(options.paused);
    if (paused) {
        return { absent: false, paused: true, daysAway: 0, choices: [] };
    }

    const timestamps = [
        garden?.lastCareAt,
        ...(Array.isArray(options.extraTimestamps) ? options.extraTimestamps : []),
    ]
        .map(ts => (ts ? Date.parse(ts) : NaN))
        .filter(Number.isFinite);

    if (!timestamps.length) {
        return { absent: false, paused: false, daysAway: 0, choices: [] };
    }

    const latestMs = Math.max(...timestamps);
    const daysAway = Math.floor(Math.max(0, nowMs - latestMs) / 86400000);
    if (daysAway < thresholdDays) {
        return { absent: false, paused: false, daysAway, choices: [] };
    }

    return {
        absent: true,
        paused: false,
        daysAway,
        headline: "Welcome back—your garden held everything safely while you were away.",
        subtext: `It has been ${daysAway} day${daysAway === 1 ? "" : "s"} since your last visit. Nothing was lost; choose whatever feels right right now.`,
        choices: [
            { id: "rest", label: "Rest", description: "Take a quiet pause with zero pressure" },
            { id: "talk", label: "Talk", description: "Chat with a friend, pet, or Coach" },
            { id: "explore", label: "Explore", description: "Look around your garden, ideas, or Memory Palace" },
            { id: "continue", label: "Continue", description: "Pick up gently where you left off" },
        ],
    };
}
