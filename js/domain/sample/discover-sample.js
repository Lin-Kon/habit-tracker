import { CATALOG_TYPES, cloneSampleDiscoverCatalog, normalizeCatalogItem, resolveHabitLink } from "../discover-catalog.js";
import { TODAY, addDays } from "../time-math.js";
import { BULK_DISCOVER_TUPLES } from "./discover-sample-bulk.js";

/* discover-sample.js: Sample generator for the Discover unified library
   (books, movies, shows, songs, hobbies, techniques, and wiki concepts).
   Populates detail notes, ratings, history logs, and optional habit/goal links
   so Library Detail pages and the system-wide Tag Hub have rich sample data. */

const EXTRA_DISCOVER_SAMPLES = [
    {
        id: "cat_book_design_everyday",
        type: "book",
        title: "The Design of Everyday Things",
        creator: "Don Norman",
        year: "2013",
        summary: "Why some tools feel intuitive and others create friction — useful for designing your environment.",
        notes: "Affordances and signifiers apply directly to habit cues: make the right action obvious.",
        tags: ["design", "psychology", "systems", "habits"],
        status: "planned",
        progress: "",
        rating: null,
        linkedHabitId: "",
        linkedGoalId: "",
        source: "sample",
    },
    {
        id: "cat_movie_past_lives",
        type: "movie",
        title: "Past Lives",
        creator: "Celine Song · 2023",
        year: "2023",
        summary: "Quiet meditation on timing, identity, and the paths we carry with us.",
        notes: "Gentle pacing and honest dialogue. Great evening watch when winding down.",
        tags: ["reflection", "story", "cinema", "calm"],
        status: "done",
        progress: "Watched",
        rating: 5,
        linkedHabitId: "",
        linkedGoalId: "",
        source: "sample",
        historyDays: [
            { offset: -9, progress: "Watched", note: "First watch — stayed quiet for 10 minutes after credits." },
        ],
    },
    {
        id: "cat_show_planet_earth",
        type: "show",
        title: "Planet Earth III",
        creator: "Nature Documentary",
        year: "2023",
        summary: "Slow, restorative episodes showcasing ecosystems and patience in nature.",
        notes: "One episode on Sunday evenings feels like a mental reset.",
        tags: ["nature", "calm", "documentary", "focus"],
        status: "ongoing",
        progress: "E2 / 8",
        rating: 5,
        linkedHabitId: "",
        linkedGoalId: "",
        source: "sample",
        historyDays: [
            { offset: -7, progress: "E1 / 8", note: "Watched Coasts episode after weekly review." },
            { offset: -2, progress: "E2 / 8", note: "Watched Ocean episode — incredible pacing." },
        ],
    },
    {
        id: "cat_song_nujabes_feather",
        type: "song",
        title: "Feather",
        creator: "Nujabes",
        year: "2005",
        summary: "Upbeat lo-fi hip-hop instrumental great for light movement or creative warmup.",
        notes: "My go-to track for the first 10 minutes of a desk session.",
        tags: ["music", "energy", "focus", "focused"],
        status: "ongoing",
        progress: "On rotation",
        rating: 5,
        linkedHabitId: "",
        linkedGoalId: "",
        source: "sample",
        historyDays: [
            { offset: -4, progress: "On rotation", note: "Played during morning warmup sprint." },
            { offset: 0, progress: "On rotation", note: "Helped settle into deep work quickly." },
        ],
    },
    {
        id: "cat_hobby_badminton",
        type: "hobby",
        title: "Evening badminton rally",
        creator: "Sport / Social",
        summary: "Low-stakes cardio and hand-eye play — easier to stick with alongside a friend.",
        tags: ["sport", "movement", "social", "energy"],
        status: "planned",
        progress: "",
        linkedHabitId: "",
        linkedGoalId: "",
        source: "sample",
        historyDays: [
            { offset: -8, progress: "First rally", note: "Played 30 minutes outdoors with a friend." },
        ],
    },
    {
        id: "cat_tech_feynman",
        type: "technique",
        title: "Feynman explanation check",
        creator: "Learning technique",
        summary: "Explain a concept in plain words to spot gaps before saving it to your Memory Palace.",
        notes: "Works best on a blank scratch card right after reading a chapter.",
        tags: ["learning", "memory", "clarity", "focus"],
        status: "ongoing",
        progress: "Using weekly",
        rating: 4,
        linkedHabitId: "",
        linkedGoalId: "",
        source: "sample",
        historyDays: [
            { offset: -3, progress: "Used once", note: "Summarized spaced repetition in 4 plain sentences." },
        ],
    },
    {
        id: "cat_wiki_flow_state",
        type: "wiki",
        title: "Flow state",
        creator: "Psychology concept",
        summary: "Deep absorption when a task's challenge balances your current skill level.",
        notes: "Reduce interruptions and pick one clear target before starting a 45-minute block.",
        tags: ["focus", "focused", "curiosity", "psychology"],
        status: "ongoing",
        progress: "Reviewed",
        rating: 4,
        linkedHabitId: "",
        linkedGoalId: "",
        source: "sample",
        historyDays: [
            { offset: -5, progress: "Read intro", note: "Added core idea: clear goals + immediate feedback." },
        ],
    },
];

const CORE_SAMPLE_ENRICHMENTS = {
    cat_book_atomic: {
        year: "2018",
        rating: 5,
        notes: "Focus on identity-based habits and making the 2-minute starting version effortless.",
        historyDays: [
            { offset: -6, progress: "Ch. 2", note: "Read 30 mins — took notes on cue-craving-response-reward." },
            { offset: -1, progress: "Ch. 4", note: "Read 30 mins before sleep." },
        ],
    },
    cat_show_chef_table: {
        year: "2015",
        rating: 4,
        notes: "Inspiring reminder that consistency turns small daily craft into mastery.",
        historyDays: [
            { offset: -10, progress: "S1 · E2", note: "Watched Dan Barber episode." },
            { offset: -3, progress: "S1 · E3", note: "Watched Francis Mallmann episode." },
        ],
    },
    cat_song_weightless: {
        year: "2011",
        rating: 4,
        historyDays: [
            { offset: -4, progress: "Evening wind-down", note: "Played before reading to settle down." },
        ],
    },
    cat_wiki_spaced_rep: {
        notes: "Pair with active recall and Memory Palace reviews every 1, 3, 7, and 21 days.",
        historyDays: [
            { offset: -6, progress: "Reviewed", note: "Mapped review intervals into weekly checklist." },
        ],
    },
};

function resolveGoalLink(item, goals = []) {
    if (!item || !Array.isArray(goals) || !goals.length) { return ""; }
    const words = (item.tags || []).map(t => String(t).toLowerCase()).filter(w => w.length >= 3);
    for (const g of goals) {
        if (!g || !g.id) { continue; }
        const hay = `${g.name || ""} ${g.desc || ""} ${g.why || ""}`.toLowerCase();
        if (words.some(w => hay.includes(w))) {
            return g.id;
        }
    }
    return "";
}

function expandHistory(historyDays, today) {
    if (!Array.isArray(historyDays) || !historyDays.length) { return []; }
    return historyDays
        .map((h, i) => ({
            id: `hist_sample_${i}_${Math.abs(h.offset || 0)}`,
            date: addDays(today, Number(h.offset) || 0),
            progress: h.progress || "",
            note: h.note || "",
        }))
        .sort((a, b) => b.date.localeCompare(a.date));
}

function expandBulkTuples() {
    const out = [];
    for (const [type, rows] of Object.entries(BULK_DISCOVER_TUPLES)) {
        rows.forEach((row, i) => {
            const [title, creator, year, status, progress, rating, tags, summary] = row;
            const historyDays = status === "done"
                ? [{ offset: -(12 + (i * 3) % 60), progress: progress || "Completed", note: `Finished ${title}.` }]
                : status === "ongoing"
                    ? [{ offset: -(1 + (i * 2) % 14), progress: progress || "In progress", note: `Recent session on ${title}.` }]
                    : [];
            out.push({
                id: `cat_bulk_${type}_${i + 1}`,
                type,
                title,
                creator,
                year,
                summary,
                notes: status === "done" ? `Core takeaway from ${title}: ${summary}` : "",
                tags,
                status,
                progress,
                rating,
                linkedHabitId: "",
                linkedGoalId: "",
                source: "sample",
                historyDays,
            });
        });
    }
    return out;
}

/**
 * Generate a full sample Discover library catalog covering every CATALOG_TYPES entry,
 * including 200+ curated items with notes, ratings, history logs, and optional habit/goal links.
 */
export function makeSampleDiscoverCatalog(habits = [], goals = [], today = TODAY()) {
    const seenTitles = new Set();
    const base = [...cloneSampleDiscoverCatalog(), ...EXTRA_DISCOVER_SAMPLES, ...expandBulkTuples()].filter(it => {
        const key = `${it.type}:${String(it.title || "").trim().toLowerCase()}`;
        if (seenTitles.has(key)) { return false; }
        seenTitles.add(key);
        return true;
    });
    return base.map((raw, idx) => {
        const extra = CORE_SAMPLE_ENRICHMENTS[raw.id] || {};
        const rawHistory = "historyDays" in raw ? raw.historyDays : null;
        const merged = {
            ...raw,
            ...extra,
            history: expandHistory(rawHistory || extra.historyDays, today),
        };
        const item = normalizeCatalogItem(merged, idx);
        if (!item) { return null; }
        if (!item.linkedHabitId && Array.isArray(habits) && habits.length) {
            const match = resolveHabitLink(item, habits);
            if (match.habit?.id) {
                item.linkedHabitId = match.habit.id;
            }
        }
        if (!item.linkedGoalId && Array.isArray(goals) && goals.length) {
            item.linkedGoalId = resolveGoalLink(item, goals);
        }
        return item;
    }).filter(Boolean);
}

/**
 * Return per-type counts for a sample catalog snapshot.
 */
export function summarizeSampleCatalogCounts(items = []) {
    const counts = Object.fromEntries(CATALOG_TYPES.map(t => [t.id, 0]));
    for (const it of items) {
        if (it && counts[it.type] !== undefined) { counts[it.type]++; }
    }
    return counts;
}
