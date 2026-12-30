import { normalizeDiscoverCatalog } from "./discover-catalog.js";
import { RECOMMENDATION_CATALOG } from "./mentor-recommendations.js";
import { selectGoals } from "./selectors.js";
import { normalizeExperiments } from "./self-discovery.js";

/* tags.js: Pure, browser-free domain module for system-wide tag aggregation.
   Indexes explicit tags across Discover Library, Knowledge Bank, Mood Logs,
   Curated Picks, and Plan items, plus keyword-matched related items in Plan
   and Experiments. Also computes co-occurring tags and similar tags. */

export function normalizeTag(raw) {
    return String(raw || "")
        .trim()
        .replace(/^#+/, "")
        .replace(/\s+/g, " ")
        .toLowerCase();
}

function normTagList(raw) {
    const arr = Array.isArray(raw) ? raw : [];
    const seen = new Set();
    const out = [];
    for (const item of arr) {
        const t = normalizeTag(item);
        if (!t || seen.has(t)) { continue; }
        seen.add(t);
        out.push(t);
    }
    return out;
}

function tagTokens(tag) {
    return normalizeTag(tag)
        .split(/[\s\-_/]+/)
        .map(w => w.trim())
        .filter(w => w.length >= 3);
}

function bigrams(str) {
    const s = normalizeTag(str).replace(/[^a-z0-9]/g, "");
    if (s.length < 2) { return new Set(s ? [s] : []); }
    const out = new Set();
    for (let i = 0; i < s.length - 1; i++) {
        out.add(s.slice(i, i + 2));
    }
    return out;
}

function diceSimilarity(a, b) {
    const ba = bigrams(a);
    const bb = bigrams(b);
    if (!ba.size || !bb.size) { return 0; }
    let shared = 0;
    for (const g of ba) {
        if (bb.has(g)) { shared++; }
    }
    return (2 * shared) / (ba.size + bb.size);
}

function matchesKeyword(haystack, targetTag, tokens) {
    const hay = String(haystack || "").toLowerCase();
    if (!hay || !targetTag) { return false; }
    if (targetTag.length >= 3 && hay.includes(targetTag)) { return true; }
    return tokens.some(tok => tok.length >= 4 && hay.includes(tok));
}

/** @param {any} appState */
function collectSources(appState = {}) {
    const s = appState && typeof appState === "object" ? appState : {};
    const library = normalizeDiscoverCatalog(s.settings?.discoverCatalog);
    const knowledge = Array.isArray(s.knowledgeBank) ? s.knowledgeBank.filter(Boolean) : [];
    const moods = Array.isArray(s.moodLogs) ? s.moodLogs.filter(Boolean) : [];
    const picks = Array.isArray(RECOMMENDATION_CATALOG) ? RECOMMENDATION_CATALOG.filter(Boolean) : [];
    const habits = (Array.isArray(s.habits) ? s.habits : []).filter(h => h && h.type !== "group" && !h.archived && !h.arch);
    const goals = selectGoals(s);
    const tasks = (Array.isArray(s.tasks) ? s.tasks : []).filter(Boolean);
    const promises = (Array.isArray(s.promises) ? s.promises : []).filter(Boolean);
    const experiments = normalizeExperiments(s.experiments);
    return { library, knowledge, moods, picks, habits, goals, tasks, promises, experiments };
}

function recordTag(index, tag, sourceKey, coList = null, coMap = null) {
    if (!tag) { return; }
    let rec = index.get(tag);
    if (!rec) {
        rec = { tag, count: 0, sources: new Set() };
        index.set(tag, rec);
    }
    rec.count++;
    rec.sources.add(sourceKey);
    if (coList && coMap) {
        for (const other of coList) {
            if (!other || other === tag) { continue; }
            let co = coMap.get(other);
            if (!co) {
                co = { tag: other, count: 0, sources: new Set() };
                coMap.set(other, co);
            }
            co.count++;
            co.sources.add(sourceKey);
        }
    }
}

/**
 * Return all explicit tags found across the system, sorted by frequency then name.
 * @param {object} appState
 * @returns {Array<{ tag: string, count: number, sources: string[] }>}
 */
export function listAllSystemTags(appState = {}) {
    const src = collectSources(appState);
    const index = new Map();
    const scan = (items, sourceKey) => {
        for (const it of items) {
            for (const tag of normTagList(it?.tags)) {
                recordTag(index, tag, sourceKey);
            }
        }
    };
    scan(src.library, "library");
    scan(src.knowledge, "knowledge");
    scan(src.moods, "moods");
    scan(src.picks, "picks");
    scan(src.habits, "plan");
    scan(src.goals, "plan");
    scan(src.tasks, "plan");
    scan(src.promises, "plan");

    return [...index.values()]
        .map(r => ({ tag: r.tag, count: r.count, sources: [...r.sources] }))
        .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

function matchPlanEntities(items, sourceKey, targetTag, tokens, textFn) {
    const out = [];
    for (const item of items) {
        const itemTags = normTagList(item?.tags);
        if (itemTags.includes(targetTag)) {
            out.push({ item, explicit: true });
        } else if (matchesKeyword(textFn(item), targetTag, tokens)) {
            out.push({ item, explicit: false });
        }
    }
    return out;
}

/**
 * Build a comprehensive, system-wide detail snapshot for a single tag.
 * @param {object} appState
 * @param {string} rawTag
 */
export function buildTagDetail(appState = {}, rawTag = "") {
    const tag = normalizeTag(rawTag);
    const tokens = tagTokens(tag);
    const src = collectSources(appState);

    const library = [];
    const knowledge = [];
    const moods = [];
    const picks = [];
    const coMap = new Map();
    const dummyIndex = new Map();

    const checkTagged = (items, sourceKey, targetArr) => {
        for (const it of items) {
            const tags = normTagList(it?.tags);
            if (!tags.includes(tag)) { continue; }
            targetArr.push(it);
            recordTag(dummyIndex, tag, sourceKey, tags, coMap);
        }
    };

    checkTagged(src.library, "library", library);
    checkTagged(src.knowledge, "knowledge", knowledge);
    checkTagged(src.moods, "moods", moods);
    checkTagged(src.picks, "picks", picks);

    moods.sort((a, b) => String(b.date || b.at || "").localeCompare(String(a.date || a.at || "")));
    const avgMood = moods.length
        ? Number((moods.reduce((acc, m) => acc + (Number(m.mood) || 3), 0) / moods.length).toFixed(1))
        : null;
    const avgEnergy = moods.length
        ? Number((moods.reduce((acc, m) => acc + (Number(m.energy) || 3), 0) / moods.length).toFixed(1))
        : null;

    const relatedHabits = matchPlanEntities(
        src.habits, "plan", tag, tokens,
        h => `${h.name || ""} ${h.title || ""} ${h.cat || ""} ${h.why || ""}`,
    );
    const relatedGoals = matchPlanEntities(
        src.goals, "plan", tag, tokens,
        g => `${g.name || ""} ${g.desc || ""} ${g.why || ""}`,
    );
    const relatedTasks = matchPlanEntities(
        src.tasks, "plan", tag, tokens,
        t => `${t.title || ""} ${t.notes || ""}`,
    );
    const relatedPromises = matchPlanEntities(
        src.promises, "plan", tag, tokens,
        p => `${p.title || ""} ${p.note || ""}`,
    );
    const relatedExperiments = src.experiments.filter(e =>
        matchesKeyword(`${e.question || ""} ${e.idea || ""} ${e.learning || ""}`, tag, tokens),
    );

    const coOccurringTags = [...coMap.values()]
        .map(r => ({ tag: r.tag, count: r.count, sources: [...r.sources] }))
        .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
        .slice(0, 16);

    const coSet = new Set(coOccurringTags.map(c => c.tag));
    const allTags = listAllSystemTags(appState);
    const similarTags = [];
    for (const candidate of allTags) {
        if (candidate.tag === tag || coSet.has(candidate.tag)) { continue; }
        let reason = "";
        let score = 0;
        if (candidate.tag.includes(tag) || (tag.includes(candidate.tag) && candidate.tag.length >= 3)) {
            reason = "name match";
            score = 0.9;
        } else {
            const cTokens = tagTokens(candidate.tag);
            if (tokens.some(tok => cTokens.includes(tok))) {
                reason = "shared word";
                score = 0.75;
            } else {
                const sim = diceSimilarity(tag, candidate.tag);
                if (sim >= 0.4) {
                    reason = "similar";
                    score = sim;
                }
            }
        }
        if (reason) {
            similarTags.push({ tag: candidate.tag, count: candidate.count, sources: candidate.sources, reason, score });
        }
    }
    similarTags.sort((a, b) => b.score - a.score || b.count - a.count || a.tag.localeCompare(b.tag));

    const explicitPlanCount = [
        ...relatedHabits,
        ...relatedGoals,
        ...relatedTasks,
        ...relatedPromises,
    ].filter(x => x.explicit).length;

    const totalCount = library.length + knowledge.length + moods.length + picks.length + explicitPlanCount;
    const relatedCount = relatedHabits.length + relatedGoals.length + relatedTasks.length + relatedPromises.length + relatedExperiments.length;

    return {
        tag,
        label: tag ? `#${tag}` : "",
        totalCount,
        relatedCount,
        breakdown: {
            library: library.length,
            knowledge: knowledge.length,
            moods: moods.length,
            picks: picks.length,
            plan: relatedHabits.length + relatedGoals.length + relatedTasks.length + relatedPromises.length,
            experiments: relatedExperiments.length,
        },
        library,
        knowledge,
        moods,
        avgMood,
        avgEnergy,
        picks,
        relatedHabits,
        relatedGoals,
        relatedTasks,
        relatedPromises,
        relatedExperiments,
        coOccurringTags,
        similarTags: similarTags.slice(0, 12),
        allTags: allTags.slice(0, 32),
    };
}
