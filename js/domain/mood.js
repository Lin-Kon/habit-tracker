/* mood.js: Mood/energy logs, reflections summary, and personal likings (pure domain module). */

export const MOOD_MIN = 1;
export const MOOD_MAX = 5;

export const ENV_TAG_OPPOSITES = {
    hot: ["cold"],
    cold: ["hot"],
    calm: ["anxious"],
    anxious: ["calm"],
};

/** Toggle an environment/feeling tag while clearing any mutually exclusive opposite tag. */
export function toggleEnvTag(tags = [], tag = "") {
    const key = String(tag || "").trim().toLowerCase();
    if (!key) { return Array.isArray(tags) ? [...tags] : []; }
    const cur = new Set(Array.isArray(tags) ? tags.filter(Boolean) : []);
    if (cur.has(key)) {
        cur.delete(key);
    } else {
        for (const opp of ENV_TAG_OPPOSITES[key] || []) { cur.delete(opp); }
        cur.add(key);
    }
    return [...cur];
}

/** Return the selected opposite tag name blocking `tag`, or empty string if enabled. */
export function blockedByOppositeTag(tags = [], tag = "") {
    const key = String(tag || "").trim().toLowerCase();
    const cur = new Set(Array.isArray(tags) ? tags.filter(Boolean).map(t => String(t).trim().toLowerCase()) : []);
    if (cur.has(key)) { return ""; }
    for (const opp of ENV_TAG_OPPOSITES[key] || []) {
        if (cur.has(opp)) { return opp; }
    }
    return "";
}

const clampScale = v => Math.min(MOOD_MAX, Math.max(MOOD_MIN, Math.round(Number(v) || 3)));

/**
 * Create a normalized mood & energy check-in entry.
 */
export function logMoodEntry(entries = [], {
    date = new Date().toISOString().slice(0, 10),
    mood = 3,
    energy = 3,
    tags = [],
    note = "",
    recordCheckIn = true,
} = {}) {
    const tagsList = Array.isArray(tags) ? [...new Set(tags.map(t => String(t).trim()).filter(Boolean))] : [];
    const existing = Array.isArray(entries) ? entries.find(e => e && e.date === date) : null;
    const at = new Date().toISOString();
    const prevCheckIns = Array.isArray(existing?.checkIns) ? existing.checkIns : (existing && existing.mood != null ? [{
        at: existing.at || existing.date,
        mood: clampScale(existing.mood),
        energy: clampScale(existing.energy),
        tags: Array.isArray(existing.tags) ? existing.tags : [],
    }] : []);
    const checkIns = recordCheckIn
        ? [...prevCheckIns, { at, mood: clampScale(mood), energy: clampScale(energy), tags: tagsList }].slice(-20)
        : prevCheckIns;
    const cleanNote = note ? String(note).trim() : "";
    const preservedNote = existing?.note && typeof existing.note === "object"
        ? existing.note
        : String(existing?.note || "").trim();
    const entry = {
        id: existing?.id || `mood_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        date,
        at: recordCheckIn ? at : (existing?.at || at),
        createdAt: existing?.createdAt || at,
        updatedAt: at,
        mood: recordCheckIn ? clampScale(mood) : (existing?.mood ?? clampScale(mood)),
        energy: recordCheckIn ? clampScale(energy) : (existing?.energy ?? clampScale(energy)),
        tags: tagsList,
        note: cleanNote || preservedNote,
        checkIns,
    };
    const next = Array.isArray(entries) ? entries.filter(e => e && e.date !== date) : [];
    next.push(entry);
    next.sort((a, b) => a.date.localeCompare(b.date));
    return { entry, entries: next };
}

/**
 * Summarize mood and energy over the most recent `days` entries.
 */
export function summarizeMood(entries = [], days = 7) {
    if (!Array.isArray(entries) || entries.length === 0) {
        return { count: 0, avgMood: null, avgEnergy: null, lowDays: 0, topTags: [] };
    }
    const slice = entries.slice(-Math.max(1, days));
    const count = slice.length;
    const avgMood = Number((slice.reduce((s, e) => s + clampScale(e.mood), 0) / count).toFixed(2));
    const avgEnergy = Number((slice.reduce((s, e) => s + clampScale(e.energy), 0) / count).toFixed(2));
    const lowDays = slice.filter(e => clampScale(e.mood) <= 2 || clampScale(e.energy) <= 2).length;

    const tagCounts = {};
    for (const e of slice) {
        for (const t of e.tags || []) {
            tagCounts[t] = (tagCounts[t] || 0) + 1;
        }
    }
    const topTags = Object.entries(tagCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([tag, n]) => ({ tag, count: n }));

    return { count, avgMood, avgEnergy, lowDays, topTags };
}

const MAX_LIKING_PROMPT = 180;
const normalizeLikingMoods = moods => Array.isArray(moods)
    ? [...new Set(moods.map(m => Math.round(Number(m))).filter(m => Number.isFinite(m) && m >= MOOD_MIN && m <= MOOD_MAX))].sort((a, b) => a - b)
    : [];
const normalizeLikingTags = tags => Array.isArray(tags)
    ? [...new Set(tags.map(t => String(t || "").trim().toLowerCase().replace(/^#+/, "")).filter(Boolean))].slice(0, 16)
    : [];
const normalizeLikingPrompt = prompt => (typeof prompt === "string" ? prompt.trim().slice(0, MAX_LIKING_PROMPT) : "");

/**
 * Add or update a personal liking (interests, comforts, rewards, songs, places).
 * @param {any[]} [likings]
 * @param {{ id?: string, category?: string, label?: string, weight?: number, moods?: number[], tags?: string[], prompt?: string }} [opts]
 */
export function addLiking(likings = [], { id, category = "general", label, weight = 1, moods, tags, prompt } = {}) {
    if (!label || typeof label !== "string" || !label.trim()) {
        return { ok: false, error: "Liking label is required.", likings };
    }
    const now = new Date().toISOString();
    const targetId = id || `lk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const existing = Array.isArray(likings) ? likings.find(l => l && l.id === targetId) : null;
    const cleanMoods = moods !== undefined ? normalizeLikingMoods(moods) : normalizeLikingMoods(existing?.moods);
    const cleanTags = tags !== undefined ? normalizeLikingTags(tags) : normalizeLikingTags(existing?.tags);
    const cleanPrompt = prompt !== undefined ? normalizeLikingPrompt(prompt) : normalizeLikingPrompt(existing?.prompt);
    const clean = {
        id: targetId,
        category: String(category || "general").trim().toLowerCase(),
        label: label.trim(),
        weight: Math.max(1, Math.min(5, Math.round(Number(weight) || 1))),
        moods: cleanMoods,
        tags: cleanTags,
        prompt: cleanPrompt,
        helpedCount: Math.max(0, Math.round(Number(existing?.helpedCount) || 0)),
        lastUsedAt: typeof existing?.lastUsedAt === "string" ? existing.lastUsedAt : null,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
    };
    const next = Array.isArray(likings) ? [...likings.filter(l => l && l.id !== clean.id), clean] : [clean];
    return { ok: true, liking: clean, likings: next };
}

/**
 * Mark a personal liking as having helped right now (increments helpedCount and updates lastUsedAt).
 */
export function markLikingHelped(likings = [], id) {
    if (!id) { return { ok: false, error: "Liking id is required.", likings }; }
    const list = Array.isArray(likings) ? likings : [];
    const target = list.find(l => l && l.id === id);
    if (!target) { return { ok: false, error: "Liking not found.", likings: list }; }
    const now = new Date().toISOString();
    const updated = {
        ...target,
        helpedCount: Math.max(0, Math.round(Number(target.helpedCount) || 0)) + 1,
        lastUsedAt: now,
        updatedAt: now,
    };
    return { ok: true, liking: updated, likings: list.map(l => (l && l.id === id ? updated : l)) };
}

/**
 * Score and sort personal likings for a given mood (1-5) and active tags.
 * Falls back to general/comfort items, boosted by weight and helpedCount.
 */
export function matchLikingsForFeeling(likings = [], { mood = 3, tags = [] } = {}) {
    const list = Array.isArray(likings) ? likings.filter(l => l && typeof l.label === "string" && l.label.trim()) : [];
    if (!list.length) { return []; }
    const targetMood = clampScale(mood);
    const targetTags = new Set(normalizeLikingTags(tags));
    const scored = list.map(lk => {
        const lkMoods = normalizeLikingMoods(lk.moods);
        const lkTags = normalizeLikingTags(lk.tags);
        const cat = String(lk.category || "general").trim().toLowerCase();
        const weight = Math.max(1, Math.min(5, Math.round(Number(lk.weight) || 1)));
        const helped = Math.max(0, Math.round(Number(lk.helpedCount) || 0));

        let score = 0;
        if (lkMoods.length > 0) {
            score += lkMoods.includes(targetMood) ? 40 : -30;
        } else {
            score += 10;
        }
        const tagMatches = lkTags.filter(t => targetTags.has(t)).length;
        score += tagMatches * 25;

        if (cat === "comfort") {
            score += targetMood <= 2 ? 22 : 12;
        } else if (cat === "general" || cat === "music") {
            score += 4;
        }
        score += weight * 3 + Math.min(helped, 10) * 2;
        return { lk, score, weight, helped };
    });
    scored.sort((a, b) => (b.score - a.score) || (b.weight - a.weight) || (b.helped - a.helped) || String(a.lk.label).localeCompare(String(b.lk.label)));
    return scored.map(s => s.lk);
}

/**
 * Remove a personal liking by id.
 */
export function removeLiking(likings = [], id) {
    if (!id) { return { ok: false, error: "Liking id is required.", likings }; }
    const list = Array.isArray(likings) ? likings : [];
    const target = list.find(l => l && l.id === id);
    if (!target) { return { ok: false, error: "Liking not found.", likings: list }; }
    return { ok: true, liking: target, likings: list.filter(l => l && l.id !== id) };
}
