import { SYNC_SLICE_SANITIZERS } from "./sync-slice-validate.js";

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
        const item = {
            id: l.id,
            category: str(l.category, 32).trim().toLowerCase() || "general",
            label: l.label.trim().slice(0, 120),
            weight: clampInt(l.weight, 1, 5, 1),
        };
        const moods = Array.isArray(l.moods)
            ? [...new Set(l.moods.map(m => Math.round(Number(m))).filter(m => Number.isFinite(m) && m >= 1 && m <= 5))].sort((a, b) => a - b)
            : [];
        if (moods.length) { item.moods = moods; }
        const tags = Array.isArray(l.tags)
            ? [...new Set(l.tags.filter(t => typeof t === "string").map(t => t.trim().toLowerCase().replace(/^#+/, "").slice(0, 32)).filter(Boolean))].slice(0, 16)
            : [];
        if (tags.length) { item.tags = tags; }
        const prompt = typeof l.prompt === "string" ? l.prompt.trim().slice(0, 180) : "";
        if (prompt) { item.prompt = prompt; }
        const helpedCount = clampInt(l.helpedCount, 0, 1e6, 0);
        if (helpedCount > 0) { item.helpedCount = helpedCount; }
        const lastUsedAt = str(l.lastUsedAt, 40);
        if (lastUsedAt) { item.lastUsedAt = lastUsedAt; }
        out.push(item);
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

const GARDEN_SPECIES = new Set(["oak", "cherry", "willow", "pine", "mango", "banana", "banyan"]);
const GARDEN_KINDS = new Set(["water", "sunlight", "nutrients", "roots"]);
const PET_TYPES = new Set(["cat", "dog", "snake", "bird"]);
const PROTO_KEY = /__proto__|constructor|prototype/;
const SAFE_KEY = s => typeof s === "string" && s.length > 0 && s.length <= 120 && !PROTO_KEY.test(s);

function cleanGardenPet(raw) {
    if (!isObj(raw)) { return { type: "cat", name: "Tom", mood: "resting", careCount: 0 }; }
    const type = PET_TYPES.has(raw.type) ? raw.type : "cat";
    const history = Array.isArray(raw.history)
        ? raw.history.slice(0, 8).filter(isObj).map(e => ({
            action: str(e.action, 20) || "rest",
            mood: str(e.mood, 20) || "resting",
            userLine: str(e.userLine, 160),
            line: str(e.line, 240),
            at: str(e.at, 40),
        }))
        : [];
    return {
        type,
        name: str(raw.name, 40) || "Tom",
        mood: str(raw.mood, 24) || "resting",
        line: str(raw.line, 240),
        careCount: clampInt(raw.careCount, 0, 1e6, 0),
        lastCareAt: str(raw.lastCareAt, 40) || null,
        history,
    };
}

export function cleanGarden(v) {
    if (!isObj(v)) { return; }
    const clampFloat = (x, max = 1e6) => {
        const n = Number(x);
        return Number.isFinite(n) && n >= 0 ? Number(Math.min(max, n).toFixed(4)) : 0;
    };
    const cleanReceipt = e => ({
        id: SAFE_KEY(e.id) ? e.id : "",
        kind: GARDEN_KINDS.has(e.kind) ? e.kind : "water",
        amount: clampFloat(e.amount, 100),
        ...(e.rawAmount !== undefined ? { rawAmount: clampFloat(e.rawAmount, 100) } : {}),
        ...(e.effectiveAmount !== undefined ? { effectiveAmount: clampFloat(e.effectiveAmount, 100) } : {}),
        reason: str(e.reason, 160),
        sourceKind: str(e.sourceKind, 24),
        sourceId: SAFE_KEY(e.sourceId) ? e.sourceId : "",
        actionKind: str(e.actionKind, 24),
        dateKey: DATE_RE.test(e.dateKey || "") ? e.dateKey : "",
        at: str(e.at, 40),
        isReturn: Boolean(e.isReturn),
    });

    const dailyCaps = {};
    if (isObj(v.dailyCaps)) {
        for (const [dKey, bucket] of Object.entries(v.dailyCaps).slice(-14)) {
            if (!DATE_RE.test(dKey) || !isObj(bucket)) { continue; }
            dailyCaps[dKey] = {
                water: clampFloat(bucket.water, 1e4),
                sunlight: clampFloat(bucket.sunlight, 1e4),
                nutrients: clampFloat(bucket.nutrients, 1e4),
                roots: clampFloat(bucket.roots, 1e4),
            };
        }
    }

    const epochRings = Array.isArray(v.epochRings)
        ? v.epochRings.slice(0, 36).filter(r => isObj(r) && typeof r.period === "string").map(r => ({
            id: str(r.id, 40),
            period: str(r.period, 16),
            totals: {
                water: clampFloat(r.totals?.water),
                sunlight: clampFloat(r.totals?.sunlight),
                nutrients: clampFloat(r.totals?.nutrients),
                roots: clampFloat(r.totals?.roots),
            },
            distinctDays: Array.isArray(r.distinctDays) ? r.distinctDays.filter(d => DATE_RE.test(d)).slice(0, 31) : [],
            dayCount: clampInt(r.dayCount, 0, 366, 0),
            entryCount: clampInt(r.entryCount, 0, 1e5, 0),
            milestones: Array.isArray(r.milestones) ? r.milestones.map(m => str(m, 120)).filter(Boolean).slice(0, 3) : [],
            dominantPillar: GARDEN_KINDS.has(r.dominantPillar) ? r.dominantPillar : "water",
        }))
        : [];

    const petMemories = {};
    if (isObj(v.petMemories)) {
        for (const [k, pm] of Object.entries(v.petMemories)) {
            if (PET_TYPES.has(k) && isObj(pm)) { petMemories[k] = cleanGardenPet({ ...pm, type: k }); }
        }
    }

    return {
        species: GARDEN_SPECIES.has(v.species) ? v.species : "oak",
        stage: clampInt(v.stage, 0, 20, 0),
        water: clampFloat(v.water),
        sunlight: clampFloat(v.sunlight),
        nutrients: clampFloat(v.nutrients),
        roots: clampFloat(v.roots),
        lastReason: str(v.lastReason, 160) || "A seed waiting for care",
        history: Array.isArray(v.history) ? v.history.slice(0, 30).filter(isObj).map(h => ({
            kind: GARDEN_KINDS.has(h.kind) ? h.kind : "water",
            amount: clampFloat(h.amount, 100),
            reason: str(h.reason, 160),
            at: str(h.at, 40),
        })) : [],
        lastCareAt: str(v.lastCareAt, 40) || null,
        pet: cleanGardenPet(v.pet),
        petMemories,
        petBondPoints: clampInt(v.petBondPoints, 0, 1e6, 0),
        receiptKeys: Array.isArray(v.receiptKeys) ? v.receiptKeys.filter(SAFE_KEY).slice(-250) : [],
        evidenceLog: Array.isArray(v.evidenceLog) ? v.evidenceLog.slice(0, 60).filter(isObj).map(cleanReceipt) : [],
        dailyCaps,
        epochRings,
        rootDays: Array.isArray(v.rootDays) ? [...new Set(v.rootDays.filter(d => DATE_RE.test(d)))].sort().slice(-400) : [],
        returnCount: clampInt(v.returnCount, 0, 1e5, 0),
        legacyStageFloor: clampInt(v.legacyStageFloor, 0, 20, 0),
    };
}

const TIME_LOG_KINDS = new Set(["habit", "task", "goal", "promise", "palace", "note", "experiment", "custom"]);
const TIME_RE_OPT = /^([01]\d|2[0-3]):[0-5]\d$/;

function cleanTimeLogTarget(raw) {
    if (!isObj(raw)) { return null; }
    const kind = TIME_LOG_KINDS.has(raw.kind) ? raw.kind : "custom";
    const isCustom = kind === "custom";
    const id = !isCustom && typeof raw.id === "string" && SAFE_ID.test(raw.id) ? raw.id : null;
    const label = str(raw.label, 120).trim();
    if (!label && !id) { return null; }
    const out = { kind, id, label: label || id || "Custom timer" };
    if (typeof raw.color === "string" && raw.color.trim()) { out.color = str(raw.color.trim(), 32); }
    if (typeof raw.icon === "string" && raw.icon.trim()) { out.icon = str(raw.icon.trim(), 16); }
    return out;
}

export function cleanTimeLogs(v) {
    if (!Array.isArray(v) || v.length > 5000) { return; }
    const out = [];
    for (const e of v) {
        if (!isObj(e) || !SAFE_ID.test(e.id || "") || !DATE_RE.test(e.date || "")) { continue; }
        const target = cleanTimeLogTarget(e.target);
        if (!target) { continue; }
        const secs = clampInt(e.secs, 1, 86400 * 7, 1);
        const start = typeof e.start === "string" && TIME_RE_OPT.test(e.start.trim()) ? e.start.trim() : "";
        const item = {
            id: e.id,
            date: e.date,
            start,
            secs,
            side: e.side === "b" ? "b" : "p",
            target,
        };
        if (e.man) { item.man = 1; }
        if (e.c) { item.c = 1; }
        if (Array.isArray(e.laps) && e.laps.length) {
            item.laps = e.laps.filter(isObj).slice(0, 100).map(l => ({
                at: num(l.at, 0, 1e15) ? Math.round(l.at) : 0,
                elapsedSecs: clampInt(l.elapsedSecs, 0, 86400 * 7, 0),
                label: str(l.label, 120).trim(),
            }));
        }
        if (Array.isArray(e.notes) && e.notes.length) {
            item.notes = e.notes.filter(isObj).slice(0, 100).map(n => ({
                at: num(n.at, 0, 1e15) ? Math.round(n.at) : 0,
                text: str(n.text, 300).trim(),
            })).filter(n => n.text);
        }
        out.push(item);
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
    garden: cleanGarden,
    timeLogs: cleanTimeLogs,
    ...SYNC_SLICE_SANITIZERS,
});
