/* taste-analysis.js: Multi-signal statistical taste & pattern inference for Discover.
   Cross-references library items, ratings, shelves, moods/energy, experiments, and
   linked habits using stat-bounds.js (Wilson Score 95% CIs, base-rate binomial z-tests,
   single-pool Benjamini-Hochberg FDR control, and conservative interval comparison).
   Pure, browser-free, clock-injectable domain module. Never fabricates claims on small
   samples or turns tentative associations into personality labels. */

import { catalogTypeMeta, normalizeDiscoverCatalog } from "../contracts/catalog-schema.js";
import { normalizeExperiments, normalizeObservationPrefs } from "../self-discovery.js";
import { selectActiveHabits, selectHabitCompletedDates, selectMoodEntries } from "../selectors.js";
import {
    benjaminiHochberg,
    binomialZScore,
    compareProportions,
    formatWilsonRange,
    wilsonInterval,
} from "./stat-bounds.js";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_FDR_Q = 0.15;
const DEFAULT_MIN_SAMPLE = 3;
const MAX_CANDIDATE_TAGS = 16;
const MIN_EFFECT_DIFF = 0.12;
const EARLY_CUE_MAX_P = 0.10;
const EARLY_CUE_MIN_DIFF = 0.15;
const EARLY_CUE_MIN_N = 4;
const SIGNAL_MIN_N = 5;
const MAX_EVIDENCE = 6;
const MAX_WINDOW_DAYS = 180;

const SIGNAL_LABELS = Object.freeze({
    rating: "Ratings",
    shelf: "Shelves",
    follow_through: "Follow-through",
    mood: "Mood days",
    energy: "Energy days",
    experiment: "Experiments",
    habit: "Linked habits",
});

function hasBaseVariance(k, n, minTotal = 5) {
    if (n < minTotal || k <= 0 || k >= n) { return false; }
    const p = k / n;
    return p >= 0.02 && p <= 0.98;
}

function normalizeTag(raw) {
    return String(raw || "").trim().toLowerCase();
}

function tagMatchesText(tag, text) {
    if (!tag || tag.length < 3 || !text) { return false; }
    const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(text);
}

function buildShelfIndex(settings = {}) {
    const map = new Map();
    const add = (id, name) => {
        const cleanId = String(id || "").trim();
        if (!cleanId) { return; }
        const list = map.get(cleanId) || [];
        if (name && !list.includes(name)) { list.push(name); }
        map.set(cleanId, list);
    };
    const shelves = Array.isArray(settings?.discoverShelves) ? settings.discoverShelves : [];
    for (const shelf of shelves) {
        if (!shelf || typeof shelf !== "object") { continue; }
        const label = String(shelf.name || `Shelf ${shelf.number || 1}`).trim();
        for (const id of Array.isArray(shelf.itemIds) ? shelf.itemIds : []) {
            add(id, label);
        }
    }
    const legacy = Array.isArray(settings?.discoverShelfItemIds) ? settings.discoverShelfItemIds : [];
    for (const id of legacy) {
        if (!map.has(String(id || "").trim())) {
            add(id, "Saved Shelf");
        }
    }
    return map;
}

function cutoffDateKey(today, windowDays) {
    if (!ISO_DATE_RE.test(today) || !Number.isFinite(windowDays) || windowDays <= 0) { return ""; }
    const ms = Date.parse(`${today}T00:00:00Z`);
    if (!Number.isFinite(ms)) { return ""; }
    return new Date(ms - (Math.min(MAX_WINDOW_DAYS, Math.floor(windowDays)) - 1) * 86400000)
        .toISOString()
        .slice(0, 10);
}

function inDateRange(dateKey, minDate, maxDate) {
    if (!ISO_DATE_RE.test(dateKey)) { return false; }
    if (minDate && dateKey < minDate) { return false; }
    if (maxDate && dateKey > maxDate) { return false; }
    return true;
}

function pct(v) {
    return `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`;
}

function formatLift(lift) {
    return `${Number(lift || 1).toFixed(2)}×`;
}

/**
 * Push a binomial hypothesis candidate into `pool` if the slice has enough samples.
 * Never evaluates zero-variance baselines to prevent phantom z-scores.
 */
function addCandidate(pool, {
    id,
    signal,
    subjectKind,
    subject,
    subjectLabel,
    metricLabel,
    k,
    n,
    baseK,
    baseN,
    minSample,
    minBaseTotal = 5,
    evidenceRecords,
    caveat,
}) {
    if (n < minSample || !hasBaseVariance(baseK, baseN, minBaseTotal)) { return; }
    const baseRate = baseK / baseN;
    const stats = binomialZScore(k, n, baseRate);
    const ci = wilsonInterval(k, n);
    const diff = Number((stats.rate - baseRate).toFixed(4));
    const direction = diff >= 0 ? "higher" : "lower";
    const subjectPhrase = subjectKind === "tag" ? subjectLabel : subjectLabel;
    const title = direction === "higher"
        ? `Higher ${metricLabel} for ${subjectPhrase}`
        : `Lower ${metricLabel} for ${subjectPhrase}`;
    pool.push({
        id,
        signal,
        signalLabel: SIGNAL_LABELS[signal] || signal,
        subjectKind,
        subject,
        subjectLabel,
        metricLabel,
        direction,
        title,
        k,
        n,
        rate: stats.rate,
        baseK,
        baseN,
        baseRate: Number(baseRate.toFixed(4)),
        diff,
        absDiff: Math.abs(diff),
        lift: stats.lift,
        ci,
        z: stats.z,
        pValue: stats.pValue,
        evidenceRecords: (evidenceRecords || []).slice(0, MAX_EVIDENCE),
        caveat,
    });
}

function formatHypothesisText(item, fdrAccepted, qValue) {
    const dirWord = item.direction === "higher" ? "higher" : "lower";
    const base = `Hypothesis: ${item.subjectLabel} shows ${dirWord} ${item.metricLabel} (${item.k}/${item.n} = ${pct(item.rate)}, 95% CI ${formatWilsonRange(item.ci)}) vs. your baseline (${pct(item.baseRate)}, ${formatLift(item.lift)} lift).`;
    if (fdrAccepted && item.n >= SIGNAL_MIN_N && item.absDiff >= MIN_EFFECT_DIFF) {
        return `${base} Passed Benjamini–Hochberg FDR check (q=${Number(qValue).toFixed(3)}) — still tentative, correlation does not imply cause.`;
    }
    if (!fdrAccepted) {
        return `${base} Early cue only — did not pass multiple-test FDR adjustment (q=${Number(qValue).toFixed(3)}).`;
    }
    return `${base} Early cue only — sample size or effect difference is still modest.`;
}

function classifyWithheldReason(item, qValue, fdrQ) {
    if (!item.fdrAccepted && item.pValue >= EARLY_CUE_MAX_P) {
        return `No clear separation from baseline (p=${item.pValue.toFixed(3)}, q=${qValue.toFixed(3)} > ${fdrQ}).`;
    }
    if (!item.fdrAccepted) {
        return `Filtered by FDR adjustment (q=${qValue.toFixed(3)} > ${fdrQ}).`;
    }
    if (item.n < SIGNAL_MIN_N) {
        return `Small sample (n=${item.n} < ${SIGNAL_MIN_N}).`;
    }
    return `Small difference from baseline (${pct(item.absDiff)} < ${pct(MIN_EFFECT_DIFF)}).`;
}

function computeTopRatedTypeComparison(typeStats) {
    const eligible = [];
    for (const [typeId, st] of typeStats.entries()) {
        if (st.ratedN >= DEFAULT_MIN_SAMPLE) {
            eligible.push({
                id: typeId,
                label: catalogTypeMeta(typeId).label,
                k: st.highRatedK,
                n: st.ratedN,
                rate: st.highRatedK / st.ratedN,
            });
        }
    }
    if (eligible.length < 2) { return null; }
    eligible.sort((a, b) => b.rate - a.rate || b.n - a.n || a.label.localeCompare(b.label));
    const best = eligible[0];
    const lowest = eligible[eligible.length - 1];
    if (best.id === lowest.id) { return null; }
    const cmp = compareProportions(best, lowest);
    return {
        a: { id: best.id, label: best.label, k: best.k, n: best.n, range: formatWilsonRange(cmp.ciA) },
        b: { id: lowest.id, label: lowest.label, k: lowest.k, n: lowest.n, range: formatWilsonRange(cmp.ciB) },
        verdict: cmp.verdict,
        winnerLabel: cmp.winner === best.id ? best.label : (cmp.winner === lowest.id ? lowest.label : null),
        note: cmp.verdict === "clear_leader"
            ? `${cmp.winner === best.id ? best.label : lowest.label} leads with non-overlapping 95% Wilson intervals (${formatWilsonRange(cmp.ciA)} vs. ${formatWilsonRange(cmp.ciB)}).`
            : `Comparing ${best.label} (${formatWilsonRange(cmp.ciA)}) vs. ${lowest.label} (${formatWilsonRange(cmp.ciB)}): intervals overlap — too uncertain to rank one above the other.`,
    };
}

function buildMultiSignalThemes(visibleHypotheses) {
    const bySubject = new Map();
    for (const h of visibleHypotheses) {
        const key = `${h.subjectKind}:${h.subject}`;
        const list = bySubject.get(key) || [];
        list.push(h);
        bySubject.set(key, list);
    }
    const themes = [];
    for (const list of bySubject.values()) {
        const distinctSignals = new Set(list.map(x => x.signal));
        if (distinctSignals.size < 2) { continue; }
        const higherCount = list.filter(x => x.direction === "higher").length;
        const lowerCount = list.length - higherCount;
        const alignedDirection = higherCount >= lowerCount ? "higher" : "lower";
        const aligned = list.filter(x => x.direction === alignedDirection);
        if (new Set(aligned.map(x => x.signal)).size < 2) { continue; }
        themes.push({
            subjectKind: list[0].subjectKind,
            subject: list[0].subject,
            subjectLabel: list[0].subjectLabel,
            direction: alignedDirection,
            signalCount: new Set(aligned.map(x => x.signal)).size,
            signals: aligned.map(x => x.signalLabel),
            strongCount: aligned.filter(x => x.status === "signal").length,
            summary: `${list[0].subjectLabel} aligns across ${new Set(aligned.map(x => x.signal)).size} signals (${aligned.map(x => x.signalLabel).join(", ")}) leaning ${alignedDirection} than baseline.`,
        });
    }
    return themes.sort((a, b) => b.strongCount - a.strongCount || b.signalCount - a.signalCount || a.subjectLabel.localeCompare(b.subjectLabel));
}

function collectCatalogStructures(items, shelfIndex, minDate, maxDate) {
    const tagStats = new Map();
    const typeStats = new Map();
    const historyDates = new Set();
    const historyByDate = new Map(); // date -> { tags: Set, types: Set, titles: string[] }

    let ratedItems = 0;
    let highRatedAll = 0;
    let shelvedItems = 0;
    let activeOrDoneAll = 0;

    const ensureBucket = (map, key) => {
        if (!map.has(key)) {
            map.set(key, {
                count: 0,
                ratedN: 0,
                highRatedK: 0,
                shelvedK: 0,
                activeDoneK: 0,
                ratingEvidence: [],
                shelfEvidence: [],
                followEvidence: [],
                sessionDates: new Set(),
                moodEvidence: [],
                energyEvidence: [],
            });
        }
        return map.get(key);
    };

    for (const it of items) {
        const isRated = Number.isInteger(it.rating) && it.rating >= 1 && it.rating <= 5;
        const isHighRated = isRated && it.rating >= 4;
        const shelvesForItem = shelfIndex.get(it.id) || [];
        const isShelved = shelvesForItem.length > 0;
        const isFollow = it.status === "ongoing" || it.status === "done";

        if (isRated) { ratedItems += 1; if (isHighRated) { highRatedAll += 1; } }
        if (isShelved) { shelvedItems += 1; }
        if (isFollow) { activeOrDoneAll += 1; }

        const uniqueTags = [...new Set((it.tags || []).map(normalizeTag).filter(Boolean))];
        const typeBucket = ensureBucket(typeStats, it.type);
        typeBucket.count += 1;
        if (isRated) {
            typeBucket.ratedN += 1;
            if (isHighRated) { typeBucket.highRatedK += 1; }
            typeBucket.ratingEvidence.push(`${it.title}: ${it.rating}/5`);
        }
        if (isShelved) {
            typeBucket.shelvedK += 1;
            typeBucket.shelfEvidence.push(`${it.title} (${shelvesForItem[0]})`);
        }
        if (isFollow) {
            typeBucket.activeDoneK += 1;
            typeBucket.followEvidence.push(`${it.title} [${it.status}]`);
        }

        for (const tag of uniqueTags) {
            const tb = ensureBucket(tagStats, tag);
            tb.count += 1;
            if (isRated) {
                tb.ratedN += 1;
                if (isHighRated) { tb.highRatedK += 1; }
                tb.ratingEvidence.push(`${it.title}: ${it.rating}/5`);
            }
            if (isShelved) {
                tb.shelvedK += 1;
                tb.shelfEvidence.push(`${it.title} (${shelvesForItem[0]})`);
            }
            if (isFollow) {
                tb.activeDoneK += 1;
                tb.followEvidence.push(`${it.title} [${it.status}]`);
            }
        }

        // Deduplicated session dates per item/tag/type
        const itemHist = Array.isArray(it.history) ? it.history : [];
        for (const h of itemHist) {
            const dKey = String(h?.date || "").slice(0, 10);
            if (!inDateRange(dKey, minDate, maxDate)) { continue; }
            historyDates.add(dKey);
            typeBucket.sessionDates.add(dKey);
            for (const tag of uniqueTags) {
                tagStats.get(tag)?.sessionDates.add(dKey);
            }
            let dayBag = historyByDate.get(dKey);
            if (!dayBag) {
                dayBag = { tags: new Set(), types: new Set(), titles: [] };
                historyByDate.set(dKey, dayBag);
            }
            dayBag.types.add(it.type);
            for (const tag of uniqueTags) { dayBag.tags.add(tag); }
            if (dayBag.titles.length < 3 && !dayBag.titles.includes(it.title)) {
                dayBag.titles.push(it.title);
            }
        }
    }

    return {
        tagStats,
        typeStats,
        historyDates,
        historyByDate,
        ratedItems,
        highRatedAll,
        shelvedItems,
        activeOrDoneAll,
    };
}

/**
 * Run multi-signal, FDR-controlled taste & theme self-analysis across library items,
 * ratings, shelves, mood/energy logs, experiments, and linked habits.
 * @param {any} [srcState]
 * @param {{
 *   today?: string,
 *   windowDays?: number,
 *   fdrQ?: number,
 *   minSample?: number,
 *   prefs?: any,
 *   catalog?: any[] | null,
 * }} [opts]
 */
export function analyzeMultiSignalTaste(srcState = {}, {
    today = new Date().toISOString().slice(0, 10),
    windowDays = 0,
    fdrQ = DEFAULT_FDR_Q,
    minSample = DEFAULT_MIN_SAMPLE,
    prefs = null,
    catalog = null,
} = {}) {
    /** @type {any} */
    const s = srcState && typeof srcState === "object" ? srcState : {};
    const settings = s.settings && typeof s.settings === "object" ? s.settings : {};
    const normPrefs = normalizeObservationPrefs(prefs ?? settings.observationPrefs);
    const dismissedSet = new Set(normPrefs.dismissedIds);
    const minDate = windowDays > 0 ? cutoffDateKey(today, windowDays) : "";
    const maxDate = ISO_DATE_RE.test(today) ? today : "";

    const items = Array.isArray(catalog)
        ? normalizeDiscoverCatalog(catalog)
        : (Array.isArray(settings.discoverCatalog) ? normalizeDiscoverCatalog(settings.discoverCatalog) : []);
    const shelfIndex = buildShelfIndex(settings);
    const activeHabits = selectActiveHabits(s.habits);
    const moods = selectMoodEntries(s).filter(m => inDateRange(m.date, minDate, maxDate));
    const moodByDate = new Map(moods.map(m => [m.date, m]));
    const energyMoods = moods.filter(m => m.energy !== null);
    const experiments = normalizeExperiments(s.experiments);

    const cat = collectCatalogStructures(items, shelfIndex, minDate, maxDate);
    const totalItems = items.length;
    const baseMoodHighK = moods.filter(m => m.mood >= 4).length;
    const baseEnergyHighK = energyMoods.filter(m => (m.energy ?? 0) >= 4).length;

    const allObsWithEnergy = [];
    for (const exp of experiments) {
        const expText = `${exp.question} ${exp.idea} ${exp.learning}`;
        for (const obs of exp.observations) {
            const obsDate = String(obs.date || "").slice(0, 10);
            if (obsDate && !inDateRange(obsDate, minDate, maxDate)) { continue; }
            allObsWithEnergy.push({ exp, obs, obsDate, text: `${expText} ${obs.text}` });
        }
    }
    const energyObs = allObsWithEnergy.filter(x => x.obs.energy === "low" || x.obs.energy === "steady" || x.obs.energy === "high");
    const baseExpPosK = energyObs.filter(x => x.obs.energy === "high" || x.obs.energy === "steady").length;

    // Candidate tags capped to avoid inflating multiple-testing penalty with one-off noise tags
    const candidateTags = [...cat.tagStats.entries()]
        .filter(([, st]) => st.count >= minSample)
        .sort((a, b) => b[1].count - a[1].count || b[1].sessionDates.size - a[1].sessionDates.size || a[0].localeCompare(b[0]))
        .slice(0, MAX_CANDIDATE_TAGS);

    const pool = [];

    // 1. Tag-level signals (rating, shelf, follow-through, mood days, energy days, experiments)
    for (const [tag, st] of candidateTags) {
        const label = `#${tag}`;
        addCandidate(pool, {
            id: `taste:rating:tag:${tag}`,
            signal: "rating",
            subjectKind: "tag",
            subject: tag,
            subjectLabel: label,
            metricLabel: "4–5★ ratings",
            k: st.highRatedK,
            n: st.ratedN,
            baseK: cat.highRatedAll,
            baseN: cat.ratedItems,
            minSample,
            evidenceRecords: st.ratingEvidence,
            caveat: "Based on items you chose to rate; unrated items are excluded.",
        });
        addCandidate(pool, {
            id: `taste:shelf:tag:${tag}`,
            signal: "shelf",
            subjectKind: "tag",
            subject: tag,
            subjectLabel: label,
            metricLabel: "shelf saves",
            k: st.shelvedK,
            n: st.count,
            baseK: cat.shelvedItems,
            baseN: totalItems,
            minSample,
            evidenceRecords: st.shelfEvidence,
            caveat: "Tracks which themes you pin to Memory Palace shelves vs. the rest of your library.",
        });
        addCandidate(pool, {
            id: `taste:follow:tag:${tag}`,
            signal: "follow_through",
            subjectKind: "tag",
            subject: tag,
            subjectLabel: label,
            metricLabel: "ongoing/done follow-through",
            k: st.activeDoneK,
            n: st.count,
            baseK: cat.activeOrDoneAll,
            baseN: totalItems,
            minSample,
            minBaseTotal: 6,
            evidenceRecords: st.followEvidence,
            caveat: "Compares started or finished items against planned-only items.",
        });

        // Deduplicated mood & energy joins by date
        let moodN = 0, moodHighK = 0, energyN = 0, energyHighK = 0;
        const moodEv = [];
        const energyEv = [];
        for (const dKey of [...st.sessionDates].sort()) {
            const m = moodByDate.get(dKey);
            if (!m) { continue; }
            moodN += 1;
            if (m.mood >= 4) { moodHighK += 1; }
            moodEv.push(`${dKey}: mood ${m.mood}/5 (${(cat.historyByDate.get(dKey)?.titles || []).slice(0, 2).join(", ")})`);
            if (m.energy !== null) {
                energyN += 1;
                if (m.energy >= 4) { energyHighK += 1; }
                energyEv.push(`${dKey}: energy ${m.energy}/5 (${(cat.historyByDate.get(dKey)?.titles || []).slice(0, 2).join(", ")})`);
            }
        }
        addCandidate(pool, {
            id: `taste:mood:tag:${tag}`,
            signal: "mood",
            subjectKind: "tag",
            subject: tag,
            subjectLabel: label,
            metricLabel: "good-mood days (4–5/5)",
            k: moodHighK,
            n: moodN,
            baseK: baseMoodHighK,
            baseN: moods.length,
            minSample,
            evidenceRecords: moodEv,
            caveat: "Deduplicated to 1 vote per day. Same-day overlap does not prove which caused the other.",
        });
        addCandidate(pool, {
            id: `taste:energy:tag:${tag}`,
            signal: "energy",
            subjectKind: "tag",
            subject: tag,
            subjectLabel: label,
            metricLabel: "high-energy days (4–5/5)",
            k: energyHighK,
            n: energyN,
            baseK: baseEnergyHighK,
            baseN: energyMoods.length,
            minSample,
            evidenceRecords: energyEv,
            caveat: "Deduplicated to 1 vote per day; energy depends on sleep, rest, and context too.",
        });

        // Experiment resonance (whole-word tag mention OR same-day co-occurrence)
        const matchingObs = energyObs.filter(entry => {
            if (tagMatchesText(tag, entry.text)) { return true; }
            if (entry.obsDate && cat.historyByDate.get(entry.obsDate)?.tags.has(tag)) { return true; }
            return false;
        });
        if (matchingObs.length >= minSample) {
            const posK = matchingObs.filter(x => x.obs.energy === "high" || x.obs.energy === "steady").length;
            addCandidate(pool, {
                id: `taste:exp:tag:${tag}`,
                signal: "experiment",
                subjectKind: "tag",
                subject: tag,
                subjectLabel: label,
                metricLabel: "steady/high experiment observations",
                k: posK,
                n: matchingObs.length,
                baseK: baseExpPosK,
                baseN: energyObs.length,
                minSample,
                evidenceRecords: matchingObs.map(x => `${x.obsDate || "Note"} (${x.exp.question}): ${x.obs.text} [${x.obs.energy}]`),
                caveat: "Matched via keyword overlap or same-day observation logs across your experiments.",
            });
        }
    }

    // 2. Media/category type signals (rating, shelf, follow-through, mood, energy, linked habits)
    const habitDoneSets = new Map(activeHabits.map(h => [h.id, new Set(selectHabitCompletedDates(h).filter(d => inDateRange(d, minDate, maxDate)))]));
    const linkedHabitCount = new Set(
        items.map(it => it.linkedHabitId).filter(id => id && habitDoneSets.has(id)),
    ).size;

    for (const [typeId, st] of cat.typeStats.entries()) {
        const label = catalogTypeMeta(typeId).label;
        addCandidate(pool, {
            id: `taste:rating:type:${typeId}`,
            signal: "rating",
            subjectKind: "type",
            subject: typeId,
            subjectLabel: label,
            metricLabel: "4–5★ ratings",
            k: st.highRatedK,
            n: st.ratedN,
            baseK: cat.highRatedAll,
            baseN: cat.ratedItems,
            minSample,
            evidenceRecords: st.ratingEvidence,
            caveat: "Based only on rated items; sample bias is possible if you rate favorites first.",
        });
        addCandidate(pool, {
            id: `taste:shelf:type:${typeId}`,
            signal: "shelf",
            subjectKind: "type",
            subject: typeId,
            subjectLabel: label,
            metricLabel: "shelf saves",
            k: st.shelvedK,
            n: st.count,
            baseK: cat.shelvedItems,
            baseN: totalItems,
            minSample,
            evidenceRecords: st.shelfEvidence,
            caveat: "Measures how often this category is pinned to Memory Palace shelves.",
        });
        addCandidate(pool, {
            id: `taste:follow:type:${typeId}`,
            signal: "follow_through",
            subjectKind: "type",
            subject: typeId,
            subjectLabel: label,
            metricLabel: "ongoing/done follow-through",
            k: st.activeDoneK,
            n: st.count,
            baseK: cat.activeOrDoneAll,
            baseN: totalItems,
            minSample,
            minBaseTotal: 6,
            evidenceRecords: st.followEvidence,
            caveat: "Compares started or completed items against planned items.",
        });

        let moodN = 0, moodHighK = 0, energyN = 0, energyHighK = 0;
        const moodEv = [];
        const energyEv = [];
        for (const dKey of [...st.sessionDates].sort()) {
            const m = moodByDate.get(dKey);
            if (!m) { continue; }
            moodN += 1;
            if (m.mood >= 4) { moodHighK += 1; }
            moodEv.push(`${dKey}: mood ${m.mood}/5`);
            if (m.energy !== null) {
                energyN += 1;
                if (m.energy >= 4) { energyHighK += 1; }
                energyEv.push(`${dKey}: energy ${m.energy}/5`);
            }
        }
        addCandidate(pool, {
            id: `taste:mood:type:${typeId}`,
            signal: "mood",
            subjectKind: "type",
            subject: typeId,
            subjectLabel: label,
            metricLabel: "good-mood days (4–5/5)",
            k: moodHighK,
            n: moodN,
            baseK: baseMoodHighK,
            baseN: moods.length,
            minSample,
            evidenceRecords: moodEv,
            caveat: "Deduplicated to 1 day per vote. Good moods can drive logging just as much as logging supports mood.",
        });
        addCandidate(pool, {
            id: `taste:energy:type:${typeId}`,
            signal: "energy",
            subjectKind: "type",
            subject: typeId,
            subjectLabel: label,
            metricLabel: "high-energy days (4–5/5)",
            k: energyHighK,
            n: energyN,
            baseK: baseEnergyHighK,
            baseN: energyMoods.length,
            minSample,
            evidenceRecords: energyEv,
            caveat: "Deduplicated to 1 day per vote; confounded by daily energy variability.",
        });

        // Linked-habit completion rate on days when this category was logged vs. habit baseline
        const linkedIds = [...new Set(items.filter(it => it.type === typeId && habitDoneSets.has(it.linkedHabitId)).map(it => it.linkedHabitId))];
        if (linkedIds.length > 0 && st.sessionDates.size >= minSample) {
            const habitSpanDates = new Set(st.sessionDates);
            for (const hid of linkedIds) {
                for (const d of habitDoneSets.get(hid) || []) { habitSpanDates.add(d); }
            }
            const sortedSpan = [...habitSpanDates].sort();
            if (sortedSpan.length >= 2) {
                const startMs = Date.parse(`${sortedSpan[0]}T00:00:00Z`);
                const endMs = Date.parse(`${sortedSpan[sortedSpan.length - 1]}T00:00:00Z`);
                const spanDays = Math.min(90, Math.max(1, Math.floor((endMs - startMs) / 86400000) + 1));
                let pairN = 0, pairK = 0, baseN = 0, baseK = 0;
                const ev = [];
                for (const hid of linkedIds) {
                    const doneSet = habitDoneSets.get(hid);
                    const hName = activeHabits.find(h => h.id === hid)?.name || "Habit";
                    baseN += spanDays;
                    for (const d of doneSet) {
                        const ms = Date.parse(`${d}T00:00:00Z`);
                        if (ms >= startMs && ms <= endMs) { baseK += 1; }
                    }
                    for (const d of st.sessionDates) {
                        pairN += 1;
                        if (doneSet.has(d)) {
                            pairK += 1;
                            ev.push(`${d}: completed “${hName}” + ${label} session`);
                        } else {
                            ev.push(`${d}: ${label} session without “${hName}”`);
                        }
                    }
                }
                addCandidate(pool, {
                    id: `taste:habit:type:${typeId}`,
                    signal: "habit",
                    subjectKind: "type",
                    subject: typeId,
                    subjectLabel: label,
                    metricLabel: "linked-habit completion days",
                    k: pairK,
                    n: pairN,
                    baseK,
                    baseN,
                    minSample,
                    minBaseTotal: 7,
                    evidenceRecords: ev,
                    caveat: "Observed over the overlapping active date span (max 90 days).",
                });
            }
        }
    }

    // 3. Single global Benjamini-Hochberg FDR pass across ALL signal families
    const bhResults = benjaminiHochberg(pool, fdrQ);
    const hypotheses = [];
    const withheld = [];

    for (const row of bhResults) {
        const strongPass = row.accepted && row.n >= SIGNAL_MIN_N && row.absDiff >= MIN_EFFECT_DIFF;
        const earlyCue = !strongPass && row.n >= EARLY_CUE_MIN_N && row.pValue < EARLY_CUE_MAX_P && row.absDiff >= EARLY_CUE_MIN_DIFF;
        const status = strongPass ? "signal" : earlyCue ? "early_cue" : "withheld";
        const confidence = strongPass
            ? (row.n >= 10 && row.ci.width <= 0.45 ? "moderate" : "tentative")
            : "low";
        const entry = {
            ...row,
            fdrAccepted: Boolean(row.accepted),
            status,
            confidence,
            hypothesis: formatHypothesisText(row, row.accepted, row.qValue),
            withheldReason: status === "withheld" ? classifyWithheldReason({ ...row, fdrAccepted: Boolean(row.accepted) }, row.qValue, fdrQ) : "",
            userCorrection: normPrefs.corrections[row.id] || "",
            corroboratedBy: [],
        };
        if (status === "withheld") {
            withheld.push(entry);
        } else {
            hypotheses.push(entry);
        }
    }

    const visible = hypotheses.filter(h => !dismissedSet.has(h.id));
    const dismissedMatchCount = hypotheses.length - visible.length;

    // Cross-signal corroboration on the same subject & direction
    for (const h of visible) {
        h.corroboratedBy = visible
            .filter(other => other.id !== h.id
                && other.subjectKind === h.subjectKind
                && other.subject === h.subject
                && other.direction === h.direction
                && other.signal !== h.signal)
            .map(other => other.signalLabel);
    }

    visible.sort((a, b) => {
        if (a.status !== b.status) { return a.status === "signal" ? -1 : 1; }
        if (b.corroboratedBy.length !== a.corroboratedBy.length) { return b.corroboratedBy.length - a.corroboratedBy.length; }
        if (a.qValue !== b.qValue) { return a.qValue - b.qValue; }
        return Math.abs(b.z) - Math.abs(a.z);
    });

    const multiSignalThemes = buildMultiSignalThemes(visible);
    const typeComparison = computeTopRatedTypeComparison(cat.typeStats);
    const passedFdr = visible.filter(h => h.status === "signal").length;
    const earlyCueCount = visible.filter(h => h.status === "early_cue").length;

    const signalCoverage = {
        libraryItems: totalItems,
        ratedItems: cat.ratedItems,
        shelvedItems: cat.shelvedItems,
        historyDates: cat.historyDates.size,
        moodDays: moods.length,
        energyDays: energyMoods.length,
        experimentCount: experiments.length,
        experimentObservations: energyObs.length,
        linkedHabits: linkedHabitCount,
    };

    const fdrSummary = {
        testsRun: pool.length,
        fdrQ,
        passedFdr,
        earlyCueCount,
        withheldCount: withheld.length,
        dismissedCount: normPrefs.dismissedIds.length,
        dismissedMatchCount,
        minimumSampleRule: minSample,
    };

    let summary;
    if (totalItems === 0) {
        summary = "Add library items, ratings, moods, or experiments to begin tentative multi-signal analysis.";
    } else if (pool.length === 0) {
        summary = `Too few overlapping samples across ${totalItems} item${totalItems === 1 ? "" : "s"} to test reliably (need ≥${minSample} items/days per slice with variation).`;
    } else if (passedFdr > 0) {
        summary = `Ran ${pool.length} tests across your signals (BH FDR q=${fdrQ}). ${passedFdr} tentative signal${passedFdr === 1 ? "" : "s"} passed uncertainty checks and ${withheld.length} stayed withheld. Treat every pattern as a correctable hypothesis.`;
    } else if (earlyCueCount > 0) {
        summary = `Ran ${pool.length} tests (BH FDR q=${fdrQ}). None passed strict FDR yet — ${earlyCueCount} early cue${earlyCueCount === 1 ? "" : "s"} surfaced with wide uncertainty and ${withheld.length} stayed withheld.`;
    } else {
        summary = `Ran ${pool.length} tests across your signals (BH FDR q=${fdrQ}). No pattern stood clearly above random noise yet — nothing is fabricated.`;
    }

    return {
        hypotheses: visible,
        withheld: withheld.slice(0, 12),
        multiSignalThemes,
        typeComparison,
        signalCoverage,
        fdrSummary,
        summary,
    };
}
