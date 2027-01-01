/* tinyasr-manifest.js: Data-driven manifest for opt-in offline TinyASR language packs.
   All URLs point to pinned Apache-2.0 upstream releases and are never precached by sw.js.
   SHA-256 digests are optional until pinned digests are verified during release vendoring. */

import { normalizeVoiceLangCode } from "#domain/voice-prefs.js";

export const TINYASR_CACHE_NAME = "lifeos-asr-v1";
export const TINYASR_HF_REPO = "TelegramMessenger/TinyASR";
export const TINYASR_HF_REVISION = "0b8ad96c02";
export const TINYASR_MODEL_BASE_URL = `https://huggingface.co/${TINYASR_HF_REPO}/resolve/${TINYASR_HF_REVISION}/models`;
export const TINYASR_WASM_BASE_URL = "https://dkaraush.github.io/tinyasr/web";

export const TINYASR_ALLOWED_ORIGINS = Object.freeze([
    "https://huggingface.co",
    "https://dkaraush.github.io",
    "https://cdn.jsdelivr.net",
]);

/** Shared runtime binaries downloaded lazily on first pack install. */
export const TINYASR_SHARED_ASSETS = Object.freeze({
    wasmRelaxed: Object.freeze({
        id: "wasm-relaxed",
        cacheKey: "tinyasr-relaxed.wasm",
        url: `${TINYASR_WASM_BASE_URL}/tinyasr-relaxed.wasm`,
        compressed: false,
        approxBytes: 1_200_000,
        sha256: null,
        required: false,
    }),
    wasmBaseline: Object.freeze({
        id: "wasm-baseline",
        cacheKey: "tinyasr.wasm",
        url: `${TINYASR_WASM_BASE_URL}/tinyasr.wasm`,
        compressed: false,
        approxBytes: 1_200_000,
        sha256: null,
        required: true,
    }),
    vad: Object.freeze({
        id: "silero-vad",
        cacheKey: "silero_vad.onnx",
        url: `${TINYASR_MODEL_BASE_URL}/silero_vad.onnx.gz`,
        compressed: true,
        approxBytes: 1_940_000,
        sha256: null,
        required: true,
    }),
    lid: Object.freeze({
        id: "tinylid",
        cacheKey: "tinylid.bin",
        url: `${TINYASR_MODEL_BASE_URL}/tinylid.bin.gz`,
        compressed: true,
        approxBytes: 3_880_000,
        sha256: null,
        required: false,
    }),
});

/** Data-driven catalog mapping voice language codes to TinyASR model packs. */
export const TINYASR_PACK_MANIFEST = Object.freeze({
    en: Object.freeze({
        code: "en",
        packId: "en-es-it-pt",
        cacheKey: "models/en-es-it-pt.tzf",
        url: `${TINYASR_MODEL_BASE_URL}/en-es-it-pt.tzf.gz`,
        compressed: true,
        approxBytes: 32_200_000,
        peakRamMb: 120,
        langs: Object.freeze(["en", "es", "it", "pt"]),
        sha256: null,
    }),
    bn: Object.freeze({
        code: "bn",
        packId: "bn",
        cacheKey: "models/bn.tzf",
        url: `${TINYASR_MODEL_BASE_URL}/bn.tzf.gz`,
        compressed: true,
        approxBytes: 35_800_000,
        peakRamMb: 120,
        langs: Object.freeze(["bn"]),
        sha256: null,
    }),
    hi: Object.freeze({
        code: "hi",
        packId: "hi-mr-ur",
        cacheKey: "models/hi-mr-ur.tzf",
        url: `${TINYASR_MODEL_BASE_URL}/hi-mr-ur.tzf.gz`,
        compressed: true,
        approxBytes: 31_800_000,
        peakRamMb: 120,
        langs: Object.freeze(["hi", "mr", "ur"]),
        sha256: null,
    }),
    ur: Object.freeze({
        code: "ur",
        packId: "hi-mr-ur",
        cacheKey: "models/hi-mr-ur.tzf",
        url: `${TINYASR_MODEL_BASE_URL}/hi-mr-ur.tzf.gz`,
        compressed: true,
        approxBytes: 31_800_000,
        peakRamMb: 120,
        langs: Object.freeze(["hi", "mr", "ur"]),
        sha256: null,
    }),
    ar: Object.freeze({
        code: "ar",
        packId: "ar",
        cacheKey: "models/ar.tzf",
        url: `${TINYASR_MODEL_BASE_URL}/ar.tzf.gz`,
        compressed: true,
        approxBytes: 31_300_000,
        peakRamMb: 120,
        langs: Object.freeze(["ar"]),
        sha256: null,
    }),
});

/** Return the manifest entry for a language code (or null when unavailable). */
export function getPackSpec(lang) {
    const code = normalizeVoiceLangCode(lang);
    if (!code || code === "auto") { return null; }
    return TINYASR_PACK_MANIFEST[code] || null;
}

/** Return all language codes backed by a TinyASR pack manifest entry. */
export function listSupportedPackLangs() {
    return Object.keys(TINYASR_PACK_MANIFEST);
}

/** Validate that a download URL stays within the pinned HTTPS origin allowlist. */
export function isAllowedTinyAsrUrl(rawUrl, allowedOrigins = TINYASR_ALLOWED_ORIGINS) {
    try {
        const parsed = new URL(String(rawUrl || ""));
        if (parsed.protocol !== "https:") { return false; }
        return allowedOrigins.includes(parsed.origin);
    } catch {
        return false;
    }
}

/** Estimate total download size for one or more language codes (deduplicating shared packs). */
export function estimatePackTotalBytes(langs, {
    includeShared = true,
    includeLid = false,
    preferRelaxed = false,
} = {}) {
    const list = Array.isArray(langs) ? langs : [langs];
    const seenPackIds = new Set();
    let total = 0;

    for (const raw of list) {
        const spec = getPackSpec(raw);
        if (!spec || seenPackIds.has(spec.packId)) { continue; }
        seenPackIds.add(spec.packId);
        total += spec.approxBytes;
    }

    if (includeShared && total > 0) {
        const wasm = preferRelaxed ? TINYASR_SHARED_ASSETS.wasmRelaxed : TINYASR_SHARED_ASSETS.wasmBaseline;
        total += wasm.approxBytes + TINYASR_SHARED_ASSETS.vad.approxBytes;
    }
    if (includeLid) {
        total += TINYASR_SHARED_ASSETS.lid.approxBytes;
    }
    return total;
}

/** Internal Cache API URL key for a relative asset key. */
export function toCacheUrl(cacheKey) {
    const clean = String(cacheKey || "").replace(/^\/+/, "");
    return `https://lifeos-asr.local/${clean}`;
}
