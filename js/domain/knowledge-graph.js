/* knowledge-graph.js: Build lightweight graph nodes, edges, and topic clusters
   for the Knowledge Bank & Memory Palace overview ("virtual brain").
   Pure, browser-free domain module. */

/**
 * Derive a Knowledge Bank item's lifecycle stage.
 */
export function getKnowledgeStage(item, locusById = null) {
    if (!item) { return "inbox"; }
    const hasApplied = Boolean(item.appliedAt) || (Array.isArray(item.applications) && item.applications.length > 0);
    if (hasApplied) { return "proven"; }
    if (item.palaceLink) {
        const locus = locusById ? locusById.get(item.palaceLink.locusId) : null;
        if (locus && (locus.reps || 0) >= 3) { return "mastered"; }
        return "memorizing";
    }
    return "inbox";
}

function addEdge(edges, edgeSet, source, target, kind) {
    if (!source || !target || source === target) { return; }
    const key = source < target ? `${source}|${target}|${kind}` : `${target}|${source}|${kind}`;
    if (edgeSet.has(key)) { return; }
    edgeSet.add(key);
    edges.push({ source, target, kind });
}

/**
 * Build a deterministic graph snapshot from Knowledge Bank items, goals, and memory palaces.
 * Returns { nodes, edges, topicClusters, stats }.
 */
export function buildKnowledgeGraph({
    knowledgeBank = [],
    goals = [],
    memoryPalaces = [],
    topicFilter = "",
    palaceFilter = "",
} = {}) {
    const items = Array.isArray(knowledgeBank) ? knowledgeBank.filter(Boolean) : [];
    const goalList = Array.isArray(goals) ? goals.filter(g => g && !g.archived) : [];
    const palaces = Array.isArray(memoryPalaces) ? memoryPalaces.filter(Boolean) : [];

    const locusById = new Map();
    const roomById = new Map();
    for (const palace of palaces) {
        for (const room of palace.rooms || []) {
            roomById.set(room.id, { ...room, palaceId: palace.id, palaceName: palace.name });
            for (const locus of room.loci || []) {
                locusById.set(locus.id, { ...locus, palaceId: palace.id, roomId: room.id, roomName: room.name });
            }
        }
    }

    const palaceId = String(palaceFilter || "").trim();
    const scopedItems = palaceId
        ? items.filter(item => {
            if (!item?.palaceLink) { return false; }
            if (item.palaceLink.palaceId === palaceId) { return true; }
            if (item.palaceLink.roomId && roomById.get(item.palaceLink.roomId)?.palaceId === palaceId) { return true; }
            if (item.palaceLink.locusId && locusById.get(item.palaceLink.locusId)?.palaceId === palaceId) { return true; }
            return false;
        })
        : items;

    const filter = String(topicFilter || "").trim().toLowerCase();
    const visibleItems = filter
        ? scopedItems.filter(item => {
            const tags = Array.isArray(item.tags) ? item.tags.map(t => String(t).toLowerCase()) : [];
            return tags.includes(filter) || String(item.platform || "").toLowerCase() === filter;
        })
        : scopedItems;

    const visibleIds = new Set(visibleItems.map(item => item.id));
    const nodes = [];
    const nodeIds = new Set();
    const edges = [];
    const edgeSet = new Set();
    const tagCounts = new Map();

    const ensureNode = node => {
        if (!node || !node.id || nodeIds.has(node.id)) { return; }
        nodeIds.add(node.id);
        nodes.push(node);
    };

    for (const item of visibleItems) {
        const stage = getKnowledgeStage(item, locusById);
        const appCount = Array.isArray(item.applications) ? item.applications.length : (item.appliedAt ? 1 : 0);
        const recallCount = Number(item.recallCount) || 0;
        const weight = 1 + recallCount + appCount * 2;

        ensureNode({
            id: item.id,
            type: item.kind || (item.url ? "link" : "idea"),
            label: item.title,
            stage,
            platform: item.platform || null,
            weight,
            recallCount,
            appCount,
        });

        for (const rawTag of Array.isArray(item.tags) ? item.tags : []) {
            const tag = String(rawTag || "").trim().toLowerCase();
            if (!tag) { continue; }
            const topicId = `topic:${tag}`;
            tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
            ensureNode({
                id: topicId,
                type: "topic",
                label: tag,
                weight: 1,
            });
            addEdge(edges, edgeSet, item.id, topicId, "tag");
        }

        for (const relId of Array.isArray(item.relatedIds) ? item.relatedIds : []) {
            if (visibleIds.has(relId)) {
                addEdge(edges, edgeSet, item.id, relId, "related");
            }
        }

        if (item.goalId) {
            const goal = goalList.find(g => g.id === item.goalId);
            const goalNodeId = `goal:${item.goalId}`;
            ensureNode({
                id: goalNodeId,
                type: "goal",
                label: goal ? (goal.title || goal.name || item.goalId) : item.goalId,
                weight: 2,
            });
            addEdge(edges, edgeSet, item.id, goalNodeId, "goal");
        }

        if (item.palaceLink?.roomId) {
            const room = roomById.get(item.palaceLink.roomId);
            const roomNodeId = `room:${item.palaceLink.roomId}`;
            ensureNode({
                id: roomNodeId,
                type: "room",
                label: room ? `${room.palaceName} · ${room.name}` : item.palaceLink.roomId,
                weight: 1.5,
            });
            addEdge(edges, edgeSet, item.id, roomNodeId, "palace");
        }
    }

    const topicClusters = [...tagCounts.entries()]
        .map(([tag, count]) => ({ tag, count }))
        .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));

    const stageCounts = { inbox: 0, memorizing: 0, mastered: 0, proven: 0 };
    for (const item of scopedItems) {
        const s = getKnowledgeStage(item, locusById);
        stageCounts[s] = (stageCounts[s] || 0) + 1;
    }

    return {
        nodes,
        edges,
        topicClusters,
        stats: {
            totalItems: scopedItems.length,
            totalNodes: nodes.length,
            totalEdges: edges.length,
            stageCounts,
        },
    };
}
