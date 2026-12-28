/* discover-catalog.js: Pure domain module for the Discover unified library
   (books, movies, shows, songs, hobbies, techniques, and wiki concepts).
   Starts as static-first sample catalogs editable in the Admin Console until
   external API adapters (books, movies/shows, wiki) ship behind infrastructure. */

export const CATALOG_VERSION = 1;

export const CATALOG_TYPES = Object.freeze([
    { id: "book", label: "Books", singular: "Book", habitKeywords: ["read", "book", "page", "novel", "study"] },
    { id: "movie", label: "Movies", singular: "Movie", habitKeywords: ["movie", "film", "cinema", "watch"] },
    { id: "show", label: "Shows", singular: "Show", habitKeywords: ["show", "series", "episode", "watch", "tv"] },
    { id: "song", label: "Songs", singular: "Song", habitKeywords: ["music", "song", "listen", "audio", "playlist"] },
    { id: "hobby", label: "Hobbies", singular: "Hobby", habitKeywords: ["hobby", "garden", "sport", "walk", "run", "draw", "cook", "guitar"] },
    { id: "technique", label: "Techniques", singular: "Technique", habitKeywords: ["focus", "habit", "breath", "journal", "plan", "learn"] },
    { id: "wiki", label: "Wiki", singular: "Wiki", habitKeywords: ["learn", "study", "wiki", "read", "research"] },
]);

export const CATALOG_STATUSES = Object.freeze([
    { id: "planned", label: "Planned" },
    { id: "ongoing", label: "Ongoing" },
    { id: "done", label: "Done" },
]);

export const SAMPLE_DISCOVER_CATALOG = Object.freeze([
    {
        id: "cat_book_atomic",
        type: "book",
        title: "Atomic Habits",
        creator: "James Clear",
        summary: "Practical framework for building small daily routines and removing friction.",
        tags: ["habits", "systems", "self-improvement"],
        status: "ongoing",
        progress: "Ch. 4",
        linkedHabitId: "",
        source: "sample",
    },
    {
        id: "cat_book_deep_work",
        type: "book",
        title: "Deep Work",
        creator: "Cal Newport",
        summary: "Rules for focused attention in a distracted world.",
        tags: ["focus", "reading", "attention"],
        status: "planned",
        progress: "",
        linkedHabitId: "",
        source: "sample",
    },
    {
        id: "cat_movie_secret_life",
        type: "movie",
        title: "The Secret Life of Walter Mitty",
        creator: "Ben Stiller · 2013",
        summary: "A quiet reflection on stepping outside routines and discovering curiosity.",
        tags: ["curiosity", "travel", "mindset"],
        status: "planned",
        progress: "",
        linkedHabitId: "",
        source: "sample",
    },
    {
        id: "cat_show_chef_table",
        type: "show",
        title: "Chef's Table",
        creator: "Documentary Series",
        summary: "Craft, patience, and how creators turn everyday rituals into art.",
        tags: ["craft", "cooking", "documentary"],
        status: "ongoing",
        progress: "S1 · E3",
        linkedHabitId: "",
        source: "sample",
    },
    {
        id: "cat_song_weightless",
        type: "song",
        title: "Weightless",
        creator: "Marconi Union",
        summary: "Calm ambient track designed for winding down or quiet focus.",
        tags: ["calm", "focus", "sleep"],
        status: "planned",
        progress: "",
        linkedHabitId: "",
        source: "sample",
    },
    {
        id: "cat_hobby_balcony_garden",
        type: "hobby",
        title: "Balcony herb gardening",
        creator: "Outdoor / Hands-on",
        summary: "Start with one easy pot (mint, basil, or coriander) and notice daily growth.",
        tags: ["gardening", "nature", "calm"],
        status: "planned",
        progress: "",
        linkedHabitId: "",
        source: "sample",
    },
    {
        id: "cat_tech_two_min",
        type: "technique",
        title: "Two-minute starter rule",
        creator: "Behavior design",
        summary: "Shrink any habit down to its first two minutes so starting feels effortless.",
        tags: ["habits", "starting", "friction"],
        status: "planned",
        progress: "",
        linkedHabitId: "",
        source: "sample",
    },
    {
        id: "cat_wiki_spaced_rep",
        type: "wiki",
        title: "Spaced repetition",
        creator: "Cognitive science concept",
        summary: "Reviewing ideas at gradually widening intervals to strengthen long-term recall.",
        tags: ["memory", "learning", "palace"],
        status: "planned",
        progress: "",
        linkedHabitId: "",
        source: "sample",
    },
]);

const VALID_TYPE_IDS = new Set(CATALOG_TYPES.map(t => t.id));
const VALID_STATUS_IDS = new Set(CATALOG_STATUSES.map(s => s.id));
const YT_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

function normalizeHttpUrl(raw) {
    const s = String(raw || "").trim();
    if (!s) { return ""; }
    try {
        const parsed = new URL(s);
        if (parsed.protocol === "https:" || parsed.protocol === "http:") {
            return parsed.href.slice(0, 500);
        }
    } catch { /* invalid URL */ }
    return "";
}

function normalizeHttpsUrl(raw) {
    const s = String(raw || "").trim();
    if (!s) { return ""; }
    try {
        const parsed = new URL(s);
        if (parsed.protocol === "https:") {
            return parsed.href.slice(0, 500);
        }
    } catch { /* invalid URL */ }
    return "";
}

function normalizeVideoId(raw) {
    const s = String(raw || "").trim();
    return YT_VIDEO_ID_RE.test(s) ? s : "";
}

function normalizeRating(raw) {
    if (raw === null || raw === undefined || raw === "") { return null; }
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1 || n > 5) { return null; }
    return n;
}

function normalizeAddedAt(raw) {
    const s = String(raw || "").trim();
    if (!s) { return ""; }
    if (!/^\d{4}-\d{2}-\d{2}/.test(s)) { return ""; }
    const t = Date.parse(s);
    return Number.isNaN(t) ? "" : s.slice(0, 40);
}

export function catalogTypeMeta(typeId) {
    return CATALOG_TYPES.find(t => t.id === typeId) || CATALOG_TYPES[0];
}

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
});

export function catalogDetailProfile(typeId) {
    return DETAIL_PROFILE_BY_TYPE[typeId] || DETAIL_PROFILE_BY_TYPE.wiki;
}

export function normalizeHistoryEntry(raw, fallbackIdx = 0) {
    if (!raw || typeof raw !== "object") { return null; }
    const note = String(raw.note || "").trim().slice(0, 300);
    const progress = String(raw.progress || "").trim().slice(0, 60);
    if (!note && !progress) { return null; }
    const date = normalizeAddedAt(raw.date) || "";
    const id = String(raw.id || `hist_${fallbackIdx}_${Date.now().toString(36)}`);
    return { id, date, note, progress };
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

export function normalizeCatalogItem(raw, fallbackIdx = 0) {
    if (!raw || typeof raw !== "object") { return null; }
    const title = String(raw.title || "").trim();
    if (!title) { return null; }
    const type = VALID_TYPE_IDS.has(raw.type) ? raw.type : "book";
    const status = VALID_STATUS_IDS.has(raw.status) ? raw.status : "planned";
    const tags = Array.isArray(raw.tags)
        ? raw.tags.map(t => String(t || "").trim()).filter(Boolean).slice(0, 8)
        : String(raw.tags || "").split(",").map(t => t.trim()).filter(Boolean).slice(0, 8);
    return {
        id: String(raw.id || `cat_${type}_${fallbackIdx}_${Date.now()}`),
        type,
        title: title.slice(0, 120),
        creator: String(raw.creator || "").trim().slice(0, 120),
        summary: String(raw.summary || "").trim().slice(0, 400),
        tags,
        status,
        progress: String(raw.progress || "").trim().slice(0, 60),
        linkedHabitId: String(raw.linkedHabitId || "").trim(),
        linkedGoalId: String(raw.linkedGoalId || "").trim(),
        source: raw.source === "admin" || raw.source === "api" ? raw.source : "sample",
        url: normalizeHttpUrl(raw.url),
        thumbnailUrl: normalizeHttpsUrl(raw.thumbnailUrl),
        videoId: normalizeVideoId(raw.videoId),
        year: String(raw.year ?? "").trim().slice(0, 12),
        siteName: String(raw.siteName || "").trim().slice(0, 80),
        rating: normalizeRating(raw.rating),
        notes: String(raw.notes || "").trim().slice(0, 800),
        addedAt: normalizeAddedAt(raw.addedAt),
        history: Array.isArray(raw.history)
            ? raw.history.map((e, i) => normalizeHistoryEntry(e, i)).filter(Boolean).slice(0, 100)
            : [],
    };
}

export function normalizeDiscoverCatalog(raw) {
    const src = Array.isArray(raw) ? raw : SAMPLE_DISCOVER_CATALOG;
    return src.map((it, idx) => normalizeCatalogItem(it, idx)).filter(Boolean);
}

export function cloneSampleDiscoverCatalog() {
    return SAMPLE_DISCOVER_CATALOG.map(it => ({ ...it, tags: [...it.tags] }));
}

export function buildDiscoverCatalogEntry(input = {}, existingIds = new Set()) {
    const title = String(input.title || "").trim();
    if (!title) { return { ok: false, error: "Title is required." }; }
    const type = VALID_TYPE_IDS.has(input.type) ? input.type : "book";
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
