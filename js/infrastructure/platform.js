/* platform.js: host detection & v1 primitive adapter behind ports.js (getPlatform).
   Only this module may touch window.__TAURI_INTERNALS__. */

const NO_CAPS = Object.freeze({ fs: false, keychain: false, notify: false, hotkey: false, biometric: false, download: false, shareTarget: false, haptics: false, asr: false });
const NO_UPDATE = { available: false, version: null, url: null };
const UNAVAIL = { ok: false, reason: "unavailable" };

/** @param {any} [win] */
export function isTauriHost(win = typeof window !== "undefined" ? window : null) {
    return Boolean(win?.__TAURI_INTERNALS__ && typeof win.__TAURI_INTERNALS__.invoke === "function");
}

/** @param {any} [nav] */
function detectOs(nav = typeof navigator !== "undefined" ? navigator : null) {
    const ua = String(nav?.userAgent || "").toLowerCase();
    return ua.includes("android") ? "android" : ua.includes("win") ? "windows" : ua.includes("mac") ? "macos" : (ua.includes("iphone") || ua.includes("ipad")) ? "ios" : ua.includes("linux") ? "linux" : "unknown";
}

export function createWebPlatform() {
    return {
        id: "web", isNative: false, os: "web", capabilities: NO_CAPS,
        checkForUpdate: async () => NO_UPDATE,
        openExternal: () => false,
        haptic: () => {},
        getKeychainSecret: async () => null,
        setKeychainSecret: async () => false,
        deleteKeychainSecret: async () => false,
        authenticateBiometric: async () => UNAVAIL,
        scheduleNotification: async () => UNAVAIL,
        cancelNotification: async () => false,
    };
}

/** @param {any} [win] */
export function createTauriPlatform(win = typeof window !== "undefined" ? window : null) {
    const invoke = win?.__TAURI_INTERNALS__?.invoke;
    const call = async (cmd, args = {}) => {
        if (typeof invoke !== "function") { return { ok: false, error: "ipc-unavailable" }; }
        try { return { ok: true, value: await invoke(cmd, args) }; } catch (e) { return { ok: false, error: String(e?.message || e || "ipc-error") }; }
    };
    const os = detectOs();
    const isMob = os === "android" || os === "ios";
    return {
        id: "tauri", isNative: true, os,
        capabilities: Object.freeze({ fs: true, keychain: true, notify: true, hotkey: !isMob && os !== "unknown", biometric: true, download: true, shareTarget: isMob, haptics: isMob, asr: false }),
        checkForUpdate: async () => (await call("v1_updater_check")).value || NO_UPDATE,
        openExternal: url => { if (!url) { return false; } void call("v1_shell_open_external", { url: String(url) }); return true; },
        haptic: (style = "light") => { if (isMob) { void call("v1_haptic_impact", { style }); } },
        getKeychainSecret: async k => (await call("v1_keychain_get", { key: String(k) })).value ?? null,
        setKeychainSecret: async (k, v) => (await call("v1_keychain_set", { key: String(k), value: String(v) })).ok,
        deleteKeychainSecret: async k => (await call("v1_keychain_delete", { key: String(k) })).ok,
        authenticateBiometric: async reason => { const r = await call("v1_biometric_auth", { reason: String(reason || "Unlock Life OS") }); return r.ok ? (r.value || { ok: true }) : { ok: false, reason: r.error || "unavailable" }; },
        scheduleNotification: async payload => { const r = await call("v1_notify_schedule", { payload }); return r.ok ? (r.value || { ok: true }) : { ok: false, reason: r.error || "unavailable" }; },
        cancelNotification: async id => (await call("v1_notify_cancel", { id: String(id) })).ok,
    };
}

/** @param {any} [win] */
export function createPlatform(win = typeof window !== "undefined" ? window : null) {
    return isTauriHost(win) ? createTauriPlatform(win) : createWebPlatform();
}
