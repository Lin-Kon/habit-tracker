/* discover-catalog.js: Pure domain module for the Discover unified library
   (books, movies, shows, songs, hobbies, techniques, and wiki concepts).
   Re-exports the canonical catalog schema from ./contracts/catalog-schema.js and adds
   Discover-specific detail profiles, platform detection, habit linking, and taste cues. */

import {
    CATALOG_STATUSES,
    CATALOG_TYPES,
    CATALOG_VERSION,
    SAMPLE_DISCOVER_CATALOG,
    VALID_CATALOG_TYPE_IDS,
    catalogTypeMeta,
    normalizeCatalogItem,
    normalizeDiscoverCatalog,
    normalizeHistoryEntry,
} from "./contracts/catalog-schema.js";

export {
    CATALOG_STATUSES,
    CATALOG_TYPES,
    CATALOG_VERSION,
    SAMPLE_DISCOVER_CATALOG,
    catalogTypeMeta,
    normalizeCatalogItem,
    normalizeDiscoverCatalog,
    normalizeHistoryEntry,
};

const DETAIL_PROFILE_BY_TYPE = Object.freeze({
    book: {
        kindGroup: "book",
        creatorLabel: "Author",
        progressPlaceholder: "e.g. Ch. 4 · p. 112",
        notesLabel: "Takeaways & highlights",
        notesPlaceholder: "Key ideas, favorite quotes, reflections…",
        historyLabel: "Reading log",
        historyAction: "Log session",
        historyPlaceholder: "e.g. Read 30 mins, finished Ch. 4",
    },
    movie: {
        kindGroup: "media",
        creatorLabel: "Director / Studio",
        progressPlaceholder: "e.g. 1:12:40 or Rewatch #2",
        notesLabel: "Review & notes",
        notesPlaceholder: "What stood out, mood, who to recommend to…",
        historyLabel: "Watch history",
        historyAction: "Log watch",
        historyPlaceholder: "e.g. Watched first time with family",
    },
    show: {
        kindGroup: "media",
        creatorLabel: "Creator / Network",
        progressPlaceholder: "e.g. S1 · E3",
        notesLabel: "Notes & impressions",
        notesPlaceholder: "Favorite episodes, themes, takeaways…",
        historyLabel: "Watch history",
        historyAction: "Log episode",
        historyPlaceholder: "e.g. Finished S1 E3",
    },
    song: {
        kindGroup: "media",
        creatorLabel: "Artist",
        progressPlaceholder: "e.g. On repeat / playlist",
        notesLabel: "Notes & vibe",
        notesPlaceholder: "Best for focus, winding down, workout…",
        historyLabel: "Listen history",
        historyAction: "Log listen",
        historyPlaceholder: "e.g. Played during evening walk",
    },
    hobby: {
        kindGroup: "text",
        creatorLabel: "Area / Setting",
        progressPlaceholder: "e.g. Week 2 · Basics",
        notesLabel: "Notes & ideas",
        notesPlaceholder: "Materials, tips, next step to try…",
        historyLabel: "Practice log",
        historyAction: "Log practice",
        historyPlaceholder: "e.g. Potted mint & basil",
    },
    technique: {
        kindGroup: "text",
        creatorLabel: "Source / Domain",
        progressPlaceholder: "e.g. Trying this week",
        notesLabel: "Key takeaways",
        notesPlaceholder: "How it works and when you'll use it…",
        historyLabel: "Use & review log",
        historyAction: "Log entry",
        historyPlaceholder: "e.g. Used before starting deep work",
    },
    wiki: {
        kindGroup: "text",
        creatorLabel: "Topic / Source",
        progressPlaceholder: "e.g. Read intro / Reviewed",
        notesLabel: "Summary & key takeaways",
        notesPlaceholder: "Main ideas in your own words…",
        historyLabel: "Study & review log",
        historyAction: "Log review",
        historyPlaceholder: "e.g. Re-read section on intervals",
    },
    person: {
        kindGroup: "text",
        creatorLabel: "Tradition / Era",
        progressPlaceholder: "e.g. Studying core works",
        notesLabel: "Core ideas, strategy & lessons",
        notesPlaceholder: "Mental models, tactics, quotes, and where they apply in real life…",
        historyLabel: "Study & application log",
        historyAction: "Log application",
        historyPlaceholder: "e.g. Applied restraint before replying in a meeting",
    },
});

export function catalogDetailProfile(typeId) {
    return DETAIL_PROFILE_BY_TYPE[typeId] || DETAIL_PROFILE_BY_TYPE.wiki;
}

const PLATFORM_HOST_RULES = Object.freeze([
    { match: ["youtube.com", "youtu.be", "youtube-nocookie.com"], id: "youtube", label: "YouTube" },
    { match: ["imdb.com"], id: "imdb", label: "IMDb" },
    { match: ["goodreads.com"], id: "goodreads", label: "Goodreads" },
    { match: ["openlibrary.org"], id: "open-library", label: "Open Library" },
    { match: ["wikipedia.org"], id: "wikipedia", label: "Wikipedia" },
    { match: ["wikidata.org"], id: "wikidata", label: "Wikidata" },
    { match: ["tvmaze.com"], id: "tvmaze", label: "TVmaze" },
    { match: ["spotify.com"], id: "spotify", label: "Spotify" },
    { match: ["music.apple.com"], id: "apple-music", label: "Apple Music" },
    { match: ["soundcloud.com"], id: "soundcloud", label: "SoundCloud" },
    { match: ["letterboxd.com"], id: "letterboxd", label: "Letterboxd" },
    { match: ["reddit.com"], id: "reddit", label: "Reddit" },
    { match: ["github.com"], id: "github", label: "GitHub" },
    { match: ["medium.com"], id: "medium", label: "Medium" },
    { match: ["substack.com"], id: "substack", label: "Substack" },
]);

function slugPlatformId(label) {
    return String(label || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "local";
}

export function detectPlatformFromUrl(rawUrl) {
    const s = String(rawUrl || "").trim();
    if (!s) { return { id: "", label: "" }; }
    let host = "";
    try {
        host = new URL(s).hostname.toLowerCase().replace(/^(?:www|m)\./, "");
    } catch {
        return { id: "", label: "" };
    }
    for (const rule of PLATFORM_HOST_RULES) {
        if (rule.match.some(m => host === m || host.endsWith(`.${m}`))) {
            return { id: rule.id, label: rule.label };
        }
    }
    return { id: slugPlatformId(host), label: host };
}

export function detectPlatform(item) {
    if (!item || typeof item !== "object") { return { id: "local", label: "Local" }; }
    if (item.videoId) { return { id: "youtube", label: "YouTube" }; }
    const fromUrl = detectPlatformFromUrl(item.url);
    if (fromUrl.id) { return fromUrl; }
    const site = String(item.siteName || "").trim();
    if (site) { return { id: slugPlatformId(site), label: site }; }
    return { id: "local", label: "Local" };
}

export function cloneSampleDiscoverCatalog() {
    return SAMPLE_DISCOVER_CATALOG.map(it => ({ ...it, tags: [...it.tags] }));
}

export function buildDiscoverCatalogEntry(input = {}, existingIds = new Set()) {
    const title = String(input.title || "").trim();
    if (!title) { return { ok: false, error: "Title is required." }; }
    const type = VALID_CATALOG_TYPE_IDS.has(input.type) ? input.type : "book";
    let id = `cat_${type}_${Math.random().toString(36).slice(2, 8)}`;
    while (existingIds.has(id)) {
        id = `cat_${type}_${Math.random().toString(36).slice(2, 8)}`;
    }
    const item = normalizeCatalogItem({
        ...input,
        id,
        type,
        source: input.source || "admin",
    });
    if (!item) { return { ok: false, error: "Invalid catalog item." }; }
    return { ok: true, item };
}

/**
 * Find the explicitly linked habit for a catalog item, or suggest the best
 * matching active habit by title/category keywords (returns { habit, explicit }).
 */
export function resolveHabitLink(item, habits = []) {
    const active = (habits || []).filter(h => h && h.type !== "group" && !h.archived && !h.arch);
    if (!item || !active.length) { return { habit: null, explicit: false }; }
    if (item.linkedHabitId) {
        const found = active.find(h => h.id === item.linkedHabitId);
        if (found) { return { habit: found, explicit: true }; }
    }
    const meta = catalogTypeMeta(item.type);
    const words = new Set([
        ...meta.habitKeywords,
        ...(item.tags || []).map(t => String(t).toLowerCase()),
    ]);
    for (const h of active) {
        const hay = `${h.name || ""} ${h.title || ""} ${h.cat || ""}`.toLowerCase();
        for (const w of words) {
            if (w.length >= 3 && hay.includes(w)) {
                return { habit: h, explicit: false };
            }
        }
    }
    return { habit: null, explicit: false };
}

/**
 * Derive tentative, user-correctable taste & theme patterns across the Discover
 * library (books, movies, shows, songs, hobbies, techniques, wiki) and linked habits.
 * Never makes definitive personality claims.
 */
export function analyzeDiscoverTaste(catalog = [], habits = []) {
    const items = Array.isArray(catalog) ? catalog.filter(Boolean) : [];
    const activeHabits = (habits || []).filter(h => h && h.type !== "group" && !h.archived && !h.arch);
    const tagWeights = new Map();
    const typeCounts = new Map();
    let linkedCount = 0;
    let ongoingCount = 0;
    let doneCount = 0;

    for (const it of items) {
        typeCounts.set(it.type, (typeCounts.get(it.type) || 0) + 1);
        const weight = it.status === "ongoing" ? 2 : it.status === "done" ? 1.5 : 1;
        if (it.status === "ongoing") { ongoingCount++; }
        if (it.status === "done") { doneCount++; }
        if (it.linkedHabitId && activeHabits.some(h => h.id === it.linkedHabitId)) {
            linkedCount++;
        }
        for (const rawTag of it.tags || []) {
            const tag = String(rawTag || "").trim().toLowerCase();
            if (!tag) { continue; }
            tagWeights.set(tag, (tagWeights.get(tag) || 0) + weight);
        }
    }

    const topThemes = [...tagWeights.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 5)
        .map(([tag, score]) => ({ tag, score: Math.round(score * 10) / 10 }));

    const topTypes = [...typeCounts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([type, count]) => ({ type, label: catalogTypeMeta(type).label, count }));

    const summary = !items.length
        ? "Add items to your Discover library to surface tentative taste patterns."
        : topThemes.length
            ? `Across ${items.length} library items, recurring themes include ${topThemes.slice(0, 3).map(t => t.tag).join(", ")}. Treat these as tentative cues you can revise anytime.`
            : `You have ${items.length} library items saved. Add tags to spot recurring themes over time.`;

    return {
        totalItems: items.length,
        ongoingCount,
        doneCount,
        linkedCount,
        topThemes,
        topTypes,
        summary,
    };
}
