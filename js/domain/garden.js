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
