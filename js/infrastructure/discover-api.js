import { SAMPLE_DISCOVER_CATALOG, normalizeCatalogItem } from "#domain/discover-catalog.js";

function matchLocal(items, types, query) {
    const q = String(query || "").trim().toLowerCase();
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
            return {
                ok: true,
                offline: true,
                source: "sample",
                items: matchLocal(SAMPLE_DISCOVER_CATALOG, ["book"], query),
            };
        },
        async searchMedia(query = "") {
            return {
                ok: true,
                offline: true,
                source: "sample",
                items: matchLocal(SAMPLE_DISCOVER_CATALOG, ["movie", "show", "song"], query),
            };
        },
        async searchWiki(query = "") {
            return {
                ok: true,
                offline: true,
                source: "sample",
                items: matchLocal(SAMPLE_DISCOVER_CATALOG, ["wiki", "technique"], query),
            };
        },
        async searchAll(query = "") {
            return {
                ok: true,
                offline: true,
                source: "sample",
                items: matchLocal(SAMPLE_DISCOVER_CATALOG, null, query),
            };
        },
    };
}

let activeAdapter = createOfflineDiscoverAdapter();

export function registerDiscoverAdapter(adapter) {
    if (!adapter || typeof adapter !== "object") {
        throw new Error("Invalid discover adapter");
    }
    const fallback = createOfflineDiscoverAdapter();
    activeAdapter = {
        ...fallback,
        ...adapter,
    };
    return activeAdapter;
}

export function resetDiscoverAdapter() {
    activeAdapter = createOfflineDiscoverAdapter();
    return activeAdapter;
}

export function getDiscoverAdapter() {
    return activeAdapter;
}

/**
 * Query the active Discover metadata adapter with guaranteed offline/sample fallback.
 * Never throws or disrupts core tracking when offline or when a remote API fails.
 */
export async function searchDiscoverRemote(kind = "all", query = "", { fallbackCatalog = SAMPLE_DISCOVER_CATALOG } = {}) {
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
        return {
            ok: true,
            offline: true,
            source: "sample",
            items: matchLocal(fallbackCatalog, allowed, query),
        };
    }

    try {
        const res = await activeAdapter[method](query);
        if (!res || res.ok === false || !Array.isArray(res.items)) {
            return {
                ok: true,
                offline: true,
                source: "fallback",
                error: res?.error || "Remote lookup unavailable; showing local library.",
                items: matchLocal(fallbackCatalog, allowed, query),
            };
        }
        const normalized = res.items
            .map(it => normalizeCatalogItem({ ...it, source: it.source || activeAdapter.id || "api" }))
            .filter(Boolean);
        return {
            ok: true,
            offline: Boolean(res.offline),
            source: res.source || activeAdapter.id || "api",
            items: normalized,
        };
    } catch (err) {
        return {
            ok: true,
            offline: true,
            source: "fallback",
            error: err instanceof Error ? err.message : "Remote lookup failed.",
            items: matchLocal(fallbackCatalog, allowed, query),
        };
    }
}

const DEFAULT_TIMEOUT_MS = 8000;

async function fetchJsonWithTimeout(fetchImpl, url, timeoutMs = DEFAULT_TIMEOUT_MS) {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
        const res = await fetchImpl(url, controller ? { signal: controller.signal } : undefined);
        if (!res || !res.ok) {
            throw new Error(`HTTP ${res?.status ?? "error"}`);
        }
        return await res.json();
    } finally {
        if (timer) { clearTimeout(timer); }
    }
}

function forceHttps(raw) {
    const s = String(raw || "").trim();
    if (!s) { return ""; }
    return s.replace(/^http:\/\//i, "https://");
}

function mapOpenLibraryDoc(doc, idx) {
    const title = String(doc?.title || "").trim();
    if (!title) { return null; }
    const authors = Array.isArray(doc?.author_name) ? doc.author_name.slice(0, 2).join(", ") : "";
    const year = doc?.first_publish_year ? String(doc.first_publish_year) : "";
    const creator = [authors, year].filter(Boolean).join(" · ");
    const subjects = Array.isArray(doc?.subject)
        ? doc.subject.map(s => String(s || "").trim()).filter(s => s && s.length <= 28).slice(0, 4)
        : [];
    const rawKey = String(doc?.key || "").trim();
    const keySlug = (rawKey || `doc_${idx}`).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40);
    const coverId = Number(doc?.cover_i);
    const thumbnailUrl = Number.isInteger(coverId) && coverId > 0
        ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg`
        : "";
    const url = rawKey.startsWith("/") ? `https://openlibrary.org${rawKey}` : "";
    return {
        id: `ol_${keySlug}`,
        type: "book",
        title,
        creator,
        summary: year ? `Published ${year} via Open Library.` : "Found via Open Library.",
        tags: subjects.length ? subjects : ["book"],
        status: "planned",
        progress: "",
        linkedHabitId: "",
        source: "api",
        url,
        thumbnailUrl,
        year,
        siteName: "Open Library",
    };
}

function mapWikipediaPage(page) {
    const title = String(page?.title || "").trim();
    if (!title) { return null; }
    const summary = String(page?.extract || "").replace(/\s+/g, " ").trim().slice(0, 360);
    const idSlug = String(page?.pageid || title.toLowerCase()).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40);
    const thumbnailUrl = forceHttps(page?.thumbnail?.source);
    const pageId = Number(page?.pageid);
    const url = Number.isInteger(pageId) && pageId > 0
        ? `https://en.wikipedia.org/?curid=${pageId}`
        : "";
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

function stripHtmlTags(raw) {
    return String(raw || "")
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+([.,!?;:])/g, "$1")
        .replace(/\s+/g, " ")
        .trim();
}

function mapTvMazeEntry(entry, idx) {
    const show = entry?.show;
    const title = String(show?.name || "").trim();
    if (!title) { return null; }
    const year = String(show?.premiered || "").slice(0, 4);
    const network = show?.network?.name || show?.webChannel?.name || "TVmaze";
    const genres = Array.isArray(show?.genres)
        ? show.genres.map(g => String(g || "").trim()).filter(Boolean).slice(0, 4)
        : [];
    const summary = stripHtmlTags(show?.summary).slice(0, 360);
    const idSlug = String(show?.id || idx).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40);
    const thumbnailUrl = forceHttps(show?.image?.medium);
    const url = String(show?.url || "").trim();
    return {
        id: `tvmaze_${idSlug}`,
        type: "show",
        title,
        creator: [network, year].filter(Boolean).join(" · "),
        summary: summary || "TV show found via TVmaze.",
        tags: genres.length ? genres : ["show"],
        status: "planned",
        progress: "",
        linkedHabitId: "",
        source: "api",
        url,
        thumbnailUrl,
        year,
        siteName: network,
    };
}

/**
 * Create a zero-key, CORS-friendly live Discover adapter backed by
 * Open Library (books), TVmaze (shows), Wikipedia (summaries), and Wikidata (entities).
 * Strict opt-in: only called when the user enables live lookups in Settings.
 */
export function createOpenLibraryWikipediaAdapter({ fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    const hasFetch = () => typeof fetchImpl === "function";

    async function searchBooks(query = "") {
        const q = String(query || "").trim();
        if (!q) {
            return { ok: true, offline: true, source: "open-library", items: [] };
        }
        const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=8&fields=key,title,author_name,first_publish_year,subject,cover_i`;
        const data = await fetchJsonWithTimeout(fetchImpl, url, timeoutMs);
        const docs = Array.isArray(data?.docs) ? data.docs : [];
        return {
            ok: true,
            offline: false,
            source: "open-library",
            items: docs.map(mapOpenLibraryDoc).filter(Boolean),
        };
    }

    async function searchWiki(query = "") {
        const q = String(query || "").trim();
        if (!q) {
            return { ok: true, offline: true, source: "wikipedia", items: [] };
        }
        const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=6&prop=extracts|pageimages&piprop=thumbnail&pithumbsize=240&exintro=1&explaintext=1&exsentences=2&format=json&origin=*`;
        const data = await fetchJsonWithTimeout(fetchImpl, url, timeoutMs);
        const pagesObj = data?.query?.pages && typeof data.query.pages === "object" ? data.query.pages : {};
        const pages = Object.values(pagesObj).sort((a, b) => (a?.index ?? 99) - (b?.index ?? 99));
        return {
            ok: true,
            offline: false,
            source: "wikipedia",
            items: pages.map(mapWikipediaPage).filter(Boolean),
        };
    }

    async function searchWikidata(query = "") {
        const q = String(query || "").trim();
        if (!q) {
            return { ok: true, offline: true, source: "wikidata", items: [] };
        }
        const url = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(q)}&language=en&limit=6&format=json&origin=*`;
        const data = await fetchJsonWithTimeout(fetchImpl, url, timeoutMs);
        const list = Array.isArray(data?.search) ? data.search : [];
        return {
            ok: true,
            offline: false,
            source: "wikidata",
            items: list.map(mapWikidataEntity).filter(Boolean),
        };
    }

    async function searchMedia(query = "") {
        const q = String(query || "").trim();
        if (!q) {
            return { ok: true, offline: true, source: "tvmaze", items: [] };
        }
        const url = `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`;
        const data = await fetchJsonWithTimeout(fetchImpl, url, timeoutMs);
        const entries = Array.isArray(data) ? data.slice(0, 6) : [];
        return {
            ok: true,
            offline: false,
            source: "tvmaze",
            items: entries.map(mapTvMazeEntry).filter(Boolean),
        };
    }

    async function searchAll(query = "") {
        const q = String(query || "").trim();
        if (!q) {
            return { ok: true, offline: true, source: "open-library-wikipedia", items: [] };
        }
        const settled = await Promise.allSettled([
            searchBooks(q),
            searchMedia(q),
            searchWiki(q),
            searchWikidata(q),
        ]);
        const items = [];
        let anyOk = false;
        let firstErr = "";
        for (const r of settled) {
            if (r.status === "fulfilled" && r.value?.ok) {
                anyOk = true;
                items.push(...(r.value.items || []));
            } else if (r.status === "rejected" && !firstErr) {
                firstErr = r.reason instanceof Error ? r.reason.message : "Live lookup failed.";
            }
        }
        if (!anyOk) {
            return { ok: false, offline: true, source: "fallback", error: firstErr || "Live lookup failed.", items: [] };
        }
        return {
            ok: true,
            offline: false,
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
    };
}

/**
 * Sync the active Discover adapter with user opt-in settings.
 * Stays offline-sample unless discoverPrefs.liveLookupEnabled === true.
 */
export function syncDiscoverAdapterFromSettings(settings, options = {}) {
    const enabled = Boolean(settings?.discoverPrefs?.liveLookupEnabled);
    if (enabled) {
        return registerDiscoverAdapter(createOpenLibraryWikipediaAdapter(options));
    }
    return resetDiscoverAdapter();
}

const YT_ID_RE = /^[A-Za-z0-9_-]{11}$/;

/**
 * Extract an 11-character YouTube video ID from standard watch, short, youtu.be,
 * or embed URLs (or a bare 11-char ID). Returns "" when input is not a valid YouTube video.
 */
export function extractYouTubeVideoId(input) {
    const raw = String(input || "").trim();
    if (!raw) { return ""; }
    if (YT_ID_RE.test(raw)) { return raw; }
    let parsed;
    try {
        parsed = new URL(raw);
    } catch {
        return "";
    }
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
    if (host === "youtu.be") {
        const seg = parsed.pathname.replace(/^\/+/, "").split("/")[0];
        return YT_ID_RE.test(seg) ? seg : "";
    }
    if (host === "youtube.com" || host === "youtube-nocookie.com") {
        const v = parsed.searchParams.get("v") || "";
        if (YT_ID_RE.test(v)) { return v; }
        const m = parsed.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})/);
        if (m) { return m[1]; }
    }
    return "";
}

/**
 * Fetch public zero-key YouTube video metadata via YouTube's oEmbed endpoint.
 * Never throws; returns canonical watch URL and videoId even when offline.
 */
export async function fetchYouTubeOEmbed(input, { fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    const vid = extractYouTubeVideoId(input);
    if (!vid) {
        return { ok: false, error: "Invalid YouTube URL or video ID." };
    }
    const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(vid)}`;
    if (typeof fetchImpl !== "function") {
        return { ok: false, videoId: vid, url: watchUrl, error: "Fetch is unavailable in this environment." };
    }
    try {
        const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`;
        const data = await fetchJsonWithTimeout(fetchImpl, oembedUrl, timeoutMs);
        return {
            ok: true,
            videoId: vid,
            url: watchUrl,
            title: String(data?.title || "").trim(),
            authorName: String(data?.author_name || "").trim(),
            siteName: String(data?.provider_name || "YouTube").trim(),
            thumbnailUrl: forceHttps(data?.thumbnail_url),
        };
    } catch (err) {
        return {
            ok: false,
            videoId: vid,
            url: watchUrl,
            error: err instanceof Error ? err.message : "YouTube metadata unavailable.",
        };
    }
}

/**
 * Optionally fetch Open Graph title/description/siteName via the user's deployed
 * worker/proxy.js (/og-preview route). Never throws; returns { ok: false, error } when unavailable.
 */
export async function fetchOpenGraphPreview(targetUrl, { proxyUrl = "", fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    const cleanProxy = String(proxyUrl || "").trim().replace(/\/+$/, "");
    const cleanTarget = String(targetUrl || "").trim();
    if (!cleanProxy) {
        return { ok: false, error: "No metadata proxy URL configured." };
    }
    if (!cleanTarget) {
        return { ok: false, error: "Enter a URL to fetch metadata." };
    }
    if (typeof fetchImpl !== "function") {
        return { ok: false, error: "Fetch is unavailable in this environment." };
    }
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
        const res = await fetchImpl(`${cleanProxy}/og-preview`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: cleanTarget }),
            ...(controller ? { signal: controller.signal } : {}),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || data.ok === false) {
            return { ok: false, error: data?.error || `Metadata preview failed (HTTP ${res.status}).` };
        }
        return {
            ok: true,
            url: String(data.url || cleanTarget),
            title: String(data.title || "").trim(),
            description: String(data.description || "").trim(),
            siteName: String(data.siteName || "").trim(),
        };
    } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : "Metadata preview failed." };
    } finally {
        if (timer) { clearTimeout(timer); }
    }
}

const IMDB_ID_RE = /^tt\d{7,10}$/i;

/**
 * Extract an IMDb title ID (e.g. "tt0903747") from an IMDb URL or bare ID.
 * Returns "" when input is not a valid IMDb title reference.
 */
export function extractImdbId(input) {
    const raw = String(input || "").trim();
    if (!raw) { return ""; }
    if (IMDB_ID_RE.test(raw)) { return raw.toLowerCase(); }
    let parsed;
    try {
        parsed = new URL(raw);
    } catch {
        return "";
    }
    const host = parsed.hostname.toLowerCase().replace(/^(?:www|m)\./, "");
    if (!host.endsWith("imdb.com")) { return ""; }
    const m = parsed.pathname.match(/\/title\/(tt\d{7,10})/i);
    return m ? m[1].toLowerCase() : "";
}

/**
 * Zero-key IMDb lookup via TVmaze (works for TV shows; movies return ok: false
 * with the canonical IMDb URL and ID so the link can still be saved cleanly).
 */
export async function fetchImdbShowPreview(input, { fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    const imdbId = extractImdbId(input);
    if (!imdbId) {
        return { ok: false, error: "Invalid IMDb title URL or ID." };
    }
    const canonicalUrl = `https://www.imdb.com/title/${imdbId}/`;
    if (typeof fetchImpl !== "function") {
        return { ok: false, imdbId, url: canonicalUrl, siteName: "IMDb", error: "Fetch is unavailable." };
    }
    try {
        const lookupUrl = `https://api.tvmaze.com/lookup/shows?imdb=${encodeURIComponent(imdbId)}`;
        const show = await fetchJsonWithTimeout(fetchImpl, lookupUrl, timeoutMs);
        const mapped = mapTvMazeEntry({ show }, 0);
        if (!mapped) {
            return { ok: false, imdbId, url: canonicalUrl, siteName: "IMDb", error: "Show not found on TVmaze." };
        }
        return {
            ok: true,
            imdbId,
            ...mapped,
            url: canonicalUrl,
            siteName: mapped.siteName || "IMDb",
        };
    } catch (err) {
        return {
            ok: false,
            imdbId,
            url: canonicalUrl,
            siteName: "IMDb",
            error: err instanceof Error ? err.message : "IMDb lookup unavailable.",
        };
    }
}

/**
 * Parse a human-readable book title slug from a Goodreads URL
 * (e.g. ".../book/show/40121378-atomic-habits" -> "Atomic Habits").
 */
export function extractGoodreadsTitle(input) {
    const raw = String(input || "").trim();
    if (!raw) { return ""; }
    let parsed;
    try {
        parsed = new URL(raw);
    } catch {
        return "";
    }
    const host = parsed.hostname.toLowerCase().replace(/^(?:www|m)\./, "");
    if (!host.endsWith("goodreads.com")) { return ""; }
    const m = parsed.pathname.match(/\/book\/show\/\d+[.-]([a-z0-9_.-]+)/i);
    if (!m) { return ""; }
    return decodeURIComponent(m[1])
        .replace(/[_-]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/\b\w/g, c => c.toUpperCase());
}

/**
 * Zero-key Goodreads enrichment: parses the URL slug immediately (works offline),
 * then queries Open Library for author, year, subjects, and cover thumbnail.
 */
export async function fetchGoodreadsBookPreview(input, { fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    const raw = String(input || "").trim();
    const slugTitle = extractGoodreadsTitle(raw);
    if (!slugTitle) {
        return { ok: false, error: "Could not parse a book title from that Goodreads URL." };
    }
    if (typeof fetchImpl !== "function") {
        return { ok: false, title: slugTitle, url: raw, siteName: "Goodreads", error: "Fetch is unavailable." };
    }
    try {
        const searchUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(slugTitle)}&limit=1&fields=key,title,author_name,first_publish_year,subject,cover_i`;
        const data = await fetchJsonWithTimeout(fetchImpl, searchUrl, timeoutMs);
        const doc = Array.isArray(data?.docs) ? data.docs[0] : null;
        const mapped = doc ? mapOpenLibraryDoc(doc, 0) : null;
        if (!mapped) {
            return { ok: false, title: slugTitle, url: raw, siteName: "Goodreads", error: "No Open Library match found." };
        }
        return {
            ok: true,
            ...mapped,
            url: raw,
            siteName: "Goodreads",
        };
    } catch (err) {
        return {
            ok: false,
            title: slugTitle,
            url: raw,
            siteName: "Goodreads",
            error: err instanceof Error ? err.message : "Open Library lookup unavailable.",
        };
    }
}
