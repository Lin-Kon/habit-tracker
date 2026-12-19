/* base.js: Effort XP, personal-space upgrades (ENGAGE-010), progressive feature unlocks
   (ENGAGE-011), and celebratory UI trigger descriptors (ENGAGE-012).
   Pure, browser-free domain module. */

export const FEATURE_UNLOCKS = [
    { id: "promises", minXp: 30, label: "Evidence-Gated Promises" },
    { id: "memory_palace", minXp: 60, label: "Memory Palace" },
    { id: "focus_mode", minXp: 100, label: "Focus Mode & Silencing" },
    { id: "wrapped_reviews", minXp: 150, label: "Wrapped Reviews" },
    { id: "peer_discovery", minXp: 300, label: "Opt-in Peer Discovery" },
];

export const BASE_UPGRADES = [
    { id: "warm_desk", cost: 25, label: "Warm Desk Lamp" },
    { id: "bookshelf", cost: 75, label: "Personal Bookshelf" },
    { id: "window_garden", cost: 140, label: "Window Garden" },
    { id: "loci_gallery", cost: 220, label: "Memory Gallery Room" },
];

export const DEFAULT_BASE_STATE = {
    xp: 0,
    level: 1,
    upgrades: [],
    unlocks: [],
};

/** Compute level from cumulative effort XP (gentle curve). */
export function levelFromXp(xp = 0) {
    const clean = Math.max(0, Math.floor(Number(xp) || 0));
    return Math.max(1, Math.floor(Math.sqrt(clean / 25)) + 1);
}

/**
 * Award effort XP (optionally condition-weighted) and return newly unlocked features
 * plus any celebratory trigger descriptor for the UI layer.
 */
export function awardEffortXp(baseState = DEFAULT_BASE_STATE, amount = 10, { conditionWeight = 1 } = {}) {
    const curXp = Math.max(0, Math.floor(Number(baseState.xp) || 0));
    const prevLevel = levelFromXp(curXp);
    const prevUnlocks = new Set(Array.isArray(baseState.unlocks) ? baseState.unlocks : []);

    const gained = Math.max(1, Math.round(Math.max(0, Number(amount) || 0) * Math.max(0.5, Number(conditionWeight) || 1)));
    const nextXp = curXp + gained;
    const nextLevel = levelFromXp(nextXp);

    const newUnlocks = FEATURE_UNLOCKS
        .filter(f => nextXp >= f.minXp && !prevUnlocks.has(f.id))
        .map(f => f.id);
    const unlocks = [...prevUnlocks, ...newUnlocks];

    const celebrations = [];
    if (nextLevel > prevLevel) {
        celebrations.push({ kind: "level_up", fx: "party_flush", title: `Level ${nextLevel}!` });
    }
    for (const id of newUnlocks) {
        const meta = FEATURE_UNLOCKS.find(f => f.id === id);
        celebrations.push({ kind: "feature_unlock", fx: "confetti", title: `Unlocked: ${meta ? meta.label : id}` });
    }

    return {
        gained,
        newUnlocks,
        leveledUp: nextLevel > prevLevel,
        celebrations,
        base: {
            xp: nextXp,
            level: nextLevel,
            upgrades: Array.isArray(baseState.upgrades) ? [...baseState.upgrades] : [],
            unlocks,
        },
    };
}

/**
 * Check whether a personal-space upgrade can be unlocked and apply it if affordable.
 */
export function purchaseUpgrade(baseState = DEFAULT_BASE_STATE, upgradeId) {
    const meta = BASE_UPGRADES.find(u => u.id === upgradeId);
    if (!meta) {
        return { ok: false, error: `Unknown upgrade: ${upgradeId}`, base: baseState };
    }
    const owned = new Set(Array.isArray(baseState.upgrades) ? baseState.upgrades : []);
    if (owned.has(upgradeId)) {
        return { ok: false, error: "Upgrade already owned.", base: baseState };
    }
    const xp = Math.max(0, Math.floor(Number(baseState.xp) || 0));
    if (xp < meta.cost) {
        return { ok: false, error: `Need ${meta.cost} XP (have ${xp}).`, base: baseState };
    }
    owned.add(upgradeId);
    return {
        ok: true,
        upgrade: meta,
        celebration: { kind: "upgrade", fx: "confetti", title: `Added: ${meta.label}` },
        base: {
            ...baseState,
            xp,
            level: levelFromXp(xp),
            upgrades: [...owned],
        },
    };
}

/**
 * Return the list of features currently unlocked for `baseState`.
 */
export function getUnlockedFeatures(baseState = DEFAULT_BASE_STATE) {
    const xp = Math.max(0, Math.floor(Number(baseState.xp) || 0));
    const explicit = new Set(Array.isArray(baseState.unlocks) ? baseState.unlocks : []);
    return FEATURE_UNLOCKS.filter(f => xp >= f.minXp || explicit.has(f.id)).map(f => f.id);
}
