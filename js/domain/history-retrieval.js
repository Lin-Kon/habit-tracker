/* history-retrieval.js: Retrieve relevant user-approved Life OS history for AI questions (AI-003).
   Pure, browser-free domain module. Strictly respects account shareSlices via filterSharedContext()
   and never includes locked vault notes. */

import { filterSharedContext, normalizeAccountState } from "./account-rules.js";

const STOP_WORDS = new Set([
    "the", "and", "for", "that", "this", "with", "have", "from", "what", "how",
    "when", "where", "why", "did", "does", "are", "was", "were", "about", "your",
    "you", "can", "could", "should", "would", "into", "over", "some", "more",
]);

function tokenize(query) {
    return [...new Set(
        String(query || "")
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, " ")
            .split(/\s+/)
            .filter(w => w.length >= 2 && !STOP_WORDS.has(w))
    )];
}

function scoreText(text, tokens) {
    if (!text || !tokens.length) { return 0; }
    const lower = String(text).toLowerCase();
    let score = 0;
    for (const token of tokens) {
        if (lower.includes(token)) { score += 1; }
    }
    return score;
}

/**
 * Format a concise human-readable summary of which approved history informed a response.
 */
export function formatEvidenceSummary({ items = [], includedSlices = [], excludedVaultNotes = true } = {}) {
    if (!items.length) {
        const note = excludedVaultNotes ? " Locked vault notes were excluded." : "";
        return `No matching user-approved history records found.${note}`;
    }
    const counts = new Map();
    for (const item of items) {
        counts.set(item.slice, (counts.get(item.slice) || 0) + 1);
    }
    const parts = [...counts.entries()].map(([slice, n]) => `${n} ${slice}`);
    const scope = includedSlices.length ? ` (approved slices: ${includedSlices.join(", ")})` : "";
    const vaultNote = excludedVaultNotes ? " Locked vault notes excluded." : "";
    return `Informed by ${items.length} record${items.length === 1 ? "" : "s"}: ${parts.join(", ")}${scope}.${vaultNote}`;
}

/**
 * Retrieve relevant user-approved history records matching `query`,
 * along with an evidence summary explaining what informed the result.
 */
export function retrieveRelevantHistory(query, srcState, { vaultLocked = true, limit = 8 } = {}) {
    const acct = normalizeAccountState(srcState?.account);
    const slices = acct.shareSlices;
    const includedSlices = ["habits", "goals", "mood", "reflections"]
        .filter(s => slices[s] && (s !== "reflections" || !vaultLocked));
    const shared = filterSharedContext(srcState, { vaultLocked });
    const tokens = tokenize(query);
    const candidates = [];

    for (const h of shared.habits || []) {
        const text = [h.name, h.desc].filter(Boolean).join(" ");
        const score = scoreText(text, tokens);
        if (score > 0 || !tokens.length) {
            candidates.push({
                slice: "habits",
                id: h.id || h.name,
                label: h.name || "Habit",
                excerpt: String(h.desc || h.name || "").slice(0, 140),
                score: tokens.length ? score : 0.1,
            });
        }
    }

    for (const g of shared.goals || []) {
        const objNames = Array.isArray(g.obj) ? g.obj.map(o => o.name).join(" ") : "";
        const text = [g.name, g.desc, objNames].filter(Boolean).join(" ");
        const score = scoreText(text, tokens);
        if (score > 0 || !tokens.length) {
            candidates.push({
                slice: "goals",
                id: g.id || g.name,
                label: g.name || "Goal",
                excerpt: String(g.desc || g.name || "").slice(0, 140),
                score: tokens.length ? score : 0.1,
            });
        }
    }

    const moodEntries = Array.isArray(shared.mood) ? shared.mood : [];
    for (const m of moodEntries) {
        if (!m || typeof m !== "object") { continue; }
        const tags = Array.isArray(m.tags) ? m.tags.join(" ") : "";
        const safeNote = typeof m.note === "string" ? m.note : "";
        const text = [m.date, tags, safeNote].filter(Boolean).join(" ");
        const score = scoreText(text, tokens);
        if (score > 0) {
            candidates.push({
                slice: "mood",
                id: m.date || "mood",
                label: `Mood check-in (${m.date || "undated"})`,
                excerpt: `mood ${m.mood ?? "?"}/5, energy ${m.energy ?? "?"}/5${tags ? ` · ${tags}` : ""}`,
                score,
            });
        }
    }

    if (shared.reflections && typeof shared.reflections === "object") {
        for (const [date, val] of Object.entries(shared.reflections)) {
            const text = typeof val === "string" ? val : JSON.stringify(val);
            const score = scoreText(`${date} ${text}`, tokens);
            if (score > 0) {
                candidates.push({
                    slice: "reflections",
                    id: date,
                    label: `Reflection (${date})`,
                    excerpt: String(text).slice(0, 140),
                    score,
                });
            }
        }
    }

    candidates.sort((a, b) => b.score - a.score);
    const items = candidates.slice(0, Math.max(1, limit));
    const excludedVaultNotes = Boolean(vaultLocked);
    return {
        query: String(query || ""),
        items,
        includedSlices,
        excludedVaultNotes,
        evidenceSummary: formatEvidenceSummary({ items, includedSlices, excludedVaultNotes }),
    };
}
