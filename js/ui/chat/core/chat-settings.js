/* chat-settings.js: zero-dependency localStorage settings store for the standalone chat shell.
   Keeps chat preferences isolated from any host app's settings. */

const DEFAULT_SETTINGS = {
    voiceURI: "",
    speechRate: 0.98,
    typingEffect: true,
    autoRead: true,
    autoReadPrompted: false,
    smartSuggestions: true,
    locale: "",
    addressStyle: "",
    enterToSend: true,
    showTimestamps: true,
    density: "comfortable", // "comfortable" | "compact"
};

export function createChatSettings(storageKey = "cchat-settings-v1") {
    function read() {
        try {
            const raw = typeof localStorage !== "undefined" ? localStorage.getItem(storageKey) : null;
            const parsed = raw ? JSON.parse(raw) : {};
            return { ...DEFAULT_SETTINGS, ...(parsed && typeof parsed === "object" ? parsed : {}) };
        } catch {
            return { ...DEFAULT_SETTINGS };
        }
    }

    function write(next) {
        const merged = { ...DEFAULT_SETTINGS, ...next };
        try {
            if (typeof localStorage !== "undefined") {
                localStorage.setItem(storageKey, JSON.stringify(merged));
            }
        } catch { }
        return merged;
    }

    function update(patch) {
        return write({ ...read(), ...(patch || {}) });
    }

    function reset() {
        return write({ ...DEFAULT_SETTINGS });
    }

    return { read, write, update, reset, defaults: { ...DEFAULT_SETTINGS } };
}
