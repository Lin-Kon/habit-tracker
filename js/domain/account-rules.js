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
    if (!raw || typeof raw !== "object") { return base; }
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
    if (!raw || typeof raw !== "object") { return defaultCirclesState(); }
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
        ? raw.incomingSuggestions.filter(s => s && typeof s === "object").slice(0, 50)
        : [];
    return { members, incomingSuggestions };
}

export function filterSharedContext(srcState, { vaultLocked = true } = {}) {
    const acct = normalizeAccountState(srcState?.account);
    const slices = acct.shareSlices;
    const habits = slices.habits && Array.isArray(srcState?.habits)
        ? srcState.habits.filter(h => h && !h.arch)
        : [];
    const rawGoals = Array.isArray(srcState?.goals)
        ? srcState.goals
        : Array.isArray(srcState?.settings?.goals)
            ? srcState.settings.goals
            : [];
    const goals = slices.goals ? rawGoals : [];
    const mood = slices.mood
        ? (Array.isArray(srcState?.moodLogs) ? srcState.moodLogs : (srcState?.mood || {}))
        : (Array.isArray(srcState?.moodLogs) ? [] : {});
    const reflections = slices.reflections && !vaultLocked && srcState?.reflections && typeof srcState.reflections === "object"
        ? { ...srcState.reflections }
        : {};
    return { habits, goals, mood, reflections };
}

export function buildBackupPayload(srcState, { vaultLocked = true } = {}) {
    const acct = normalizeAccountState(srcState?.account);
    const shared = filterSharedContext(srcState, { vaultLocked });
    const payload = {
        v: 1,
        createdAt: Date.now(),
        slices: {}
    };

    if (acct.shareSlices.habits) {
        payload.slices.habits = shared.habits.map(h => {
            if (!vaultLocked) { return { ...h }; }
            const copy = { ...h };
            delete copy.notes;
            return copy;
        });
        payload.slices.cats = Array.isArray(srcState?.cats) ? [...srcState.cats] : [];
    }
    if (acct.shareSlices.goals) {
        payload.slices.goals = shared.goals;
    }
    if (acct.shareSlices.mood) {
        payload.slices.moodLogs = shared.mood;
    }
    if (acct.shareSlices.reflections && !vaultLocked) {
        payload.slices.reflections = shared.reflections;
    }
    return payload;
}

export function validateBackupPayload(raw) {
    if (!raw || typeof raw !== "object" || raw.v !== 1 || !raw.slices || typeof raw.slices !== "object") {
        return { ok: false, error: "Invalid encrypted snapshot format." };
    }
    return { ok: true, payload: raw };
}

export const HABIT_VISIBILITIES = Object.freeze(["private", "partners", "public"]);

export function normalizeHabitVisibility(value) {
    return HABIT_VISIBILITIES.includes(value) ? value : "private";
}

export function buildPublicHabitSnapshot(habit, { handle = null, streak = 0 } = {}) {
    if (!habit || typeof habit !== "object") {
        return { ok: false, error: "Habit not found." };
    }
    if (habit.arch) {
        return { ok: false, error: "Archived habits cannot be published." };
    }
    if (normalizeHabitVisibility(habit.visibility) !== "public") {
        return { ok: false, error: "Set habit visibility to Public before publishing." };
    }

    return {
        ok: true,
        item: {
            habitId: String(habit.id || "").slice(0, 64),
            authorHandle: typeof handle === "string" && handle.trim() ? handle.trim().slice(0, 32) : "anonymous",
            name: String(habit.name || "Untitled Habit").trim().slice(0, 80),
            cat: typeof habit.cat === "string" ? habit.cat.slice(0, 32) : "study",
            type: ["yes", "num", "time", "group"].includes(habit.type) ? habit.type : "yes",
            color: typeof habit.color === "string" ? habit.color.slice(0, 24) : "#2f9e6e",
            unit: typeof habit.unit === "string" ? habit.unit.trim().slice(0, 24) : "",
            goal: Number.isFinite(Number(habit.goal)) ? Number(habit.goal) : undefined,
            freq: habit.freq && typeof habit.freq === "object" ? { ...habit.freq } : { t: "daily" },
            cycles: Number.isFinite(Number(habit.cycles)) ? Math.max(1, Number(habit.cycles)) : 1,
            streak: Number.isFinite(Number(streak)) ? Math.max(0, Math.floor(Number(streak))) : 0,
            publishedAt: Date.now()
        }
    };
}

export function cloneCommunityHabitTemplate(item, { id, created } = {}) {
    if (!item || typeof item !== "object" || typeof item.name !== "string" || !item.name.trim()) {
        return { ok: false, error: "Invalid community habit template." };
    }
    const habit = {
        id: String(id || `h_pub_${Date.now().toString(36)}`).slice(0, 64),
        name: item.name.trim().slice(0, 80),
        cat: typeof item.cat === "string" && item.cat ? item.cat.slice(0, 32) : "study",
        type: ["yes", "num", "time"].includes(item.type) ? item.type : "yes",
        color: typeof item.color === "string" && item.color ? item.color.slice(0, 24) : "#2f9e6e",
        created: typeof created === "string" && created ? created : new Date().toISOString().slice(0, 10),
        cycles: 1,
        freq: item.freq && typeof item.freq === "object" ? { ...item.freq } : { t: "daily" },
        visibility: "private",
        done: {},
        skip: {},
        notes: {},
        clonedFrom: {
            habitId: typeof item.habitId === "string" ? item.habitId.slice(0, 64) : null,
            authorHandle: typeof item.authorHandle === "string" ? item.authorHandle.slice(0, 32) : null
        }
    };
    if (item.unit) { habit.unit = String(item.unit).trim().slice(0, 24); }
    if (Number.isFinite(Number(item.goal)) && Number(item.goal) > 0) { habit.goal = Number(item.goal); }
    return { ok: true, habit };
}
