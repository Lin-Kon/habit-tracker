/* chat-composer.js: dictation and voice-recording button bindings for the companion chat composer.
   Zero host-app imports — kept internal to js/ui/chat/core/. */

import {
    canDictate,
    canRecordAudio,
    createSpeechDictation,
    createVoiceRecorder,
    formatDuration,
} from "./chat-audio.js";
import { ICONS } from "./chat-icons.js";

function defaultDictationError(code) {
    if (code === "not-allowed" || code === "service-not-allowed" || code === "mic-denied") {
        return "Microphone permission was blocked.";
    }
    if (code === "network") { return "Voice dictation needs a connection on this browser."; }
    if (code === "no-speech") { return "Didn't catch any speech."; }
    return "Voice dictation stopped.";
}

function defaultRecorderError(err) {
    const name = err?.name || "";
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        return "Microphone permission was denied.";
    }
    if (name === "NotFoundError") { return "No microphone was found on this device."; }
    return "Could not access microphone.";
}

export function bindComposerVoiceControls(scope, {
    getDlgEl,
    isStreaming,
    getRecordingState,
    setRecordingState,
    setRecordingSec,
    getActiveRecorder,
    setActiveRecorder,
    getActiveDictation,
    setActiveDictation,
    refreshComposer,
    deliverRecordedAudio,
    notify,
    getDictationLang,
    createDictationEngine,
    formatDictationError,
    stopStream,
}) {
    scope.querySelectorAll("[data-cc-dictate]").forEach(b => b.addEventListener("click", () => {
        if (getRecordingState() !== "idle" || isStreaming()) { return; }
        if (b.dataset.listening === "1") {
            getActiveDictation()?.stop();
            return;
        }
        const hasCustomEngine = typeof createDictationEngine === "function";
        if (!hasCustomEngine && !canDictate()) { notify("Voice dictation isn't supported in this browser.", { tone: "info" }); return; }
        if (!hasCustomEngine && typeof navigator !== "undefined" && navigator.onLine === false) {
            notify("Voice dictation isn't available offline. Type your message instead.", { tone: "info" });
            return;
        }
        getActiveDictation()?.stop();
        const resetBtn = () => {
            b.dataset.listening = "0";
            b.setAttribute("aria-pressed", "false");
            b.classList.remove("is-listening");
            b.innerHTML = "⌨️";
        };
        const dict = createSpeechDictation({
            lang: typeof getDictationLang === "function" ? getDictationLang() : "",
            engine: hasCustomEngine ? createDictationEngine : null,
            onResult: transcript => {
                const input = getDlgEl()?.querySelector("#cchatInput");
                if (!input) { return; }
                const base = input.value || "";
                const sep = !base.trim() ? "" : (/\s$/.test(base) ? "" : " ");
                input.value = `${base}${sep}${String(transcript).trim()}`;
                input.dispatchEvent(new Event("input", { bubbles: true }));
                input.focus?.();
            },
            onError: code => {
                const msg = typeof formatDictationError === "function"
                    ? formatDictationError(code)
                    : defaultDictationError(code);
                notify(msg, { tone: code === "no-speech" ? "info" : "warn" });
            },
            onEnd: () => {
                if (getActiveDictation() === dict) { setActiveDictation(null); }
                resetBtn();
            },
        });
        if (!dict) { return; }
        setActiveDictation(dict);
        b.dataset.listening = "1";
        b.setAttribute("aria-pressed", "true");
        b.classList.add("is-listening");
        // html-safe: static SVG icon from chat-icons.js
        b.innerHTML = ICONS.stop;
        try {
            dict.start();
        } catch {
            setActiveDictation(null);
            resetBtn();
            notify("Couldn't start voice dictation.", { tone: "warn" });
        }
    }));

    scope.querySelectorAll("[data-cc-mic]").forEach(b => b.addEventListener("click", async () => {
        if (getRecordingState() !== "idle" || isStreaming()) { return; }
        if (!canRecordAudio()) { notify("Voice recording requires a supported browser on HTTPS or localhost.", { tone: "warn" }); return; }
        setRecordingState("starting");
        setRecordingSec(0);
        refreshComposer();
        const recorder = createVoiceRecorder({
            onTick: sec => {
                setRecordingSec(sec);
                const tEl = getDlgEl()?.querySelector("#cchatRecTime");
                if (tEl) { tEl.textContent = formatDuration(sec); }
            },
            onDone: clip => {
                setRecordingState("idle");
                setRecordingSec(0);
                if (!clip?.blob || clip.blob.size === 0) { refreshComposer(); notify("Recording was too short. Try again.", { tone: "warn" }); return; }
                deliverRecordedAudio(clip);
            },
            onError: err => {
                setRecordingState("idle");
                setRecordingSec(0);
                refreshComposer();
                notify(defaultRecorderError(err), { tone: "warn" });
            },
        });
        setActiveRecorder(recorder);
        const started = await recorder.start();
        if (getRecordingState() !== "starting") { if (started) { recorder?.cancel(); } return; }
        if (started) { setRecordingState("recording"); setRecordingSec(0); refreshComposer(); }
    }));

    scope.querySelectorAll("[data-cc-rec-cancel]").forEach(b => b.addEventListener("click", () => {
        getActiveRecorder()?.cancel();
        setActiveRecorder(null);
        setRecordingState("idle");
        setRecordingSec(0);
        refreshComposer();
    }));
    scope.querySelectorAll("[data-cc-rec-send]").forEach(b => b.addEventListener("click", () => getActiveRecorder()?.stop()));
    scope.querySelectorAll("[data-cc-stop]").forEach(b => b.addEventListener("click", stopStream));
}
