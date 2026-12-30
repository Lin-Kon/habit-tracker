import { SAMPLE_DISCOVER_CATALOG, normalizeCatalogItem } from "#domain/discover-catalog.js";
import {
    DEFAULT_TIMEOUT_MS,
    MAX_ITEMS_PER_PROVIDER,
    clampQuery,
    createCircuitBreaker,
    createDiscoverCache,
    createDiscoverResilience,
    createProviderRateLimiter,
    fetchJsonResilient,
    forceHttps,
} from "./discover-resilience.js";
import {
    createDiscoverPreviewClient,
    extractGoodreadsTitle,
    extractImdbId,
    extractYouTubeVideoId,
    mapOpenLibraryDoc,
    mapTvMazeEntry,
} from "./discover-previews.js";

export {
    createCircuitBreaker,
    createDiscoverCache,
    createDiscoverResilience,
    createProviderRateLimiter,
    extractGoodreadsTitle,
    extractImdbId,
    extractYouTubeVideoId,
};

const sharedRuntime = createDiscoverResilience();
let networkEnabled = false;

const previewClient = createDiscoverPreviewClient({
    sharedRuntime,
    isNetworkEnabled: () => networkEnabled,
});

export const fetchYouTubeOEmbed = previewClient.fetchYouTubeOEmbed;
export const fetchOpenGraphPreview = previewClient.fetchOpenGraphPreview;
export const fetchImdbShowPreview = previewClient.fetchImdbShowPreview;
export const fetchGoodreadsBookPreview = previewClient.fetchGoodreadsBookPreview;

function matchLocal(items, types, query) {
    const q = clampQuery(query).toLowerCase();
    const allow = Array.isArray(types) && types.length ? new Set(types) : null;
    return (items || [])
        .filter(Boolean)
        .filter(it => !allow || allow.has(it.type))
        .filter(it => {
            if (!q) { return true; }
            const hay = [it.title, it.creator, it.summary, ...(it.tags || [])].join(" ").toLowerCase();
            return hay.includes(q);
        });
}

function createOfflineDiscoverAdapter() {
    return {
        id: "offline-sample",
        isConfigured: () => false,
        async searchBooks(query = "") {
            return { ok: true, offline: true, source: "sample", items: matchLocal(SAMPLE_DISCOVER_CATALOG, ["book"], query) };
        },
        async searchMedia(query = "") {
            return { ok: true, offline: true, source: "sample", items: matchLocal(SAMPLE_DISCOVER_CATALOG, ["movie", "show", "song"], query) };
        },
        async searchWiki(query = "") {
            return { ok: true, offline: true, source: "sample", items: matchLocal(SAMPLE_DISCOVER_CATALOG, ["wiki", "technique"], query) };
        },
        async searchWikidata(query = "") {
            return { ok: true, offline: true, source: "sample", items: matchLocal(SAMPLE_DISCOVER_CATALOG, ["wiki", "technique"], query) };
        },
        async searchAll(query = "") {
            return { ok: true, offline: true, source: "sample", items: matchLocal(SAMPLE_DISCOVER_CATALOG, null, query) };
        },
    };
}

let activeAdapter = createOfflineDiscoverAdapter();

export function registerDiscoverAdapter(adapter) {
    if (!adapter || typeof adapter !== "object") {
        throw new Error("Invalid discover adapter");
    }
    const fallback = createOfflineDiscoverAdapter();
    activeAdapter = { ...fallback, ...adapter };
    return activeAdapter;
}

export function resetDiscoverAdapter() {
    networkEnabled = false;
    activeAdapter = createOfflineDiscoverAdapter();
    return activeAdapter;
}

export function getDiscoverAdapter() {
    return activeAdapter;
}

export function getDiscoverHealth() {
    return sharedRuntime.getHealth({ adapterId: activeAdapter.id, networkEnabled });
}

export function clearDiscoverCache() {
    sharedRuntime.clearCache();
    return { ok: true };
}

/**
 * Query the active Discover metadata adapter with guaranteed offline/sample fallback.
 * Never throws or disrupts core tracking when offline or when a remote API fails.
 */
export async function searchDiscoverRemote(kind = "all", query = "", { fallbackCatalog = SAMPLE_DISCOVER_CATALOG } = {}) {
    const cleanQuery = clampQuery(query);
    const typeMap = {
        book: ["book"],
        media: ["movie", "show", "song"],
        wiki: ["wiki", "technique"],
        wikidata: ["wiki", "technique"],
        all: null,
    };
    const methodMap = {
        book: "searchBooks",
        media: "searchMedia",
        wiki: "searchWiki",
        wikidata: "searchWikidata",
        all: "searchAll",
    };
    const method = methodMap[kind] || "searchAll";
    const allowed = typeMap[kind] ?? null;

    if (!activeAdapter.isConfigured?.()) {
        if (cleanQuery) {
            const cachedSearch = sharedRuntime.cache.get(`search:${kind}:${cleanQuery.toLowerCase()}`);
            if (cachedSearch && Array.isArray(cachedSearch.value?.items)) {
                return {
                    ok: true,
                    offline: true,
                    cached: true,
                    stale: cachedSearch.stale,
                    source: cachedSearch.value.source || "cache-fallback",
                    items: cachedSearch.value.items,
                };
            }
        }
        return { ok: true, offline: true, source: "sample", items: matchLocal(fallbackCatalog, allowed, cleanQuery) };
    }

    try {
        const res = await activeAdapter[method](cleanQuery);
        if (!res || res.ok === false || !Array.isArray(res.items)) {
            return {
                ok: true,
                offline: true,
                source: "fallback",
                error: res?.error || "Remote lookup unavailable; showing local library.",
                rateLimited: Boolean(res?.rateLimited),
                circuitOpen: Boolean(res?.circuitOpen),
                items: matchLocal(fallbackCatalog, allowed, cleanQuery),
            };
        }
        const normalized = res.items
            .map(it => normalizeCatalogItem({ ...it, source: it.source || activeAdapter.id || "api" }))
            .filter(Boolean);
        if (cleanQuery && !res.offline) {
            sharedRuntime.cache.set(`search:${kind}:${cleanQuery.toLowerCase()}`, {
                source: res.source || activeAdapter.id || "api",
                items: normalized,
            }, { ttlMs: 6 * 60 * 60 * 1000 });
        }
        return {
            ok: true,
            offline: Boolean(res.offline),
            cached: Boolean(res.cached),
            stale: Boolean(res.stale),
            partial: Boolean(res.partial),
            degradedProviders: Array.isArray(res.degradedProviders) ? res.degradedProviders : undefined,
            rateLimited: Boolean(res.rateLimited),
            circuitOpen: Boolean(res.circuitOpen),
            error: res.error,
            source: res.source || activeAdapter.id || "api",
            items: normalized,
        };
    } catch (err) {
        return {
            ok: true,
            offline: true,
            source: "fallback",
            error: err instanceof Error ? err.message : "Remote lookup failed.",
            items: matchLocal(fallbackCatalog, allowed, cleanQuery),
        };
    }
}

function mapWikipediaPage(page) {
    const title = String(page?.title || "").trim();
    if (!title) { return null; }
    const summary = String(page?.extract || "").replace(/\s+/g, " ").trim().slice(0, 360);
    const idSlug = String(page?.pageid || title.toLowerCase()).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40);
    const thumbnailUrl = forceHttps(page?.thumbnail?.source);
    const pageId = Number(page?.pageid);
    const url = Number.isInteger(pageId) && pageId > 0 ? `https://en.wikipedia.org/?curid=${pageId}` : "";
    return {
        id: `wiki_${idSlug}`,
        type: "wiki",
        title,
        creator: "Wikipedia",
        summary: summary || "Concept summary from Wikipedia.",
        tags: ["wiki"],
        status: "planned",
        progress: "",
        linkedHabitId: "",
        source: "api",
        url,
        thumbnailUrl,
        siteName: "Wikipedia",
    };
}

function mapWikidataEntity(entity) {
    const label = String(entity?.label || "").trim();
    if (!label) { return null; }
    const desc = String(entity?.description || "").trim().slice(0, 360);
    const idSlug = String(entity?.id || label.toLowerCase()).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40);
    return {
        id: `wd_${idSlug}`,
        type: "wiki",
        title: label,
        creator: "Wikidata",
        summary: desc || "Structured entity from Wikidata.",
        tags: ["wikidata", "wiki"],
        status: "planned",
        progress: "",
        linkedHabitId: "",
        source: "api",
    };
}

/**
 * Create a zero-key, CORS-friendly, resilient Discover adapter backed by
 * Open Library (books), TVmaze (shows), Wikipedia (summaries), and Wikidata (entities).
 */
export function createOpenLibraryWikipediaAdapter({
    fetchImpl = globalThis.fetch,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxRetries = 1,
    retryDelayMs = 450,
    resilience = null,
} = {}) {
    const runtime = resilience || (fetchImpl === globalThis.fetch
        ? sharedRuntime
        : createDiscoverResilience({ storage: null }));
    const hasFetch = () => typeof fetchImpl === "function";

    async function runProviderSearch({ provider, source, query, buildUrl, cachePrefix, isEmptyPayload, mapResult }) {
        const q = clampQuery(query);
        if (!q) { return { ok: true, offline: true, source, items: [] }; }
        const res = await fetchJsonResilient({
            provider,
            url: buildUrl(q),
            cacheKey: `${cachePrefix}:${q.toLowerCase()}`,
            fetchImpl,
            timeoutMs,
            maxRetries,
            retryDelayMs,
            runtime,
            allowNetwork: true,
            isEmptyPayload,
        });
        if (!res.ok) {
            return { ok: false, offline: true, source, rateLimited: res.rateLimited, circuitOpen: res.circuitOpen, error: res.error, items: [] };
        }
        return {
            ok: true,
            offline: Boolean(res.offline),
            cached: Boolean(res.cached),
            stale: Boolean(res.stale),
            error: res.error,
            source,
            items: mapResult(res.data),
        };
    }

    const searchBooks = query => runProviderSearch({
        provider: "open-library",
        source: "open-library",
        query,
        cachePrefix: "ol:book",
        buildUrl: q => `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=8&fields=key,title,author_name,first_publish_year,subject,cover_i`,
        isEmptyPayload: d => !Array.isArray(d?.docs) || d.docs.length === 0,
        mapResult: d => (Array.isArray(d?.docs) ? d.docs.slice(0, MAX_ITEMS_PER_PROVIDER) : []).map(mapOpenLibraryDoc).filter(Boolean),
    });

    const searchWiki = query => runProviderSearch({
        provider: "wikipedia",
        source: "wikipedia",
        query,
        cachePrefix: "wp:wiki",
        buildUrl: q => `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=6&prop=extracts|pageimages&piprop=thumbnail&pithumbsize=240&exintro=1&explaintext=1&exsentences=2&format=json&origin=*`,
        isEmptyPayload: d => !d?.query?.pages || Object.keys(d.query.pages).length === 0,
        mapResult: d => Object.values(d?.query?.pages && typeof d.query.pages === "object" ? d.query.pages : {})
            .sort((a, b) => (a?.index ?? 99) - (b?.index ?? 99))
            .slice(0, MAX_ITEMS_PER_PROVIDER)
            .map(mapWikipediaPage)
            .filter(Boolean),
    });

    const searchWikidata = query => runProviderSearch({
        provider: "wikidata",
        source: "wikidata",
        query,
        cachePrefix: "wd:entity",
        buildUrl: q => `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(q)}&language=en&limit=6&format=json&origin=*`,
        isEmptyPayload: d => !Array.isArray(d?.search) || d.search.length === 0,
        mapResult: d => (Array.isArray(d?.search) ? d.search.slice(0, MAX_ITEMS_PER_PROVIDER) : []).map(mapWikidataEntity).filter(Boolean),
    });

    const searchMedia = query => runProviderSearch({
        provider: "tvmaze",
        source: "tvmaze",
        query,
        cachePrefix: "tvm:show",
        buildUrl: q => `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`,
        isEmptyPayload: d => !Array.isArray(d) || d.length === 0,
        mapResult: d => (Array.isArray(d) ? d.slice(0, 6) : []).map(mapTvMazeEntry).filter(Boolean),
    });

    async function searchAll(query = "") {
        const q = clampQuery(query);
        if (!q) { return { ok: true, offline: true, source: "open-library-wikipedia", items: [] }; }
        const settled = await Promise.all([searchBooks(q), searchMedia(q), searchWiki(q), searchWikidata(q)]);
        const items = [];
        const degradedProviders = [];
        let anyOk = false;
        let allCached = true;
        let anyStale = false;
        let firstErr = "";
        for (const r of settled) {
            if (r?.ok) {
                anyOk = true;
                if (!r.cached) { allCached = false; }
                if (r.stale) { anyStale = true; }
                items.push(...(r.items || []));
            } else {
                degradedProviders.push(r?.source || "unknown");
                if (!firstErr && r?.error) { firstErr = r.error; }
            }
        }
        if (!anyOk) {
            return { ok: false, offline: true, source: "fallback", degradedProviders, error: firstErr || "Live lookup failed.", items: [] };
        }
        return {
            ok: true,
            offline: anyStale && allCached,
            cached: allCached,
            stale: anyStale,
            partial: degradedProviders.length > 0,
            degradedProviders: degradedProviders.length ? degradedProviders : undefined,
            error: degradedProviders.length ? `Some sources were unavailable (${degradedProviders.join(", ")}).` : undefined,
            source: "open-library-wikipedia",
            items,
        };
    }

    return {
        id: "open-library-wikipedia",
        isConfigured: hasFetch,
        searchBooks,
        searchMedia,
        searchWiki,
        searchWikidata,
        searchAll,
        getHealth: () => runtime.getHealth({ adapterId: "open-library-wikipedia" }),
    };
}

/**
 * Sync the active Discover adapter with user opt-in settings.
 * Stays offline-sample unless discoverPrefs.liveLookupEnabled === true.
 */
export function syncDiscoverAdapterFromSettings(settings, options = {}) {
    const enabled = Boolean(settings?.discoverPrefs?.liveLookupEnabled);
    const hasCustomOptions = options && Object.keys(options).length > 0;
    if (enabled) {
        networkEnabled = true;
        if (!hasCustomOptions && activeAdapter.id === "open-library-wikipedia") {
            return activeAdapter;
        }
        return registerDiscoverAdapter(createOpenLibraryWikipediaAdapter(options));
    }
    return resetDiscoverAdapter();
}
