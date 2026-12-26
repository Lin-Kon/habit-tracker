/* sync-feature-validate.js: strict, field-by-field sanitizers for synced Life OS feature slices.
   Keeps sync-validate.js lean and guarantees no untrusted field, prototype key, or Vault blob
   enters app state during QR/LAN peer sync. */

const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const num = (v, lo, hi) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
const SAFE_ID = /^[\w.:-]{1,64}$/;
const DATE_RE = /^\d{4}-\d\d-\d\d$/;

const clampInt = (v, lo, hi, fallback) => {
    const n = Number(v);
    if (!Number.isFinite(n)) { return fallback; }
    return Math.min(hi, Math.max(lo, Math.round(n)));
};

export function cleanMoodLogs(v, { vaultActive = false } = {}) {
    if (!Array.isArray(v) || v.length > 1500) { return; }
    const out = [];
    for (const e of v) {
        if (!isObj(e) || !DATE_RE.test(e.date || "")) { return; }
        const tags = Array.isArray(e.tags)
            ? [...new Set(e.tags.filter(t => typeof t === "string").map(t => t.trim().slice(0, 32)).filter(Boolean))].slice(0, 16)
            : [];
        const checkIns = Array.isArray(e.checkIns)
            ? e.checkIns
                .filter(c => isObj(c))
                .slice(-20)
                .map(c => ({
                    at: str(c.at, 40),
                    mood: clampInt(c.mood, 1, 5, 3),
                    energy: clampInt(c.energy, 1, 5, 3),
                    tags: Array.isArray(c.tags) ? c.tags.filter(t => typeof t === "string").map(t => t.slice(0, 32)).slice(0, 16) : [],
                }))
            : [];
        // Never accept encrypted Vault blobs or plaintext mood notes when Vault is active.
        const safeNote = (!vaultActive && typeof e.note === "string") ? e.note.slice(0, 600) : "";
        out.push({
            date: e.date,
            at: str(e.at, 40),
            mood: clampInt(e.mood, 1, 5, 3),
            energy: clampInt(e.energy, 1, 5, 3),
            tags,
            note: safeNote,
            checkIns,
        });
    }
    return out;
}

export function cleanLikings(v) {
    if (!Array.isArray(v) || v.length > 300) { return; }
    const out = [];
    for (const l of v) {
        if (!isObj(l) || !SAFE_ID.test(l.id || "") || typeof l.label !== "string" || !l.label.trim()) { return; }
        out.push({
            id: l.id,
            category: str(l.category, 32).trim().toLowerCase() || "general",
            label: l.label.trim().slice(0, 120),
            weight: clampInt(l.weight, 1, 5, 1),
        });
    }
    return out;
}

export function cleanPromises(v) {
    if (!Array.isArray(v) || v.length > 200) { return; }
    const out = [];
    for (const p of v) {
        if (!isObj(p) || !SAFE_ID.test(p.id || "") || typeof p.title !== "string" || !p.title.trim()) { return; }
        if (!num(p.target, 0.01, 1e6) || !DATE_RE.test(p.startDate || "") || !DATE_RE.test(p.endDate || "")) { return; }
        const item = {
            id: p.id,
            title: p.title.trim().slice(0, 120),
            target: p.target,
            progress: num(p.progress, 0, 1e6) ? p.progress : 0,
            periodDays: clampInt(p.periodDays, 1, 365, 7),
            startDate: p.startDate,
            endDate: p.endDate,
            consequenceType: ["habit_cooldown", "timer_freeze"].includes(p.consequenceType) ? p.consequenceType : "habit_cooldown",
            consequenceLabel: str(p.consequenceLabel, 80),
            consequenceDays: clampInt(p.consequenceDays, 1, 30, 7),
            consentAcknowledged: Boolean(p.consentAcknowledged),
            status: ["active", "kept", "missed", "forgiven"].includes(p.status) ? p.status : "active",
        };
        if (isObj(p.evidenceSnapshot)) {
            item.evidenceSnapshot = {
                maxTarget: num(p.evidenceSnapshot.maxTarget, 0, 1e6) ? p.evidenceSnapshot.maxTarget : item.target,
                baselineEffort: num(p.evidenceSnapshot.baselineEffort, 0, 1e6) ? p.evidenceSnapshot.baselineEffort : 0,
                sampleSize: clampInt(p.evidenceSnapshot.sampleSize, 0, 10000, 0),
                evidenceLevel: ["starter", "early", "moderate", "strong"].includes(p.evidenceSnapshot.evidenceLevel) ? p.evidenceSnapshot.evidenceLevel : "starter",
            };
        }
        out.push(item);
    }
    return out;
}

export function cleanCooldowns(v) {
    if (!Array.isArray(v) || v.length > 200) { return; }
    const out = [];
    for (const c of v) {
        if (!isObj(c) || !DATE_RE.test(c.startsOn || "") || !DATE_RE.test(c.endsOn || "")) { return; }
        out.push({
            type: ["habit_cooldown", "timer_freeze"].includes(c.type) ? c.type : "habit_cooldown",
            label: str(c.label, 80),
            startsOn: c.startsOn,
            endsOn: c.endsOn,
            reason: str(c.reason, 160),
        });
    }
    return out;
}

export function cleanMentorState(v) {
    if (!isObj(v)) { return; }
    const unlocked = Array.isArray(v.unlockedCompanions)
        ? [...new Set(v.unlockedCompanions.filter(x => typeof x === "string" && SAFE_ID.test(x)))].slice(0, 32)
        : ["default"];
    return {
        persona: SAFE_ID.test(v.persona || "") ? v.persona : "stoic_companion",
        tone: ["supportive", "compassionate", "balanced", "direct", "challenging", "witty"].includes(v.tone) ? v.tone : "compassionate",
        closeness: num(v.closeness, 0, 100) ? v.closeness : 1,
        honesty: num(v.honesty, 0, 1) ? v.honesty : 0.6,
        sharedSecretsCount: clampInt(v.sharedSecretsCount, 0, 100000, 0),
        unlockedCompanions: unlocked.length ? unlocked : ["default"],
    };
}

export function cleanBaseProgression(v) {
    if (!isObj(v)) { return; }
    return {
        xp: clampInt(v.xp, 0, 1e9, 0),
        level: clampInt(v.level, 1, 10000, 1),
        upgrades: Array.isArray(v.upgrades)
            ? [...new Set(v.upgrades.filter(x => typeof x === "string" && SAFE_ID.test(x)))].slice(0, 100)
            : [],
        unlocks: Array.isArray(v.unlocks)
            ? [...new Set(v.unlocks.filter(x => typeof x === "string" && SAFE_ID.test(x)))].slice(0, 100)
            : [],
    };
}

export function cleanReviews(v) {
    if (!Array.isArray(v) || v.length > 100) { return; }
    const out = [];
    for (const r of v) {
        if (!isObj(r) || !SAFE_ID.test(r.id || "")) { return; }
        const proposals = Array.isArray(r.proposals)
            ? r.proposals
                .filter(p => isObj(p) && SAFE_ID.test(p.id || ""))
                .slice(0, 20)
                .map(p => ({
                    id: p.id,
                    kind: str(p.kind, 40),
                    habitId: SAFE_ID.test(p.habitId || "") ? p.habitId : "",
                    title: str(p.title, 120),
                    reason: str(p.reason, 240),
                    suggestedTarget: num(p.suggestedTarget, 0, 1e6) ? p.suggestedTarget : 1,
                    status: ["pending", "approved", "dismissed", "rejected"].includes(p.status) ? p.status : "pending",
                }))
            : [];
        out.push({
            id: r.id,
            period: ["weekly", "monthly", "yearly"].includes(r.period) ? r.period : "weekly",
            label: str(r.label, 60),
            headline: str(r.headline, 240),
            totalCompletions: clampInt(r.totalCompletions, 0, 1e7, 0),
            roughDays: clampInt(r.roughDays, 0, 366, 0),
            avgMood: num(r.avgMood, 1, 5) ? r.avgMood : null,
            wins: Array.isArray(r.wins) ? r.wins.filter(isObj).slice(0, 5).map(w => ({ id: str(w.id, 64), name: str(w.name, 80), doneCount: clampInt(w.doneCount, 0, 1e6, 0), rate: num(w.rate, 0, 1) ? w.rate : 0 })) : [],
            blindSpots: Array.isArray(r.blindSpots) ? r.blindSpots.filter(isObj).slice(0, 5).map(b => ({ id: str(b.id, 64), name: str(b.name, 80), doneCount: clampInt(b.doneCount, 0, 1e6, 0), rate: num(b.rate, 0, 1) ? b.rate : 0 })) : [],
            proposals,
            ...(r.dismissed ? { dismissed: true } : {}),
        });
    }
    return out;
}

const VALID_PROP_KINDS = new Set([
    "bookshelf", "lamp", "chair", "table", "plant", "photo",
    "clock", "radio", "kettle", "piano", "rug", "skylight",
]);

function cleanPalaceLocus(l) {
    if (!isObj(l) || !SAFE_ID.test(l.id || "")) { return null; }
    const out = {
        id: l.id,
        anchor: str(l.anchor, 120),
        cue: str(l.cue, 300),
        fact: str(l.fact, 400),
        reps: clampInt(l.reps, 0, 10000, 0),
        interval: clampInt(l.interval, 0, 3650, 0),
        ease: num(l.ease, 1.3, 5) ? l.ease : 2.5,
        due: DATE_RE.test(l.due || "") ? l.due : "",
    };
    if (l.factCustomized) { out.factCustomized = true; }
    if (SAFE_ID.test(l.knowledgeId || "")) { out.knowledgeId = l.knowledgeId; }
    if (SAFE_ID.test(l.propId || "")) { out.propId = l.propId; }
    if (num(l.x, 0, 1000)) { out.x = Math.round(l.x); }
    if (num(l.y, 0, 1000)) { out.y = Math.round(l.y); }
    return out;
}

export function cleanMemoryPalaces(v) {
    if (!Array.isArray(v) || v.length > 50) { return; }
    const out = [];
    for (const p of v) {
        if (!isObj(p) || !SAFE_ID.test(p.id || "") || typeof p.name !== "string" || !p.name.trim()) { return; }
        const rooms = Array.isArray(p.rooms)
            ? p.rooms
                .filter(r => isObj(r) && SAFE_ID.test(r.id || ""))
                .slice(0, 40)
                .map(r => {
                    const props = Array.isArray(r.props)
                        ? r.props
                            .filter(pr => isObj(pr) && SAFE_ID.test(pr.id || "") && VALID_PROP_KINDS.has(String(pr.kind || "").toLowerCase()))
                            .slice(0, 40)
                            .map(pr => ({
                                id: pr.id,
                                kind: String(pr.kind).toLowerCase(),
                                label: str(pr.label, 60) || String(pr.kind).toLowerCase(),
                                x: clampInt(pr.x, 35, 365, 200),
                                y: clampInt(pr.y, 54, 162, 120),
                            }))
                        : [];
                    const loci = Array.isArray(r.loci)
                        ? r.loci.slice(0, 100).map(cleanPalaceLocus).filter(Boolean)
                        : [];
                    return {
                        id: r.id,
                        name: str(r.name, 80) || "Room",
                        ...(typeof r.color === "string" && r.color ? { color: str(r.color, 24) } : {}),
                        props,
                        loci,
                    };
                })
            : [];
        const palace = {
            id: p.id,
            name: p.name.trim().slice(0, 100),
            theme: str(p.theme, 32) || "home",
            subtitle: str(p.subtitle, 160),
            era: str(p.era, 40),
            location: str(p.location, 80),
            story: str(p.story, 600),
            visibility: p.visibility === "family" ? "family" : "private",
            attribution: isObj(p.attribution) ? {
                creatorName: str(p.attribution.creatorName, 80),
                creatorHandle: str(p.attribution.creatorHandle, 40),
                sourcePalaceId: SAFE_ID.test(p.attribution.sourcePalaceId || "") ? p.attribution.sourcePalaceId : null,
                createdAt: str(p.attribution.createdAt, 40) || null,
                exportedAt: str(p.attribution.exportedAt, 40) || null,
                importedAt: str(p.attribution.importedAt, 40) || null,
                isSharedCopy: Boolean(p.attribution.isSharedCopy),
                originApp: str(p.attribution.originApp, 40) || "Life OS",
                note: str(p.attribution.note, 200),
            } : null,
            rooms,
            createdAt: DATE_RE.test(p.createdAt || "") ? p.createdAt : "",
        };
        out.push(palace);
    }
    return out;
}

export const SYNC_FEATURE_SANITIZERS = Object.freeze({
    moodLogs: cleanMoodLogs,
    likings: cleanLikings,
    promises: cleanPromises,
    cooldowns: cleanCooldowns,
    memoryPalaces: cleanMemoryPalaces,
    reviews: cleanReviews,
    mentorState: cleanMentorState,
    baseProgression: cleanBaseProgression,
});
