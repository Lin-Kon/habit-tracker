/* pack-manifest.js: Pure, browser-free manifest validation and locale fallback resolution
   for lazy-loaded content, sample, transcript, media, and offline intelligence packs. */

export const PACK_CATEGORIES = Object.freeze(["samples", "locales", "transcripts", "intel", "media"]);
const PACK_ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/i;
const SHA256_RE = /^[0-9a-f]{64}$/i;

function normalizeLocale(tag) {
    return String(tag || "").trim().toLowerCase().replace(/_/g, "-");
}

/**
 * Build ordered locale fallback chain, e.g.:
 *   "bn-BD"    -> ["bn-bd", "bn", "en"]
 *   "bn-roman" -> ["bn-roman", "bn", "en"]
 *   "en"       -> ["en"]
 */
export function resolveLocaleFallbackChain(locale = "en", defaultLocale = "en") {
    const chain = [];
    const push = tag => {
        const clean = normalizeLocale(tag);
        if (clean && !chain.includes(clean)) { chain.push(clean); }
    };
    const requested = normalizeLocale(locale);
    if (requested) {
        push(requested);
        const base = requested.split("-")[0];
        if (base) { push(base); }
    }
    push(defaultLocale);
    return chain;
}

/**
 * Validate a single pack manifest entry before download or caching.
 */
export function validatePackManifest(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return { ok: false, error: "Pack manifest must be an object." };
    }
    const id = String(raw.id || "").trim();
    if (!PACK_ID_RE.test(id)) {
        return { ok: false, error: `Invalid pack id: ${id}` };
    }
    const category = String(raw.category || "").trim().toLowerCase();
    if (!PACK_CATEGORIES.includes(category)) {
        return { ok: false, error: `Unsupported pack category: ${category}` };
    }
    const url = String(raw.url || "").trim();
    if (!url || (!url.startsWith("./") && !url.startsWith("/") && !/^https:\/\//i.test(url))) {
        return { ok: false, error: "Pack URL must be relative or HTTPS." };
    }
    if (url.startsWith("//")) {
        return { ok: false, error: "Protocol-relative pack URLs are not allowed." };
    }
    const sha256 = raw.sha256 ? String(raw.sha256).trim().toLowerCase() : "";
    if (sha256 && !SHA256_RE.test(sha256)) {
        return { ok: false, error: "Pack sha256 must be 64 lowercase hex characters." };
    }
    const bytes = Math.max(0, Math.round(Number(raw.bytes) || 0));
    return {
        ok: true,
        manifest: {
            id,
            category,
            locale: normalizeLocale(raw.locale || "en"),
            version: String(raw.version || "1.0.0").trim().slice(0, 32),
            url,
            bytes,
            sha256: sha256 || null,
            label: String(raw.label || id).trim().slice(0, 80),
        },
    };
}

/**
 * Select the best matching pack from a catalog using the locale fallback chain.
 */
export function selectBestPack(catalog = [], category, requestedLocale = "en") {
    const cleanCat = String(category || "").trim().toLowerCase();
    const candidates = (Array.isArray(catalog) ? catalog : [])
        .filter(p => p && p.category === cleanCat);
    if (!candidates.length) { return null; }

    const chain = resolveLocaleFallbackChain(requestedLocale);
    for (const loc of chain) {
        const match = candidates.find(p => normalizeLocale(p.locale) === loc);
        if (match) { return match; }
    }
    return candidates[0];
}
