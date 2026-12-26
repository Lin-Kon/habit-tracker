/* knowledge-retrieval.js: Rank saved Knowledge Bank items for Coach guidance.
   Pure, read-only domain module — never writes tasks, plans, or learning records. */

/** @type {Array<[string, (item: any) => string]>} */
const SEARCH_FIELDS = [
    ["title", item => item.title],
    ["summary", item => item.summary],
    ["notes", item => (typeof item.notes === "string" ? item.notes : "")],
    ["source", item => item.source],
    ["platform", item => item.platform],
    ["domain", item => item.domain],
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
    const activeGoalIds = options?.activeGoalIds instanceof Set
        ? options.activeGoalIds
        : new Set(Array.isArray(options?.activeGoalIds) ? options.activeGoalIds : []);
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
            const appCount = Array.isArray(item.applications) ? item.applications.length : (item.appliedAt ? 1 : 0);
            const applied = appCount > 0 || Boolean(item.appliedAt);
            const recallCount = Math.max(0, Number(item.recallCount) || 0);
            const goalAligned = Boolean(item.goalId && activeGoalIds.has(item.goalId));

            const evidenceBoost = (applied ? Math.min(3, Math.max(1, appCount)) : 0)
                + (recallCount > 0 ? 1 : 0)
                + (goalAligned ? 1 : 0);

            const score = terms.length === 0
                ? (applied ? Math.min(3, Math.max(1, appCount)) : 0)
                : (termScore > 0 ? termScore * 2 + evidenceBoost : 0);

            const parts = [];
            if (matchedFields.length) {
                parts.push(`Matches ${formatMatchedFields(matchedFields)}`);
            }
            if (applied) {
                parts.push(matchedFields.length ? "you have applied this before" : "You have applied this before");
            }
            if (recallCount > 0 && matchedFields.length) {
                parts.push(`recalled ${recallCount}×`);
            }
            if (goalAligned && matchedFields.length) {
                parts.push("linked to an active goal");
            }
            const reason = parts.length ? `${parts.join("; ")}.` : "Saved for future review.";

            return { item, score, matchedFields, applied, recallCount, goalAligned, reason };
        })
        .filter(entry => entry.score > 0)
        .sort((a, b) => b.score - a.score || (b.applied ? 1 : 0) - (a.applied ? 1 : 0))
        .slice(0, maxItems);
}
