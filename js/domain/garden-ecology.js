/* garden-ecology.js: Coupled multi-timescale botanical ecology engine for Life OS.
   Pure, browser-free domain module. Enforces:
   - Idempotent receipt deduplication (prevents toggle-spam farming)
   - Michaelis-Menten daily saturation caps (diminishing marginal yield per day)
   - Compacted immutable epoch rings (infinite provenance within O(months) storage)
   - Strictly monotonic root depth R(t) requiring distinct-day time spread
   - Dormancy-clamped fast canopy vigor V(t) floored at 0.28 (zero punitive decay)
   - Normalized Shannon entropy Pillar Harmony H(t) mirroring Brain <-> Limbs balance
   - Hysteresis-stabilized seasonal state machine (spring / summer / autumn / solstice_rest)
   - Deterministic tree morphology descriptors for pure-SVG rendering. */

const CARE_KEYS = ["water", "sunlight", "nutrients", "roots"];
const CARE_SET = new Set(CARE_KEYS);
const MAX_RECEIPT_KEYS = 250;
const MAX_EVIDENCE_LOG = 60;
const MAX_DAILY_CAP_DAYS = 14;
const MAX_EPOCH_RINGS = 36;
const MAX_ROOT_DAYS = 400;

export const ECOLOGY_STAGES = Object.freeze([
    { stage: 0, id: "seed", label: "Seed", minCare: 0, minRootDepth: 0 },
    { stage: 1, id: "sprout", label: "Sprout", minCare: 3, minRootDepth: 0 },
    { stage: 2, id: "sapling", label: "Sapling", minCare: 15, minRootDepth: 0.14 },
    { stage: 3, id: "young_tree", label: "Young tree", minCare: 45, minRootDepth: 0.34 },
    { stage: 4, id: "established", label: "Established tree", minCare: 120, minRootDepth: 0.58 },
    { stage: 5, id: "ancient_canopy", label: "Ancient canopy", minCare: 280, minRootDepth: 0.78 },
]);

const DAILY_SOFT_CAP = { water: 6, sunlight: 5, nutrients: 5, roots: 3 };
const HALF_SAT = { water: 3.5, sunlight: 3, nutrients: 3, roots: 1.8 };

const SOUTHERN_COUNTRIES = new Set(["AU", "NZ", "ZA", "AR", "CL", "BR", "UY", "PY", "PE", "BO"]);

function round4(n) {
    return Number((Number.isFinite(n) ? n : 0).toFixed(4));
}

function isoDateFrom(ts) {
    const str = String(ts || "");
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) { return str.slice(0, 10); }
    const d = new Date(str || Date.now());
    if (Number.isNaN(d.getTime())) { return new Date().toISOString().slice(0, 10); }
    return d.toISOString().slice(0, 10);
}

function periodKeyOf(dateKey) {
    return /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? dateKey.slice(0, 7) : "unknown";
}

function dominantPillarOf(totals = {}) {
    let bestKey = "water";
    let bestVal = -1;
    for (const k of CARE_KEYS) {
        const v = Number(totals[k] || 0);
        if (v > bestVal) { bestVal = v; bestKey = k; }
    }
    return bestKey;
}

/** Normalize any garden object into the full ecology-ready shape (backward-compatible).
 * @param {any} [raw]
 */
export function normalizeGarden(raw = {}) {
    /** @type {any} */
    const g = raw && typeof raw === "object" ? raw : {};
    return {
        species: ["oak", "cherry", "willow", "pine"].includes(g.species) ? g.species : "oak",
        stage: Math.max(0, Math.floor(Number(g.stage) || 0)),
        water: Math.max(0, Number(g.water) || 0),
        sunlight: Math.max(0, Number(g.sunlight) || 0),
        nutrients: Math.max(0, Number(g.nutrients) || 0),
        roots: Math.max(0, Number(g.roots) || 0),
        lastReason: typeof g.lastReason === "string" && g.lastReason ? g.lastReason : "A seed waiting for care",
        history: Array.isArray(g.history) ? [...g.history] : [],
        lastCareAt: g.lastCareAt || null,
        pet: g.pet && typeof g.pet === "object" ? { ...g.pet } : { type: "cat", name: "Tom", mood: "resting", careCount: 0 },
        petMemories: g.petMemories && typeof g.petMemories === "object" ? { ...g.petMemories } : undefined,
        petBondPoints: Math.max(0, Number(g.petBondPoints) || 0),
        // Ecology extensions (optional & additive; safe for STATE_VERSION = 8)
        receiptKeys: Array.isArray(g.receiptKeys) ? g.receiptKeys.slice(-MAX_RECEIPT_KEYS) : [],
        evidenceLog: Array.isArray(g.evidenceLog) ? g.evidenceLog.slice(0, MAX_EVIDENCE_LOG) : [],
        dailyCaps: g.dailyCaps && typeof g.dailyCaps === "object" ? { ...g.dailyCaps } : {},
        epochRings: Array.isArray(g.epochRings) ? g.epochRings.slice(0, MAX_EPOCH_RINGS) : [],
        rootDays: Array.isArray(g.rootDays) ? [...new Set(g.rootDays.filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort().slice(-MAX_ROOT_DAYS) : [],
        returnCount: Math.max(0, Math.floor(Number(g.returnCount) || 0)),
        legacyStageFloor: Math.max(0, Math.floor(Number(g.legacyStageFloor ?? g.stage) || 0)),
    };
}

/**
 * Michaelis-Menten marginal yield for a pillar on a single calendar day.
 * First real actions get crisp yield; excessive same-day logging saturates smoothly.
 */
export function marginalDailyYield(kind, rawPrev, rawDelta) {
    const cap = DAILY_SOFT_CAP[kind] ?? 5;
    const k = HALF_SAT[kind] ?? 3;
    const prev = Math.max(0, Number(rawPrev) || 0);
    const next = prev + Math.max(0, Number(rawDelta) || 0);
    const effPrev = (cap * prev) / (prev + k);
    const effNext = (cap * next) / (next + k);
    return round4(Math.max(0, effNext - effPrev));
}

function foldOverflowIntoEpochs(evidenceLog, existingRings) {
    if (evidenceLog.length <= MAX_EVIDENCE_LOG) {
        return { kept: evidenceLog, rings: existingRings };
    }
    const kept = evidenceLog.slice(0, MAX_EVIDENCE_LOG);
    const overflow = evidenceLog.slice(MAX_EVIDENCE_LOG);
    const ringMap = new Map(existingRings.map(r => [r.period, {
        ...r,
        totals: { water: 0, sunlight: 0, nutrients: 0, roots: 0, ...r.totals },
        distinctDays: Array.isArray(r.distinctDays) ? [...r.distinctDays] : [],
        milestones: Array.isArray(r.milestones) ? [...r.milestones] : [],
    }]));

    for (const item of overflow) {
        if (!item || !CARE_SET.has(item.kind)) { continue; }
        const pKey = periodKeyOf(item.dateKey || isoDateFrom(item.at));
        const cur = ringMap.get(pKey) || {
            id: `ring-${pKey}`,
            period: pKey,
            totals: { water: 0, sunlight: 0, nutrients: 0, roots: 0 },
            distinctDays: [],
            entryCount: 0,
            milestones: [],
            dominantPillar: "water",
        };
        cur.totals[item.kind] = round4(cur.totals[item.kind] + (Number(item.effectiveAmount ?? item.amount) || 0));
        cur.entryCount += 1;
        const dKey = item.dateKey || isoDateFrom(item.at);
        if (dKey && !cur.distinctDays.includes(dKey)) { cur.distinctDays.push(dKey); }
        if (item.reason && cur.milestones.length < 3 && !cur.milestones.includes(item.reason)) {
            cur.milestones.push(item.reason);
        }
        cur.dominantPillar = dominantPillarOf(cur.totals);
        ringMap.set(pKey, cur);
    }

    const rings = [...ringMap.values()]
        .map(r => ({ ...r, dayCount: r.distinctDays.length }))
        .sort((a, b) => b.period.localeCompare(a.period))
        .slice(0, MAX_EPOCH_RINGS);
    return { kept, rings };
}

function pruneDailyCaps(dailyCaps, keepDate) {
    const keys = Object.keys(dailyCaps).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort();
    const out = {};
    const keep = keys.includes(keepDate) ? keys.slice(-MAX_DAILY_CAP_DAYS) : [...keys.slice(-(MAX_DAILY_CAP_DAYS - 1)), keepDate];
    for (const k of keep) {
        if (dailyCaps[k]) { out[k] = { ...dailyCaps[k] }; }
    }
    return out;
}

/**
 * Record an idempotent, anti-spam structured evidence event into the garden.
 * If `sourceId` is supplied, `(sourceKind, sourceId, dateKey, actionKind)` deduplicates
 * toggle-spam and applies Michaelis-Menten daily saturation.
 * @returns {{ garden: any, applied: boolean, duplicate: boolean, effectiveAmount: number, receipt: any }}
 */
export function recordEcologyEvidence(rawGarden, event = {}) {
    const g = normalizeGarden(rawGarden);
    const kind = CARE_SET.has(event.kind) ? event.kind : "water";
    const rawAmount = Math.max(0.25, Number(event.amount) || 1);
    const now = event.now || new Date().toISOString();
    const dateKey = event.dateKey && /^\d{4}-\d{2}-\d{2}$/.test(event.dateKey)
        ? event.dateKey
        : isoDateFrom(now);
    const sourceKind = String(event.sourceKind || "manual");
    const sourceId = event.sourceId != null && String(event.sourceId).trim() ? String(event.sourceId).trim() : "";
    const actionKind = String(event.actionKind || kind);
    const reason = String(event.reason || `Garden received ${kind}`).trim();

    const dedupeKey = sourceId ? `${sourceKind}:${sourceId}:${dateKey}:${actionKind}` : "";
    if (dedupeKey && g.receiptKeys.includes(dedupeKey)) {
        return { garden: g, applied: false, duplicate: true, effectiveAmount: 0, receipt: null };
    }

    // Track gentle return after >=3 days away (never penalizes; deepens roots!)
    const prevMs = g.lastCareAt ? Date.parse(g.lastCareAt) : NaN;
    const nowMs = Date.parse(now);
    const isReturn = Number.isFinite(prevMs) && Number.isFinite(nowMs) && (nowMs - prevMs) >= 3 * 86400000;
    const returnCount = g.returnCount + (isReturn ? 1 : 0);

    // Apply Michaelis-Menten daily soft saturation when structured sourceId is provided
    const dayBucket = { water: 0, sunlight: 0, nutrients: 0, roots: 0, ...(g.dailyCaps[dateKey] || {}) };
    const effectiveAmount = sourceId
        ? marginalDailyYield(kind, dayBucket[kind], rawAmount)
        : rawAmount;
    dayBucket[kind] = round4(dayBucket[kind] + rawAmount);
    const dailyCaps = pruneDailyCaps({ ...g.dailyCaps, [dateKey]: dayBucket }, dateKey);

    const effectiveDelta = Math.max(0, round4(effectiveAmount));
    g[kind] = round4(g[kind] + (sourceId ? effectiveDelta : Math.max(1, rawAmount)));

    // Keep distinct-day tracking for slow-foundation roots
    const rootDays = new Set(g.rootDays);
    if (kind === "roots" || isReturn) {
        rootDays.add(dateKey);
    }
    const nextRootDays = [...rootDays].sort().slice(-MAX_ROOT_DAYS);

    const receipt = {
        id: `ev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        kind,
        amount: sourceId ? effectiveDelta : Math.max(1, rawAmount),
        rawAmount,
        effectiveAmount: sourceId ? effectiveDelta : Math.max(1, rawAmount),
        reason,
        sourceKind,
        sourceId,
        actionKind,
        dateKey,
        at: now,
        isReturn,
    };

    const { kept, rings } = foldOverflowIntoEpochs([receipt, ...g.evidenceLog], g.epochRings);
    const receiptKeys = dedupeKey
        ? [...g.receiptKeys.filter(k => k !== dedupeKey), dedupeKey].slice(-MAX_RECEIPT_KEYS)
        : g.receiptKeys;

    const historyEntry = { kind, amount: sourceId ? round4(Math.max(0.1, effectiveDelta)) : Math.max(1, rawAmount), reason, at: now, ...(sourceId ? { sourceKind, sourceId } : {}) };
    const nextHistory = [historyEntry, ...g.history].slice(0, 30);

    const nextBase = {
        ...g,
        receiptKeys,
        evidenceLog: kept,
        dailyCaps,
        epochRings: rings,
        rootDays: nextRootDays,
        returnCount,
        lastReason: isReturn ? `${reason} (gentle return)` : reason,
        lastCareAt: now,
        history: nextHistory,
    };

    // Keep legacy scalar `stage` aligned with ecological stage (never regressing legacy gardens)
    const eco = computeEcologySnapshot(nextBase, { nowMs: Number.isFinite(nowMs) ? nowMs : Date.now() });
    nextBase.stage = eco.stage;
    return { garden: nextBase, applied: true, duplicate: false, effectiveAmount: receipt.effectiveAmount, receipt };
}

/** Strictly monotonic slow-foundation Root Depth R in [0, 1]. */
export function computeRootDepth(garden) {
    const g = normalizeGarden(garden);
    const distinctRootDays = Math.max(
        g.rootDays.length,
        // Infer minimal spread for legacy gardens lacking rootDays (capped gently so single binge stays shallow)
        g.roots > 0 ? Math.min(12, Math.ceil(g.roots * 0.6)) : 0,
    );
    const recoveryEvents = g.roots;
    const exponent = -(0.032 * distinctRootDays + 0.018 * Math.log1p(recoveryEvents) + 0.09 * Math.log1p(g.returnCount));
    return round4(Math.min(1, Math.max(0, 1 - Math.exp(exponent))));
}

/** Normalized Shannon entropy H in [0, 1] across the 4 ecological pillars. */
export function computePillarHarmony(garden) {
    const g = normalizeGarden(garden);
    const vec = CARE_KEYS.map(k => Math.max(0, Number(g[k] || 0)));
    const total = vec.reduce((s, v) => s + v, 0);
    if (total <= 0) {
        return { index: 0, shares: { water: 0.25, sunlight: 0.25, nutrients: 0.25, roots: 0.25 }, hint: "waiting", hintLabel: "Waiting for your first care signal" };
    }
    const shares = {};
    let entropy = 0;
    for (let i = 0; i < CARE_KEYS.length; i += 1) {
        const q = vec[i] / total;
        shares[CARE_KEYS[i]] = round4(q);
        if (q > 1e-6) { entropy -= q * Math.log(q); }
    }
    const index = round4(Math.min(1, Math.max(0, entropy / Math.log(4))));
    const actionShare = shares.water + shares.sunlight;
    const mindShare = shares.nutrients;
    const rootShare = shares.roots;

    let hint = "balanced";
    let hintLabel = "Balanced canopy, mind, and roots";
    if (total >= 6) {
        if (mindShare >= 0.48 && actionShare < 0.35) {
            hint = "thinking_ahead";
            hintLabel = "Blossom buds full of ideas — one tiny action helps them bloom";
        } else if (actionShare >= 0.78 && mindShare < 0.1) {
            hint = "acting_ahead";
            hintLabel = "Dense canopy of action — pause to capture one takeaway";
        } else if (rootShare < 0.12 && total >= 12) {
            hint = "foundation_light";
            hintLabel = "Strong leaves — rest or reflection deepens the roots underneath";
        }
    }
    return { index, shares, hint, hintLabel };
}

/** Fast 7-day EMA Canopy Vigor V in [0.28, 1.0], dormancy-clamped during rest/supportive mode. */
export function computeCanopyVigor(garden, { nowMs = Date.now(), isRestDay = false, suppressCooling = false } = {}) {
    const g = normalizeGarden(garden);
    const total = g.water + g.sunlight + g.nutrients + g.roots;
    if (total <= 0) { return 0.36; }

    const todayKey = new Date(nowMs).toISOString().slice(0, 10);
    const alpha = 0.32;
    let ema = 0.38;
    for (let i = 6; i >= 0; i -= 1) {
        const dKey = new Date(nowMs - i * 86400000).toISOString().slice(0, 10);
        const cap = g.dailyCaps[dKey];
        const dayActivity = cap
            ? Math.min(1, ((cap.water || 0) + (cap.sunlight || 0) + (cap.nutrients || 0) * 1.2 + (cap.roots || 0) * 0.8) / 5)
            : 0;
        if (dayActivity > 0) {
            const target = 0.48 + 0.52 * dayActivity;
            ema = ema + alpha * (target - ema);
        } else if (i === 0 && (isRestDay || suppressCooling)) {
            // Deliberate rest or Supportive mode freezes cooling completely
        } else if (!suppressCooling) {
            // Gentle cooling slope only, floored well above zero
            ema = Math.max(0.28, ema - 0.045);
        }
    }

    // Fallback warmth if legacy garden has recent lastCareAt but no dailyCaps yet
    if (Object.keys(g.dailyCaps).length === 0 && g.lastCareAt) {
        const lastMs = Date.parse(g.lastCareAt);
        const days = Number.isFinite(lastMs) ? Math.max(0, (nowMs - lastMs) / 86400000) : 14;
        if (days <= 2 || isRestDay || suppressCooling) { return 0.86; }
        if (days <= 7) { return round4(Math.max(0.55, 0.86 - (days - 2) * 0.05)); }
        return 0.4;
    }

    // Never leave an active user below vigor floor
    if (todayKey && g.dailyCaps[todayKey]) {
        return round4(Math.min(1, Math.max(0.52, ema)));
    }
    return round4(Math.min(1, Math.max(0.28, ema)));
}

/** Hysteresis-stabilized season machine aware of quiet days, rest/burnout, and optional hemisphere. */
export function resolveGardenSeason(garden, { nowMs = Date.now(), country = "BD", isRestDay = false, regime = "" } = {}) {
    const g = normalizeGarden(garden);
    const lastMs = g.lastCareAt ? Date.parse(g.lastCareAt) : NaN;
    const daysQuiet = Number.isFinite(lastMs) ? Math.max(0, (nowMs - lastMs) / 86400000) : Infinity;

    let activeDays7 = 0;
    for (let i = 0; i < 7; i += 1) {
        const dKey = new Date(nowMs - i * 86400000).toISOString().slice(0, 10);
        if (g.dailyCaps[dKey]) { activeDays7 += 1; }
    }

    if (!Number.isFinite(lastMs)) {
        return { key: "solstice_rest", legacyKey: "resting", label: "Quiet seed", description: "Waiting quietly whenever you are ready.", transitionReason: "no_care_yet", daysQuiet: 0 };
    }
    if (isRestDay || regime === "burnout_risk") {
        return { key: "solstice_rest", legacyKey: daysQuiet >= 7 ? "resting" : "growing", label: "Solstice rest", description: "Dormancy pause active — everything you grew stays safe.", transitionReason: isRestDay ? "deliberate_rest" : "burnout_protection", daysQuiet: Math.floor(daysQuiet) };
    }
    if (daysQuiet >= 7) {
        return { key: "solstice_rest", legacyKey: "resting", label: "Resting season", description: "Quietly holding every ring and root while you are away.", transitionReason: "quiet_week", daysQuiet: Math.floor(daysQuiet) };
    }

    const d = new Date(nowMs);
    const month = d.getUTCMonth(); // 0..11
    const isSouth = SOUTHERN_COUNTRIES.has(String(country || "").toUpperCase());
    const adjMonth = isSouth ? (month + 6) % 12 : month;
    const justReturned = g.returnCount > 0 && activeDays7 <= 2 && daysQuiet < 2;

    if (justReturned) {
        return { key: "spring", legacyKey: "growing", label: "Returning spring", description: "New shoots waking gently after rest.", transitionReason: "gentle_return", daysQuiet: Math.floor(daysQuiet) };
    }
    if (adjMonth >= 2 && adjMonth <= 4) {
        return { key: "spring", legacyKey: "growing", label: "Spring growth", description: "Fresh buds forming from steady care.", transitionReason: "calendar_spring", daysQuiet: Math.floor(daysQuiet) };
    }
    if (adjMonth >= 8 && adjMonth <= 10) {
        return { key: "autumn", legacyKey: "growing", label: "Autumn harvest", description: "Turning accumulated effort into deep roots.", transitionReason: "calendar_autumn", daysQuiet: Math.floor(daysQuiet) };
    }
    return { key: "summer", legacyKey: "growing", label: "Growing season", description: "Recently tended with steady care.", transitionReason: "active_rhythm", daysQuiet: Math.floor(daysQuiet) };
}

/** Determine dual-gate botanical stage (with non-regression floor for legacy gardens). */
export function resolveBotanicalStage(totalCare, rootDepth, legacyFloor = 0) {
    let earned = 0;
    for (const meta of ECOLOGY_STAGES) {
        if (totalCare >= meta.minCare && rootDepth >= meta.minRootDepth) {
            earned = meta.stage;
        }
    }
    const safeFloor = Math.min(4, Math.max(0, Math.floor(Number(legacyFloor) || 0)));
    const stage = Math.max(earned, safeFloor);
    const cur = ECOLOGY_STAGES[stage] || ECOLOGY_STAGES[0];
    const next = ECOLOGY_STAGES[stage + 1] || null;
    const carePct = next ? Math.min(1, Math.max(0, (totalCare - cur.minCare) / Math.max(1, next.minCare - cur.minCare))) : 1;
    const rootPct = next && next.minRootDepth > cur.minRootDepth
        ? Math.min(1, Math.max(0, (rootDepth - cur.minRootDepth) / (next.minRootDepth - cur.minRootDepth)))
        : 1;
    const gatePct = Math.round(Math.min(carePct, rootPct) * 100);
    const bottleneck = !next ? "max" : (carePct < rootPct ? "care" : "roots");

    return {
        stage,
        earnedStage: earned,
        label: cur.label,
        id: cur.id,
        nextStage: next,
        carePct: Math.round(carePct * 100),
        rootPct: Math.round(rootPct * 100),
        gatePct,
        bottleneck,
    };
}

/** Compute the complete EcologySnapshot driving both Garden UI and Intelligence Coach. */
export function computeEcologySnapshot(rawGarden, options = {}) {
    const g = normalizeGarden(rawGarden);
    const nowMs = Number.isFinite(options.nowMs) ? options.nowMs : Date.now();
    const totalCare = round4(g.water + g.sunlight + g.nutrients + g.roots);
    const rootDepth = computeRootDepth(g);
    const harmony = computePillarHarmony(g);
    const vigor = computeCanopyVigor(g, {
        nowMs,
        isRestDay: Boolean(options.isRestDay),
        suppressCooling: Boolean(options.suppressCooling),
    });
    const season = resolveGardenSeason(g, {
        nowMs,
        country: options.country || "BD",
        isRestDay: Boolean(options.isRestDay),
        regime: options.regime || "",
    });
    const stageInfo = resolveBotanicalStage(totalCare, rootDepth, g.legacyStageFloor);

    // Deterministic SVG morphology parameters
    const morphology = {
        species: g.species,
        stage: stageInfo.stage,
        trunkHeight: Math.round(28 + stageInfo.stage * 18 + vigor * 10),
        trunkWidth: Math.round(6 + stageInfo.stage * 3.8 + rootDepth * 7),
        branchDepth: Math.min(4, stageInfo.stage === 0 ? 0 : Math.ceil(stageInfo.stage * 0.85)),
        canopyRadius: Math.round(14 + stageInfo.stage * 11 + vigor * 12),
        rootSpread: Math.round(18 + rootDepth * 64 + Math.min(18, stageInfo.stage * 4)),
        rootBranches: Math.max(2, Math.min(8, Math.round(2 + rootDepth * 6))),
        ringCount: Math.max(0, Math.min(12, g.epochRings.length + Math.round(rootDepth * 5))),
        leafDensity: round4(Math.min(1, 0.25 + vigor * 0.55 + Math.min(0.2, stageInfo.stage * 0.04))),
        blossomCount: Math.min(18, Math.round((harmony.shares.nutrients || 0) * 16 + (season.key === "spring" ? 6 : 0) + (g.nutrients >= 2 ? 3 : 0))),
        ambientMotes: harmony.index >= 0.72 && season.key !== "solstice_rest" ? Math.min(8, 3 + Math.round(harmony.index * 5)) : 0,
    };

    return {
        species: g.species,
        water: g.water,
        sunlight: g.sunlight,
        nutrients: g.nutrients,
        roots: g.roots,
        totalCare,
        rootDepth,
        vigor,
        harmony,
        season,
        stage: stageInfo.stage,
        stageLabel: stageInfo.label,
        stageInfo,
        distinctRootDays: g.rootDays.length,
        returnCount: g.returnCount,
        epochRingCount: g.epochRings.length,
        morphology,
    };
}

/** Return exact provenance receipts and epoch summary for an interactive tree SVG zone. */
export function getZoneEvidence(rawGarden, zone = "canopy") {
    const g = normalizeGarden(rawGarden);
    const zoneKinds = {
        roots: ["roots"],
        canopy: ["water", "sunlight"],
        blossoms: ["nutrients"],
        trunk: CARE_KEYS,
    };
    const allowed = new Set(zoneKinds[zone] || CARE_KEYS);
    const source = g.evidenceLog.length ? g.evidenceLog : g.history;
    const receipts = source.filter(e => e && allowed.has(e.kind)).slice(0, 8);
    const ringSummary = g.epochRings.slice(0, 6);
    const labels = {
        roots: "Roots · slow foundation (rest, reflection, hard recall, returns)",
        canopy: "Canopy · daily care (habits & completed tasks)",
        blossoms: "Blossoms · active learning (recall & applied ideas)",
        trunk: "Trunk rings · permanent timeline & epoch history",
    };
    return {
        zone,
        title: labels[zone] || labels.trunk,
        receipts,
        rings: zone === "trunk" || zone === "roots" ? ringSummary : [],
        totalReceipts: source.filter(e => e && allowed.has(e.kind)).length,
    };
}
