/* sync-slice-validate.js: strict, field-by-field sanitizers for the expanded Life OS peer sync slices.
   Enforces array/payload caps, URL scheme checks, prototype-pollution guards, and Vault v3 stripping
   so untrusted QR/LAN payloads can never pollute state or leak protected notes. */

import { COSMETIC_CATALOG, COSMETIC_CATEGORIES } from "#domain/cosmetics.js";
import { MOTIVATIONAL_LEVERS } from "#domain/motivational-levers.js";
import { KNOWLEDGE_KINDS } from "#domain/knowledge-bank.js";

const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const num = (v, lo, hi) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
const SAFE_ID = /^[\w.:-]{1,64}$/;
const DATE_RE = /^\d{4}-\d\d-\d\d$/;
const TIME_RE = /^([01]?\d|2[0-3]):[0-5]\d$/;
const PROTO_KEY = /__proto__|constructor|prototype/;
const SAFE_KEY = s => typeof s === "string" && s.length > 0 && s.length <= 120 && !PROTO_KEY.test(s);
const SAFE_HTTP_URL = v => {
    if (typeof v !== "string") { return ""; }
    const s = v.trim();
    return /^https?:\/\//i.test(s) ? s.slice(0, 500) : "";
};
const SAFE_HTTPS_URL = v => {
    if (typeof v !== "string") { return ""; }
    const s = v.trim();
    return /^https:\/\//i.test(s) ? s.slice(0, 500) : "";
};

const clampInt = (v, lo, hi, fallback) => {
    const n = Number(v);
    if (!Number.isFinite(n)) { return fallback; }
    return Math.min(hi, Math.max(lo, Math.round(n)));
};

const cleanStrList = (raw, maxItems, maxLen) => Array.isArray(raw)
    ? [...new Set(raw.filter(x => typeof x === "string").map(x => x.trim().slice(0, maxLen)).filter(Boolean))].slice(0, maxItems)
    : [];

const cleanIdList = (raw, maxItems) => Array.isArray(raw)
    ? [...new Set(raw.filter(x => typeof x === "string" && SAFE_ID.test(x)))].slice(0, maxItems)
    : [];

const optDate = v => (typeof v === "string" && DATE_RE.test(v.slice(0, 10)) ? v.slice(0, 10) : null);
const optId = v => (typeof v === "string" && SAFE_ID.test(v) ? v : null);
const optIso = v => str(v, 40) || null;

const TASK_STATUSES = new Set(["open", "completed", "deferred", "cancelled"]);
const TASK_PRIORITIES = new Set(["high", "normal", "low"]);

export function cleanTasks(v) {
    if (!Array.isArray(v) || v.length > 1000) { return; }
    const out = [];
    for (const t of v) {
        if (!isObj(t) || !SAFE_ID.test(t.id || "") || typeof t.title !== "string" || !t.title.trim()) { return; }
        const subtasks = Array.isArray(t.subtasks)
            ? t.subtasks
                .filter(s => isObj(s) && SAFE_ID.test(s.id || "") && typeof s.title === "string" && s.title.trim())
                .slice(0, 50)
                .map(s => ({ id: s.id, title: s.title.trim().slice(0, 140), done: Boolean(s.done) }))
            : [];
        out.push({
            id: t.id,
            title: t.title.trim().slice(0, 160),
            notes: str(t.notes, 800),
            dueAt: optIso(t.dueAt),
            estMinutes: num(t.estMinutes, 1, 1440) ? Math.round(t.estMinutes) : null,
            priority: TASK_PRIORITIES.has(t.priority) ? t.priority : "normal",
            goalId: optId(t.goalId),
            lifeArea: str(t.lifeArea, 40) || null,
            subtasks,
            status: TASK_STATUSES.has(t.status) ? t.status : "open",
            createdAt: str(t.createdAt, 40),
            updatedAt: str(t.updatedAt, 40),
            completedAt: optIso(t.completedAt),
        });
    }
    return out;
}

const KB_KINDS = new Set(KNOWLEDGE_KINDS);

export function cleanKnowledgeBank(v, { vaultActive = false } = {}) {
    if (!Array.isArray(v) || v.length > 500) { return; }
    const out = [];
    for (const k of v) {
        if (!isObj(k) || !SAFE_ID.test(k.id || "") || typeof k.title !== "string" || !k.title.trim()) { return; }
        const palaceLink = isObj(k.palaceLink) && SAFE_ID.test(k.palaceLink.palaceId || "") && SAFE_ID.test(k.palaceLink.roomId || "") && SAFE_ID.test(k.palaceLink.locusId || "")
            ? { palaceId: k.palaceLink.palaceId, roomId: k.palaceLink.roomId, locusId: k.palaceLink.locusId }
            : null;
        const applications = Array.isArray(k.applications)
            ? k.applications.filter(isObj).slice(-50).map(a => ({
                at: str(a.at, 40),
                note: str(a.note, 300),
                goalId: optId(a.goalId),
                taskId: optId(a.taskId),
            }))
            : [];
        // Never accept encrypted Vault blobs or plaintext notes when Vault is active.
        const safeNotes = (!vaultActive && typeof k.notes === "string") ? k.notes.slice(0, 1200) : "";
        out.push({
            id: k.id,
            kind: KB_KINDS.has(k.kind) ? k.kind : "idea",
            title: k.title.trim().slice(0, 160),
            summary: str(k.summary, 600),
            notes: safeNotes,
            source: str(k.source, 300),
            url: SAFE_HTTP_URL(k.url) || null,
            platform: str(k.platform, 32).trim().toLowerCase() || null,
            domain: str(k.domain, 120) || null,
            publishedAt: optDate(k.publishedAt),
            tags: cleanStrList(k.tags, 16, 40),
            relatedIds: cleanIdList(k.relatedIds, 40).filter(ref => ref !== k.id),
            listIds: cleanStrList(k.listIds, 20, 60),
            autoListEnabled: k.autoListEnabled !== false,
            autoListIds: cleanStrList(k.autoListIds, 20, 96),
            visibility: k.visibility === "shareable" ? "shareable" : "private",
            origin: k.origin === "coach" ? "coach" : "user",
            goalId: optId(k.goalId),
            taskId: optId(k.taskId),
            palaceLink,
            createdAt: str(k.createdAt, 40),
            updatedAt: str(k.updatedAt, 40),
            recallCount: clampInt(k.recallCount, 0, 100000, 0),
            lastRecalledAt: optIso(k.lastRecalledAt),
            lastRecallQuality: num(k.lastRecallQuality, 0, 5) ? Math.round(k.lastRecallQuality) : null,
            applications,
            appliedAt: optIso(k.appliedAt),
            applicationNote: str(k.applicationNote, 300),
        });
    }
    return out;
}

const EXP_STATUSES = new Set(["active", "paused", "completed"]);
const EXP_ENERGY = new Set(["", "low", "steady", "high"]);

export function cleanExperiments(v) {
    if (!Array.isArray(v) || v.length > 200) { return; }
    const out = [];
    for (const e of v) {
        if (!isObj(e) || !SAFE_ID.test(e.id || "") || typeof e.question !== "string" || !e.question.trim()) { return; }
        const observations = Array.isArray(e.observations)
            ? e.observations
                .filter(o => isObj(o) && SAFE_ID.test(o.id || "") && typeof o.text === "string" && o.text.trim())
                .slice(-100)
                .map(o => ({
                    id: o.id,
                    text: o.text.trim().slice(0, 240),
                    energy: EXP_ENERGY.has(o.energy) ? o.energy : "",
                    date: DATE_RE.test(str(o.date, 10)) ? str(o.date, 10) : "",
                    at: str(o.at, 40),
                }))
            : [];
        out.push({
            id: e.id,
            question: e.question.trim().slice(0, 140),
            idea: str(e.idea, 200),
            status: EXP_STATUSES.has(e.status) ? e.status : "active",
            observations,
            learning: str(e.learning, 300),
            createdAt: str(e.createdAt, 40),
            updatedAt: str(e.updatedAt, 40),
        });
    }
    return out;
}

const FRIEND_STYLES = new Set(["curious", "playful", "quiet"]);

export function cleanFriends(v) {
    if (!Array.isArray(v) || v.length > 50) { return; }
    const out = [];
    for (const f of v) {
        if (!isObj(f) || !SAFE_ID.test(f.id || "") || typeof f.name !== "string" || !f.name.trim()) { return; }
        out.push({
            id: f.id,
            name: f.name.trim().slice(0, 40),
            emoji: str(f.emoji, 12),
            style: FRIEND_STYLES.has(f.style) ? f.style : "quiet",
            line: str(f.line, 240),
            ...(str(f.lastSeenAt, 40) ? { lastSeenAt: str(f.lastSeenAt, 40) } : {}),
            ...(str(f.createdAt, 40) ? { createdAt: str(f.createdAt, 40) } : {}),
            ...(str(f.updatedAt, 40) ? { updatedAt: str(f.updatedAt, 40) } : {}),
        });
    }
    return out;
}

export function cleanFriendMessages(v, { vaultActive = false } = {}) {
    if (!Array.isArray(v) || v.length > 500) { return; }
    const out = [];
    for (const m of v) {
        if (!isObj(m) || !SAFE_ID.test(m.id || "") || !SAFE_ID.test(m.friendId || "")) { return; }
        // Never accept encrypted Vault blobs or plaintext messages when Vault is active.
        const safeText = (!vaultActive && typeof m.text === "string") ? m.text.slice(0, 600) : "";
        out.push({
            id: m.id,
            friendId: m.friendId,
            from: m.from === "user" ? "user" : "friend",
            text: safeText,
            ...(str(m.intent, 24) ? { intent: str(m.intent, 24) } : {}),
            at: str(m.at, 40),
        });
    }
    return out;
}

const PERIOD_KINDS = new Set(["daily", "weekly", "monthly", "yearly"]);

export function cleanPeriodReflections(v, { vaultActive = false } = {}) {
    if (!Array.isArray(v) || v.length > 500) { return; }
    const out = [];
    const safeField = raw => (!vaultActive && typeof raw === "string") ? raw.slice(0, 1200) : "";
    for (const r of v) {
        if (!isObj(r) || !SAFE_ID.test(r.id || "")) { return; }
        out.push({
            id: r.id,
            period: PERIOD_KINDS.has(r.period) ? r.period : "daily",
            periodKey: str(r.periodKey, 24),
            text: safeField(r.text),
            whatMattered: safeField(r.whatMattered),
            learned: safeField(r.learned),
            next: str(r.next, 400),
            goalId: optId(r.goalId),
            taskId: optId(r.taskId),
            habitId: optId(r.habitId),
            createdAt: str(r.createdAt, 40),
            updatedAt: str(r.updatedAt, 40),
        });
    }
    return out;
}

const PLAN_STATUSES = new Set(["draft", "approved", "archived"]);

export function cleanPeriodPlans(v) {
    if (!Array.isArray(v) || v.length > 300) { return; }
    const out = [];
    for (const p of v) {
        if (!isObj(p) || !SAFE_ID.test(p.id || "")) { return; }
        out.push({
            id: p.id,
            period: PERIOD_KINDS.has(p.period) ? p.period : "daily",
            periodKey: str(p.periodKey, 24),
            title: str(p.title, 160) || "Plan",
            priorities: cleanStrList(p.priorities, 20, 160),
            notes: str(p.notes, 800),
            goalIds: cleanIdList(p.goalIds, 40),
            taskIds: cleanIdList(p.taskIds, 40),
            habitIds: cleanIdList(p.habitIds, 40),
            knowledgeIds: cleanIdList(p.knowledgeIds, 40),
            status: PLAN_STATUSES.has(p.status) ? p.status : "draft",
            createdAt: str(p.createdAt, 40),
            updatedAt: str(p.updatedAt, 40),
        });
    }
    return out;
}

export function cleanFocusMode(v) {
    if (!isObj(v)) { return; }
    return {
        active: Boolean(v.active),
        until: optIso(v.until),
        label: str(v.label, 80),
        allowUrgent: v.allowUrgent !== false,
    };
}

const ROUTINE_KINDS = new Set(["fixed", "flex", "social", "rest", "commute"]);

export function cleanRoutine(v) {
    if (!isObj(v)) { return; }
    const blocks = Array.isArray(v.blocks)
        ? v.blocks
            .filter(b => isObj(b) && SAFE_ID.test(b.id || "") && typeof b.label === "string" && b.label.trim() && TIME_RE.test(b.start || "") && TIME_RE.test(b.end || ""))
            .slice(0, 50)
            .map(b => {
                const days = Array.isArray(b.days)
                    ? [...new Set(b.days.map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, z) => a - z)
                    : [0, 1, 2, 3, 4, 5, 6];
                return {
                    id: b.id,
                    label: b.label.trim().slice(0, 60),
                    kind: ROUTINE_KINDS.has(b.kind) ? b.kind : "fixed",
                    start: b.start,
                    end: b.end,
                    days: days.length ? days : [0, 1, 2, 3, 4, 5, 6],
                };
            })
        : [];
    return {
        blocks,
        bufferPct: clampInt(v.bufferPct, 0, 40, 15),
        setupDismissed: Boolean(v.setupDismissed),
    };
}

const VALID_COSMETIC_BY_ID = new Map(COSMETIC_CATALOG.map(c => [c.id, c.category]));
const STARTER_COSMETICS = COSMETIC_CATALOG.filter(c => c.starter).map(c => c.id);

export function cleanCosmetics(v) {
    if (!isObj(v)) { return; }
    const ownedIds = [...new Set([
        ...STARTER_COSMETICS,
        ...(Array.isArray(v.ownedIds) ? v.ownedIds.filter(id => typeof id === "string" && VALID_COSMETIC_BY_ID.has(id)) : []),
    ])];
    const ownedSet = new Set(ownedIds);
    const equipped = {};
    for (const cat of COSMETIC_CATEGORIES) {
        const starter = COSMETIC_CATALOG.find(c => c.category === cat && c.starter)?.id || "";
        const raw = isObj(v.equipped) ? v.equipped[cat] : null;
        equipped[cat] = (typeof raw === "string" && ownedSet.has(raw) && VALID_COSMETIC_BY_ID.get(raw) === cat) ? raw : starter;
    }
    return { ownedIds, equipped };
}

const DISCOVER_TYPES = new Set(["book", "movie", "show", "song", "hobby", "technique", "wiki", "person"]);
const DISCOVER_STATUSES = new Set(["planned", "ongoing", "done"]);

export function cleanDiscoverCatalog(v) {
    if (!Array.isArray(v) || v.length > 500) { return; }
    const out = [];
    for (const it of v) {
        if (!isObj(it) || !SAFE_ID.test(it.id || "") || typeof it.title !== "string" || !it.title.trim()) { return; }
        const history = Array.isArray(it.history)
            ? it.history
                .filter(h => isObj(h) && SAFE_ID.test(h.id || ""))
                .slice(-100)
                .map(h => ({
                    id: h.id,
                    date: DATE_RE.test(str(h.date, 10)) ? str(h.date, 10) : "",
                    note: str(h.note, 300),
                    progress: str(h.progress, 60),
                }))
            : [];
        const ratingRaw = Number(it.rating);
        const rating = Number.isFinite(ratingRaw) && ratingRaw >= 1 && ratingRaw <= 5 ? Math.round(ratingRaw) : 0;
        out.push({
            id: it.id,
            type: DISCOVER_TYPES.has(it.type) ? it.type : "book",
            title: it.title.trim().slice(0, 120),
            creator: str(it.creator, 120),
            summary: str(it.summary, 400),
            tags: cleanStrList(it.tags, 8, 40),
            status: DISCOVER_STATUSES.has(it.status) ? it.status : "planned",
            progress: str(it.progress, 60),
            linkedHabitId: optId(it.linkedHabitId) || "",
            linkedGoalId: optId(it.linkedGoalId) || "",
            source: it.source === "admin" || it.source === "api" ? it.source : "sample",
            url: SAFE_HTTP_URL(it.url),
            thumbnailUrl: SAFE_HTTPS_URL(it.thumbnailUrl),
            videoId: typeof it.videoId === "string" && /^[\w-]{6,20}$/.test(it.videoId) ? it.videoId : "",
            year: str(it.year, 12),
            siteName: str(it.siteName, 80),
            rating,
            notes: str(it.notes, 800),
            addedAt: DATE_RE.test(str(it.addedAt, 10)) ? str(it.addedAt, 10) : "",
            history,
        });
    }
    return out;
}

export function cleanDiscoverShelves(v) {
    if (!Array.isArray(v) || v.length > 100) { return; }
    const out = [];
    for (const s of v) {
        if (!isObj(s) || !SAFE_ID.test(s.id || "")) { return; }
        const number = clampInt(s.number, 1, 999, out.length + 1);
        out.push({
            id: s.id,
            number,
            name: str(s.name, 40).trim() || `Shelf ${number}`,
            palaceId: optId(s.palaceId) || "",
            zoneId: optId(s.zoneId) || "",
            itemIds: cleanIdList(s.itemIds, 500),
        });
    }
    return out;
}

export function cleanObservationPrefs(v) {
    if (!isObj(v)) { return; }
    const dismissedIds = cleanStrList(v.dismissedIds, 500, 120).filter(SAFE_KEY);
    const corrections = {};
    if (isObj(v.corrections)) {
        for (const [key, note] of Object.entries(v.corrections).slice(0, 200)) {
            if (!Object.hasOwn(v.corrections, key) || !SAFE_KEY(key)) { continue; }
            const clean = str(note, 200).trim();
            if (clean) { corrections[key] = clean; }
        }
    }
    return { dismissedIds, corrections };
}

const LEVER_SET = new Set(MOTIVATIONAL_LEVERS);

export function cleanIntelligence(v) {
    if (!isObj(v)) { return; }
    const out = {};
    if (isObj(v.leverBandit)) {
        const src = v.leverBandit;
        const buckets = {};
        if (isObj(src.buckets)) {
            for (const [bKey, rawLevers] of Object.entries(src.buckets).slice(0, 64)) {
                if (!Object.hasOwn(src.buckets, bKey) || !SAFE_KEY(bKey) || !isObj(rawLevers)) { continue; }
                const cleanBucket = {};
                for (const lever of MOTIVATIONAL_LEVERS) {
                    const cell = rawLevers[lever];
                    if (!isObj(cell)) { continue; }
                    cleanBucket[lever] = {
                        alpha: num(cell.alpha, 1, 1e4) ? Number(cell.alpha.toFixed(4)) : 1.5,
                        beta: num(cell.beta, 1, 1e4) ? Number(cell.beta.toFixed(4)) : 1.5,
                        trials: clampInt(cell.trials, 0, 1e6, 0),
                        lastShown: optDate(cell.lastShown),
                    };
                }
                buckets[bKey] = cleanBucket;
            }
        }
        out.leverBandit = {
            buckets,
            mutedLevers: [...new Set((Array.isArray(src.mutedLevers) ? src.mutedLevers : []).filter(l => LEVER_SET.has(l)))],
            pinnedLever: LEVER_SET.has(src.pinnedLever) ? src.pinnedLever : null,
            totalObservations: clampInt(src.totalObservations, 0, 1e7, 0),
        };
    }
    if (isObj(v.sleepAnalysis)) {
        out.sleepAnalysis = {
            consentGranted: Boolean(v.sleepAnalysis.consentGranted),
            pausedUntil: optDate(v.sleepAnalysis.pausedUntil),
        };
    }
    return out;
}

export const SYNC_SLICE_SANITIZERS = Object.freeze({
    tasks: cleanTasks,
    knowledgeBank: cleanKnowledgeBank,
    experiments: cleanExperiments,
    friends: cleanFriends,
    friendMessages: cleanFriendMessages,
    periodReflections: cleanPeriodReflections,
    periodPlans: cleanPeriodPlans,
    focusMode: cleanFocusMode,
    routine: cleanRoutine,
    cosmetics: cleanCosmetics,
    discoverCatalog: cleanDiscoverCatalog,
    discoverShelves: cleanDiscoverShelves,
    observationPrefs: cleanObservationPrefs,
    intelligence: cleanIntelligence,
});
