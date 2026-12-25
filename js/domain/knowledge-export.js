/* knowledge-export.js: Build and import privacy-safe shareable Topic Packs from Knowledge Bank items.
   Pure, browser-free domain module. Strips private notes, applications, goals, tasks, and palace links. */

import { createKnowledgeItem } from "./knowledge-bank.js";

export const TOPIC_PACK_FORMAT = "life-os-topic-pack";

function normalizeUrlKey(rawUrl) {
    const clean = String(rawUrl || "").trim().toLowerCase();
    return clean ? clean.replace(/\/+$/, "") : "";
}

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
        format: TOPIC_PACK_FORMAT,
        version: 1,
        topic: cleanTopic || "all-shareable",
        exportedAt,
        count: packedItems.length,
        items: packedItems,
    };
}

/**
 * Validate and parse a Topic Pack from a JSON string or object.
 */
export function parseTopicPack(rawInput) {
    let data = rawInput;
    if (typeof rawInput === "string") {
        const trimmed = rawInput.trim();
        if (!trimmed) { return { ok: false, error: "Topic Pack JSON is required." }; }
        try {
            data = JSON.parse(trimmed);
        } catch {
            return { ok: false, error: "Invalid Topic Pack JSON." };
        }
    }
    if (!data || typeof data !== "object") {
        return { ok: false, error: "Topic Pack must be an object." };
    }
    if (data.format !== TOPIC_PACK_FORMAT) {
        return { ok: false, error: `Unsupported Topic Pack format (expected ${TOPIC_PACK_FORMAT}).` };
    }
    if (!Array.isArray(data.items)) {
        return { ok: false, error: "Topic Pack must include an items array." };
    }
    return { ok: true, pack: data };
}

/**
 * Import a Topic Pack into local Knowledge Bank items with fresh IDs,
 * remapped relatedIds, and duplicate-URL detection.
 */
export function importTopicPack(rawInput, { existingItems = [], now = new Date().toISOString() } = {}) {
    const parsed = parseTopicPack(rawInput);
    if (!parsed.ok) { return parsed; }

    const existingUrls = new Set();
    for (const item of Array.isArray(existingItems) ? existingItems : []) {
        const key = normalizeUrlKey(item?.url);
        if (key) { existingUrls.add(key); }
    }

    const idMap = new Map();
    const accepted = [];
    let skippedDuplicates = 0;

    for (const raw of parsed.pack.items) {
        if (!raw || typeof raw !== "object") { continue; }
        const urlKey = normalizeUrlKey(raw.url);
        if (urlKey && existingUrls.has(urlKey)) {
            skippedDuplicates += 1;
            continue;
        }
        const created = createKnowledgeItem({
            kind: raw.kind,
            title: raw.title,
            summary: raw.summary,
            url: raw.url,
            platform: raw.platform,
            publishedAt: raw.publishedAt,
            tags: raw.tags,
            visibility: "private",
            origin: "user",
        }, now);
        if (!created.ok) { continue; }
        if (urlKey) { existingUrls.add(urlKey); }
        if (raw.id) { idMap.set(String(raw.id), created.item.id); }
        accepted.push({ raw, item: created.item });
    }

    const items = accepted.map(({ raw, item }) => {
        const remapped = (Array.isArray(raw.relatedIds) ? raw.relatedIds : [])
            .map(oldId => idMap.get(String(oldId)))
            .filter(newId => newId && newId !== item.id);
        return remapped.length ? { ...item, relatedIds: [...new Set(remapped)] } : item;
    });

    return {
        ok: true,
        topic: String(parsed.pack.topic || "imported"),
        items,
        skippedDuplicates,
    };
}
