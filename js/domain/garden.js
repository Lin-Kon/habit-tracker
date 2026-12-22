/* Persistent visual care state for the user's living garden. */
export const DEFAULT_GARDEN = { species: "oak", stage: 0, water: 0, sunlight: 0, nutrients: 0, roots: 0, lastReason: "A seed waiting for care", history: [], lastCareAt: null };

export function recordGardenCare(garden = DEFAULT_GARDEN, kind = "water", amount = 1, reason = "") {
    const next = { ...DEFAULT_GARDEN, ...garden, history: Array.isArray(garden.history) ? [...garden.history] : [] };
    const key = { water: "water", sunlight: "sunlight", nutrients: "nutrients", roots: "roots" }[kind] || "water";
    next[key] = Math.max(0, Number(next[key] || 0) + Math.max(1, Number(amount) || 1));
    next.stage = Math.floor((next.water + next.sunlight + next.nutrients + next.roots) / 5);
    next.lastReason = reason || `Garden received ${key}`;
    next.lastCareAt = new Date().toISOString();
    next.history.unshift({ kind: key, amount: Math.max(1, Number(amount) || 1), reason: next.lastReason, at: new Date().toISOString() });
    next.history = next.history.slice(0, 30);
    return next;
}

export const gardenStageLabel = stage => stage < 1 ? "Seed" : stage < 3 ? "Sprout" : stage < 8 ? "Sapling" : stage < 15 ? "Young tree" : "Established tree";
