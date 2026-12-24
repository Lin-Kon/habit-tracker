/* companion-unlocks.js: Effort-based mentor and friend companion unlocking (MENTOR-006).
   Awards progression points from completed habits and kept promises, unlocks additional
   mentors and friend companions without revoking access, and preserves per-companion bond
   when switching. No switching cooldown is enforced; users can always return immediately
   to the Cooperative Companion default. Pure, browser-free domain module. */

export const POINTS_PER_HABIT_LOG = 5;
export const POINTS_PER_KEPT_PROMISE = 25;

export const DEFAULT_MENTOR_ID = "companion";
export const DEFAULT_FRIEND_ID = "mira";

export const COMPANION_UNLOCK_RULES = [
    { id: "companion", kind: "mentor", name: "Cooperative Companion", emoji: "🌱", minPoints: 0, note: "Default starting guide — always available." },
    { id: "lila", kind: "mentor", name: "Lila", emoji: "🌙", minPoints: 30, note: "Unlocked through steady early effort." },
    { id: "aris", kind: "mentor", name: "Dr. Aris Vane", emoji: "🧠", minPoints: 75, note: "Unlocked through consistent logging." },
    { id: "kael", kind: "mentor", name: "Kael", emoji: "🔥", minPoints: 140, note: "Unlocked through proven follow-through." },
    { id: "silas", kind: "mentor", name: "Silas", emoji: "🪨", minPoints: 220, note: "Unlocked through sustained kept promises." },
    { id: "mira", kind: "friend", name: "Mira", emoji: "🪴", minPoints: 0, note: "Default curious companion — always available." },
    { id: "orin", kind: "friend", name: "Orin", emoji: "🦊", minPoints: 25, note: "Unlocked by completing your first few check-ins or a promise." },
    { id: "sana", kind: "friend", name: "Sana", emoji: "🕯️", minPoints: 60, note: "Unlocked through calm, ongoing consistency." },
];

export const COMPANION_IDS = COMPANION_UNLOCK_RULES.map(r => r.id);
export const MENTOR_UNLOCK_IDS = COMPANION_UNLOCK_RULES.filter(r => r.kind === "mentor").map(r => r.id);
export const FRIEND_UNLOCK_IDS = COMPANION_UNLOCK_RULES.filter(r => r.kind === "friend").map(r => r.id);

export function computeCompanionPoints(appState) {
    const st = appState && typeof appState === "object" ? appState : {};
    const habits = Array.isArray(st.habits) ? st.habits : [];
    let completedHabits = 0;

    for (const h of habits) {
        const log = h && typeof h.log === "object" && h.log ? h.log : {};
        for (const entry of Object.values(log)) {
            if (entry === false || entry === "miss" || entry === "missed" || entry === "skip" || entry === "skipped") {
                continue;
            }
            if (entry && typeof entry === "object" && entry.skipped) {
                continue;
            }
            if (entry) {
                completedHabits += 1;
            }
        }
    }

    const promises = Array.isArray(st.promises) ? st.promises : [];
    const keptPromises = promises.filter(p => p && p.status === "kept").length;

    const totalPoints = (completedHabits * POINTS_PER_HABIT_LOG) + (keptPromises * POINTS_PER_KEPT_PROMISE);
    return { totalPoints, completedHabits, keptPromises };
}

export function normalizeCompanionUnlockState(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const valid = new Set(COMPANION_IDS);
    const unlockedSet = new Set([DEFAULT_MENTOR_ID, DEFAULT_FRIEND_ID]);
    if (Array.isArray(src.unlockedIds)) {
        for (const id of src.unlockedIds) {
            if (valid.has(id)) { unlockedSet.add(id); }
        }
    }

    const bonds = {};
    if (src.bonds && typeof src.bonds === "object") {
        for (const [id, b] of Object.entries(src.bonds)) {
            if (!valid.has(id) || !b || typeof b !== "object") { continue; }
            bonds[id] = {
                closeness: Math.min(10, Math.max(1, Number(b.closeness) || 1)),
                interactions: Math.max(0, Math.round(Number(b.interactions) || 0)),
            };
        }
    }

    const selectedMentorId = MENTOR_UNLOCK_IDS.includes(src.selectedMentorId) && unlockedSet.has(src.selectedMentorId)
        ? src.selectedMentorId
        : DEFAULT_MENTOR_ID;
    const selectedFriendId = FRIEND_UNLOCK_IDS.includes(src.selectedFriendId) && unlockedSet.has(src.selectedFriendId)
        ? src.selectedFriendId
        : DEFAULT_FRIEND_ID;

    return {
        unlockedIds: [...unlockedSet],
        bonds,
        selectedMentorId,
        selectedFriendId,
    };
}

export function evaluateCompanionUnlocks(pointsSummary, rawUnlockState) {
    const totalPoints = Math.max(0, Number(pointsSummary?.totalPoints ?? pointsSummary) || 0);
    const state = normalizeCompanionUnlockState(rawUnlockState);
    const unlockedSet = new Set(state.unlockedIds);

    for (const rule of COMPANION_UNLOCK_RULES) {
        if (totalPoints >= rule.minPoints) {
            unlockedSet.add(rule.id);
        }
    }

    const annotate = rule => {
        const unlocked = unlockedSet.has(rule.id);
        const bond = state.bonds[rule.id] || { closeness: 1, interactions: 0 };
        const pointsRemaining = Math.max(0, rule.minPoints - totalPoints);
        return {
            ...rule,
            unlocked,
            pointsRemaining,
            bond,
            active: rule.kind === "mentor"
                ? state.selectedMentorId === rule.id
                : state.selectedFriendId === rule.id,
        };
    };

    const all = COMPANION_UNLOCK_RULES.map(annotate);
    const mentors = all.filter(r => r.kind === "mentor");
    const friends = all.filter(r => r.kind === "friend");
    const locked = all.filter(r => !r.unlocked).sort((a, b) => a.minPoints - b.minPoints);

    return {
        totalPoints,
        unlockedIds: [...unlockedSet],
        unlockedMentorIds: mentors.filter(m => m.unlocked).map(m => m.id),
        unlockedFriendIds: friends.filter(f => f.unlocked).map(f => f.id),
        mentors,
        friends,
        nextUnlock: locked[0] || null,
        selectedMentorId: state.selectedMentorId,
        selectedFriendId: state.selectedFriendId,
    };
}

export function recordCompanionBond(rawUnlockState, companionId, boost = 0.25) {
    const cur = normalizeCompanionUnlockState(rawUnlockState);
    if (!COMPANION_IDS.includes(companionId)) { return cur; }
    const prev = cur.bonds[companionId] || { closeness: 1, interactions: 0 };
    return {
        ...cur,
        bonds: {
            ...cur.bonds,
            [companionId]: {
                closeness: Math.min(10, Number((prev.closeness + Math.max(0, Number(boost) || 0)).toFixed(2))),
                interactions: prev.interactions + 1,
            },
        },
    };
}
