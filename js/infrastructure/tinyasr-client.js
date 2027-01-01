/* tinyasr-client.js: Main-thread controller for lazy on-device TinyASR dictation.
   Captures mic audio via AudioWorklet (with ScriptProcessorNode fallback), resamples to
   16 kHz mono Float32Array PCM in [-1.0, 1.0], and streams chunks to tinyasr-worker.js. */

import { normalizeVoiceLangCode } from "#domain/voice-prefs.js";
import { getPackSpec } from "./tinyasr-manifest.js";
import { defaultTinyAsrStore } from "./tinyasr-store.js";
import { detectRelaxedSimd } from "./tinyasr-worker.js";

export const TINYASR_TARGET_SAMPLE_RATE = 16_000;
const WORKLET_PROCESSOR_NAME = "lifeos-pcm16k-processor";

/** Resample Float32 PCM audio to 16 kHz mono clamped to [-1.0, 1.0]. */
export function resampleTo16kMono(inputSamples, inputSampleRate, targetSampleRate = TINYASR_TARGET_SAMPLE_RATE) {
    const src = inputSamples instanceof Float32Array ? inputSamples : new Float32Array(inputSamples || []);
    if (!src.length || !Number.isFinite(inputSampleRate) || inputSampleRate <= 0) {
        return new Float32Array(0);
    }
    const clamp = v => (v > 1 ? 1 : (v < -1 ? -1 : v));
    if (Math.round(inputSampleRate) === targetSampleRate) {
        const out = new Float32Array(src.length);
        for (let i = 0; i < src.length; i += 1) { out[i] = clamp(src[i]); }
        return out;
    }
    const ratio = inputSampleRate / targetSampleRate;
    const outLen = Math.max(1, Math.round(src.length / ratio));
    const out = new Float32Array(outLen);
    for (let i = 0; i < outLen; i += 1) {
        const pos = i * ratio;
        const left = Math.floor(pos);
        const right = Math.min(src.length - 1, left + 1);
        const frac = pos - left;
        const sample = src[left] + (src[right] - src[left]) * frac;
        out[i] = clamp(sample);
    }
    return out;
}

/** Map microphone capture errors into structured TinyASR error payloads. */
export function mapMicError(err) {
    const name = String(err?.name || "");
    const message = String(err?.message || "Microphone capture failed.");
    if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
        return { code: "mic-denied", message: "Microphone permission was denied." };
    }
    return { code: "mic-error", message };
}

function buildWorkletSource() {
    return `class Pcm16kProcessor extends AudioWorkletProcessor {
        process(inputs) {
            const input = inputs && inputs[0] && inputs[0][0];
            if (input && input.length) {
                this.port.postMessage(input.slice());
            }
            return true;
        }
    }
    registerProcessor("${WORKLET_PROCESSOR_NAME}", Pcm16kProcessor);`;
}

/** Create a lazy TinyASR dictation client bound to an injectable store and worker factory. */
export function createTinyAsrClient({
    store = defaultTinyAsrStore,
    workerFactory = () => new Worker(new URL("./tinyasr-worker.js", import.meta.url), { type: "module" }),
    getUserMedia = constraints => globalThis.navigator?.mediaDevices?.getUserMedia?.(constraints),
    AudioContextCtor = globalThis.AudioContext || globalThis.webkitAudioContext,
    onPartial = null,
    onFinal = null,
    onError = null,
    onStateChange = null,
} = {}) {
    let worker = null;
    let mediaStream = null;
    let audioCtx = null;
    let sourceNode = null;
    let processorNode = null;
    let status = "idle"; // "idle" | "starting" | "listening" | "stopping"

    const setStatus = next => {
        status = next;
        if (typeof onStateChange === "function") { onStateChange(next); }
    };

    const emitError = (code, message) => {
        if (typeof onError === "function") { onError({ code, message }); }
    };

    function ensureWorker() {
        if (worker) { return worker; }
        worker = workerFactory();
        worker.onmessage = event => {
            const msg = event?.data || {};
            if (msg.type === "ready" && status === "starting") {
                setStatus("listening");
            } else if (msg.type === "partial" && typeof onPartial === "function") {
                onPartial(msg.text || "", { lang: msg.lang });
            } else if (msg.type === "final") {
                setStatus("idle");
                if (typeof onFinal === "function") { onFinal(msg.text || "", { lang: msg.lang }); }
            } else if (msg.type === "error") {
                setStatus("idle");
                emitError(msg.code || "session-failed", msg.message || "Offline dictation error.");
            }
        };
        worker.onerror = event => {
            setStatus("idle");
            emitError("wasm-unsupported", event?.message || "Offline dictation worker failed.");
        };
        return worker;
    }

    function stopAudioGraph() {
        if (processorNode) {
            try { processorNode.disconnect(); } catch { /* ignore */ }
            if ("onaudioprocess" in processorNode) { processorNode.onaudioprocess = null; }
            processorNode = null;
        }
        if (sourceNode) {
            try { sourceNode.disconnect(); } catch { /* ignore */ }
            sourceNode = null;
        }
        if (mediaStream) {
            for (const track of mediaStream.getTracks?.() || []) {
                try { track.stop(); } catch { /* ignore */ }
            }
            mediaStream = null;
        }
        if (audioCtx) {
            try { void audioCtx.close?.(); } catch { /* ignore */ }
            audioCtx = null;
        }
    }

    function sendAudioChunk(samples, sampleRate) {
        if (!worker || status !== "listening") { return; }
        const pcm16k = resampleTo16kMono(samples, sampleRate, TINYASR_TARGET_SAMPLE_RATE);
        if (!pcm16k.length) { return; }
        worker.postMessage({ type: "audio", samples: pcm16k }, [pcm16k.buffer]);
    }

    async function attachMicCapture() {
        if (typeof getUserMedia !== "function") {
            throw Object.assign(new Error("Microphone capture is unavailable."), { name: "NotSupportedError" });
        }
        mediaStream = await getUserMedia({ audio: true });
        if (typeof AudioContextCtor !== "function") {
            throw Object.assign(new Error("AudioContext is unavailable."), { name: "NotSupportedError" });
        }
        audioCtx = new AudioContextCtor();
        if (audioCtx.state === "suspended" && typeof audioCtx.resume === "function") {
            try { await audioCtx.resume(); } catch { /* ignore */ }
        }
        sourceNode = audioCtx.createMediaStreamSource(mediaStream);
        const inputRate = audioCtx.sampleRate || TINYASR_TARGET_SAMPLE_RATE;

        // Prefer AudioWorklet; fall back to ScriptProcessorNode if blocked by CSP or older browsers.
        if (audioCtx.audioWorklet && typeof globalThis.AudioWorkletNode === "function" && typeof URL?.createObjectURL === "function") {
            try {
                const blob = new Blob([buildWorkletSource()], { type: "application/javascript" });
                const workletUrl = URL.createObjectURL(blob);
                try {
                    await audioCtx.audioWorklet.addModule(workletUrl);
                } finally {
                    URL.revokeObjectURL?.(workletUrl);
                }
                const node = new globalThis.AudioWorkletNode(audioCtx, WORKLET_PROCESSOR_NAME);
                node.port.onmessage = ev => sendAudioChunk(ev.data, inputRate);
                sourceNode.connect(node);
                node.connect(audioCtx.destination);
                processorNode = node;
                return;
            } catch {
                // Fall through cleanly to ScriptProcessorNode fallback.
            }
        }

        if (typeof audioCtx.createScriptProcessor === "function") {
            const node = audioCtx.createScriptProcessor(4096, 1, 1);
            node.onaudioprocess = ev => {
                const ch = ev?.inputBuffer?.getChannelData?.(0);
                if (ch) { sendAudioChunk(ch, inputRate); }
            };
            sourceNode.connect(node);
            node.connect(audioCtx.destination);
            processorNode = node;
        }
    }

    /** @param {{ lang?: string }} [opts] */
    async function start({ lang } = {}) {
        const code = normalizeVoiceLangCode(lang);
        const spec = getPackSpec(code);
        if (!spec) {
            const err = { code: "pack-missing", message: `No TinyASR pack configured for '${lang}'.` };
            emitError(err.code, err.message);
            return { ok: false, error: err };
        }
        const installed = await store.isPackInstalled(spec.code);
        if (!installed) {
            const err = { code: "pack-missing", message: `Offline pack for '${spec.code}' is not downloaded.` };
            emitError(err.code, err.message);
            return { ok: false, error: err };
        }
        if (typeof globalThis.WebAssembly !== "object") {
            const err = { code: "wasm-unsupported", message: "WebAssembly is unavailable in this browser." };
            emitError(err.code, err.message);
            return { ok: false, error: err };
        }

        stopAudioGraph();
        setStatus("starting");

        try {
            await attachMicCapture();
        } catch (micErr) {
            stopAudioGraph();
            setStatus("idle");
            const mapped = mapMicError(micErr);
            emitError(mapped.code, mapped.message);
            return { ok: false, error: mapped };
        }

        const w = ensureWorker();
        w.postMessage({ type: "start", lang: spec.code });
        return { ok: true, lang: spec.code, relaxedSimd: detectRelaxedSimd() };
    }

    function stop() {
        stopAudioGraph();
        if (!worker || status === "idle") {
            setStatus("idle");
            return;
        }
        setStatus("stopping");
        worker.postMessage({ type: "stop" });
    }

    function dispose() {
        stopAudioGraph();
        if (worker) {
            try { worker.postMessage({ type: "dispose" }); } catch { /* ignore */ }
            try { worker.terminate?.(); } catch { /* ignore */ }
            worker = null;
        }
        setStatus("idle");
    }

    return {
        start,
        stop,
        dispose,
        getState: () => status,
    };
}
