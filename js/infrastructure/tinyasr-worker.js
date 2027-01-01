/* tinyasr-worker.js: Dedicated Web Worker wrapper around TinyASR's single-threaded WASM C-API.
   Supports clean lifecycle messages: init, start { lang }, audio, stop, dispose.
   Emits: ready, partial, final, error ({ code, message }).
   Side-effect-free in Node so unit tests can import createTinyAsrWorkerHandler directly. */

import { TINYASR_SHARED_ASSETS, getPackSpec } from "./tinyasr-manifest.js";
import { loadAssetBytes } from "./tinyasr-store.js";

/** Minimal valid WebAssembly module containing a Relaxed SIMD opcode (i32x4.relaxed_trunc_f32x4_s). */
const RELAXED_SIMD_PROBE = new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
    0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7b,
    0x03, 0x02, 0x01, 0x00,
    0x0a, 0x18, 0x01, 0x16, 0x00,
    0xfd, 0x0c, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0xfd, 0x81, 0x02, 0x0b,
]);

/** Probe whether the current JS engine supports WebAssembly Relaxed SIMD. */
export function detectRelaxedSimd(wasmObj = globalThis.WebAssembly) {
    if (!wasmObj || typeof wasmObj.validate !== "function") { return false; }
    try {
        return wasmObj.validate(RELAXED_SIMD_PROBE);
    } catch {
        return false;
    }
}

/** Classify runtime errors into structured worker error codes. */
export function classifyTinyAsrError(err) {
    const msg = String(err?.message || err || "Unknown TinyASR error");
    const lower = msg.toLowerCase();
    if (lower.includes("out of memory") || /\boom\b/.test(lower) || err?.name === "RangeError") {
        return { code: "out-of-memory", message: msg };
    }
    if (lower.includes("webassembly") || lower.includes("wasm")) {
        return { code: "wasm-unsupported", message: msg };
    }
    if (lower.includes("pack") && (lower.includes("missing") || lower.includes("not found"))) {
        return { code: "pack-missing", message: msg };
    }
    return { code: "init-failed", message: msg };
}

/** Extract joined text from TinyASR's JSON array output (`[{ text, start, end }]`). */
export function parseTinyAsrSegments(jsonText) {
    if (!jsonText) { return ""; }
    try {
        const parsed = JSON.parse(jsonText);
        if (!Array.isArray(parsed)) { return String(jsonText).trim(); }
        return parsed
            .map(seg => (seg && typeof seg.text === "string" ? seg.text.trim() : ""))
            .filter(Boolean)
            .join(" ")
            .trim();
    } catch {
        return String(jsonText).trim();
    }
}

/** Wrap raw WASM exports into a minimal JS runtime adapter matching tinyasr.h. */
export function createTinyAsrRuntimeAdapter(exports) {
    const required = ["tinyasr_load", "tinyasr_file_new", "tinyasr_file_push", "tinyasr_file_finish", "tinyasr_file_next"];
    if (!exports || required.some(fn => typeof exports[fn] !== "function")) {
        throw new Error("TinyASR WASM binary is missing required C-API exports.");
    }
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const mem = () => new Uint8Array(exports.memory.buffer);
    const alloc = size => {
        if (typeof exports.malloc === "function") { return exports.malloc(size); }
        if (typeof exports.tinyasr_alloc === "function") { return exports.tinyasr_alloc(size); }
        throw new Error("TinyASR WASM binary has no allocator export.");
    };
    const free = ptr => {
        if (!ptr) { return; }
        if (typeof exports.free === "function") { exports.free(ptr); }
        else if (typeof exports.tinyasr_dealloc === "function") { exports.tinyasr_dealloc(ptr); }
    };
    const writeBytes = bytes => {
        const ptr = alloc(bytes.byteLength || 1);
        mem().set(bytes, ptr);
        return ptr;
    };
    const writeCString = str => {
        const encoded = encoder.encode(`${str}\0`);
        return writeBytes(encoded);
    };
    const readCString = ptr => {
        if (!ptr) { return ""; }
        const view = mem();
        let end = ptr;
        while (end < view.byteLength && view[end] !== 0) { end += 1; }
        return decoder.decode(view.subarray(ptr, end));
    };

    let modelPtr = 0;
    let filePtr = 0;

    return {
        load(asrBytes, vadBytes) {
            const asrPtr = writeBytes(asrBytes);
            const vadPtr = writeBytes(vadBytes);
            const errLen = 256;
            const errPtr = alloc(errLen);
            try {
                modelPtr = exports.tinyasr_load(asrPtr, asrBytes.byteLength, vadPtr, vadBytes.byteLength, errPtr, errLen);
                if (!modelPtr) {
                    throw new Error(readCString(errPtr) || "tinyasr_load returned NULL.");
                }
            } finally {
                free(asrPtr);
                free(vadPtr);
                free(errPtr);
            }
        },
        start(lang) {
            if (!modelPtr) { throw new Error("TinyASR model not loaded."); }
            this.endSession();
            const langPtr = writeCString(lang);
            const errLen = 256;
            const errPtr = alloc(errLen);
            try {
                filePtr = exports.tinyasr_file_new(modelPtr, langPtr, errPtr, errLen);
                if (!filePtr) {
                    throw new Error(readCString(errPtr) || `Failed to start session for '${lang}'.`);
                }
            } finally {
                free(langPtr);
                free(errPtr);
            }
        },
        push(samples) {
            if (!filePtr) { return []; }
            const f32 = samples instanceof Float32Array ? samples : new Float32Array(samples);
            const byteLen = f32.byteLength;
            const ptr = alloc(byteLen || 4);
            try {
                new Float32Array(exports.memory.buffer, ptr, f32.length).set(f32);
                exports.tinyasr_file_push(filePtr, ptr, f32.length);
            } finally {
                free(ptr);
            }
            return this.drain();
        },
        finish() {
            if (!filePtr) { return []; }
            exports.tinyasr_file_finish(filePtr);
            const segments = this.drain();
            this.endSession();
            return segments;
        },
        drain() {
            const out = [];
            while (filePtr) {
                const ptr = exports.tinyasr_file_next(filePtr);
                if (!ptr) { break; }
                const text = parseTinyAsrSegments(readCString(ptr));
                if (text) { out.push(text); }
            }
            return out;
        },
        endSession() {
            if (filePtr && typeof exports.tinyasr_file_free === "function") {
                exports.tinyasr_file_free(filePtr);
            }
            filePtr = 0;
        },
        dispose() {
            this.endSession();
            if (modelPtr && typeof exports.tinyasr_free === "function") {
                exports.tinyasr_free(modelPtr);
            }
            modelPtr = 0;
        },
    };
}

/** Create a testable message handler for the TinyASR Web Worker.
 * @param {{ postMessage?: (data: any) => void, loadAsset?: (key: string) => Promise<Uint8Array | null>, instantiateWasm?: (bytes: Uint8Array) => Promise<any>, hasRelaxedSimd?: () => boolean }} [opts]
 */
export function createTinyAsrWorkerHandler({
    postMessage = /** @type {(data: any) => void} */ (() => {}),
    loadAsset = loadAssetBytes,
    instantiateWasm = async bytes => {
        const result = await WebAssembly.instantiate(bytes, {});
        return createTinyAsrRuntimeAdapter(result.instance.exports);
    },
    hasRelaxedSimd = () => detectRelaxedSimd(),
} = {}) {
    let runtime = null;
    let loadedPackId = null;
    let activeLang = null;
    let accumulatedText = "";

    const emitError = (code, message) => {
        postMessage({ type: "error", code, message: String(message || code) });
    };

    const appendText = parts => {
        const joined = parts.filter(Boolean).join(" ").trim();
        if (!joined) { return; }
        accumulatedText = accumulatedText ? `${accumulatedText} ${joined}` : joined;
    };

    async function ensureLoaded(lang) {
        const spec = getPackSpec(lang);
        if (!spec) {
            emitError("pack-missing", `Unsupported language pack: ${lang}`);
            return false;
        }
        if (runtime && loadedPackId === spec.packId) {
            return true;
        }
        const wasmKey = hasRelaxedSimd()
            ? TINYASR_SHARED_ASSETS.wasmRelaxed.cacheKey
            : TINYASR_SHARED_ASSETS.wasmBaseline.cacheKey;
        const [wasmBytes, fallbackWasmBytes, vadBytes, asrBytes] = await Promise.all([
            loadAsset(wasmKey),
            wasmKey !== TINYASR_SHARED_ASSETS.wasmBaseline.cacheKey
                ? loadAsset(TINYASR_SHARED_ASSETS.wasmBaseline.cacheKey)
                : Promise.resolve(null),
            loadAsset(TINYASR_SHARED_ASSETS.vad.cacheKey),
            loadAsset(spec.cacheKey),
        ]);
        const chosenWasm = wasmBytes || fallbackWasmBytes;
        if (!chosenWasm || !vadBytes || !asrBytes) {
            emitError("pack-missing", `TinyASR assets for '${spec.code}' are not installed.`);
            return false;
        }
        if (runtime) {
            runtime.dispose();
            runtime = null;
            loadedPackId = null;
        }
        const adapter = await instantiateWasm(chosenWasm);
        adapter.load(asrBytes, vadBytes);
        runtime = adapter;
        loadedPackId = spec.packId;
        return true;
    }

    return async function handleMessage(msg = {}) {
        const type = msg?.type;
        try {
            if (type === "init") {
                const ok = msg.lang ? await ensureLoaded(msg.lang) : true;
                if (ok) { postMessage({ type: "ready", lang: msg.lang || null }); }
                return;
            }
            if (type === "start") {
                const lang = String(msg.lang || "").trim();
                const ok = await ensureLoaded(lang);
                if (!ok) { return; }
                accumulatedText = "";
                activeLang = lang;
                runtime.start(lang);
                postMessage({ type: "ready", lang });
                return;
            }
            if (type === "audio") {
                if (!runtime || !activeLang) { return; }
                const samples = msg.samples instanceof Float32Array
                    ? msg.samples
                    : new Float32Array(msg.samples || []);
                if (!samples.length) { return; }
                const parts = runtime.push(samples);
                if (parts.length) {
                    appendText(parts);
                    postMessage({ type: "partial", text: accumulatedText, lang: activeLang });
                }
                return;
            }
            if (type === "stop") {
                if (!runtime || !activeLang) {
                    postMessage({ type: "final", text: accumulatedText, lang: activeLang });
                    return;
                }
                const parts = runtime.finish();
                appendText(parts);
                const lang = activeLang;
                activeLang = null;
                postMessage({ type: "final", text: accumulatedText, lang });
                return;
            }
            if (type === "dispose") {
                if (runtime) {
                    runtime.dispose();
                    runtime = null;
                }
                loadedPackId = null;
                activeLang = null;
                accumulatedText = "";
                return;
            }
        } catch (err) {
            const classified = classifyTinyAsrError(err);
            emitError(type === "start" && classified.code === "init-failed" ? "session-failed" : classified.code, classified.message);
        }
    };
}

// Register worker listener only when executing inside a Web Worker context.
const isDedicatedWorker = typeof self !== "undefined"
    && typeof self.postMessage === "function"
    && typeof document === "undefined";

if (isDedicatedWorker) {
    const handler = createTinyAsrWorkerHandler({
        postMessage: data => self.postMessage(data),
    });
    self.onmessage = event => {
        void handler(event?.data);
    };
}
