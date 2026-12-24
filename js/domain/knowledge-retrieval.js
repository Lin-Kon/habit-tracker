/* knowledge-retrieval.js: Rank saved Knowledge Bank items for Coach guidance.
   Pure, read-only domain module — never writes tasks, plans, or learning records. */

const SEARCH_FIELDS = [
    ["title", item => item.title],
    ["summary", item => item.summary],
    ["notes", item => item.notes],
    ["source", item => item.source],
    ["tags", item => (Array.isArray(item.tags) ? item.tags.join(" ") : "")],
];

function formatMatchedFields(fields) {
    if (fields.length <= 1) { return fields[0] || ""; }
    if (fields.length === 2) { return `${fields[0]} and ${fields[1]}`; }
    return `${fields.slice(0, -1).join(", ")}, and ${fields[fields.length - 1]}`;
}

export function findRelevantKnowledge(items = [], query = "", limit = 3, options = {}) {
    const terms = [...new Set(String(query || "").toLowerCase().split(/\s+/).filter(Boolean))];
    const dismissed = options?.dismissedIds instanceof Set
        ? options.dismissedIds
        : new Set(Array.isArray(options?.dismissedIds) ? options.dismissedIds : []);
    const safeItems = Array.isArray(items) ? items : [];
    const maxItems = Math.max(1, Number(limit) || 3);

    return safeItems
        .filter(item => item && !dismissed.has(item.id))
        .map(item => {
            const matchedFields = [];
            const matchedTerms = new Set();
            for (const [label, read] of SEARCH_FIELDS) {
                const text = String(read(item) || "").toLowerCase();
                if (!text) { continue; }
                const hits = terms.filter(term => text.includes(term));
                if (hits.length) {
                    matchedFields.push(label);
                    for (const term of hits) { matchedTerms.add(term); }
                }
            }
            const termScore = matchedTerms.size;
            const applied = Boolean(item.appliedAt);
            const score = terms.length === 0
                ? (applied ? 1 : 0)
                : (termScore > 0 ? termScore * 2 + (applied ? 1 : 0) : 0);

            const parts = [];
            if (matchedFields.length) {
                parts.push(`Matches ${formatMatchedFields(matchedFields)}`);
            }
            if (applied) {
                parts.push(matchedFields.length ? "you have applied this before" : "You have applied this before");
            }
            const reason = parts.length ? `${parts.join("; ")}.` : "Saved for future review.";

            return { item, score, matchedFields, applied, reason };
        })
        .filter(entry => entry.score > 0)
        .sort((a, b) => b.score - a.score || (b.applied ? 1 : 0) - (a.applied ? 1 : 0))
        .slice(0, maxItems);
}
