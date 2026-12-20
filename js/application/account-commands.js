import { state, ui } from "#domain/state.js";
import { norm } from "#domain/core.js";
import { streak } from "#domain/habits.js";
import { TODAY } from "#domain/time-math.js";
import {
    buildBackupPayload,
    buildPublicHabitSnapshot,
    buildVoluntaryCheckIn,
    cloneCommunityHabitTemplate,
    createCircleInviteEntry,
    normalizeAccountState,
    normalizeCirclesState,
    normalizeHabitVisibility,
    normalizeIncomingSuggestion,
    validateBackupPayload
} from "#domain/account-rules.js";
import { commit } from "./commit.js";
import { getCloud, getVault } from "./ports.js";

export function setAccountOptIn(enabled) {
    state.account = normalizeAccountState(state.account);
    state.account.enabled = Boolean(enabled);
    if (!state.account.enabled) {
        state.account.backupEnabled = false;
    }
    commit();
    return { ok: true, account: state.account };
}

export function setShareSlice(slice, allowed) {
    state.account = normalizeAccountState(state.account);
    if (!Object.hasOwn(state.account.shareSlices, slice)) {
        return { ok: false, error: `Unknown slice: ${slice}` };
    }
    state.account.shareSlices[slice] = Boolean(allowed);
    commit();
    return { ok: true, shareSlices: { ...state.account.shareSlices } };
}

export function setCloudBackupEnabled(enabled) {
    state.account = normalizeAccountState(state.account);
    if (enabled && !state.account.enabled) {
        return { ok: false, error: "Enable optional cloud account in Settings first." };
    }
    state.account.backupEnabled = Boolean(enabled);
    commit();
    return { ok: true, backupEnabled: state.account.backupEnabled };
}

export async function signUpCloudAccount(credentials) {
    const adapter = getCloud();
    if (!adapter) { return { ok: false, offline: true, error: "Cloud adapter not initialized." }; }
    const res = await adapter.auth.signUp(credentials);
    if (!res?.ok) { return res || { ok: false, error: "Sign-up failed." }; }
    state.account = normalizeAccountState({
        ...state.account,
        enabled: true,
        userId: res.userId || null,
        handle: res.handle || credentials?.handle || null
    });
    adapter.auth.setSession(res.session || { userId: state.account.userId, handle: state.account.handle });
    commit();
    return { ok: true, account: state.account };
}

export async function signInCloudAccount(credentials) {
    const adapter = getCloud();
    if (!adapter) { return { ok: false, offline: true, error: "Cloud adapter not initialized." }; }
    const res = await adapter.auth.signIn(credentials);
    if (!res?.ok) { return res || { ok: false, error: "Sign-in failed." }; }
    state.account = normalizeAccountState({
        ...state.account,
        enabled: true,
        userId: res.userId || null,
        handle: res.handle || credentials?.handle || null
    });
    adapter.auth.setSession(res.session || { userId: state.account.userId, handle: state.account.handle });
    commit();
    return { ok: true, account: state.account };
}

export async function signOutCloudAccount() {
    const adapter = getCloud();
    if (adapter) {
        await adapter.auth.signOut();
        adapter.auth.setSession(null);
    }
    state.account = normalizeAccountState({
        ...state.account,
        userId: null,
        handle: null,
        backupEnabled: false
    });
    commit();
    return { ok: true, account: state.account };
}

export function restoreCloudSession() {
    const adapter = getCloud();
    const session = adapter?.auth?.getSession?.();
    if (!session || !session.userId) { return { ok: false }; }
    state.account = normalizeAccountState({
        ...state.account,
        enabled: true,
        userId: session.userId,
        handle: session.handle || state.account?.handle || null
    });
    return { ok: true, account: state.account };
}

export async function uploadEncryptedBackup({ passphrase } = {}) {
    state.account = normalizeAccountState(state.account);
    if (!state.account.enabled || !state.account.userId) {
        return { ok: false, error: "Sign in to an optional cloud account first." };
    }
    if (!state.account.backupEnabled) {
        return { ok: false, error: "Enable encrypted cloud backup first." };
    }
    const adapter = getCloud();
    if (!adapter) { return { ok: false, offline: true, error: "Cloud adapter not initialized." }; }

    const vaultLocked = Boolean(getVault()?.vaultLocked?.());
    const payload = buildBackupPayload(state, { vaultLocked });
    let envelope;
    try {
        envelope = await adapter.crypto.encryptSnapshot(payload, passphrase);
    } catch (err) {
        return { ok: false, error: err?.message || "Encryption failed." };
    }

    const res = await adapter.encryptedBackup.uploadSnapshot({
        userId: state.account.userId,
        envelope
    });
    if (!res?.ok) {
        return res || { ok: false, error: "Encrypted backup upload failed." };
    }

    state.account.lastSyncAt = Date.now();
    commit();
    return { ok: true, lastSyncAt: state.account.lastSyncAt, sliceCount: Object.keys(payload.slices).length };
}

export async function restoreEncryptedBackup({ passphrase } = {}) {
    state.account = normalizeAccountState(state.account);
    if (!state.account.enabled || !state.account.userId) {
        return { ok: false, error: "Sign in to an optional cloud account first." };
    }
    const adapter = getCloud();
    if (!adapter) { return { ok: false, offline: true, error: "Cloud adapter not initialized." }; }

    const res = await adapter.encryptedBackup.downloadLatestSnapshot({ userId: state.account.userId });
    if (!res?.ok || !res.envelope) {
        return res?.error ? res : { ok: false, error: "No encrypted cloud snapshot found." };
    }

    let decrypted;
    try {
        decrypted = await adapter.crypto.decryptSnapshot(res.envelope, passphrase);
    } catch {
        return { ok: false, error: "Could not decrypt snapshot. Check your backup passphrase." };
    }

    const valid = validateBackupPayload(decrypted);
    if (!valid.ok) { return valid; }

    ui.snap = JSON.stringify({
        habits: state.habits,
        cats: state.cats,
        settings: state.settings
    });

    const s = valid.payload.slices;
    if (Array.isArray(s.habits)) { state.habits = s.habits; }
    if (Array.isArray(s.cats)) { state.cats = s.cats; }
    if (Array.isArray(s.goals)) {
        state.settings = state.settings || {};
        state.settings.goals = s.goals;
    }
    if (Array.isArray(s.moodLogs)) { state.moodLogs = s.moodLogs; }
    if (s.reflections && typeof s.reflections === "object" && !getVault()?.vaultLocked?.()) {
        state.reflections = { ...state.reflections, ...s.reflections };
    }

    norm();
    state.account.lastSyncAt = Date.now();
    commit();
    return { ok: true, restoredAt: state.account.lastSyncAt, restoredSlices: Object.keys(s) };
}

export async function setHabitVisibility(habitId, visibility) {
    const habit = (state.habits || []).find(h => h && h.id === habitId);
    if (!habit) { return { ok: false, error: "Habit not found." }; }

    const next = normalizeHabitVisibility(visibility);
    const prev = normalizeHabitVisibility(habit.visibility);
    habit.visibility = next;

    if (prev === "public" && next !== "public" && state.account?.enabled && state.account?.userId) {
        const adapter = getCloud();
        await adapter?.publicFeed?.unpublishHabit?.({ userId: state.account.userId, habitId });
    }

    commit();
    return { ok: true, habitId, visibility: next };
}

export async function publishHabitToFeed(habitId) {
    state.account = normalizeAccountState(state.account);
    if (!state.account.enabled || !state.account.userId) {
        return { ok: false, error: "Sign in to an optional cloud account first." };
    }
    const habit = (state.habits || []).find(h => h && h.id === habitId);
    if (!habit) { return { ok: false, error: "Habit not found." }; }

    const currentStreak = typeof streak === "function" ? streak(habit, TODAY()) : 0;
    const built = buildPublicHabitSnapshot(habit, {
        handle: state.account.handle,
        streak: currentStreak
    });
    if (!built.ok) { return built; }

    const adapter = getCloud();
    if (!adapter) { return { ok: false, offline: true, error: "Cloud adapter not initialized." }; }

    const res = await adapter.publicFeed.publishHabit({
        userId: state.account.userId,
        item: built.item
    });
    if (!res?.ok) {
        return res || { ok: false, error: "Could not publish habit." };
    }

    commit();
    return { ok: true, item: built.item };
}

export async function fetchCommunityFeed({ cat = "", cursor = null } = {}) {
    const adapter = getCloud();
    if (!adapter?.publicFeed?.fetchFeed) {
        return { ok: true, items: [], cursor: null };
    }
    const res = await adapter.publicFeed.fetchFeed({ cat: cat || undefined, cursor });
    if (!res?.ok) {
        return { ok: false, items: [], cursor: null, error: res?.error || "Could not load community feed." };
    }
    return {
        ok: true,
        items: Array.isArray(res.items) ? res.items : [],
        cursor: res.cursor ?? null
    };
}

export function cloneCommunityHabit(templateItem) {
    const built = cloneCommunityHabitTemplate(templateItem, { created: TODAY() });
    if (!built.ok) { return built; }
    state.habits.push(built.habit);
    norm();
    commit();
    return { ok: true, habit: built.habit };
}

export async function reportCommunityItem({ itemId, reason = "inappropriate" } = {}) {
    state.account = normalizeAccountState(state.account);
    if (!state.account.enabled || !state.account.userId) {
        return { ok: false, error: "Sign in to an optional cloud account first." };
    }
    if (!itemId) { return { ok: false, error: "Feed item ID is required." }; }
    const adapter = getCloud();
    if (!adapter?.publicFeed?.reportItem) {
        return { ok: false, offline: true, error: "Reporting endpoint not configured." };
    }
    const cleanReason = String(reason || "inappropriate").trim().slice(0, 120);
    const res = await adapter.publicFeed.reportItem({ userId: state.account.userId, itemId, reason: cleanReason });
    return res?.ok ? { ok: true, itemId } : (res || { ok: false, error: "Could not report item." });
}

export async function inviteCircleMember({ name, relationship, handle, notes } = {}) {
    state.circles = normalizeCirclesState(state.circles);
    const built = createCircleInviteEntry({ name, relationship, handle, notes });
    if (!built.ok) { return built; }

    const adapter = getCloud();
    if (state.account?.enabled && state.account?.userId && adapter?.circles?.createInvite) {
        const res = await adapter.circles.createInvite({
            userId: state.account.userId,
            member: built.member
        });
        if (res?.ok && res.inviteCode) {
            built.member.inviteCode = String(res.inviteCode).slice(0, 64);
        }
    }

    state.circles.members.push(built.member);
    commit();
    return { ok: true, member: built.member };
}

export function updateCircleMember(memberId, patch = {}) {
    state.circles = normalizeCirclesState(state.circles);
    const member = state.circles.members.find(m => m.id === memberId);
    if (!member) { return { ok: false, error: "Circle member not found." }; }
    if (typeof patch.name === "string" && patch.name.trim()) {
        member.name = patch.name.trim().slice(0, 40);
    }
    if (typeof patch.relationship === "string" && patch.relationship.trim()) {
        member.relationship = patch.relationship.trim().slice(0, 24);
    }
    if (typeof patch.notes === "string") {
        member.notes = patch.notes.trim().slice(0, 240);
    }
    commit();
    return { ok: true, member };
}

export function removeCircleMember(memberId) {
    state.circles = normalizeCirclesState(state.circles);
    state.circles.members = state.circles.members.filter(m => m.id !== memberId);
    commit();
    return { ok: true };
}

export async function shareCircleCheckIn({ habitId, note = "" } = {}) {
    state.account = normalizeAccountState(state.account);
    if (!state.account.enabled || !state.account.userId) {
        return { ok: false, error: "Sign in to an optional cloud account first." };
    }
    const habit = (state.habits || []).find(h => h && h.id === habitId);
    const built = buildVoluntaryCheckIn({ habit, handle: state.account.handle, note });
    if (!built.ok) { return built; }

    const adapter = getCloud();
    if (!adapter?.circles?.sendSuggestion) {
        return { ok: false, offline: true, error: "Circle relay endpoint not configured." };
    }
    const res = await adapter.circles.sendSuggestion({
        userId: state.account.userId,
        kind: "checkin",
        payload: built.checkIn
    });
    if (!res?.ok) {
        return res || { ok: false, error: "Could not share check-in." };
    }
    commit();
    return { ok: true, checkIn: built.checkIn };
}

export async function syncCircleUpdates() {
    state.account = normalizeAccountState(state.account);
    state.circles = normalizeCirclesState(state.circles);
    if (!state.account.enabled || !state.account.userId) {
        return { ok: false, error: "Sign in to an optional cloud account first." };
    }
    const adapter = getCloud();
    if (!adapter?.circles?.fetchCircleUpdates) {
        return { ok: true, suggestions: [], checkIns: [] };
    }
    const res = await adapter.circles.fetchCircleUpdates({ userId: state.account.userId });
    if (!res?.ok) {
        return { ok: false, error: res?.error || "Could not fetch circle updates." };
    }

    const existingIds = new Set(state.circles.incomingSuggestions.map(s => s.id));
    for (const raw of (res.suggestions || [])) {
        const clean = normalizeIncomingSuggestion(raw);
        if (clean && !existingIds.has(clean.id)) {
            state.circles.incomingSuggestions.push(clean);
            existingIds.add(clean.id);
        }
    }
    commit();
    return {
        ok: true,
        suggestions: state.circles.incomingSuggestions,
        checkIns: Array.isArray(res.checkIns) ? res.checkIns : []
    };
}

export function respondToCircleSuggestion(suggestionId, decision) {
    state.circles = normalizeCirclesState(state.circles);
    const sug = state.circles.incomingSuggestions.find(s => s.id === suggestionId);
    if (!sug) { return { ok: false, error: "Suggestion not found." }; }
    if (sug.status !== "pending") { return { ok: false, error: "Suggestion already handled." }; }

    if (decision === "accept") {
        const cloned = cloneCommunityHabitTemplate(
            { ...sug, authorHandle: sug.fromHandle || sug.fromName },
            { created: TODAY() }
        );
        if (!cloned.ok) { return cloned; }
        state.habits.push(cloned.habit);
        norm();
        sug.status = "accepted";
        commit();
        return { ok: true, decision: "accepted", habit: cloned.habit };
    }

    sug.status = "declined";
    commit();
    return { ok: true, decision: "declined" };
}
