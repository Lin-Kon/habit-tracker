import { registerCloud } from "#application/ports.js";
import { decryptSnapshot, encryptSnapshot } from "./cloud-backup-crypto.js";

const SESSION_KEY = "lifeos.cloud.session.v1";

function createNoopCloudAdapter() {
    return {
        id: "noop-offline",
        isConfigured: () => false,
        crypto: { encryptSnapshot, decryptSnapshot },
        auth: {
            async signUp() {
                return { ok: false, offline: true, error: "Cloud account backend is not configured yet." };
            },
            async signIn() {
                return { ok: false, offline: true, error: "Cloud account backend is not configured yet." };
            },
            async signOut() {
                return { ok: true };
            },
            getSession() {
                try {
                    const raw = globalThis.localStorage?.getItem(SESSION_KEY);
                    return raw ? JSON.parse(raw) : null;
                } catch {
                    return null;
                }
            },
            setSession(session) {
                try {
                    if (!session) { globalThis.localStorage?.removeItem(SESSION_KEY); }
                    else { globalThis.localStorage?.setItem(SESSION_KEY, JSON.stringify(session)); }
                } catch {
                    /* ignore storage restrictions */
                }
            }
        },
        encryptedBackup: {
            async uploadSnapshot() {
                return { ok: false, offline: true, error: "Cloud backup endpoint not configured." };
            },
            async downloadLatestSnapshot() {
                return { ok: false, offline: true, error: "Cloud backup endpoint not configured." };
            },
            async hasBlob() {
                return false;
            },
            async uploadBlob() {
                return { ok: false, offline: true, error: "Cloud blob endpoint not configured." };
            },
            async downloadBlob() {
                return { ok: false, offline: true, error: "Cloud blob endpoint not configured." };
            }
        },
        publicFeed: {
            async publishHabit() {
                return { ok: false, offline: true, error: "Public feed endpoint not configured." };
            },
            async unpublishHabit() {
                return { ok: true };
            },
            async fetchFeed() {
                return { ok: true, items: [], cursor: null };
            },
            async reportItem() {
                return { ok: true };
            }
        },
        circles: {
            async createInvite() {
                return { ok: false, offline: true, error: "Circle relay endpoint not configured." };
            },
            async acceptInvite() {
                return { ok: false, offline: true, error: "Circle relay endpoint not configured." };
            },
            async sendSuggestion() {
                return { ok: false, offline: true, error: "Circle relay endpoint not configured." };
            },
            async fetchCircleUpdates() {
                return { ok: true, suggestions: [], checkIns: [] };
            }
        }
    };
}

let activeAdapter = createNoopCloudAdapter();
registerCloud(activeAdapter);

export function registerCloudAdapter(adapter) {
    if (!adapter || typeof adapter !== "object") {
        throw new Error("Invalid cloud adapter");
    }
    activeAdapter = {
        ...adapter,
        crypto: { encryptSnapshot, decryptSnapshot, ...adapter.crypto }
    };
    registerCloud(activeAdapter);
    return activeAdapter;
}

export function resetCloudAdapter() {
    activeAdapter = createNoopCloudAdapter();
    registerCloud(activeAdapter);
    return activeAdapter;
}

export function getCloudAdapter() {
    return activeAdapter;
}
