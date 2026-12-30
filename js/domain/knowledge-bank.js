/* knowledge-bank.js: User-controlled learning notes, lightweight web links, manual/auto lists,
   and application evidence. Pure, browser-free domain module. */
const id = () => `knowledge-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const KNOWLEDGE_KINDS = [
    "idea",
    "link",
    "thought",
    "topic",
    "belief",
    "question",
    "allegory",
    "advice",
    "theory",
    "quote",
    "argument",
];

export const KNOWLEDGE_KIND_LABELS = {
    idea: "Idea",
    link: "Link",
    thought: "Thought",
    topic: "Topic",
    belief: "Belief",
    question: "Question",
    allegory: "Allegory",
    advice: "Advice",
    theory: "Theory",
    quote: "Quote",
    argument: "Argument",
};

const VALID_KINDS = new Set(KNOWLEDGE_KINDS);
const VALID_VISIBILITY = new Set(["private", "shareable"]);

/** @type {Array<[string, (host: string) => boolean]>} */
const PLATFORM_RULES = [
    ["youtube", host => host === "youtube.com" || host === "youtu.be" || host.endsWith(".youtube.com")],
    ["wikipedia", host => host === "wikipedia.org" || host.endsWith(".wikipedia.org")],
    ["github", host => host === "github.com" || host.endsWith(".github.com")],
    ["arxiv", host => host === "arxiv.org" || host.endsWith(".arxiv.org")],
    ["reddit", host => host === "reddit.com" || host.endsWith(".reddit.com")],
    ["medium", host => host === "medium.com" || host.endsWith(".medium.com")],
    ["x", host => host === "x.com" || host === "twitter.com"],
];

function cleanHost(hostname) {
    return String(hostname || "").toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
}

/**
 * Identify a known platform slug from a hostname or URL string.
 */
export function detectPlatform(input) {
    const raw = String(input || "").trim();
    if (!raw) { return null; }
    let host = raw.toLowerCase();
    try {
        host = new URL(raw).hostname;
    } catch {
        // treat input as bare hostname
    }
    const normalized = cleanHost(host);
    if (!normalized) { return null; }
    for (const [platform, match] of PLATFORM_RULES) {
        if (match(normalized)) { return platform; }
    }
    return "article";
}

function inferTitleFromUrl(parsed, platform) {
    const segments = parsed.pathname.split("/").filter(Boolean);
    if (platform === "wikipedia" && segments.length >= 2 && segments[0] === "wiki") {
        try { return decodeURIComponent(segments[1]).replace(/_/g, " "); } catch { return segments[1].replace(/_/g, " "); }
    }
    if (platform === "github" && segments.length >= 2) {
        return `${segments[0]}/${segments[1]}`;
    }
    if (platform === "youtube") {
        const videoId = parsed.hostname.includes("youtu.be")
            ? segments[0]
            : parsed.searchParams.get("v");
        return videoId ? `YouTube video (${videoId})` : "YouTube link";
    }
    const last = segments[segments.length - 1];
    if (!last) { return cleanHost(parsed.hostname); }
    try {
        return decodeURIComponent(last).replace(/[-_]+/g, " ").replace(/\.[a-z0-9]{1,5}$/i, "").trim() || cleanHost(parsed.hostname);
    } catch {
        return last.replace(/[-_]+/g, " ").trim() || cleanHost(parsed.hostname);
    }
}

/**
 * Parse a raw http(s) URL into canonical URL, domain, platform, and an offline fallback title.
 * Returns null if the string is not a valid http(s) URL.
 */
export function parseLinkMetadata(rawUrl) {
    const trimmed = String(rawUrl || "").trim();
    if (!/^https?:\/\//i.test(trimmed)) { return null; }
    let parsed;
    try {
        parsed = new URL(trimmed);
    } catch {
        return null;
    }
    const domain = cleanHost(parsed.hostname);
    const platform = detectPlatform(domain);
    const suggestedTitle = inferTitleFromUrl(parsed, platform);
    return {
        url: parsed.href,
        domain,
        platform,
        suggestedTitle,
    };
}

/**
 * Normalize an optional ISO date string (YYYY-MM-DD). Returns null if invalid/empty.
 */
export function normalizePublishedDate(rawDate) {
    const value = String(rawDate || "").trim();
    if (!value) { return null; }
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    if (!match) { return null; }
    const d = new Date(match[1] + "T00:00:00Z");
    return Number.isNaN(d.getTime()) ? null : match[1];
}

function normalizeStringList(value) {
    if (!Array.isArray(value)) { return []; }
    return [...new Set(value.map(v => String(v || "").trim()).filter(Boolean))];
}

/**
 * Compute deterministic smart-list IDs for an item based on platform, lifecycle stage, and goal link.
 */
export function deriveAutoListIds(item, { mastered = false } = {}) {
    if (!item || typeof item !== "object") { return []; }
    const ids = [];
    if (item.platform) {
        ids.push(`list:platform:${item.platform}`);
    }
    const hasApplied = Boolean(item.appliedAt) || (Array.isArray(item.applications) && item.applications.length > 0);
    if (hasApplied) {
        ids.push("list:stage:proven");
    } else if (mastered) {
        ids.push("list:stage:mastered");
    } else if (item.palaceLink) {
        ids.push("list:stage:memorizing");
    } else {
        ids.push("list:stage:inbox");
    }
    if (item.goalId) {
        ids.push(`list:goal:${item.goalId}`);
    }
    return ids;
}

export function createKnowledgeItem(input = {}, now = new Date().toISOString()) {
    const linkMeta = parseLinkMetadata(input.url) || parseLinkMetadata(input.source);
    const title = String(input.title || linkMeta?.suggestedTitle || "").trim();
    if (!title) { return { ok: false, error: "Knowledge item title is required." }; }
    const kind = VALID_KINDS.has(input.kind) ? input.kind : (linkMeta ? "link" : "idea");
    const visibility = VALID_VISIBILITY.has(input.visibility) ? input.visibility : "private";
    const applications = Array.isArray(input.applications) ? input.applications : [];
    const itemId = input.id || id();
    const baseItem = {
        id: itemId,
        kind,
        title,
        summary: String(input.summary || "").trim(),
        notes: String(input.notes || "").trim(),
        source: String(input.source || "").trim(),
        url: linkMeta ? linkMeta.url : null,
        platform: input.platform ? String(input.platform).trim().toLowerCase() : (linkMeta ? linkMeta.platform : null),
        domain: linkMeta ? linkMeta.domain : null,
        publishedAt: normalizePublishedDate(input.publishedAt),
        tags: normalizeStringList(input.tags),
        relatedIds: normalizeStringList(input.relatedIds).filter(refId => refId !== itemId),
        listIds: normalizeStringList(input.listIds),
        autoListEnabled: input.autoListEnabled !== false,
        autoListIds: [],
        visibility,
        origin: input.origin === "coach" ? "coach" : "user",
        goalId: input.goalId || null,
        taskId: input.taskId || null,
        palaceLink: input.palaceLink || null,
        createdAt: now,
        updatedAt: now,
        recallCount: Math.max(0, Number(input.recallCount) || 0),
        lastRecalledAt: input.lastRecalledAt || null,
        lastRecallQuality: input.lastRecallQuality ?? null,
        applications,
        appliedAt: input.appliedAt || (applications.length ? applications[applications.length - 1].at : null),
        applicationNote: String(input.applicationNote || "").trim(),
    };
    baseItem.autoListIds = baseItem.autoListEnabled ? deriveAutoListIds(baseItem) : normalizeStringList(input.autoListIds);
    return { ok: true, item: baseItem };
}

export function recordApplication(item, note = "", now = new Date().toISOString(), meta = {}) {
    if (!item) { return { ok: false, error: "Knowledge item not found." }; }
    const cleanNote = String(note || "").trim();
    const prevApps = Array.isArray(item.applications) ? item.applications : [];
    const entry = {
        at: now,
        note: cleanNote,
        goalId: meta.goalId || item.goalId || null,
        taskId: meta.taskId || item.taskId || null,
    };
    const nextItem = {
        ...item,
        applications: [...prevApps, entry],
        appliedAt: now,
        applicationNote: cleanNote,
        updatedAt: now,
    };
    nextItem.autoListIds = item.autoListEnabled === false ? (Array.isArray(item.autoListIds) ? item.autoListIds : []) : deriveAutoListIds(nextItem);
    return { ok: true, item: nextItem, application: entry };
}

/**
 * Sync an active-recall attempt from Memory Palace back to its linked Knowledge Bank item.
 */
export function recordKnowledgeRecall(item, quality, now = new Date().toISOString(), { mastered = false } = {}) {
    if (!item) { return { ok: false, error: "Knowledge item not found." }; }
    const nextItem = {
        ...item,
        recallCount: (Number(item.recallCount) || 0) + 1,
        lastRecalledAt: now,
        lastRecallQuality: Number.isFinite(Number(quality)) ? Math.min(5, Math.max(0, Math.round(Number(quality)))) : null,
        updatedAt: now,
    };
    nextItem.autoListIds = item.autoListEnabled === false ? (Array.isArray(item.autoListIds) ? item.autoListIds : []) : deriveAutoListIds(nextItem, { mastered });
    return { ok: true, item: nextItem };
}
