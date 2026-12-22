export function findRelevantKnowledge(items = [], query = "", limit = 3) {
    const terms = String(query || "").toLowerCase().split(/\s+/).filter(Boolean);
    return items.map(item => {
        const haystack = [item.title, item.summary, item.notes, item.source, ...(item.tags || [])].join(" ").toLowerCase();
        const matches = terms.filter(term => haystack.includes(term)).length;
        const applied = item.appliedAt ? 2 : 0;
        return { item, score: matches + applied, reason: matches ? "Matches the current words or topic." : applied ? "You have applied this before." : "Saved for future review." };
    }).filter(entry => entry.score > 0).sort((a, b) => b.score - a.score).slice(0, Math.max(1, limit));
}
