import { html } from "./template.js";
import { toast } from "./toast.js";

/* voice-input.js: optional progressive-enhancement Web Speech API dictation helper.
   Renders nothing when unsupported and falls back gracefully when offline or denied. */

let activeRecognition = null;
let activeButton = null;

/** Return the browser SpeechRecognition constructor when available. */
export function getSpeechRecognitionCtor(win = typeof window !== "undefined" ? window : null) {
    if (!win) { return null; }
    return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

/** True when the current environment exposes Web Speech recognition. */
export function isVoiceInputSupported(win = typeof window !== "undefined" ? window : null) {
    return typeof getSpeechRecognitionCtor(win) === "function";
}

/** Append dictated text to an existing field value with clean spacing. */
export function appendTranscript(existing, transcript) {
    const clean = String(transcript || "").trim();
    if (!clean) { return String(existing || ""); }
    const base = String(existing || "");
    if (!base.trim()) { return clean; }
    return /\s$/.test(base) ? base + clean : `${base} ${clean}`;
}

/** Map Web Speech API error codes to calm, user-facing fallback messages. */
export function voiceErrorMessage(code) {
    switch (code) {
        case "not-allowed":
        case "service-not-allowed":
            return "Microphone permission was blocked. Allow access or type your note instead.";
        case "audio-capture":
            return "No microphone was found. Type your note instead.";
        case "network":
            return "Voice dictation needs a connection on this browser. Type your note instead.";
        case "no-speech":
            return "Didn't catch any speech. Tap again or type your note.";
        default:
            return "Voice dictation stopped. You can keep typing instead.";
    }
}

/** Render a compact dictation button only when Web Speech API is supported. */
export function voiceButton(fieldId, label = "Dictate text") {
    if (!fieldId || !isVoiceInputSupported()) { return ""; }
    return html`<button type="button" class="nb voice-btn" data-voice-target="${fieldId}" aria-label="${label}" aria-pressed="false" title="${label}">🎙️ Voice</button>`;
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

function startVoiceForButton(btn, getLocale) {
    if (activeButton === btn) {
        stopActiveVoice();
        return;
    }
    stopActiveVoice();

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
        toast("Voice dictation isn't available offline. Type your note instead.", false, { tone: "info" });
        return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
        toast("Voice dictation isn't supported in this browser.", false, { tone: "info" });
        return;
    }

    const targetId = btn.dataset.voiceTarget;
    const target = typeof document !== "undefined" ? document.getElementById(targetId) : null;
    if (!target) { return; }

    const rec = new Ctor();
    rec.lang = (typeof getLocale === "function" ? getLocale() : "")
        || (typeof navigator !== "undefined" && navigator.language)
        || "en-US";
    rec.interimResults = false;
    rec.continuous = false;
    rec.maxAlternatives = 1;

    btn.dataset.voiceLabel = btn.dataset.voiceLabel || btn.textContent || "🎙️ Voice";
    btn.setAttribute("aria-pressed", "true");
    btn.classList?.add?.("is-listening");
    btn.textContent = "⏹ Stop";
    activeRecognition = rec;
    activeButton = btn;

    rec.onresult = event => {
        const result = event?.results?.[0]?.[0];
        const transcript = result?.transcript || "";
        if (!transcript) { return; }
        target.value = appendTranscript(target.value, transcript);
        if (typeof target.dispatchEvent === "function" && typeof Event === "function") {
            target.dispatchEvent(new Event("input", { bubbles: true }));
        }
        target.focus?.();
    };

    rec.onerror = event => {
        const code = event?.error || "";
        if (code === "aborted") { return; }
        const tone = code === "no-speech" ? "info" : "warn";
        toast(voiceErrorMessage(code), false, { tone });
    };

    rec.onend = () => {
        if (activeRecognition === rec) {
            activeRecognition = null;
            activeButton = null;
        }
        resetButton(btn);
    };

    try {
        rec.start();
    } catch {
        stopActiveVoice();
        toast("Couldn't start voice dictation. Type your note instead.", false, { tone: "warn" });
    }
}

/** Attach a single delegated click handler for `[data-voice-target]` buttons. */
export function bindVoiceInput({ getLocale } = {}) {
    if (typeof document === "undefined" || document.documentElement.dataset.voiceBound) {
        return;
    }
    document.documentElement.dataset.voiceBound = "1";
    document.addEventListener("click", event => {
        const btn = event.target?.closest?.("[data-voice-target]");
        if (!btn) { return; }
        event.preventDefault();
        startVoiceForButton(btn, getLocale);
    });
}

bindVoiceInput();
