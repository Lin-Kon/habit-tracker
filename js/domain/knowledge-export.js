/* knowledge-export.js: Build privacy-safe shareable Topic Packs from Knowledge Bank items.
   Pure, browser-free domain module. Strips private notes, applications, goals, tasks, and palace links. */

/**
 * Export a curated Topic Pack containing only `visibility: "shareable"` items.
 */
export function buildTopicPack({
    topic = "",
    knowledgeBank = [],
    exportedAt = new Date().toISOString(),
} = {}) {
    const cleanTopic = String(topic || "").trim().toLowerCase();
    const items = Array.isArray(knowledgeBank) ? knowledgeBank.filter(Boolean) : [];

    const shareable = items.filter(item => {
        if (item.visibility !== "shareable") { return false; }
        if (!cleanTopic) { return true; }
        const tags = Array.isArray(item.tags) ? item.tags.map(t => String(t).toLowerCase()) : [];
        return tags.includes(cleanTopic) || String(item.platform || "").toLowerCase() === cleanTopic;
    });

    const includedIds = new Set(shareable.map(item => item.id));
    const packedItems = shareable.map(item => ({
        id: item.id,
        kind: item.kind || (item.url ? "link" : "idea"),
        title: item.title,
        summary: item.summary || "",
        url: item.url || null,
        platform: item.platform || null,
        domain: item.domain || null,
        publishedAt: item.publishedAt || null,
        tags: Array.isArray(item.tags) ? [...item.tags] : [],
        relatedIds: (Array.isArray(item.relatedIds) ? item.relatedIds : []).filter(id => includedIds.has(id)),
    }));

    return {
        format: "life-os-topic-pack",
        version: 1,
        topic: cleanTopic || "all-shareable",
        exportedAt,
        count: packedItems.length,
        items: packedItems,
    };
}
