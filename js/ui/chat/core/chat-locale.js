/* chat-locale.js: central + extensible locale intelligence packs for warm, personal, home-like chat.
   Ships tiny built-in English and Bengali packs today; additional locale packs can be downloaded
   and registered at runtime via registerLocalePack(code, pack) without changing the chat core. */

const localePacks = new Map();

export function registerLocalePack(code, pack) {
    const key = String(code || "").trim().toLowerCase();
    if (!key || !pack || typeof pack !== "object") { return; }
    localePacks.set(key, pack);
}

registerLocalePack("en", {
    code: "en",
    label: "English",
    addressOptions: [
        { value: "casual", label: "Casual (close friend)" },
        { value: "warm", label: "Warm (home-like)" },
        { value: "formal", label: "Respectful (formal)" },
    ],
    defaultAddress: "warm",
    toneHints: {
        casual: "Speak like a close, relaxed local friend. Keep it natural, warm, and unhurried.",
        warm: "Speak like a trusted, calm companion at home. Avoid corporate or social-media buzzwords.",
        formal: "Speak respectfully, clearly, and politely while staying warm and personal.",
    },
});

registerLocalePack("bn", {
    code: "bn",
    label: "বাংলা (Bengali)",
    addressOptions: [
        { value: "tui", label: "তুই (tui — close friend)" },
        { value: "tumi", label: "তুমি (tumi — warm / home)" },
        { value: "apni", label: "আপনি (apni — respectful)" },
    ],
    defaultAddress: "tumi",
    toneHints: {
        tui: "Reply naturally in Bengali using তুই (tui) like a very close, caring childhood friend at home.",
        tumi: "Reply naturally in Bengali using তুমি (tumi) like a warm, trusted family friend at home.",
        apni: "Reply naturally in Bengali using আপনি (apni) with respectful, warm, personal tone.",
    },
});

export function listLocalePacks() {
    return [...localePacks.values()];
}

export function resolveLocaleCode(preferred = "") {
    const raw = String(preferred || "").trim().toLowerCase();
    const candidate = raw || (typeof navigator !== "undefined" ? String(navigator.language || "en").toLowerCase() : "en");
    const base = candidate.split("-")[0];
    if (localePacks.has(candidate)) { return candidate; }
    if (localePacks.has(base)) { return base; }
    return "en";
}

export function getLocalePack(preferred = "") {
    return localePacks.get(resolveLocaleCode(preferred)) || localePacks.get("en");
}

export function buildLocaleSystemHint({ locale = "", addressStyle = "" } = {}) {
    const pack = getLocalePack(locale);
    const chosen = pack.addressOptions.some(o => o.value === addressStyle)
        ? addressStyle
        : pack.defaultAddress;
    const hint = pack.toneHints[chosen] || pack.toneHints[pack.defaultAddress] || "";
    return `Language & home tone (${pack.label}, ${chosen}): ${hint}`.trim();
}

export async function loadLocalePack(url, fetcher = globalThis.fetch) {
    if (!url || typeof fetcher !== "function") {
        return { ok: false, error: "A valid URL and fetch function are required." };
    }
    try {
        const res = await fetcher(url);
        if (!res?.ok) {
            return { ok: false, error: `Failed to download locale pack (${res?.status || "network"}).` };
        }
        const pack = await res.json();
        if (!pack || typeof pack.code !== "string" || !Array.isArray(pack.addressOptions) || !pack.toneHints) {
            return { ok: false, error: "Invalid locale pack format." };
        }
        registerLocalePack(pack.code, pack);
        return { ok: true, pack };
    } catch (err) {
        return { ok: false, error: err?.message || "Could not load locale pack." };
    }
}
