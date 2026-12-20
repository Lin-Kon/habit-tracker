export const DEFAULT_SHARE_SLICES = Object.freeze({
    habits: true,
    goals: false,
    mood: false,
    reflections: false
});

export function defaultAccountState() {
    return {
        enabled: false,
        userId: null,
        handle: null,
        backupEnabled: false,
        shareSlices: { ...DEFAULT_SHARE_SLICES },
        lastSyncAt: null
    };
}

export function defaultCirclesState() {
    return {
        members: [],
        incomingSuggestions: []
    };
}

export function normalizeAccountState(raw) {
    const base = defaultAccountState();
    if (!raw || typeof raw !== "object") {return base;}
    const slices = raw.shareSlices && typeof raw.shareSlices === "object" ? raw.shareSlices : {};
    return {
        enabled: Boolean(raw.enabled),
        userId: typeof raw.userId === "string" && raw.userId.trim() ? raw.userId.trim().slice(0, 64) : null,
        handle: typeof raw.handle === "string" && raw.handle.trim() ? raw.handle.trim().slice(0, 32) : null,
        backupEnabled: Boolean(raw.backupEnabled),
        shareSlices: {
            habits: slices.habits !== undefined ? Boolean(slices.habits) : true,
            goals: Boolean(slices.goals),
            mood: Boolean(slices.mood),
            reflections: Boolean(slices.reflections)
        },
        lastSyncAt: typeof raw.lastSyncAt === "number" && Number.isFinite(raw.lastSyncAt) ? raw.lastSyncAt : null
    };
}

export function normalizeCirclesState(raw) {
    if (!raw || typeof raw !== "object") {return defaultCirclesState();}
    const members = Array.isArray(raw.members)
        ? raw.members
            .filter(m => m && typeof m === "object" && typeof m.id === "string" && typeof m.name === "string")
            .slice(0, 50)
            .map(m => ({
                id: m.id.slice(0, 64),
                name: m.name.trim().slice(0, 40),
                relationship: typeof m.relationship === "string" ? m.relationship.trim().slice(0, 24) : "friend",
                handle: typeof m.handle === "string" && m.handle.trim() ? m.handle.trim().slice(0, 32) : null,
                notes: typeof m.notes === "string" ? m.notes.trim().slice(0, 240) : "",
                status: m.status === "connected" ? "connected" : "invited"
            }))
        : [];
    const incomingSuggestions = Array.isArray(raw.incomingSuggestions)
        ? raw.incomingSuggestions
            .filter(s => s && typeof s === "object" && typeof s.id === "string" && typeof s.title === "string")
            .slice(0, 50)
            .map(s => ({
                id: s.id.slice(0, 64),
                fromMemberId: typeof s.fromMemberId === "string" ? s.fromMemberId.slice(0, 64) : null,
                fromName: typeof s.fromName === "string" ? s.fromName.trim().slice(0, 40) : "Circle member",
                title: s.title.trim().slice(0, 80),
                note: typeof s.note === "string" ? s.note.trim().slice(0, 240) : "",
                createdAt: typeof s.createdAt === "number" ? s.createdAt : 0
            }))
        : [];
    return { members, incomingSuggestions };
}

export function filterSharedContext(state, { vaultLocked = true } = {}) {
    const acct = normalizeAccountState(state?.account);
    const slices = acct.shareSlices;
    return {
        habits: slices.habits ? (state?.habits || []).filter(h => !h.arch) : [],
        goals: slices.goals ? state?.goals || [] : [],
        mood: slices.mood ? state?.mood || {} : {},
        reflections: slices.reflections && !vaultLocked ? state?.reflections || {} : {}
    };
}
