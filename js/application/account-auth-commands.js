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
