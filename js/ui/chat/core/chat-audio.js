/* chat-audio.js: zero-dependency audio, voice recording, TTS, and synthesized sound helpers
   for the standalone companion chat core. */

export function formatDuration(seconds) {
    const total = Math.max(0, Math.round(Number(seconds) || 0));
    const m = Math.floor(total / 60);
    const s = String(total % 60).padStart(2, "0");
    return `${m}:${s}`;
}

export function stripForSpeech(text) {
    return String(text || "")
        .replace(/```[\s\S]*?```/g, "code snippet")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/[*_`~#>]/g, "")
        .replace(/\s+/g, " ")
        .trim();
}

export function canSpeak() {
    return typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
}

export function stopSpeaking() {
    try {
        if (canSpeak()) { window.speechSynthesis.cancel(); }
    } catch { }
}

export function listVoices() {
    if (!canSpeak()) { return []; }
    try {
        return window.speechSynthesis.getVoices() || [];
    } catch {
        return [];
    }
}

const FEMALE_VOICE_RE = /\b(aria|jenny|sonia|natasha|libby|samantha|victoria|karen|moira|tessa|fiona|zira|susan|heera|hazel|emma|ava|olivia|clara|female|woman|girl)\b/i;
const MALE_VOICE_RE = /\b(guy|ryan|christopher|eric|andrew|brian|steffan|davis|tony|david|mark|george|daniel|oliver|ravi|thomas|male|man|boy)\b/i;
const NATURAL_VOICE_RE = /\b(natural|neural|online|google|enhanced|premium|wavenet|multilingual)\b/i;

export function pickBestVoice(voices, { voiceURI = "", gender = "" } = {}) {
    if (!Array.isArray(voices) || !voices.length) { return null; }
    if (voiceURI) {
        const exact = voices.find(v => v.voiceURI === voiceURI || v.name === voiceURI);
        if (exact) { return exact; }
    }
    const wantGender = String(gender || "").toLowerCase();
    const userLang = (typeof navigator !== "undefined" && navigator.language ? navigator.language : "en").toLowerCase();
    const baseLang = userLang.split("-")[0];

    let best = null;
    let bestScore = -1;
    for (const v of voices) {
        const name = String(v.name || "");
        const lang = String(v.lang || "").toLowerCase();
        let score = 0;

        if (NATURAL_VOICE_RE.test(name)) { score += 50; }
        if (lang === userLang) { score += 20; }
        else if (lang.startsWith(baseLang)) { score += 12; }
        else if (lang.startsWith("en")) { score += 6; }

        if (wantGender === "female") {
            if (FEMALE_VOICE_RE.test(name)) { score += 35; }
            else if (MALE_VOICE_RE.test(name)) { score -= 25; }
        } else if (wantGender === "male") {
            if (MALE_VOICE_RE.test(name)) { score += 35; }
            else if (FEMALE_VOICE_RE.test(name)) { score -= 25; }
        }

        if (v.default) { score += 2; }
        if (score > bestScore) {
            bestScore = score;
            best = v;
        }
    }
    return best;
}

export function speakMessage(text, { onStart, onEnd, voiceURI = "", rate = 0.98, gender = "" } = {}) {
    if (!canSpeak()) { return false; }
    const clean = stripForSpeech(text);
    if (!clean) { return false; }
    stopSpeaking();
    const utter = new SpeechSynthesisUtterance(clean);
    const parsedRate = Number(rate);
    utter.rate = Number.isFinite(parsedRate) && parsedRate >= 0.5 && parsedRate <= 2 ? parsedRate : 0.98;

    const wantGender = String(gender || "").toLowerCase();
    utter.pitch = wantGender === "female" ? 1.04 : (wantGender === "male" ? 0.94 : 1.0);

    const chosen = pickBestVoice(listVoices(), { voiceURI, gender: wantGender });
    if (chosen) { utter.voice = chosen; }

    utter.onstart = () => onStart?.();
    utter.onend = () => onEnd?.();
    utter.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utter);
    return true;
}

export function canRecordAudio() {
    return typeof navigator !== "undefined"
        && Boolean(navigator.mediaDevices?.getUserMedia)
        && typeof MediaRecorder !== "undefined";
}

export function isEmbeddedWebview() {
    if (typeof navigator === "undefined" || typeof window === "undefined") { return false; }
    const ua = String(navigator.userAgent || "");
    const ref = String(document?.referrer || "");
    return /vscode-webview/i.test(ua)
        || /vscode-webview/i.test(ref)
        || /\bElectron\b/i.test(ua) && /\bCode\b/i.test(ua);
}

export async function queryMicPermission() {
    if (!canRecordAudio()) { return "unsupported"; }
    if (isEmbeddedWebview()) { return "webview"; }
    try {
        if (navigator.permissions?.query) {
            const status = await navigator.permissions.query({ name: "microphone" });
            return status?.state || "prompt";
        }
    } catch { }
    return "prompt";
}

export async function requestMicPermission() {
    if (!canRecordAudio()) {
        return { state: "unsupported", error: "Voice recording requires a supported browser on HTTPS or localhost." };
    }
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach(t => t.stop());
        return { state: "granted", error: "" };
    } catch (err) {
        const name = err?.name || "";
        if (isEmbeddedWebview() || name === "SecurityError") {
            return { state: "webview", error: "Embedded browser (like VS Code) blocks microphone access. Open the app in Chrome or Edge." };
        }
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
            return { state: "denied", error: "Microphone permission was denied. Allow it in your browser site settings and reload." };
        }
        if (name === "NotFoundError") {
            return { state: "no-mic", error: "No active microphone was found. Check your device/OS mic settings." };
        }
        return { state: "denied", error: "Could not access microphone." };
    }
}

export function createVoiceRecorder({ onTick, onDone, onError } = {}) {
    let stream = null;
    let recorder = null;
    let chunks = [];
    let timer = null;
    let startedAt = 0;
    let cancelled = false;

    function cleanup() {
        if (timer) {
            clearInterval(timer);
            timer = null;
        }
        if (stream) {
            stream.getTracks().forEach(t => t.stop());
            stream = null;
        }
        recorder = null;
        chunks = [];
    }

    async function start() {
        if (!canRecordAudio()) {
            onError?.(new Error("Voice recording is not supported in this browser."));
            return false;
        }
        try {
            cancelled = false;
            chunks = [];
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const preferred = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
            const supported = typeof MediaRecorder.isTypeSupported === "function"
                ? preferred.find(t => MediaRecorder.isTypeSupported(t))
                : "";
            recorder = supported ? new MediaRecorder(stream, { mimeType: supported }) : new MediaRecorder(stream);
            startedAt = Date.now();

            recorder.addEventListener("dataavailable", e => {
                if (e.data && e.data.size > 0) { chunks.push(e.data); }
            });
            recorder.addEventListener("stop", () => {
                const durationSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
                const mimeType = recorder?.mimeType || supported || "audio/webm";
                const blob = chunks.length ? new Blob(chunks, { type: mimeType }) : null;
                cleanup();
                if (!cancelled && onDone) {
                    const url = blob && typeof URL !== "undefined" && URL.createObjectURL ? URL.createObjectURL(blob) : "";
                    onDone({ blob, url, mimeType, durationSec });
                }
            });

            recorder.start(250);
            onTick?.(0);
            timer = setInterval(() => {
                onTick?.(Math.floor((Date.now() - startedAt) / 1000));
            }, 250);
            return true;
        } catch (err) {
            cleanup();
            onError?.(err);
            return false;
        }
    }

    function stop() {
        cancelled = false;
        if (recorder && recorder.state !== "inactive") {
            recorder.stop();
        } else {
            cleanup();
        }
    }

    function cancel() {
        cancelled = true;
        if (recorder && recorder.state !== "inactive") {
            recorder.stop();
        } else {
            cleanup();
        }
    }

    return { start, stop, cancel, get active() { return Boolean(recorder && recorder.state === "recording"); } };
}

/* Gentle Web Audio API synthesized voice clips for offline companions (e.g., pets). */
export function playSynthClip(kind = "cat") {
    if (typeof window === "undefined") { return false; }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) { return false; }
    try {
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        const type = String(kind || "cat").toLowerCase();
        if (type.includes("bird") || type.includes("owl")) {
            osc.type = "sine";
            osc.frequency.setValueAtTime(1180, now);
            osc.frequency.exponentialRampToValueAtTime(1680, now + 0.08);
            osc.frequency.exponentialRampToValueAtTime(980, now + 0.18);
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(0.11, now + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
            osc.start(now);
            osc.stop(now + 0.26);
        } else if (type.includes("dog") || type.includes("fox") || type.includes("shiba")) {
            osc.type = "triangle";
            osc.frequency.setValueAtTime(420, now);
            osc.frequency.exponentialRampToValueAtTime(620, now + 0.06);
            osc.frequency.exponentialRampToValueAtTime(280, now + 0.16);
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(0.12, now + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
            osc.start(now);
            osc.stop(now + 0.22);
        } else if (type.includes("rabbit") || type.includes("bunny")) {
            osc.type = "sine";
            osc.frequency.setValueAtTime(520, now);
            osc.frequency.exponentialRampToValueAtTime(760, now + 0.1);
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(0.09, now + 0.03);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
            osc.start(now);
            osc.stop(now + 0.2);
        } else {
            // Warm gentle purr / meow
            osc.type = "sine";
            osc.frequency.setValueAtTime(460, now);
            osc.frequency.exponentialRampToValueAtTime(640, now + 0.14);
            osc.frequency.exponentialRampToValueAtTime(380, now + 0.36);
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(0.1, now + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
            osc.start(now);
            osc.stop(now + 0.45);
        }
        setTimeout(() => { ctx.close?.(); }, 600);
        return true;
    } catch {
        return false;
    }
}

/** True when the browser exposes Web Speech API dictation (SpeechRecognition). */
export function canDictate(win = typeof window !== "undefined" ? window : null) {
    if (!win) { return false; }
    return typeof (win.SpeechRecognition || win.webkitSpeechRecognition) === "function";
}

/** Create a lightweight single-utterance dictation controller (Web Speech API or injected engine). */
export function createSpeechDictation({
    lang = "",
    engine = null,
    onResult,
    onError,
    onEnd,
    win = typeof window !== "undefined" ? window : null,
} = {}) {
    if (typeof engine === "function") {
        return engine({ lang, onResult, onError, onEnd });
    }
    const Ctor = win ? (win.SpeechRecognition || win.webkitSpeechRecognition || null) : null;
    if (typeof Ctor !== "function") { return null; }
    const rec = new Ctor();
    rec.lang = lang || (typeof navigator !== "undefined" && navigator.language) || "en-US";
    rec.interimResults = false;
    rec.continuous = false;
    rec.maxAlternatives = 1;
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
    return {
        start: () => rec.start(),
        stop: () => { try { rec.stop(); } catch { } },
    };
}
