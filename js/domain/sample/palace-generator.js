import { TODAY, addDays } from "../time-math.js";
import { normalizeSrsConfig } from "../memory-palace.js";

/* palace-generator.js: Pure procedural generator for large Memory Palace decks (100–1,000+ stops).
   Uses a small deterministic PRNG and combinatorial tables so tests and UI stress-testing
   never bloat the repo with hundreds of hardcoded JSON rows. */

function mulberry32(seed) {
    let a = (Number(seed) >>> 0) || 1337;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const ROOM_COLORS = ["indigo", "amber", "emerald", "pink", "moss"];

const ANCHOR_MODS = [
    "North", "South", "East", "West", "Upper", "Lower", "Corner", "Brass",
    "Oak", "Glass", "Steel", "Stone", "Inner", "Outer", "Main", "Side",
];

const ANCHOR_OBJS = [
    "Doorframe", "Desk Lamp", "Bookshelf", "Switchboard", "Window Sill", "Chair Back",
    "Cabinet Drawer", "Filing Tray", "Notice Board", "Coat Rack", "Clock Face", "Stair Rail",
    "Floor Tile", "Ceiling Beam", "Table Edge", "Corner Bench", "Water Dispenser", "Archway",
    "Mirror Frame", "Planter Box",
];

const CUE_TAGS = ["[Cloze]", "[Contrast]", "[Mechanism]", "[Source]", "[Acronym]", "[Peg]"];

export const SAMPLE_PRESETS = {
    anatomy: {
        label: "Medical / Anatomy",
        theme: "library",
        zonePrefix: "Module",
        zones: [
            "Cranial Nerves", "Brachial Plexus", "Heart & Valves", "Renal Physiology",
            "Endocrine Axes", "Pulmonary Mechanics", "GI Motility", "Neurotransmitters",
            "Antimicrobials", "Autonomic Drugs", "Coagulation Cascade", "Acid-Base Disorders",
        ],
        subjects: [
            "Vagus nerve (CN X)", "Facial nerve (CN VII)", "Median nerve (C5–T1)", "Radial nerve",
            "Ulnar nerve", "SA node", "AV node", "Mitral valve", "Loop of Henle", "PCT transporter",
            "Beta-1 receptor", "Muscarinic M3", "Alpha-2 receptor", "HPA axis", "RAAS pathway",
            "Factor Xa", "Antithrombin III", "Beta-lactamase", "Carbapenem", "Macrolide",
        ],
        verbs: [
            "mediates", "inhibits", "activates", "regulates", "innervates",
            "drains into", "blocks", "stabilizes", "triggers", "opposes",
        ],
        outcomes: [
            "parasympathetic outflow to thoracic viscera",
            "Na+/K+/2Cl− cotransport in the thick ascending limb",
            "phase 0 depolarization via funny Na+ channels",
            "bronchoconstriction and glandular secretion",
            "cross-linking of peptidoglycan cell wall",
            "conversion of angiotensinogen to angiotensin I",
            "negative feedback on anterior pituitary ACTH",
            "wrist extension and dorsal hand sensation",
            "increased renal collecting duct AQP2 insertion",
            "thrombin-mediated fibrin mesh formation",
        ],
    },
    cs: {
        label: "Systems / CS",
        theme: "observatory",
        zonePrefix: "Section",
        zones: [
            "Algorithms", "Data Structures", "OS Scheduling", "Networking",
            "Databases", "Distributed Systems", "Concurrency", "Compilers",
            "Security", "Caching", "Memory Layout", "Testing",
        ],
        subjects: [
            "B+ Tree", "LSM Tree", "Raft consensus", "Consistent hashing", "Bloom filter",
            "Dijkstra's algorithm", "TCP slow-start threshold", "MVCC snapshot", "Copy-on-write",
            "Compare-and-swap", "Write-ahead log", "TLS 1.3 handshake", "Red-black tree",
            "Inverted index", "Merkle tree", "Two-phase commit", "Work-stealing queue",
            "Page table TLB", "Trie prefix node", "LRU-K eviction",
        ],
        verbs: [
            "guarantees", "reduces", "amortizes", "prevents", "isolates",
            "trades off", "bounds", "detects", "streams", "replicates",
        ],
        outcomes: [
            "worst-case lookup to O(log n) with sequential leaf scans",
            "random writes by batching sorted runs in memory",
            "split-brain divergence under network partitions",
            "key reshuffling to O(K/n) when nodes join",
            "false negatives while allowing tunable false positives",
            "dirty reads without blocking concurrent writers",
            "lock-free updates via atomic hardware instructions",
            "round-trip latency by shrinking handshake to 1-RTT",
            "tail spikes caused by cold cache misses",
            "crash recovery by replaying durable sequential records",
        ],
    },
    dsa: {
        label: "DSA / Algorithms",
        theme: "observatory",
        zonePrefix: "Module",
        zones: [
            "Arrays & Hashing", "Two Pointers", "Sliding Window", "Stacks & Queues",
            "Linked Lists", "Binary Search", "Trees & BSTs", "Heaps & Priority",
            "Tries & Strings", "Graphs & Shortest Path", "Dynamic Programming", "Union-Find & Greedy",
        ],
        subjects: [
            "Sliding Window", "Monotonic stack", "Prefix sum array", "Binary search invariant",
            "Floyd's cycle detection", "Bottom-up build-heap", "Dijkstra's algorithm", "Bellman-Ford relaxation",
            "Kahn's topological sort", "Union-Find with path compression", "Quickselect partition", "MergeSort divide step",
            "Trie prefix lookup", "KMP LPS table", "Kadane's algorithm", "Topological DP",
            "Bitmask DP state", "0/1 knapsack transition", "Lowest common ancestor", "Fenwick tree (BIT)",
        ],
        verbs: [
            "maintains", "reduces", "guarantees", "prunes", "amortizes",
            "eliminates", "bounds", "detects", "computes", "enforces",
        ],
        outcomes: [
            "contiguous range queries in O(1) after O(n) preprocessing",
            "next-greater-element scans to O(n) amortized time",
            "shortest paths on non-negative graphs in O((V + E) log V)",
            "negative-weight shortest paths and negative cycles in O(VE)",
            "cycle checks and linear ordering on DAGs in O(V + E)",
            "disjoint-set connectivity checks in O(alpha(n)) amortized time",
            "heap construction to O(n) by sifting internal nodes downward",
            "search intervals in O(log n) without integer-overflow midpoints",
            "overlapping subproblems via memoization or bottom-up tabulation",
            "worst-case sorting to O(n log n) while preserving equal-key order",
        ],
    },
    law: {
        label: "Law / Statutes",
        theme: "home",
        zonePrefix: "Chapter",
        zones: [
            "Contract Formation", "Consideration", "Remedies", "Negligence",
            "Strict Liability", "Property Estates", "Evidence Rules", "Hearsay Exceptions",
            "Due Process", "Jurisdiction", "Agency Law", "Fiduciary Duty",
        ],
        subjects: [
            "Mailbox rule", "Promissory estoppel", "Statute of Frauds", "Res ipsa loquitur",
            "Expectation damages", "Parol evidence rule", "Adverse possession", "Duty of loyalty",
            "Minimum contacts", "Substantial performance", "Mitigation duty", "Vicarious liability",
            "Plain view doctrine", "Business records rule", "Excited utterance", "Attractive nuisance",
        ],
        verbs: [
            "requires", "bars", "shifts", "excuses", "preserves",
            "limits", "establishes", "applies when", "triggers", "discharges",
        ],
        outcomes: [
            "objective manifestation of mutual assent to definite terms",
            "prior oral terms that contradict an integrated writing",
            "open, notorious, continuous, and hostile possession",
            "reasonable reliance even without formal consideration",
            "foreseeable harm within the scope of duty breached",
            "burden of proof onto the party asserting immunity",
            "contemporaneous entry kept in the regular course of business",
            "personal jurisdiction consistent with fair play and justice",
        ],
    },
    general: {
        label: "Mixed Study",
        theme: "home",
        zonePrefix: "Unit",
        zones: [
            "Core Models", "Spaced Recall", "Cognitive Bias", "Writing Craft",
            "Statistics", "Economics", "Systems Thinking", "Decision Theory",
            "History Timeline", "Geography", "Language Roots", "Productivity",
        ],
        subjects: [
            "Base rate neglect", "Bayes' theorem", "Goodhart's law", "Spacing effect",
            "Interleaving", "Testing effect", "Opportunity cost", "Comparative advantage",
            "Marginal utility", "Second-order effect", "Feedback loop", "Survivorship bias",
            "Regression to mean", "Confidence interval", "Confirmation bias", "Sunk cost fallacy",
        ],
        verbs: [
            "explains why", "shows how", "predicts that", "measures", "warns against",
            "improves", "links", "corrects", "models", "distinguishes",
        ],
        outcomes: [
            "prior probabilities dominate noisy single observations",
            "distributed practice outperforms massed cramming",
            "mixing problem types builds stronger transfer cues",
            "metrics stop working once targeted directly",
            "unobserved failures distort visible success samples",
            "extreme initial scores naturally drift toward average",
            "next-best forgone alternative sets the true cost",
            "delayed negative effects reverse short-term gains",
        ],
    },
};

function pick(list, rng) {
    return list[Math.floor(rng() * list.length)];
}

function buildSrsProfile(index, total, today, rng) {
    const r = ((index * 37) % 100);
    if (r < 20) {
        return { intervalDays: 1, ease: 2.5, reps: 0, lapses: 0, suspended: false, nextReview: today, lastReview: null, attempts: 0 };
    }
    if (r < 40) {
        const back = 1 + Math.floor(rng() * 21);
        const reps = 1 + Math.floor(rng() * 3);
        return { intervalDays: 2 + Math.floor(rng() * 14), ease: Number((1.9 + rng() * 0.7).toFixed(2)), reps, lapses: Math.floor(rng() * 2), suspended: false, nextReview: addDays(today, -back), lastReview: addDays(today, -(back + 3)), attempts: reps + 1 };
    }
    if (r < 55) {
        const reps = 1 + Math.floor(rng() * 2);
        return { intervalDays: reps === 1 ? 1 : 3, ease: Number((2.2 + rng() * 0.4).toFixed(2)), reps, lapses: 0, suspended: false, nextReview: today, lastReview: addDays(today, -3), attempts: reps };
    }
    if (r < 70) {
        const reps = 1 + Math.floor(rng() * 2);
        const ahead = 1 + Math.floor(rng() * 5);
        return { intervalDays: ahead + 1, ease: Number((2.3 + rng() * 0.35).toFixed(2)), reps, lapses: 0, suspended: false, nextReview: addDays(today, ahead), lastReview: addDays(today, -2), attempts: reps };
    }
    if (r < 88) {
        const reps = 3 + Math.floor(rng() * 5);
        const intervalDays = 10 + Math.floor(rng() * 110);
        const ahead = 4 + Math.floor(rng() * 45);
        return { intervalDays, ease: Number((2.4 + rng() * 0.5).toFixed(2)), reps, lapses: Math.floor(rng() * 2), suspended: false, nextReview: addDays(today, ahead), lastReview: addDays(today, -Math.min(12, Math.floor(intervalDays / 2))), attempts: reps + 1 };
    }
    if (r < 95) {
        const lapses = 3 + Math.floor(rng() * 4);
        return { intervalDays: 1, ease: Number((1.3 + rng() * 0.55).toFixed(2)), reps: 0, lapses, suspended: false, nextReview: addDays(today, -Math.floor(rng() * 5)), lastReview: addDays(today, -1), attempts: lapses + 2 };
    }
    return { intervalDays: 6, ease: 2.1, reps: 2, lapses: 1, suspended: true, nextReview: addDays(today, 2), lastReview: addDays(today, -4), attempts: 3 };
}

/**
 * Generate a realistic large Memory Palace procedurally for workbench/SRS testing.
 * @param {{ name?: string, preset?: string, zoneCount?: number, totalStops?: number, today?: string, seed?: number, srsConfig?: object }} [opts]
 * @returns {object} Palace ready for `state.memoryPalaces` or `palace/create`.
 */
export function generateLargeSamplePalace({
    name = "",
    preset = "anatomy",
    zoneCount = 12,
    totalStops = 400,
    today = TODAY(),
    seed = Date.now(),
    srsConfig = { newPerDay: 20, maxReviewsPerDay: 120, queueOrder: "overdue" },
} = {}) {
    const spec = SAMPLE_PRESETS[preset] || SAMPLE_PRESETS.anatomy;
    const rng = mulberry32(seed);
    const zCount = Math.max(1, Math.min(50, Math.round(Number(zoneCount) || 12)));
    const sCount = Math.max(1, Math.min(2000, Math.round(Number(totalStops) || 400)));
    const stamp = Math.floor(rng() * 1e6).toString(36);
    const palaceId = `mp_gen_${stamp}_${Date.now().toString(36)}`;

    const rooms = [];
    for (let z = 0; z < zCount; z++) {
        const baseName = spec.zones[z % spec.zones.length];
        const cycle = Math.floor(z / spec.zones.length);
        const zoneName = cycle === 0 ? `${z + 1}. ${baseName}` : `${z + 1}. ${baseName} (${spec.zonePrefix} ${cycle + 1})`;
        rooms.push({
            id: `rm_gen_${stamp}_${z}`,
            name: zoneName,
            color: ROOM_COLORS[z % ROOM_COLORS.length],
            props: [],
            loci: [],
        });
    }

    for (let i = 0; i < sCount; i++) {
        const roomIdx = i % zCount;
        const mod = ANCHOR_MODS[(i + Math.floor(i / ANCHOR_OBJS.length)) % ANCHOR_MODS.length];
        const obj = ANCHOR_OBJS[i % ANCHOR_OBJS.length];
        const anchor = `${mod} ${obj} #${Math.floor(i / zCount) + 1}`;
        const subj = pick(spec.subjects, rng);
        const verb = pick(spec.verbs, rng);
        const out = pick(spec.outcomes, rng);
        const useCloze = i % 5 === 0;
        const fact = useCloze
            ? `{{${subj}}} ${verb} ${out} (ref ${i + 1}).`
            : `${subj} ${verb} ${out} (ref ${i + 1}).`;
        const tag = pick(CUE_TAGS, rng);
        const cue = i % 4 === 0 ? "" : `${tag} Link to ${subj.toLowerCase()}`;
        const srs = buildSrsProfile(i, sCount, today, rng);

        rooms[roomIdx].loci.push({
            id: `loc_gen_${stamp}_${i}`,
            anchor,
            cue,
            fact,
            knowledgeId: null,
            propId: null,
            x: null,
            y: null,
            ...srs,
        });
    }

    return {
        id: palaceId,
        name: String(name || "").trim() || `${spec.label} (${sCount} stops)`,
        theme: spec.theme,
        subtitle: `Procedural sample deck: ${zCount} zones, ${sCount} stops (seed ${Number(seed) >>> 0}).`,
        era: "",
        location: "",
        story: "",
        visibility: "private",
        attribution: null,
        srsConfig: normalizeSrsConfig(srsConfig),
        rooms,
        createdAt: today,
    };
}
