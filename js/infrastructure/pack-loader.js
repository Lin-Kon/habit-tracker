/* pack-loader.js: Offline-first lazy loader for sample, locale, transcript, media, and
   offline intelligence packs. Stored in a dedicated CacheStorage bucket (`lifeos-packs-v1`),
   strictly separate from `sw.js` precache so core updates never re-download heavy packs. */

import { selectBestPack, validatePackManifest } from "#domain/pack-manifest.js";

export const PACK_CACHE_NAME = "lifeos-packs-v1";
export const DEFAULT_PACK_CATALOG_URL = "./packs/manifest.json";

function toHex(buf) {
    return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, "0")).join("");
}

async function computeSha256Hex(bytes) {
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return toHex(digest);
}

async function openPackCache() {
    if (typeof caches === "undefined" || typeof caches.open !== "function") {
        return null;
    }
    return caches.open(PACK_CACHE_NAME);
}

/**
 * Load a JSON pack by manifest, serving from `lifeos-packs-v1` CacheStorage when cached.
 * Verifies SHA-256 integrity hash (when declared in the manifest) before persisting.
 */
export async function loadJsonPack(rawManifest, {
    fetchImpl = (/** @type {any[]} */ ...args) => fetch(args[0], args[1]),
    verifyHash = true,
    forceRefresh = false,
} = {}) {
    const valid = validatePackManifest(rawManifest);
    if (!valid.ok) { return valid; }
    const manifest = valid.manifest;
    const cache = await openPackCache();

    if (cache && !forceRefresh) {
        const cached = await cache.match(manifest.url);
        if (cached) {
            const data = await cached.json();
            return { ok: true, source: "cache", manifest, data };
        }
    }

    let response;
    try {
        response = await fetchImpl(manifest.url);
    } catch (err) {
        return { ok: false, offline: true, error: err?.message || "Failed to fetch pack." };
    }
    if (!response || !response.ok) {
        return { ok: false, error: `Pack request failed (${response?.status || "unknown"}).` };
    }

    const buf = new Uint8Array(await response.arrayBuffer());
    if (verifyHash && manifest.sha256) {
        const actual = await computeSha256Hex(buf);
        if (actual !== manifest.sha256) {
            return { ok: false, error: "Pack integrity check failed (SHA-256 mismatch)." };
        }
    }

    const text = new TextDecoder().decode(buf);
    let data;
    try {
        data = JSON.parse(text);
    } catch {
        return { ok: false, error: "Pack payload is not valid JSON." };
    }

    if (cache && typeof Response === "function") {
        await cache.put(manifest.url, new Response(text, {
            headers: {
                "Content-Type": "application/json",
                "X-LifeOS-Pack-Id": manifest.id,
                "X-LifeOS-Pack-Version": manifest.version,
            },
        }));
    }

    return { ok: true, source: "network", manifest, data };
}

/** List URLs of packs currently cached on this device. */
export async function listCachedPackUrls() {
    const cache = await openPackCache();
    if (!cache) { return []; }
    const reqs = await cache.keys();
    return reqs.map(r => r.url);
}

/** Remove a single cached pack URL to reclaim storage. */
export async function deletePack(url) {
    const cache = await openPackCache();
    if (!cache) { return false; }
    return cache.delete(url);
}

/** Remove all cached packs (does not touch core app shell or user data). */
export async function clearAllPacks() {
    if (typeof caches === "undefined" || typeof caches.delete !== "function") {
        return false;
    }
    return caches.delete(PACK_CACHE_NAME);
}

/**
 * Load the pack catalog (`./packs/manifest.json` by default), serving from
 * `lifeos-packs-v1` CacheStorage when cached.
 */
export async function loadPackCatalog(url = DEFAULT_PACK_CATALOG_URL, {
    fetchImpl = (/** @type {any[]} */ ...args) => fetch(args[0], args[1]),
    forceRefresh = false,
} = {}) {
    const cache = await openPackCache();
    if (cache && !forceRefresh) {
        const cached = await cache.match(url);
        if (cached) {
            const catalog = await cached.json();
            return { ok: true, source: "cache", url, catalog, packs: Array.isArray(catalog?.packs) ? catalog.packs : [] };
        }
    }

    let response;
    try {
        response = await fetchImpl(url);
    } catch (err) {
        return { ok: false, offline: true, error: err?.message || "Failed to fetch pack catalog." };
    }
    if (!response || !response.ok) {
        return { ok: false, error: `Pack catalog request failed (${response?.status || "unknown"}).` };
    }

    const text = await response.text();
    let catalog;
    try {
        catalog = JSON.parse(text);
    } catch {
        return { ok: false, error: "Pack catalog is not valid JSON." };
    }
    const packs = Array.isArray(catalog?.packs) ? catalog.packs : [];

    if (cache && typeof Response === "function") {
        await cache.put(url, new Response(text, {
            headers: { "Content-Type": "application/json" },
        }));
    }

    return { ok: true, source: "network", url, catalog, packs };
}

/**
 * Resolve a pack entry by ID from the catalog and load it with SHA-256 verification.
 */
export async function loadPackById(id, {
    catalogUrl = DEFAULT_PACK_CATALOG_URL,
    fetchImpl = (/** @type {any[]} */ ...args) => fetch(args[0], args[1]),
    verifyHash = true,
    forceRefresh = false,
} = {}) {
    const cat = await loadPackCatalog(catalogUrl, { fetchImpl, forceRefresh });
    if (!cat.ok) { return cat; }
    const entry = cat.packs.find(p => p && p.id === id);
    if (!entry) {
        return { ok: false, error: `Pack not found in catalog: ${id}` };
    }
    return loadJsonPack(entry, { fetchImpl, verifyHash, forceRefresh });
}

/**
 * Select the best matching pack for a category and locale from the catalog and load it.
 */
export async function loadBestPack(category, locale = "en", {
    catalogUrl = DEFAULT_PACK_CATALOG_URL,
    fetchImpl = (/** @type {any[]} */ ...args) => fetch(args[0], args[1]),
    verifyHash = true,
    forceRefresh = false,
} = {}) {
    const cat = await loadPackCatalog(catalogUrl, { fetchImpl, forceRefresh });
    if (!cat.ok) { return cat; }
    const entry = selectBestPack(cat.packs, category, locale);
    if (!entry) {
        return { ok: false, error: `No pack available for category: ${category}` };
    }
    return loadJsonPack(entry, { fetchImpl, verifyHash, forceRefresh });
}

/**
 * Load and validate a pack update with automatic rollback to the previously cached
 * valid entry whenever network, SHA-256, JSON parsing, or schema validation fails.
 */
export async function loadJsonPackWithRollback(rawManifest, {
    fetchImpl = (/** @type {any[]} */ ...args) => fetch(args[0], args[1]),
    verifyHash = true,
    forceRefresh = false,
    validateData = null,
} = {}) {
    const valid = validatePackManifest(rawManifest);
    if (!valid.ok) { return valid; }
    const manifest = valid.manifest;
    const cache = await openPackCache();

    let previousData = null;
    let previousVersion = null;
    if (cache) {
        const prev = await cache.match(manifest.url);
        if (prev) {
            previousVersion = prev.headers?.get?.("X-LifeOS-Pack-Version") || null;
            try { previousData = await prev.json(); } catch { previousData = null; }
        }
    }

    if (previousData !== null && !forceRefresh) {
        return { ok: true, source: "cache", rolledBack: false, previousVersion, manifest, data: previousData };
    }

    let response;
    try {
        response = await fetchImpl(manifest.url);
    } catch (err) {
        if (previousData !== null) {
            return { ok: true, source: "rollback", rolledBack: true, previousVersion, manifest, data: previousData, error: err?.message || "Failed to fetch pack." };
        }
        return { ok: false, offline: true, rolledBack: false, error: err?.message || "Failed to fetch pack." };
    }
    if (!response || !response.ok) {
        const error = `Pack request failed (${response?.status || "unknown"}).`;
        if (previousData !== null) {
            return { ok: true, source: "rollback", rolledBack: true, previousVersion, manifest, data: previousData, error };
        }
        return { ok: false, rolledBack: false, error };
    }

    const buf = new Uint8Array(await response.arrayBuffer());
    if (verifyHash && manifest.sha256) {
        const actual = await computeSha256Hex(buf);
        if (actual !== manifest.sha256) {
            const error = "Pack integrity check failed (SHA-256 mismatch).";
            if (previousData !== null) {
                return { ok: true, source: "rollback", rolledBack: true, previousVersion, manifest, data: previousData, error };
            }
            return { ok: false, rolledBack: false, error };
        }
    }

    const text = new TextDecoder().decode(buf);
    let data;
    try {
        data = JSON.parse(text);
    } catch {
        const error = "Pack payload is not valid JSON.";
        if (previousData !== null) {
            return { ok: true, source: "rollback", rolledBack: true, previousVersion, manifest, data: previousData, error };
        }
        return { ok: false, rolledBack: false, error };
    }

    if (typeof validateData === "function") {
        const check = validateData(data);
        if (!check || check.ok === false) {
            const error = check?.error || "Pack schema validation failed.";
            if (previousData !== null) {
                return { ok: true, source: "rollback", rolledBack: true, previousVersion, manifest, data: previousData, error };
            }
            return { ok: false, rolledBack: false, error };
        }
    }

    if (cache && typeof Response === "function") {
        await cache.put(manifest.url, new Response(text, {
            headers: {
                "Content-Type": "application/json",
                "X-LifeOS-Pack-Id": manifest.id,
                "X-LifeOS-Pack-Version": manifest.version,
            },
        }));
    }

    return { ok: true, source: "network", rolledBack: false, previousVersion, manifest, data };
}

/**
 * Load a SHA-256-verified chat locale pack (`chat-en`, `chat-bn`, `chat-bn-roman`)
 * from the pack catalog using locale fallback, and pass it to the caller's `register`
 * hook (e.g. `registerLocalePack`) without coupling infrastructure to UI chat core.
 */
export async function loadVerifiedChatLocalePack(locale = "en", {
    register = null,
    catalogUrl = DEFAULT_PACK_CATALOG_URL,
    fetchImpl = (/** @type {any[]} */ ...args) => fetch(args[0], args[1]),
    verifyHash = true,
    forceRefresh = false,
} = {}) {
    const cat = await loadPackCatalog(catalogUrl, { fetchImpl, forceRefresh });
    if (!cat.ok) { return cat; }
    const chatLocales = cat.packs.filter(p => p && p.category === "locales" && String(p.id || "").startsWith("chat-locale-"));
    const entry = selectBestPack(chatLocales, "locales", locale);
    if (!entry) {
        return { ok: false, error: `No chat locale pack found for: ${locale}` };
    }
    const res = await loadJsonPackWithRollback(entry, {
        fetchImpl,
        verifyHash,
        forceRefresh,
        validateData: data => (
            data && typeof data === "object" && typeof data.code === "string" && Array.isArray(data.addressOptions) && data.toneHints
                ? { ok: true }
                : { ok: false, error: "Invalid chat locale pack schema." }
        ),
    });
    if (res.ok && typeof register === "function") {
        const regRes = register(res.data.code, res.data);
        if (regRes && regRes.ok === false) {
            return { ...regRes, rolledBack: false };
        }
    }
    return res;
}
