/* mood.js: Mood/energy logs, reflections summary, and personal likings (pure domain module). */

export const MOOD_MIN = 1;
export const MOOD_MAX = 5;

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

/**
 * Add or update a personal liking (interests, comforts, rewards, songs, places).
 * @param {any[]} [likings]
 * @param {{ id?: string, category?: string, label?: string, weight?: number }} [opts]
 */
export function addLiking(likings = [], { id, category = "general", label, weight = 1 } = {}) {
    if (!label || typeof label !== "string" || !label.trim()) {
        return { ok: false, error: "Liking label is required.", likings };
    }
    const now = new Date().toISOString();
    const targetId = id || `lk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const existing = Array.isArray(likings) ? likings.find(l => l && l.id === targetId) : null;
    const clean = {
        id: targetId,
        category: String(category || "general").trim().toLowerCase(),
        label: label.trim(),
        weight: Math.max(1, Math.min(5, Math.round(Number(weight) || 1))),
        createdAt: existing?.createdAt || now,
        updatedAt: now,
    };
    const next = Array.isArray(likings) ? [...likings.filter(l => l && l.id !== clean.id), clean] : [clean];
    return { ok: true, liking: clean, likings: next };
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
