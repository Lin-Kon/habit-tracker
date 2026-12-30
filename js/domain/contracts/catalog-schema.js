/* catalog-schema.js: Canonical published contract for Discover library item schemas,
   type metadata, status enums, and strict normalizers.
   Pure, browser-free domain contract — must never import from feature modules. */

export const CATALOG_VERSION = 1;

export const CATALOG_TYPES = Object.freeze([
    { id: "book", label: "Books", singular: "Book", habitKeywords: ["read", "book", "page", "novel", "study"] },
    { id: "movie", label: "Movies", singular: "Movie", habitKeywords: ["movie", "film", "cinema", "watch"] },
    { id: "show", label: "Shows", singular: "Show", habitKeywords: ["show", "series", "episode", "watch", "tv"] },
    { id: "song", label: "Songs", singular: "Song", habitKeywords: ["music", "song", "listen", "audio", "playlist"] },
    { id: "hobby", label: "Hobbies", singular: "Hobby", habitKeywords: ["hobby", "garden", "sport", "walk", "run", "draw", "cook", "guitar"] },
    { id: "technique", label: "Techniques", singular: "Technique", habitKeywords: ["focus", "habit", "breath", "journal", "plan", "learn"] },
    { id: "wiki", label: "Wiki", singular: "Wiki", habitKeywords: ["learn", "study", "wiki", "read", "research"] },
    { id: "person", label: "People", singular: "Person", habitKeywords: ["learn", "study", "read", "philosophy", "strategy", "psychology", "think"] },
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
    {
        id: "cat_person_sun_tzu",
        type: "person",
        title: "Sun Tzu",
        creator: "Classical Chinese strategy",
        summary: "Prevailing through preparation, leverage, and restraint—winning conflicts without unnecessary war.",
        tags: ["strategy", "philosophy", "chinese", "conflict"],
        status: "planned",
        progress: "",
        linkedHabitId: "",
        source: "sample",
    },
    {
        id: "cat_person_epictetus",
        type: "person",
        title: "Epictetus",
        creator: "Stoic philosophy",
        summary: "Focus energy strictly on what is within your control—your judgment, choices, and composure.",
        tags: ["stoicism", "philosophy", "composure", "listening"],
        status: "planned",
        progress: "",
        linkedHabitId: "",
        source: "sample",
    },
    {
        id: "cat_person_kahneman",
        type: "person",
        title: "Daniel Kahneman",
        creator: "Behavioral psychology",
        summary: "Separates fast intuitive shortcuts (System 1) from deliberate reasoning (System 2) to catch blind spots.",
        tags: ["psychology", "thinking", "bias", "decision"],
        status: "planned",
        progress: "",
        linkedHabitId: "",
        source: "sample",
    },
]);

export const VALID_CATALOG_TYPE_IDS = new Set(CATALOG_TYPES.map(t => t.id));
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

/** Return metadata for a catalog item type (defaults to `book`). */
export function catalogTypeMeta(typeId) {
    return CATALOG_TYPES.find(t => t.id === typeId) || CATALOG_TYPES[0];
}

/** Normalize a single catalog item progress/history entry. */
export function normalizeHistoryEntry(raw, fallbackIdx = 0) {
    if (!raw || typeof raw !== "object") { return null; }
    const note = String(raw.note || "").trim().slice(0, 300);
    const progress = String(raw.progress || "").trim().slice(0, 60);
    if (!note && !progress) { return null; }
    const date = normalizeAddedAt(raw.date) || "";
    const id = String(raw.id || `hist_${fallbackIdx}_${Date.now().toString(36)}`);
    return { id, date, note, progress };
}

/** Normalize a single Discover catalog item into the canonical schema. */
export function normalizeCatalogItem(raw, fallbackIdx = 0) {
    if (!raw || typeof raw !== "object") { return null; }
    const title = String(raw.title || "").trim();
    if (!title) { return null; }
    const type = VALID_CATALOG_TYPE_IDS.has(raw.type) ? raw.type : "book";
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

/** Normalize a catalog array, falling back to the sample catalog when absent. */
export function normalizeDiscoverCatalog(raw) {
    const src = Array.isArray(raw) ? raw : SAMPLE_DISCOVER_CATALOG;
    return src.map((it, idx) => normalizeCatalogItem(it, idx)).filter(Boolean);
}
