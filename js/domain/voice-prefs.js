/* voice-prefs.js: pure, language-agnostic preferences, locale mapping, and engine-selection
   helpers for Web Speech API and opt-in offline TinyASR dictation.
   `en` and `bn` are enabled by default; additional languages (hi, ur, ar, etc.) plug in via
   VOICE_LANGUAGE_CATALOG without changing UI or engine-selection code. */

export const VOICE_ENGINES = ["auto", "webspeech", "tinyasr"];
export const DEFAULT_ENABLED_VOICE_LANGS = Object.freeze(["en", "bn"]);

/** Single source of truth for built-in voice dictation languages. */
export const VOICE_LANGUAGE_CATALOG = Object.freeze({
    en: Object.freeze({ code: "en", bcp47: "en-US", label: "EN", name: "English", nativeName: "English", defaultEnabled: true }),
    bn: Object.freeze({ code: "bn", bcp47: "bn-BD", label: "বাং", name: "Bangla", nativeName: "বাংলা", defaultEnabled: true }),
    hi: Object.freeze({ code: "hi", bcp47: "hi-IN", label: "हि", name: "Hindi", nativeName: "हिन्दी", defaultEnabled: false }),
    ur: Object.freeze({ code: "ur", bcp47: "ur-PK", label: "اردو", name: "Urdu", nativeName: "اردو", defaultEnabled: false }),
    ar: Object.freeze({ code: "ar", bcp47: "ar-SA", label: "ع", name: "Arabic", nativeName: "العربية", defaultEnabled: false }),
});

export const DEFAULT_VOICE_SETTINGS = Object.freeze({
    engine: "auto",
    lang: null, // null = derive from app locale/palacePrefs on read
    enabledLangs: [...DEFAULT_ENABLED_VOICE_LANGS],
    autoDetectInstalled: false,
});

/** Extract a normalized primary language code (e.g. "bn-BD" -> "bn", "auto" -> "auto"). */
export function normalizeVoiceLangCode(raw) {
    const clean = String(raw || "").trim().toLowerCase();
    if (!clean) { return ""; }
    if (clean === "auto") { return "auto"; }
    const base = clean.split(/[-_]/)[0];
    return /^[a-z]{2,3}$/.test(base) ? base : "";
}

/** Return catalog metadata for a language code, with a safe fallback for custom codes. */
export function getVoiceLangMeta(lang) {
    const code = normalizeVoiceLangCode(lang) || "en";
    const entry = VOICE_LANGUAGE_CATALOG[code];
    if (entry) { return entry; }
    const raw = String(lang || "").trim();
    return {
        code,
        bcp47: /^[a-z]{2,3}[-_][a-z]{2}$/i.test(raw) ? raw.replace("_", "-") : code,
        label: code.toUpperCase().slice(0, 4),
        name: code.toUpperCase(),
        nativeName: code.toUpperCase(),
        defaultEnabled: false,
    };
}

/** Normalize the user's enabled language list, preserving order and guaranteeing >= 1 entry. */
export function normalizeEnabledVoiceLangs(raw) {
    const list = Array.isArray(raw) ? raw : [];
    const seen = new Set();
    const out = [];
    for (const item of list) {
        const code = normalizeVoiceLangCode(item);
        if (!code || code === "auto" || seen.has(code)) { continue; }
        seen.add(code);
        out.push(code);
    }
    return out.length ? out : [...DEFAULT_ENABLED_VOICE_LANGS];
}

/** Derive a default dictation language from app settings or browser locale. */
export function defaultVoiceLangFromSettings(settings = {}, browserLang = "", enabledLangs = DEFAULT_ENABLED_VOICE_LANGS) {
    const enabled = normalizeEnabledVoiceLangs(enabledLangs);
    const localeStyle = normalizeVoiceLangCode(settings?.palacePrefs?.localeStyle);
    if (localeStyle && localeStyle !== "auto" && enabled.includes(localeStyle)) {
        return localeStyle;
    }
    const nav = normalizeVoiceLangCode(browserLang);
    if (nav && nav !== "auto" && enabled.includes(nav)) {
        return nav;
    }
    return enabled[0];
}

/** Normalize raw voice settings with backward-compatible, language-agnostic defaults. */
export function normalizeVoiceSettings(raw = {}, { settings = null, browserLang = "" } = {}) {
    const src = /** @type {Record<string, any>} */ (raw && typeof raw === "object" ? raw : {});
    const engine = VOICE_ENGINES.includes(src.engine) ? src.engine : DEFAULT_VOICE_SETTINGS.engine;
    const enabledLangs = normalizeEnabledVoiceLangs(src.enabledLangs);
    const autoDetectInstalled = Boolean(src.autoDetectInstalled);

    const rawLang = normalizeVoiceLangCode(src.lang);
    let lang = rawLang === "auto"
        ? (autoDetectInstalled ? "auto" : "")
        : (rawLang && (enabledLangs.includes(rawLang) || Boolean(VOICE_LANGUAGE_CATALOG[rawLang])) ? rawLang : "");

    if (!lang) {
        lang = defaultVoiceLangFromSettings(settings || {}, browserLang, enabledLangs);
    }
    return { engine, lang, enabledLangs, autoDetectInstalled };
}

/** Map a dictation language code to a Web Speech API BCP-47 locale tag. */
export function voiceLangToBcp47(lang, browserLang = "") {
    const raw = String(lang || "").trim();
    const code = normalizeVoiceLangCode(raw);
    if (!code || code === "auto") {
        const navCode = normalizeVoiceLangCode(browserLang);
        return getVoiceLangMeta(navCode && navCode !== "auto" ? navCode : "en").bcp47;
    }
    // Preserve explicit region tags passed by callers (e.g. "ar-EG", "en-GB")
    if (/^[a-z]{2,3}[-_][a-z]{2}$/i.test(raw)) { return raw.replace("_", "-"); }
    return getVoiceLangMeta(code).bcp47;
}

/** Cycle to the next language in the user's enabled list (2-language list toggles cleanly). */
export function cycleVoiceLang(current, enabledLangs = DEFAULT_ENABLED_VOICE_LANGS) {
    const enabled = normalizeEnabledVoiceLangs(enabledLangs);
    if (enabled.length <= 1) { return enabled[0]; }
    const cur = normalizeVoiceLangCode(current);
    const idx = enabled.indexOf(cur);
    return enabled[(idx + 1) % enabled.length];
}

/** Alias kept for clarity when toggling between two languages. */
export const toggleVoiceLang = cycleVoiceLang;

/** Short calm pill label for a dictation language code. */
export function voiceLangLabel(lang) {
    return getVoiceLangMeta(lang).label;
}

/** Accessible label for the language cycle button. */
export function voiceLangAriaLabel(lang, enabledLangs = DEFAULT_ENABLED_VOICE_LANGS) {
    const current = getVoiceLangMeta(lang);
    const nextCode = cycleVoiceLang(current.code, enabledLangs);
    if (nextCode === current.code) {
        return `Dictation language: ${current.name}.`;
    }
    const next = getVoiceLangMeta(nextCode);
    return `Dictation language: ${current.name}. Switch to ${next.name}.`;
}

/** Choose the active dictation engine given user preference, cached packs, and connectivity. */
export function resolveVoiceEngine({
    engine = "auto",
    lang = "en",
    enabledLangs = DEFAULT_ENABLED_VOICE_LANGS,
    installedPacks = [],
    online = true,
    webSpeechSupported = false,
} = {}) {
    const pref = VOICE_ENGINES.includes(engine) ? engine : "auto";
    const packs = new Set(
        (Array.isArray(installedPacks) ? installedPacks : [])
            .map(normalizeVoiceLangCode)
            .filter(Boolean),
    );
    const code = normalizeVoiceLangCode(lang) || "en";
    const enabled = normalizeEnabledVoiceLangs(enabledLangs);
    const hasPack = code === "auto"
        ? enabled.some(c => packs.has(c))
        : packs.has(code);

    if (pref === "tinyasr") {
        if (hasPack) { return "tinyasr"; }
        return online && webSpeechSupported ? "webspeech" : "unavailable";
    }
    if (pref === "webspeech") {
        return online && webSpeechSupported ? "webspeech" : "unavailable";
    }
    if (hasPack) { return "tinyasr"; }
    return online && webSpeechSupported ? "webspeech" : "unavailable";
}
