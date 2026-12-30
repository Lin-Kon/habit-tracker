/* discover-previews.js: Resilient zero-key URL preview fetchers (YouTube oEmbed, IMDb via TVmaze,
   Goodreads via Open Library, and optional user-configured Open Graph proxy).
   Honors offline gating, LRU caching, rate limits, and circuit breakers. */

import {
    DEFAULT_TIMEOUT_MS,
    createDiscoverResilience,
    fetchJsonResilient,
    forceHttps,
    isSafeHttpUrlNoCreds,
} from "./discover-resilience.js";

const YT_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const IMDB_ID_RE = /^tt\d{7,10}$/i;

export function mapOpenLibraryDoc(doc, idx) {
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

function stripHtmlTags(raw) {
    return String(raw || "")
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+([.,!?;:])/g, "$1")
        .replace(/\s+/g, " ")
        .trim();
}

export function mapTvMazeEntry(entry, idx) {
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

export function extractGoodreadsTitle(input) {
    const raw = String(input || "").trim();
    if (!raw) { return ""; }
    let parsed;
    try {
        parsed = new URL(raw);
    } catch {
        return "";
    }
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
    if (!host.endsWith("goodreads.com")) { return ""; }
    const m = parsed.pathname.match(/\/book\/show\/\d+[.-]([a-z0-9_.-]+)/i);
    if (!m) { return ""; }
    return decodeURIComponent(m[1])
        .replace(/[_-]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/\b\w/g, c => c.toUpperCase());
}

export function createDiscoverPreviewClient({ sharedRuntime, isNetworkEnabled }) {
    const pickRuntime = (fetchImpl, resilience) =>
        resilience || (fetchImpl === globalThis.fetch ? sharedRuntime : createDiscoverResilience({ storage: null }));

    async function fetchYouTubeOEmbed(input, {
        fetchImpl = globalThis.fetch,
        timeoutMs = DEFAULT_TIMEOUT_MS,
        allowNetwork = isNetworkEnabled(),
        resilience = null,
        maxRetries = 1,
        retryDelayMs = 400,
    } = {}) {
        const vid = extractYouTubeVideoId(input);
        if (!vid) { return { ok: false, error: "Invalid YouTube URL or video ID." }; }
        const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(vid)}`;
        const runtime = pickRuntime(fetchImpl, resilience);
        const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`;
        const res = await fetchJsonResilient({
            provider: "youtube",
            url: oembedUrl,
            cacheKey: `yt:oembed:${vid}`,
            fetchImpl,
            timeoutMs,
            maxRetries,
            retryDelayMs,
            runtime,
            allowNetwork,
        });
        if (!res.ok) {
            return {
                ok: false,
                offline: Boolean(res.offline),
                skippedNetwork: Boolean(res.skippedNetwork),
                rateLimited: Boolean(res.rateLimited),
                circuitOpen: Boolean(res.circuitOpen),
                videoId: vid,
                url: watchUrl,
                error: res.error || "YouTube metadata unavailable.",
            };
        }
        return {
            ok: true,
            cached: Boolean(res.cached),
            stale: Boolean(res.stale),
            videoId: vid,
            url: watchUrl,
            title: String(res.data?.title || "").trim(),
            authorName: String(res.data?.author_name || "").trim(),
            siteName: String(res.data?.provider_name || "YouTube").trim(),
            thumbnailUrl: forceHttps(res.data?.thumbnail_url),
        };
    }

    async function fetchOpenGraphPreview(targetUrl, {
        proxyUrl = "",
        fetchImpl = globalThis.fetch,
        timeoutMs = DEFAULT_TIMEOUT_MS,
        allowNetwork = true,
        resilience = null,
        maxRetries = 1,
        retryDelayMs = 400,
    } = {}) {
        const cleanProxy = String(proxyUrl || "").trim().replace(/\/+$/, "");
        const cleanTarget = String(targetUrl || "").trim();
        if (!cleanProxy) { return { ok: false, error: "No metadata proxy URL configured." }; }
        if (!isSafeHttpUrlNoCreds(cleanProxy)) {
            return { ok: false, error: "Proxy URL must be http:// or https:// without embedded credentials." };
        }
        if (!cleanTarget || !isSafeHttpUrlNoCreds(cleanTarget)) {
            return { ok: false, error: "Enter a valid http:// or https:// URL to fetch metadata." };
        }
        const runtime = pickRuntime(fetchImpl, resilience);
        const res = await fetchJsonResilient({
            provider: "og-preview",
            url: `${cleanProxy}/og-preview`,
            cacheKey: `og:${cleanTarget}`,
            fetchImpl,
            timeoutMs,
            maxRetries,
            retryDelayMs,
            runtime,
            allowNetwork,
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: cleanTarget }),
        });
        if (!res.ok || res.data?.ok === false) {
            return {
                ok: false,
                offline: Boolean(res.offline),
                rateLimited: Boolean(res.rateLimited),
                circuitOpen: Boolean(res.circuitOpen),
                error: res.data?.error || res.error || "Metadata preview failed.",
            };
        }
        return {
            ok: true,
            cached: Boolean(res.cached),
            stale: Boolean(res.stale),
            url: String(res.data?.url || cleanTarget),
            title: String(res.data?.title || "").trim(),
            description: String(res.data?.description || "").trim(),
            siteName: String(res.data?.siteName || "").trim(),
        };
    }

    async function fetchImdbShowPreview(input, {
        fetchImpl = globalThis.fetch,
        timeoutMs = DEFAULT_TIMEOUT_MS,
        allowNetwork = isNetworkEnabled(),
        resilience = null,
        maxRetries = 1,
        retryDelayMs = 400,
    } = {}) {
        const imdbId = extractImdbId(input);
        if (!imdbId) { return { ok: false, error: "Invalid IMDb title URL or ID." }; }
        const canonicalUrl = `https://www.imdb.com/title/${imdbId}/`;
        const runtime = pickRuntime(fetchImpl, resilience);
        const lookupUrl = `https://api.tvmaze.com/lookup/shows?imdb=${encodeURIComponent(imdbId)}`;
        const res = await fetchJsonResilient({
            provider: "tvmaze",
            url: lookupUrl,
            cacheKey: `tvm:imdb:${imdbId}`,
            fetchImpl,
            timeoutMs,
            maxRetries,
            retryDelayMs,
            runtime,
            allowNetwork,
        });
        if (!res.ok) {
            return {
                ok: false,
                offline: Boolean(res.offline),
                skippedNetwork: Boolean(res.skippedNetwork),
                rateLimited: Boolean(res.rateLimited),
                circuitOpen: Boolean(res.circuitOpen),
                imdbId,
                url: canonicalUrl,
                siteName: "IMDb",
                error: res.error || "IMDb lookup unavailable.",
            };
        }
        const mapped = mapTvMazeEntry({ show: res.data }, 0);
        if (!mapped) {
            return { ok: false, imdbId, url: canonicalUrl, siteName: "IMDb", error: "Show not found on TVmaze." };
        }
        return {
            ok: true,
            cached: Boolean(res.cached),
            stale: Boolean(res.stale),
            imdbId,
            ...mapped,
            url: canonicalUrl,
            siteName: mapped.siteName || "IMDb",
        };
    }

    async function fetchGoodreadsBookPreview(input, {
        fetchImpl = globalThis.fetch,
        timeoutMs = DEFAULT_TIMEOUT_MS,
        allowNetwork = isNetworkEnabled(),
        resilience = null,
        maxRetries = 1,
        retryDelayMs = 400,
    } = {}) {
        const raw = String(input || "").trim();
        const slugTitle = extractGoodreadsTitle(raw);
        if (!slugTitle) {
            return { ok: false, error: "Could not parse a book title from that Goodreads URL." };
        }
        const runtime = pickRuntime(fetchImpl, resilience);
        const searchUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(slugTitle)}&limit=1&fields=key,title,author_name,first_publish_year,subject,cover_i`;
        const res = await fetchJsonResilient({
            provider: "open-library",
            url: searchUrl,
            cacheKey: `ol:gr:${slugTitle.toLowerCase()}`,
            fetchImpl,
            timeoutMs,
            maxRetries,
            retryDelayMs,
            runtime,
            allowNetwork,
            /** @type {(d: any) => boolean} */
            isEmptyPayload: d => !Array.isArray(d?.docs) || d.docs.length === 0,
        });
        if (!res.ok) {
            return {
                ok: false,
                offline: Boolean(res.offline),
                skippedNetwork: Boolean(res.skippedNetwork),
                rateLimited: Boolean(res.rateLimited),
                circuitOpen: Boolean(res.circuitOpen),
                title: slugTitle,
                url: raw,
                siteName: "Goodreads",
                error: res.error || "Open Library lookup unavailable.",
            };
        }
        const doc = Array.isArray(res.data?.docs) ? res.data.docs[0] : null;
        const mapped = doc ? mapOpenLibraryDoc(doc, 0) : null;
        if (!mapped) {
            return { ok: false, title: slugTitle, url: raw, siteName: "Goodreads", error: "No Open Library match found." };
        }
        return {
            ok: true,
            cached: Boolean(res.cached),
            stale: Boolean(res.stale),
            ...mapped,
            url: raw,
            siteName: "Goodreads",
        };
    }

    return {
        fetchYouTubeOEmbed,
        fetchOpenGraphPreview,
        fetchImdbShowPreview,
        fetchGoodreadsBookPreview,
    };
}
