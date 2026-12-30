import { state, ui } from "#domain/state.js";
import { norm } from "#domain/core.js";
import {
    buildBackupPayload,
    normalizeAccountState,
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

/** @param {any} [opts] */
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

    const vault = getVault();
    const vaultLocked = Boolean(vault?.vaultLocked?.());
    const payload = buildBackupPayload(state, {
        vaultLocked,
        resolveNote: vaultLocked ? null : (h, d) => vault?.noteGet?.(h, d) || "",
        resolveRefl: vaultLocked ? null : k => vault?.reflGet?.(k) || "",
        resolveMoodNote: vaultLocked ? null : entry => vault?.fieldGet?.(entry, "note", vault.moodNoteKey(entry)) || "",
    });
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

/** @param {any} [opts] */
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
        settings: state.settings,
        moodLogs: state.moodLogs,
        reflections: state.reflections
    });

    const s = valid.payload.slices;
    const vault = getVault();
    const vaultEnabled = Boolean(vault?.vaultOn?.());
    const vaultLocked = Boolean(vault?.vaultLocked?.());

    if (Array.isArray(s.habits)) {
        const prevHabitsById = new Map((state.habits || []).map(h => [h.id, h]));
        if (vaultEnabled && !vaultLocked && typeof vault?.noteSet === "function") {
            const restored = [];
            for (const h of s.habits) {
                const rawNotes = h && h.notes && typeof h.notes === "object" ? h.notes : null;
                const copy = { ...h, notes: {} };
                if (rawNotes) {
                    for (const [d, v] of Object.entries(rawNotes)) {
                        if (typeof v === "string" && v) {
                            await vault.noteSet(copy, d, v);
                        } else if (v && typeof v === "object") {
                            copy.notes[d] = v;
                        }
                    }
                }
                restored.push(copy);
            }
            state.habits = restored;
        } else if (vaultEnabled && vaultLocked) {
            state.habits = s.habits.map(h => {
                const prev = prevHabitsById.get(h.id);
                const copy = { ...h };
                if (prev?.notes) { copy.notes = prev.notes; }
                else { delete copy.notes; }
                return copy;
            });
        } else {
            state.habits = s.habits;
        }
    }
    if (Array.isArray(s.cats)) { state.cats = s.cats; }
    if (Array.isArray(s.goals)) {
        state.settings = state.settings || {};
        state.settings.goals = s.goals;
    }
    if (Array.isArray(s.moodLogs)) {
        if (vaultEnabled && !vaultLocked && typeof vault?.fieldSet === "function") {
            const restoredMoods = [];
            for (const m of s.moodLogs) {
                if (!m || typeof m !== "object") { continue; }
                const rawNote = typeof m.note === "string" ? m.note : "";
                const copy = { ...m, note: rawNote ? "" : m.note };
                restoredMoods.push(copy);
                if (rawNote) {
                    await vault.fieldSet(copy, "note", vault.moodNoteKey(copy), rawNote);
                }
            }
            state.moodLogs = restoredMoods;
        } else if (vaultEnabled && vaultLocked) {
            const prevNotesByDate = new Map((state.moodLogs || []).map(m => [m.date, m.note]));
            state.moodLogs = s.moodLogs.map(m => ({
                ...m,
                note: prevNotesByDate.has(m.date) ? prevNotesByDate.get(m.date) : "",
            }));
        } else {
            state.moodLogs = s.moodLogs;
        }
    }
    if (s.reflections && typeof s.reflections === "object" && !vaultLocked) {
        if (vaultEnabled && typeof vault?.reflSet === "function") {
            for (const [k, v] of Object.entries(s.reflections)) {
                if (typeof v === "string") { await vault.reflSet(k, v); }
                else if (v && typeof v === "object") { state.reflections[k] = v; }
            }
        } else if (!vaultEnabled) {
            state.reflections = { ...state.reflections, ...s.reflections };
        }
    }

    norm();
    state.account.lastSyncAt = Date.now();
    commit();
    return { ok: true, restoredAt: state.account.lastSyncAt, restoredSlices: Object.keys(s) };
}
