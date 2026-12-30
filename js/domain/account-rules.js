export const DEFAULT_SHARE_SLICES = Object.freeze({
    habits: true,
    goals: false,
    mood: false,
    reflections: false
});

/** @returns {{ enabled: boolean, userId: string | null, handle: string | null, backupEnabled: boolean, shareSlices: { habits: boolean, goals: boolean, mood: boolean, reflections: boolean }, lastSyncAt: number | null }} */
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

/** @returns {{ enabled: boolean, userId: string | null, handle: string | null, backupEnabled: boolean, shareSlices: { habits: boolean, goals: boolean, mood: boolean, reflections: boolean }, lastSyncAt: number | null }} */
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

export function normalizeIncomingSuggestion(raw) {
    if (!raw || typeof raw !== "object" || typeof raw.name !== "string" || !raw.name.trim()) {
        return null;
    }
    return {
        id: String(raw.id || `sug_${Date.now().toString(36)}`).slice(0, 64),
        fromName: typeof raw.fromName === "string" && raw.fromName.trim() ? raw.fromName.trim().slice(0, 40) : "Circle friend",
        fromHandle: typeof raw.fromHandle === "string" && raw.fromHandle.trim() ? raw.fromHandle.trim().slice(0, 32) : null,
        name: raw.name.trim().slice(0, 80),
        cat: typeof raw.cat === "string" && raw.cat ? raw.cat.slice(0, 32) : "study",
        type: ["yes", "num", "time"].includes(raw.type) ? raw.type : "yes",
        unit: typeof raw.unit === "string" ? raw.unit.trim().slice(0, 24) : "",
        goal: Number.isFinite(Number(raw.goal)) && Number(raw.goal) > 0 ? Number(raw.goal) : undefined,
        freq: raw.freq && typeof raw.freq === "object" ? { ...raw.freq } : { t: "daily" },
        note: typeof raw.note === "string" ? raw.note.trim().slice(0, 180) : "",
        status: ["pending", "accepted", "declined"].includes(raw.status) ? raw.status : "pending"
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
                status: m.status === "connected" ? "connected" : "invited",
                editableByRecipient: m.editableByRecipient !== false,
                createdAt: typeof m.createdAt === "number" && Number.isFinite(m.createdAt) ? m.createdAt : null
            }))
        : [];
    const incomingSuggestions = Array.isArray(raw.incomingSuggestions)
        ? raw.incomingSuggestions
            .map(normalizeIncomingSuggestion)
            .filter(Boolean)
            .slice(0, 50)
        : [];
    return { members, incomingSuggestions };
}

export function filterSharedContext(srcState, { vaultLocked = true } = {}) {
    const acct = normalizeAccountState(srcState?.account);
    const slices = acct.shareSlices;
    const habits = slices.habits && Array.isArray(srcState?.habits)
        ? srcState.habits.filter(h => h && !h.archived && !h.arch)
        : [];
    // Canonical settings.goals takes precedence over legacy top-level goals;
    // cannot import selectors.js here because state.js imports account-rules.js.
    const rawGoals = Array.isArray(srcState?.settings?.goals)
        ? srcState.settings.goals.filter(Boolean)
        : Array.isArray(srcState?.goals)
            ? srcState.goals.filter(Boolean)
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

const isVaultBlob = v => Boolean(v && typeof v === "object" && typeof v.iv === "string" && typeof v.ct === "string");

export function buildBackupPayload(srcState, {
    vaultLocked = true,
    resolveNote = null,
    resolveRefl = null,
    resolveMoodNote = null,
} = {}) {
    const acct = normalizeAccountState(srcState?.account);
    const shared = filterSharedContext(srcState, { vaultLocked });
    const payload = {
        v: 1,
        createdAt: Date.now(),
        slices: {}
    };

    if (acct.shareSlices.habits) {
        const allHabits = Array.isArray(srcState?.habits) ? srcState.habits.filter(Boolean) : [];
        payload.slices.habits = allHabits.map(h => {
            const copy = { ...h };
            if (vaultLocked) {
                delete copy.notes;
                return copy;
            }
            if (h.notes && typeof h.notes === "object") {
                const portableNotes = {};
                for (const [d, raw] of Object.entries(h.notes)) {
                    if (isVaultBlob(raw)) {
                        const plain = typeof resolveNote === "function" ? resolveNote(h, d) : "";
                        if (plain) { portableNotes[d] = plain; }
                    } else if (typeof raw === "string" && raw) {
                        portableNotes[d] = raw;
                    }
                }
                copy.notes = portableNotes;
            }
            return copy;
        });
        payload.slices.cats = Array.isArray(srcState?.cats) ? [...srcState.cats] : [];
    }
    if (acct.shareSlices.goals) {
        payload.slices.goals = shared.goals;
    }
    if (acct.shareSlices.mood && !vaultLocked) {
        payload.slices.moodLogs = Array.isArray(shared.mood)
            ? shared.mood.map(entry => {
                if (!entry || typeof entry !== "object") { return entry; }
                if (!isVaultBlob(entry.note)) { return { ...entry }; }
                const plain = typeof resolveMoodNote === "function" ? resolveMoodNote(entry) : "";
                return { ...entry, note: plain || "" };
            })
            : shared.mood;
    }
    if (acct.shareSlices.reflections && !vaultLocked) {
        const portableRefl = {};
        for (const [k, raw] of Object.entries(shared.reflections || {})) {
            if (isVaultBlob(raw)) {
                const plain = typeof resolveRefl === "function" ? resolveRefl(k) : "";
                if (plain) { portableRefl[k] = plain; }
            } else if (typeof raw === "string" && raw) {
                portableRefl[k] = raw;
            }
        }
        payload.slices.reflections = portableRefl;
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
    if (habit.archived || habit.arch) {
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
            target: habit.type === "time"
                ? (typeof habit.target === "string" && habit.target ? habit.target.slice(0, 8) : undefined)
                : (Number.isFinite(Number(habit.target ?? habit.goal)) && Number(habit.target ?? habit.goal) > 0
                ? Number(habit.target ?? habit.goal)
                : undefined),
            freq: habit.freq && typeof habit.freq === "object" ? { ...habit.freq } : { t: "daily" },
            cycles: Number.isFinite(Number(habit.cycles)) ? Math.max(1, Number(habit.cycles)) : 1,
            streak: Number.isFinite(Number(streak)) ? Math.max(0, Math.floor(Number(streak))) : 0,
            publishedAt: Date.now()
        }
    };
}

/** @param {any} item @param {{ id?: string, created?: string }} [opts] */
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
    const rawTarget = item.target ?? item.goal;
    if (habit.type === "time" && typeof rawTarget === "string" && /^\d{2}:\d{2}$/.test(rawTarget)) {
        habit.target = rawTarget;
    } else if (Number.isFinite(Number(rawTarget)) && Number(rawTarget) > 0) {
        habit.target = Number(rawTarget);
    }
    return { ok: true, habit };
}

export const CIRCLE_RELATIONSHIPS = Object.freeze(["friend", "partner", "parent", "child", "cousin", "sibling", "mentor"]);

/** @param {{ name?: string, relationship?: string, handle?: string | null, notes?: string, id?: string }} [opts] */
export function createCircleInviteEntry({ name, relationship = "friend", handle = null, notes = "", id } = {}) {
    const cleanName = typeof name === "string" ? name.trim().slice(0, 40) : "";
    if (!cleanName) {
        return { ok: false, error: "Enter a name for the person you are inviting." };
    }
    const rel = typeof relationship === "string" && relationship.trim()
        ? relationship.trim().slice(0, 24)
        : "friend";
    const entry = {
        id: String(id || `circ_${Date.now().toString(36)}`).slice(0, 64),
        name: cleanName,
        relationship: rel,
        handle: typeof handle === "string" && handle.trim() ? handle.trim().slice(0, 32) : null,
        notes: typeof notes === "string" ? notes.trim().slice(0, 240) : "",
        status: "invited",
        editableByRecipient: true,
        createdAt: Date.now()
    };
    return { ok: true, member: entry };
}

/** @param {{ habit?: any, handle?: string | null, note?: string }} [opts] */
export function buildVoluntaryCheckIn({ habit, handle = null, note = "" } = {}) {
    if (!habit || typeof habit !== "object") {
        return { ok: false, error: "Select a habit to share a check-in for." };
    }
    if (habit.archived || habit.arch) {
        return { ok: false, error: "Archived habits cannot be shared." };
    }
    if (normalizeHabitVisibility(habit.visibility) === "private") {
        return { ok: false, error: "Set habit visibility to Circle partners or Public before sharing a check-in." };
    }
    return {
        ok: true,
        checkIn: {
            habitId: String(habit.id || "").slice(0, 64),
            habitName: String(habit.name || "").trim().slice(0, 80),
            authorHandle: typeof handle === "string" && handle.trim() ? handle.trim().slice(0, 32) : "anonymous",
            note: typeof note === "string" ? note.trim().slice(0, 160) : "",
            sharedAt: Date.now()
        }
    };
}
