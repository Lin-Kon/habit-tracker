/* on-device-ai.js: feature-detected browser built-in AI provider adapter.
   Prefers native Summarizer / LanguageModel APIs (including legacy self.ai.* surfaces)
   with an optional lazy-loaded fallback hook (e.g., WebGPU / Transformers.js).
   Zero heavy dependencies and safe to import in any runtime. */

let customLoader = null;

function resolveHost(host) {
    if (host && typeof host === "object") { return host; }
    return typeof globalThis !== "undefined" ? globalThis : {};
}

function getSummarizerApi(host) {
    const h = resolveHost(host);
    if (h.Summarizer && typeof h.Summarizer.create === "function") { return h.Summarizer; }
    if (h.ai?.summarizer && typeof h.ai.summarizer.create === "function") { return h.ai.summarizer; }
    return null;
}

function getLanguageModelApi(host) {
    const h = resolveHost(host);
    if (h.LanguageModel && typeof h.LanguageModel.create === "function") { return h.LanguageModel; }
    if (h.ai?.languageModel && typeof h.ai.languageModel.create === "function") { return h.ai.languageModel; }
    return null;
}

function normalizeAvailability(raw) {
    const s = String(raw || "").toLowerCase();
    if (s === "available" || s === "readily") { return "available"; }
    if (s === "downloadable" || s === "after-download") { return "downloadable"; }
    if (s === "downloading") { return "downloading"; }
    return "unavailable";
}

/**
 * Inspect what on-device AI capabilities exist on the given runtime host.
 * @param {any} [host]
 */
export function detectOnDeviceCapabilities(host = globalThis) {
    const h = resolveHost(host);
    const summarizer = Boolean(getSummarizerApi(h));
    const languageModel = Boolean(getLanguageModelApi(h));
    const webgpu = Boolean(h.navigator && h.navigator.gpu);
    const hasCustom = typeof customLoader === "function";
    const provider = (summarizer || languageModel)
        ? "built-in"
        : hasCustom
            ? "custom"
            : "none";
    return {
        summarizer,
        languageModel,
        webgpu,
        hasCustom,
        any: summarizer || languageModel || hasCustom,
        provider,
    };
}

/**
 * Register an optional lazy-loaded backend (e.g., WebGPU/Transformers.js) used only
 * when built-in browser AI APIs are unavailable.
 * @param {((req: { kind: "summarize" | "prompt", input: string, opts: Record<string, any> }) => Promise<string | { text?: string }>) | null} loader
 * @returns {() => void}
 */
export function registerOnDeviceLoader(loader) {
    if (loader != null && typeof loader !== "function") {
        throw new TypeError("On-device AI loader must be a function or null");
    }
    customLoader = loader || null;
    return () => {
        if (customLoader === loader) { customLoader = null; }
    };
}

/**
 * Query availability state for a built-in API ("summarizer" | "languageModel").
 * @param {"summarizer" | "languageModel"} kind
 * @param {any} [host]
 * @returns {Promise<"available" | "downloadable" | "downloading" | "unavailable">}
 */
export async function checkOnDeviceAvailability(kind, host = globalThis) {
    const api = kind === "summarizer" ? getSummarizerApi(host) : getLanguageModelApi(host);
    if (!api) { return "unavailable"; }
    try {
        if (typeof api.availability === "function") {
            return normalizeAvailability(await api.availability());
        }
        if (typeof api.capabilities === "function") {
            const caps = await api.capabilities();
            return normalizeAvailability(caps?.available);
        }
        return "available";
    } catch {
        return "unavailable";
    }
}

async function runCustomFallback(kind, input, opts) {
    if (typeof customLoader !== "function") { return null; }
    const out = await customLoader({ kind, input, opts });
    const text = typeof out === "string" ? out : String(out?.text || "");
    return { ok: Boolean(text.trim()), text: text.trim(), source: "custom" };
}

/**
 * Summarize text on-device using the browser's Summarizer API (or optional custom loader).
 * Never throws on unsupported runtimes; returns { ok: false, text: "", source: "none", error }.
 * @param {string} text
 * @param {{ host?: any, type?: string, format?: string, length?: string, signal?: AbortSignal }} [opts]
 */
export async function summarizeOnDevice(text, opts = {}) {
    const input = String(text || "").trim();
    if (!input) {
        return { ok: false, text: "", source: "none", error: "No text to summarize." };
    }
    const host = resolveHost(opts.host);
    const api = getSummarizerApi(host);
    if (api) {
        const availability = await checkOnDeviceAvailability("summarizer", host);
        if (availability !== "unavailable") {
            let session = null;
            try {
                session = await api.create({
                    type: opts.type || "tl;dr",
                    format: opts.format || "plain-text",
                    length: opts.length || "short",
                    signal: opts.signal,
                });
                const summary = await session.summarize(input, opts.signal ? { signal: opts.signal } : undefined);
                const clean = String(summary || "").trim();
                return { ok: Boolean(clean), text: clean, source: "built-in-summarizer" };
            } catch (e) {
                return { ok: false, text: "", source: "built-in-summarizer", error: String(e?.message || e) };
            } finally {
                try { session?.destroy?.(); } catch { /* ignore */ }
            }
        }
    }
    try {
        const fallback = await runCustomFallback("summarize", input, opts);
        if (fallback) { return fallback; }
    } catch (e) {
        return { ok: false, text: "", source: "custom", error: String(e?.message || e) };
    }
    return { ok: false, text: "", source: "none", error: "On-device summarization is unavailable in this browser." };
}

/**
 * Run a short prompt on-device using the browser's LanguageModel API (or optional custom loader).
 * Never throws on unsupported runtimes; returns { ok: false, text: "", source: "none", error }.
 * @param {string} prompt
 * @param {{ host?: any, systemPrompt?: string, signal?: AbortSignal }} [opts]
 */
export async function promptOnDevice(prompt, opts = {}) {
    const input = String(prompt || "").trim();
    if (!input) {
        return { ok: false, text: "", source: "none", error: "No prompt provided." };
    }
    const host = resolveHost(opts.host);
    const api = getLanguageModelApi(host);
    if (api) {
        const availability = await checkOnDeviceAvailability("languageModel", host);
        if (availability !== "unavailable") {
            let session = null;
            try {
                const createOpts = {};
                if (opts.systemPrompt) { createOpts.systemPrompt = opts.systemPrompt; }
                if (opts.signal) { createOpts.signal = opts.signal; }
                session = await api.create(createOpts);
                const reply = await session.prompt(input, opts.signal ? { signal: opts.signal } : undefined);
                const clean = String(reply || "").trim();
                return { ok: Boolean(clean), text: clean, source: "built-in-language-model" };
            } catch (e) {
                return { ok: false, text: "", source: "built-in-language-model", error: String(e?.message || e) };
            } finally {
                try { session?.destroy?.(); } catch { /* ignore */ }
            }
        }
    }
    try {
        const fallback = await runCustomFallback("prompt", input, opts);
        if (fallback) { return fallback; }
    } catch (e) {
        return { ok: false, text: "", source: "custom", error: String(e?.message || e) };
    }
    return { ok: false, text: "", source: "none", error: "On-device language model is unavailable in this browser." };
}
