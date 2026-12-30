/* evidence-graph.js: Hybrid local retrieval engine combining:
   - Pure BM25 lexical scoring (k1=1.2, b=0.75)
   - Slice-specific exponential temporal recency decay
   - 1-2 hop typed entity-graph Personalized PageRank-lite propagation
   - Locale-aware en / bn / bn-roman (Banglish) synonym folding (Decision #9)
   - Hard dual privacy membrane: scope="local" vs scope="external_ai" (zero Vault leaks!).
   Pure, browser-free domain module. */

import { filterSharedContext, normalizeAccountState } from "../account-rules.js";
import { selectActiveHabits, selectGoals, selectMoodEntries } from "../selectors.js";

const STOP_WORDS = new Set([
    "the", "and", "for", "that", "this", "with", "have", "from", "what", "how",
    "when", "where", "why", "did", "does", "are", "was", "were", "about", "your",
    "you", "can", "could", "should", "would", "into", "over", "some", "more", "amr", "ami", "ki", "kono",
]);

// Compact en <-> bn <-> bn-roman (Banglish) concept expansion groups
const CONCEPT_ALIASES = [
    ["sleep", "ghum", "ghumano", "nidra", "ঘুম", "rest", "tired", "klanto", "ক্লান্ত"],
    ["study", "porashona", "pora", "read", "reading", "book", "boi", "পড়াশোনা", "বই", "learn", "sikha"],
    ["mood", "mon", "মন", "kharap", "খারাপ", "sad", "low", "rough", "kosto", "কষ্ট", "stress", "chap", "চাপ"],
    ["focus", "monojog", "মনোযোগ", "deep", "concentrate", "study", "work", "kaj", "কাজ"],
    ["walk", "hata", "হাঁটা", "run", "dour", "exercise", "byayam", "ব্যায়াম", "health", "shorir", "শরীর"],
    ["habit", "obhyash", "অভ্যাস", "routine", "daily", "protidin", "প্রতিদিন"],
    ["goal", "lokkho", "লক্ষ্য", "plan", "porikolpona", "পরিকল্পনা"],
    ["garden", "bagan", "বাগান", "tree", "gach", "গাছ", "roots", "shikor", "শিকড়"],
    ["memory", "smriti", "স্মৃতি", "palace", "recall", "remember", "mone", "মনে"],
    ["calm", "shanto", "শান্ত", "peace", "breathe", "shash", "শ্বাস", "meditate"],
];

const ALIAS_INDEX = new Map();
for (const group of CONCEPT_ALIASES) {
    for (const term of group) {
        const key = term.toLowerCase();
        const existing = ALIAS_INDEX.get(key) || new Set();
        for (const other of group) { existing.add(other.toLowerCase()); }
        ALIAS_INDEX.set(key, existing);
    }
}

const HALF_LIFE_DAYS = {
    mood: 14,
    tasks: 21,
    experiments: 45,
    knowledge: 120,
    palace: 90,
    habits: 60,
    promises: 30,
    reflections: 45,
    goals: 0, // goals do not decay
};

export function tokenizeLocalized(text) {
    const raw = String(text || "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s-]/gu, " ")
        .split(/\s+/)
        .filter(w => w.length >= 2 && !STOP_WORDS.has(w));
    return raw;
}

export function expandQueryTokens(query) {
    const base = [...new Set(tokenizeLocalized(query))];
    const expanded = new Map(); // token -> weight (1.0 exact, 0.55 alias)
    for (const tok of base) {
        expanded.set(tok, 1);
        const aliases = ALIAS_INDEX.get(tok);
        if (aliases) {
            for (const al of aliases) {
                if (!expanded.has(al)) { expanded.set(al, 0.55); }
            }
        }
    }
    return expanded;
}

function recencyMultiplier(slice, dateStr, nowMs) {
    const halfLife = HALF_LIFE_DAYS[slice] ?? 60;
    if (!halfLife || !dateStr) { return 1; }
    const ts = Date.parse(String(dateStr).slice(0, 10));
    if (!Number.isFinite(ts)) { return 0.9; }
    const ageDays = Math.max(0, (nowMs - ts) / 86400000);
    return 0.35 + 0.65 * Math.pow(0.5, ageDays / halfLife);
}

function addGoalNodes(addNode, goalList) {
    for (const g of goalList) {
        if (!g?.id) { continue; }
        const label = g.title || g.name || "Goal";
        const objText = Array.isArray(g.obj) ? g.obj.map(o => o?.name || "").join(" ") : "";
        addNode({
            key: `goal:${g.id}`,
            slice: "goals",
            id: g.id,
            label,
            text: `${label} ${g.desc || ""} ${objText}`,
            excerpt: String(g.desc || label).slice(0, 140),
            date: g.updatedAt || g.createdAt || "",
        });
    }
}

function addHabitNodes(addNode, link, habitList) {
    for (const h of habitList) {
        if (!h) { continue; }
        const id = h.id || h.name;
        const key = `habit:${id}`;
        addNode({
            key,
            slice: "habits",
            id,
            label: h.name || "Habit",
            text: `${h.name || ""} ${h.desc || ""} ${h.purpose || ""} ${h.unit || ""}`,
            excerpt: String(h.purpose || h.desc || h.name || "").slice(0, 140),
            date: h.created || "",
        });
        if (h.goalId) { link(key, `goal:${h.goalId}`); }
    }
}

function addTaskNodes(addNode, link, tasks) {
    for (const t of Array.isArray(tasks) ? tasks : []) {
        if (!t?.id) { continue; }
        const key = `task:${t.id}`;
        addNode({
            key,
            slice: "tasks",
            id: t.id,
            label: t.title || "Task",
            text: `${t.title || ""} ${t.notes || ""} ${t.lifeArea || ""}`,
            excerpt: String(t.notes || `${t.status || "open"} task: ${t.title}`).slice(0, 140),
            date: t.updatedAt || t.dueAt || t.createdAt || "",
        });
        if (t.goalId) { link(key, `goal:${t.goalId}`); }
    }
}

function addPromiseNodes(addNode, link, promises) {
    for (const p of Array.isArray(promises) ? promises : []) {
        if (!p?.id) { continue; }
        const key = `promise:${p.id}`;
        addNode({
            key,
            slice: "promises",
            id: p.id,
            label: p.title || p.text || "Promise",
            text: `${p.title || ""} ${p.text || ""}`,
            excerpt: String(`${p.status || "active"} promise: ${p.title || p.text || ""}`).slice(0, 140),
            date: p.updatedAt || p.createdAt || "",
        });
        if (p.goalId) { link(key, `goal:${p.goalId}`); }
    }
}

function addKnowledgeNodes(addNode, link, items) {
    for (const k of Array.isArray(items) ? items : []) {
        if (!k?.id) { continue; }
        const key = `knowledge:${k.id}`;
        const tags = Array.isArray(k.tags) ? k.tags.join(" ") : "";
        const notes = typeof k.notes === "string" ? k.notes : "";
        addNode({
            key,
            slice: "knowledge",
            id: k.id,
            label: k.title || "Idea",
            text: `${k.title || ""} ${k.summary || ""} ${notes} ${tags} ${k.source || ""}`,
            excerpt: String(k.summary || notes || k.title || "").slice(0, 140),
            date: k.updatedAt || k.createdAt || "",
        });
        if (k.goalId) { link(key, `goal:${k.goalId}`); }
        if (k.palaceLink?.locusId) { link(key, `palace:${k.palaceLink.locusId}`); }
    }
}

function addPalaceNodes(addNode, link, palaces) {
    for (const pal of Array.isArray(palaces) ? palaces : []) {
        for (const room of Array.isArray(pal?.rooms) ? pal.rooms : []) {
            for (const l of Array.isArray(room?.loci) ? room.loci : []) {
                if (!l?.id) { continue; }
                const key = `palace:${l.id}`;
                addNode({
                    key,
                    slice: "palace",
                    id: l.id,
                    label: l.anchor || "Memory pin",
                    text: `${l.anchor || ""} ${l.note || l.content || ""} ${room.name || ""} ${pal.name || ""}`,
                    excerpt: String(l.note || l.content || `Pin in ${room.name || pal.name || "palace"}`).slice(0, 140),
                    date: l.nextReview || "",
                });
                if (l.knowledgeId) { link(key, `knowledge:${l.knowledgeId}`); }
            }
        }
    }
}

function addExperimentNodes(addNode, experiments) {
    for (const exp of Array.isArray(experiments) ? experiments : []) {
        if (!exp?.id) { continue; }
        const obsText = Array.isArray(exp.observations) ? exp.observations.map(o => o?.text || "").join(" ") : "";
        addNode({
            key: `experiment:${exp.id}`,
            slice: "experiments",
            id: exp.id,
            label: exp.question || "Experiment",
            text: `${exp.question || ""} ${exp.idea || ""} ${exp.learning || ""} ${obsText}`,
            excerpt: String(exp.learning || exp.idea || exp.question || "").slice(0, 140),
            date: exp.updatedAt || exp.createdAt || "",
        });
    }
}

function addMoodNodes(addNode, moodList) {
    for (const m of moodList) {
        if (!m || typeof m !== "object") { continue; }
        const date = String(m.date || "");
        const tags = Array.isArray(m.tags) ? m.tags.join(" ") : "";
        const sentiment = m.mood <= 2 ? "low rough hard kharap" : m.mood >= 4 ? "good happy high bhalo" : "steady";
        addNode({
            key: `mood:${date}`,
            slice: "mood",
            id: date,
            label: `Mood (${date || "undated"})`,
            text: `${date} ${tags} mood energy ${sentiment}`,
            excerpt: `mood ${m.mood ?? "?"}/5${m.energy ? `, energy ${m.energy}/5` : ""}${tags ? ` · ${tags}` : ""}`,
            date,
        });
    }
}

function addReflectionNodes(addNode, reflSource) {
    for (const [date, val] of Object.entries(reflSource)) {
        if (val && typeof val === "object" && (val.ct || val.encrypted)) { continue; }
        const text = typeof val === "string" ? val : "";
        if (!text.trim()) { continue; }
        addNode({
            key: `refl:${date}`,
            slice: "reflections",
            id: date,
            label: `Reflection (${date})`,
            text: `${date} ${text}`,
            excerpt: text.slice(0, 140),
            date,
        });
    }
}

function wireGraphEdges(link, s, { isExternal, habitList }) {
    if (!isExternal) {
        for (const k of Array.isArray(s.knowledgeBank) ? s.knowledgeBank : []) {
            if (!k?.id) { continue; }
            if (k.goalId) { link(`knowledge:${k.id}`, `goal:${k.goalId}`); }
            if (k.palaceLink?.locusId) { link(`knowledge:${k.id}`, `palace:${k.palaceLink.locusId}`); }
            for (const lid of Array.isArray(k.linkedIds) ? k.linkedIds : []) {
                link(`knowledge:${k.id}`, `knowledge:${lid}`);
            }
        }
        for (const t of Array.isArray(s.tasks) ? s.tasks : []) {
            if (t?.id && t.goalId) { link(`task:${t.id}`, `goal:${t.goalId}`); }
        }
    }
    for (const h of habitList) {
        if (h?.id && h.goalId) { link(`habit:${h.id}`, `goal:${h.goalId}`); }
    }
}

/**
 * Assemble typed graph nodes & edges while strictly enforcing the privacy membrane.
 * - scope="local": includes all local non-Vault slices (excludes locked reflections).
 * - scope="external_ai": enforces `account.shareSlices` and strips raw private text.
 */
function buildTypedGraph(srcState = {}, { scope = "local", vaultLocked = true } = {}) {
    /** @type {any} */
    const s = srcState && typeof srcState === "object" ? srcState : {};
    const acct = normalizeAccountState(s.account);
    const slices = acct.shareSlices;
    const isExternal = scope === "external_ai";
    const shared = isExternal ? filterSharedContext(s, { vaultLocked }) : null;

    const nodes = new Map(); // nodeKey -> { key, slice, id, label, text, excerpt, date, edges:Set }
    const addNode = node => {
        if (node?.key && !nodes.has(node.key)) {
            nodes.set(node.key, { ...node, edges: new Set() });
        }
    };
    const link = (a, b) => {
        if (!a || !b || a === b) { return; }
        if (nodes.has(a) && nodes.has(b)) {
            nodes.get(a).edges.add(b);
            nodes.get(b).edges.add(a);
        }
    };

    const allowedSlice = name => !isExternal || Boolean(slices[name]);
    const habitList = isExternal ? (shared.habits || []) : selectActiveHabits(s.habits);
    const goalList = isExternal ? (shared.goals || []) : selectGoals(s);
    const moodList = isExternal ? (Array.isArray(shared.mood) ? shared.mood : []) : selectMoodEntries(s);

    addGoalNodes(addNode, goalList);
    if (allowedSlice("habits")) { addHabitNodes(addNode, link, habitList); }
    if (!isExternal) {
        addTaskNodes(addNode, link, s.tasks);
        addPromiseNodes(addNode, link, s.promises);
        addKnowledgeNodes(addNode, link, s.knowledgeBank);
        addPalaceNodes(addNode, link, s.memoryPalaces);
        addExperimentNodes(addNode, s.experiments);
    }
    if (allowedSlice("mood")) { addMoodNodes(addNode, moodList); }

    // Reflections: strictly excluded whenever vaultLocked is true OR shareSlices.reflections is false externally
    const reflSource = isExternal ? shared.reflections : (!vaultLocked ? s.reflections : null);
    if (!vaultLocked && reflSource && typeof reflSource === "object") {
        addReflectionNodes(addNode, reflSource);
    }

    wireGraphEdges(link, s, { isExternal, habitList });
    return { nodes, excludedVaultNotes: Boolean(vaultLocked), scope: isExternal ? "external_ai" : "local" };
}

/**
 * Query the hybrid local Evidence Graph (BM25 + Temporal Decay + 2-hop Graph Spread).
 */
export function queryEvidenceGraph(query, srcState = {}, {
    scope = "local",
    vaultLocked = true,
    limit = 6,
    nowMs = Date.now(),
} = {}) {
    const graph = buildTypedGraph(srcState, { scope, vaultLocked });
    const allNodes = [...graph.nodes.values()];
    if (!allNodes.length) {
        return { query: String(query || ""), items: [], scope: graph.scope, excludedVaultNotes: graph.excludedVaultNotes, expandedTerms: [] };
    }

    const qWeights = expandQueryTokens(query);
    const qTerms = [...qWeights.keys()];
    if (!qTerms.length) {
        return { query: String(query || ""), items: [], scope: graph.scope, excludedVaultNotes: graph.excludedVaultNotes, expandedTerms: [] };
    }

    // Build BM25 stats
    const docTokens = new Map();
    const df = new Map();
    let totalLen = 0;
    for (const node of allNodes) {
        const toks = tokenizeLocalized(node.text);
        docTokens.set(node.key, toks);
        totalLen += toks.length;
        const uniq = new Set(toks);
        for (const tok of uniq) { df.set(tok, (df.get(tok) || 0) + 1); }
    }
    const N = allNodes.length;
    const avgdl = Math.max(1, totalLen / N);
    const k1 = 1.2;
    const b = 0.75;

    // Seed BM25 scores modulated by recency decay
    const directScores = new Map();
    const matchedWhy = new Map();
    for (const node of allNodes) {
        const toks = docTokens.get(node.key);
        const tf = new Map();
        for (const t of toks) { tf.set(t, (tf.get(t) || 0) + 1); }
        let score = 0;
        const hits = [];
        for (const [term, qW] of qWeights.entries()) {
            const f = tf.get(term) || 0;
            if (!f) { continue; }
            const nDoc = df.get(term) || 0;
            const idf = Math.log(1 + (N - nDoc + 0.5) / (nDoc + 0.5));
            const norm = (f * (k1 + 1)) / (f + k1 * (1 - b + (b * toks.length) / avgdl));
            score += idf * norm * qW;
            if (hits.length < 3) { hits.push(qW === 1 ? term : `~${term}`); }
        }
        if (score > 0) {
            const decayed = score * recencyMultiplier(node.slice, node.date, nowMs);
            directScores.set(node.key, decayed);
            matchedWhy.set(node.key, `Matched ${hits.join(", ")}`);
        }
    }

    // 2-hop Personalized PageRank-lite graph propagation
    const combined = new Map(directScores);
    const hopReasons = new Map();
    const damp1 = 0.34;
    const damp2 = 0.14;
    for (const [seedKey, seedScore] of directScores.entries()) {
        const seedNode = graph.nodes.get(seedKey);
        if (!seedNode || !seedNode.edges.size) { continue; }
        const deg1 = Math.max(1, seedNode.edges.size);
        for (const n1Key of seedNode.edges) {
            const spread1 = (seedScore * damp1) / Math.sqrt(deg1);
            combined.set(n1Key, (combined.get(n1Key) || 0) + spread1);
            if (!directScores.has(n1Key) && !hopReasons.has(n1Key)) {
                hopReasons.set(n1Key, `Linked via "${seedNode.label}"`);
            }
            const n1 = graph.nodes.get(n1Key);
            if (!n1 || !n1.edges.size) { continue; }
            const deg2 = Math.max(1, n1.edges.size);
            for (const n2Key of n1.edges) {
                if (n2Key === seedKey) { continue; }
                const spread2 = (seedScore * damp2) / Math.sqrt(deg1 * deg2);
                combined.set(n2Key, (combined.get(n2Key) || 0) + spread2);
                if (!directScores.has(n2Key) && !hopReasons.has(n2Key)) {
                    hopReasons.set(n2Key, `Connected through "${n1.label}"`);
                }
            }
        }
    }

    const items = [...combined.entries()]
        .map(([key, score]) => {
            const node = graph.nodes.get(key);
            const isDirect = directScores.has(key);
            return {
                slice: node.slice,
                id: node.id,
                tag: `ev:${node.slice.slice(0, 3)}-${node.id}`,
                label: node.label,
                excerpt: node.excerpt,
                score: Number(score.toFixed(3)),
                hop: isDirect ? 0 : 1,
                reason: isDirect ? matchedWhy.get(key) : (hopReasons.get(key) || "Graph link"),
            };
        })
        .sort((a, b) => b.score - a.score || a.hop - b.hop)
        .slice(0, Math.max(1, limit));

    return {
        query: String(query || ""),
        items,
        scope: graph.scope,
        excludedVaultNotes: graph.excludedVaultNotes,
        expandedTerms: qTerms.filter(t => qWeights.get(t) < 1).slice(0, 8),
    };
}
