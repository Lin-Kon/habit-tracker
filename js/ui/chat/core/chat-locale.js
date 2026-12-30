/* chat-locale.js: central + extensible locale intelligence packs for warm, personal, home-like chat.
   Ships tiny built-in English, Bengali, and Romanized Bengali (bn-roman) packs today;
   additional versioned locale packs can be downloaded, SHA-256 verified, and registered at runtime
   via registerLocalePack(code, pack) / loadLocalePack() with rollback safety and zero host-app imports. */

const localePacks = new Map();
const localeHistory = new Map();
const SHA256_RE = /^[0-9a-f]{64}$/i;
const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function normalizeKey(code) {
    return String(code || "").trim().toLowerCase().replace(/_/g, "-");
}

function toHex(buf) {
    return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Validate a locale pack object before registration or caching.
 * @param {any} pack
 */
export function validateLocalePack(pack) {
    if (!pack || typeof pack !== "object" || Array.isArray(pack)) {
        return { ok: false, error: "Locale pack must be an object." };
    }
    const code = normalizeKey(pack.code);
    if (!code || DANGEROUS_KEYS.has(code) || !/^[a-z]{2}(?:-[a-z0-9]+)*$/.test(code)) {
        return { ok: false, error: "Invalid locale pack code." };
    }
    if (!Array.isArray(pack.addressOptions) || !pack.addressOptions.length) {
        return { ok: false, error: "Locale pack must define non-empty addressOptions." };
    }
    if (!pack.toneHints || typeof pack.toneHints !== "object" || Array.isArray(pack.toneHints)) {
        return { ok: false, error: "Locale pack must define toneHints." };
    }
    const addressOptions = [];
    for (const opt of pack.addressOptions) {
        if (!opt || typeof opt !== "object" || typeof opt.value !== "string" || !opt.value.trim()) {
            return { ok: false, error: "Each addressOption requires a string value." };
        }
        const val = opt.value.trim();
        if (DANGEROUS_KEYS.has(val)) {
            return { ok: false, error: "Unsafe addressOption value." };
        }
        addressOptions.push({ value: val, label: String(opt.label || val).trim() });
    }
    const toneHints = {};
    for (const [k, v] of Object.entries(pack.toneHints)) {
        if (DANGEROUS_KEYS.has(k) || typeof v !== "string") { continue; }
        toneHints[k] = v.trim();
    }
    const defaultAddress = addressOptions.some(o => o.value === pack.defaultAddress)
        ? pack.defaultAddress
        : addressOptions[0].value;
    if (!toneHints[defaultAddress]) {
        return { ok: false, error: "Locale pack defaultAddress is missing its toneHint." };
    }
    return {
        ok: true,
        pack: {
            code,
            label: String(pack.label || code).trim(),
            version: String(pack.version || "1.0.0").trim().slice(0, 32),
            addressOptions,
            defaultAddress,
            toneHints,
        },
    };
}

/**
 * Register or upgrade a locale pack atomically, recording the previous version
 * in rollback history so failed updates can be undone immediately.
 */
export function registerLocalePack(code, pack) {
    const key = normalizeKey(code || pack?.code);
    if (!key || DANGEROUS_KEYS.has(key) || !pack || typeof pack !== "object") {
        return { ok: false, error: "Invalid locale pack." };
    }
    const validated = validateLocalePack({ ...pack, code: key });
    if (!validated.ok) { return validated; }
    if (localePacks.has(key)) {
        const stack = localeHistory.get(key) || [];
        stack.push(localePacks.get(key));
        if (stack.length > 5) { stack.shift(); }
        localeHistory.set(key, stack);
    }
    localePacks.set(key, validated.pack);
    return { ok: true, pack: validated.pack };
}

/**
 * Roll back a locale pack to its previous registered version.
 */
export function rollbackLocalePack(code) {
    const key = normalizeKey(code);
    const stack = localeHistory.get(key);
    if (!stack || !stack.length) {
        return { ok: false, error: `No previous version available to roll back for ${key || "locale"}.` };
    }
    const previous = stack.pop();
    localePacks.set(key, previous);
    return { ok: true, pack: previous };
}

export function getLocalePackVersion(code) {
    const key = normalizeKey(code);
    return localePacks.get(key)?.version || null;
}

registerLocalePack("en", {
    code: "en",
    label: "English",
    version: "1.0.0",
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
    version: "1.0.0",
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

registerLocalePack("bn-roman", {
    code: "bn-roman",
    label: "Banglish (Romanized Bengali)",
    version: "1.0.0",
    addressOptions: [
        { value: "tui", label: "Tui (close friend)" },
        { value: "tumi", label: "Tumi (warm / home)" },
        { value: "apni", label: "Apni (respectful)" },
    ],
    defaultAddress: "tumi",
    toneHints: {
        tui: "Reply naturally in Romanized Bengali (Banglish) using 'tui' like a close, caring friend at home.",
        tumi: "Reply naturally in Romanized Bengali (Banglish) using 'tumi' like a warm, trusted companion at home.",
        apni: "Reply naturally in Romanized Bengali (Banglish) using 'apni' with respectful, warm, personal tone.",
    },
});

export function listLocalePacks() {
    return [...localePacks.values()];
}

export function resolveLocaleCode(preferred = "") {
    const raw = normalizeKey(preferred);
    const candidate = raw || (typeof navigator !== "undefined" ? normalizeKey(navigator.language || "en") : "en");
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

/**
 * Download, optionally SHA-256 verify, validate, and register a locale pack atomically.
 * Existing registered packs remain untouched if download, hash, JSON, or schema check fails.
 */
export async function loadLocalePack(url, fetcher = globalThis.fetch, { expectedSha256 = null } = {}) {
    if (!url || typeof fetcher !== "function") {
        return { ok: false, error: "A valid URL and fetch function are required." };
    }
    const cleanHash = expectedSha256 ? String(expectedSha256).trim().toLowerCase() : "";
    if (cleanHash && !SHA256_RE.test(cleanHash)) {
        return { ok: false, error: "Expected SHA-256 hash must be 64 hex characters." };
    }
    try {
        const res = await fetcher(url);
        if (!res?.ok) {
            return { ok: false, error: `Failed to download locale pack (${res?.status || "network"}).` };
        }
        let text = "";
        if (cleanHash) {
            if (typeof res.arrayBuffer !== "function" || typeof globalThis.crypto?.subtle?.digest !== "function") {
                return { ok: false, error: "SHA-256 verification is unavailable in this environment." };
            }
            const bytes = new Uint8Array(await res.arrayBuffer());
            const actual = toHex(await globalThis.crypto.subtle.digest("SHA-256", bytes));
            if (actual !== cleanHash) {
                return { ok: false, error: "Locale pack integrity check failed (SHA-256 mismatch)." };
            }
            text = new TextDecoder().decode(bytes);
        } else {
            text = typeof res.text === "function" ? await res.text() : JSON.stringify(await res.json());
        }
        let raw;
        try {
            raw = JSON.parse(text);
        } catch {
            return { ok: false, error: "Locale pack payload is not valid JSON." };
        }
        const validated = validateLocalePack(raw);
        if (!validated.ok) {
            return validated;
        }
        const reg = registerLocalePack(validated.pack.code, validated.pack);
        if (!reg.ok) { return reg; }
        return { ok: true, pack: reg.pack };
    } catch (err) {
        return { ok: false, error: err?.message || "Could not load locale pack." };
    }
}
