import {
    DEFAULT_ENABLED_VOICE_LANGS,
    cycleVoiceLang,
    normalizeEnabledVoiceLangs,
    normalizeVoiceLangCode,
    resolveVoiceEngine,
    voiceLangAriaLabel,
    voiceLangLabel,
    voiceLangToBcp47,
} from "#domain/voice-prefs.js";
import { html } from "./template.js";
import { toast } from "./toast.js";

/* voice-input.js: optional progressive-enhancement dictation helper supporting
   zero-download Web Speech API and lazy opt-in offline TinyASR packs. */

let activeRecognition = null;
let activeButton = null;
let configuredGetLang = null;
let configuredGetEnabledLangs = null;
let configuredGetEngine = null;
let configuredOnLangToggle = null;
let localLangFallback = null;
let tinyAsrStorePromise = null;
let tinyAsrClientPromise = null;
let installedTinyAsrPacks = [];
let installedPacksLoaded = false;

function loadTinyAsrStore() {
    if (!tinyAsrStorePromise) { tinyAsrStorePromise = import("#infrastructure/tinyasr-store.js"); }
    return tinyAsrStorePromise;
}

function loadTinyAsrClient() {
    if (!tinyAsrClientPromise) { tinyAsrClientPromise = import("#infrastructure/tinyasr-client.js"); }
    return tinyAsrClientPromise;
}

/** Return the browser SpeechRecognition constructor when available. */
export function getSpeechRecognitionCtor(win = typeof window !== "undefined" ? window : null) {
    if (!win) { return null; }
    return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

/** Update the cached list of installed offline TinyASR language packs. */
export function setInstalledVoicePacks(packs = []) {
    installedTinyAsrPacks = Array.isArray(packs) ? packs.filter(Boolean) : [];
    installedPacksLoaded = true;
}

/** Refresh the cached installed TinyASR pack list asynchronously from storage. */
export async function refreshInstalledVoicePacks() {
    try {
        const store = await loadTinyAsrStore();
        const list = await store.listInstalledPacks();
        setInstalledVoicePacks(list);
    } catch {
        setInstalledVoicePacks([]);
    }
    return [...installedTinyAsrPacks];
}

/** True when dictation can run via Web Speech API or offline TinyASR. */
export function canUseVoiceInput({ win = typeof window !== "undefined" ? window : null } = {}) {
    if (isVoiceInputSupported(win)) { return true; }
    const engine = typeof configuredGetEngine === "function" ? configuredGetEngine() : "auto";
    return engine === "tinyasr" || installedTinyAsrPacks.length > 0;
}

/** True when the current environment exposes Web Speech recognition. */
export function isVoiceInputSupported(win = typeof window !== "undefined" ? window : null) {
    return typeof getSpeechRecognitionCtor(win) === "function";
}

/** Wire host-app language state and persistence without re-binding DOM listeners. */
export function configureVoiceInput({ getLang, getEnabledLangs, getEngine, onLangToggle } = {}) {
    if (typeof getLang === "function") { configuredGetLang = getLang; }
    if (typeof getEnabledLangs === "function") { configuredGetEnabledLangs = getEnabledLangs; }
    if (typeof getEngine === "function") { configuredGetEngine = getEngine; }
    if (typeof onLangToggle === "function") { configuredOnLangToggle = onLangToggle; }
    if (typeof window !== "undefined" && !installedPacksLoaded) {
        void refreshInstalledVoicePacks();
    }
}

/** Return the normalized list of enabled dictation languages. */
export function getEnabledVoiceLangs() {
    if (typeof configuredGetEnabledLangs === "function") {
        return normalizeEnabledVoiceLangs(configuredGetEnabledLangs());
    }
    return [...DEFAULT_ENABLED_VOICE_LANGS];
}

/** Resolve the current compact dictation language code (e.g. "bn", "en", "hi", "ar"). */
export function getActiveVoiceLang() {
    const enabled = getEnabledVoiceLangs();
    if (typeof configuredGetLang === "function") {
        const val = normalizeVoiceLangCode(configuredGetLang());
        if (val && val !== "auto") { return val; }
    }
    if (localLangFallback) { return localLangFallback; }
    const nav = typeof navigator !== "undefined" ? normalizeVoiceLangCode(navigator.language) : "";
    if (nav && nav !== "auto" && enabled.includes(nav)) { return nav; }
    return enabled[0];
}

function syncLangToggleButtons(lang, enabledLangs) {
    if (typeof document === "undefined") { return; }
    const label = voiceLangLabel(lang);
    const aria = voiceLangAriaLabel(lang, enabledLangs);
    for (const btn of document.querySelectorAll("[data-voice-lang-toggle]")) {
        btn.textContent = label;
        btn.dataset.voiceLang = lang;
        btn.setAttribute("aria-label", aria);
        btn.setAttribute("title", aria);
    }
}

/** Append dictated text to an existing field value with clean spacing. */
export function appendTranscript(existing, transcript) {
    const clean = String(transcript || "").trim();
    if (!clean) { return String(existing || ""); }
    const base = String(existing || "");
    if (!base.trim()) { return clean; }
    return /\s$/.test(base) ? base + clean : `${base} ${clean}`;
}

/** Map Web Speech / TinyASR error codes to calm, user-facing fallback messages. */
export function voiceErrorMessage(code) {
    switch (code) {
        case "not-allowed":
        case "service-not-allowed":
        case "mic-denied":
            return "Microphone permission was blocked. Allow access or type your note instead.";
        case "audio-capture":
            return "Couldn't capture microphone audio. Check your device/OS mic settings or type your note instead.";
        case "network":
            return "Voice dictation needs a connection on this browser. Type your note instead.";
        case "no-speech":
            return "Didn't catch any speech. Tap again or type your note.";
        case "pack-missing":
            return "Download an offline language pack in Settings to dictate offline.";
        default:
            return "Voice dictation stopped. You can keep typing instead.";
    }
}

/** Render a compact language pill + dictation button when Web Speech API or TinyASR is available. */
export function voiceButton(fieldId, label = "Dictate text") {
    if (!fieldId || !canUseVoiceInput()) { return ""; }
    const enabled = getEnabledVoiceLangs();
    const lang = getActiveVoiceLang();
    const langLabel = voiceLangLabel(lang);
    const langAria = voiceLangAriaLabel(lang, enabled);
    return html`<span class="voice-ctl"><button type="button" class="btn-ghost voice-lang-btn" data-voice-lang-toggle data-voice-lang="${lang}" aria-label="${langAria}" title="${langAria}">${langLabel}</button><button type="button" class="nb voice-btn" data-voice-target="${fieldId}" aria-label="${label}" aria-pressed="false" title="${label}">🎙️ Voice</button></span>`;
}

/** Focus a field after the current render tick and trigger its attached voice button. */
export function triggerVoiceInput(fieldId, { scroll = false } = {}) {
    if (!fieldId || typeof document === "undefined") { return; }
    setTimeout(() => {
        const field = document.getElementById(fieldId);
        if (scroll) { field?.scrollIntoView?.({ behavior: "smooth", block: "center" }); }
        field?.focus?.({ preventScroll: true });
        document.querySelector(`[data-voice-target="${fieldId}"]`)?.click?.();
    }, 0);
}

function resetButton(btn) {
    if (!btn) { return; }
    btn.setAttribute("aria-pressed", "false");
    btn.classList?.remove?.("is-listening");
    btn.textContent = btn.dataset.voiceLabel || "🎙️ Voice";
}

/** Create a dual-engine dictation controller (TinyASR when cached, else Web Speech API). */
export function createDualDictationController({ lang = "", getPrefs = null, onStart, onResult, onError, onEnd } = {}) {
    let inner = null;
    let stopped = false;

    const startWebSpeech = bcp47 => {
        const Ctor = getSpeechRecognitionCtor();
        if (!Ctor) {
            onError?.("unavailable");
            onEnd?.();
            return;
        }
        const rec = new Ctor();
        rec.lang = bcp47;
        rec.interimResults = false;
        rec.continuous = false;
        rec.maxAlternatives = 1;
        rec.onstart = () => {
            if (!stopped) { onStart?.(); }
        };
        rec.onresult = event => {
            const transcript = event?.results?.[0]?.[0]?.transcript || "";
            if (transcript) { onResult?.(transcript); }
        };
        rec.onerror = event => {
            const code = event?.error || "";
            if (code === "aborted") { return; }
            onError?.(code);
        };
        rec.onend = () => { onEnd?.(); };
        inner = { stop: () => { try { rec.stop(); } catch { /* ignore */ } } };
        try {
            rec.start();
        } catch {
            onError?.("unavailable");
            onEnd?.();
        }
    };

    return {
        start: async () => {
            stopped = false;
            const browserLang = typeof navigator !== "undefined" ? navigator.language : "";
            const online = typeof navigator === "undefined" ? true : navigator.onLine !== false;
            const prefs = typeof getPrefs === "function" ? getPrefs() : {};
            const enginePref = prefs?.engine || (typeof configuredGetEngine === "function" ? configuredGetEngine() : "auto");
            const activeLang = normalizeVoiceLangCode(lang || prefs?.lang || getActiveVoiceLang()) || "en";
            const enabledLangs = prefs?.enabledLangs || getEnabledVoiceLangs();
            const bcp47 = lang || voiceLangToBcp47(activeLang, browserLang);

            let installedPacks = installedPacksLoaded ? installedTinyAsrPacks : [];
            if (enginePref !== "webspeech" && !installedPacksLoaded) {
                installedPacks = await refreshInstalledVoicePacks();
            }
            if (stopped) { onEnd?.(); return; }

            const chosen = resolveVoiceEngine({
                engine: enginePref,
                lang: activeLang,
                enabledLangs,
                installedPacks,
                online,
                webSpeechSupported: isVoiceInputSupported(),
            });

            if (chosen === "tinyasr") {
                try {
                    const mod = await loadTinyAsrClient();
                    const client = mod.createTinyAsrClient({
                        onFinal: text => {
                            if (text) { onResult?.(text); }
                            onEnd?.();
                        },
                        onError: err => {
                            if (online && isVoiceInputSupported()) {
                                startWebSpeech(bcp47);
                                return;
                            }
                            onError?.(err?.code || "tinyasr-failed");
                            onEnd?.();
                        },
                    });
                    inner = { stop: () => client.stop() };
                    const started = await client.start({ lang: activeLang });
                    if (started?.ok && !stopped) { onStart?.(); }
                    else if (!started?.ok && stopped) { onEnd?.(); }
                    return;
                } catch {
                    if (online && isVoiceInputSupported()) {
                        startWebSpeech(bcp47);
                        return;
                    }
                    onError?.("tinyasr-failed");
                    onEnd?.();
                    return;
                }
            }

            if (chosen === "webspeech") {
                startWebSpeech(bcp47);
                return;
            }

            onError?.(online ? "unavailable" : "network");
            onEnd?.();
        },
        stop: () => {
            stopped = true;
            if (inner && typeof inner.stop === "function") {
                try { inner.stop(); } catch { /* ignore */ }
            }
        },
    };
}

/** Stop any in-progress dictation session cleanly. */
export function stopActiveVoice() {
    const rec = activeRecognition;
    const btn = activeButton;
    activeRecognition = null;
    activeButton = null;
    if (rec && typeof rec.stop === "function") {
        try { rec.stop(); } catch { /* ignore already-stopped */ }
    }
    resetButton(btn);
}

/** Start a single tracked dictation session using the dual-engine controller (stops any prior session). */
export function startVoiceSession({ lang = "", getPrefs = null, onStart, onResult, onError, onEnd, button = null } = {}) {
    stopActiveVoice();
    const ctrl = createDualDictationController({
        lang,
        getPrefs,
        onStart,
        onResult,
        onError,
        onEnd: () => {
            if (activeRecognition === ctrl) {
                activeRecognition = null;
                activeButton = null;
            }
            resetButton(button);
            onEnd?.();
        },
    });
    activeRecognition = ctrl;
    activeButton = button;
    void ctrl.start();
    return ctrl;
}

function startVoiceForButton(btn, getLocale) {
    if (activeButton === btn) {
        stopActiveVoice();
        return;
    }

    const targetId = btn.dataset.voiceTarget;
    const target = typeof document !== "undefined" ? document.getElementById(targetId) : null;
    if (!target) { return; }

    const explicit = typeof getLocale === "function" ? getLocale() : "";
    const browserLang = typeof navigator !== "undefined" ? navigator.language : "";
    const lang = explicit || voiceLangToBcp47(getActiveVoiceLang(), browserLang);

    btn.dataset.voiceLabel = btn.dataset.voiceLabel || btn.textContent || "🎙️ Voice";
    btn.setAttribute("aria-pressed", "true");
    btn.classList?.add?.("is-listening");
    btn.textContent = "⏹ Stop";

    startVoiceSession({
        lang,
        button: btn,
        onResult: transcript => {
            target.value = appendTranscript(target.value, transcript);
            if (typeof target.dispatchEvent === "function" && typeof Event === "function") {
                target.dispatchEvent(new Event("input", { bubbles: true }));
            }
            target.focus?.();
        },
        onError: code => {
            const tone = code === "no-speech" ? "info" : "warn";
            toast(voiceErrorMessage(code), false, { tone });
        },
    });
}

/** Attach delegated click handlers for `[data-voice-target]` and `[data-voice-lang-toggle]`. */
export function bindVoiceInput({ getLocale, getLang, getEnabledLangs, getEngine, onLangToggle } = {}) {
    configureVoiceInput({ getLang, getEnabledLangs, getEngine, onLangToggle });
    if (typeof document === "undefined" || document.documentElement.dataset.voiceBound) {
        return;
    }
    document.documentElement.dataset.voiceBound = "1";
    document.addEventListener("click", event => {
        const langBtn = event.target?.closest?.("[data-voice-lang-toggle]");
        if (langBtn) {
            event.preventDefault();
            const enabled = getEnabledVoiceLangs();
            const current = langBtn.dataset.voiceLang || getActiveVoiceLang();
            const next = cycleVoiceLang(current, enabled);
            localLangFallback = next;
            if (typeof configuredOnLangToggle === "function") {
                configuredOnLangToggle(next);
            }
            syncLangToggleButtons(next, enabled);
            return;
        }
        const btn = event.target?.closest?.("[data-voice-target]");
        if (!btn) { return; }
        event.preventDefault();
        startVoiceForButton(btn, getLocale);
    });
}

bindVoiceInput();
