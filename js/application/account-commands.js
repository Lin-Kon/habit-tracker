import { state } from "#domain/state.js";
import { normalizeAccountState } from "#domain/account-rules.js";
import { commit } from "./commit.js";
import { getCloud } from "./ports.js";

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

export async function signInCloudAccount(credentials) {
    const adapter = getCloud();
    if (!adapter) {return { ok: false, offline: true, error: "Cloud adapter not initialized." };}
    const res = await adapter.auth.signIn(credentials);
    if (!res?.ok) {return res || { ok: false, error: "Sign-in failed." };}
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
        enabled: false,
        userId: null,
        handle: null,
        backupEnabled: false
    });
    commit();
    return { ok: true, account: state.account };
}
