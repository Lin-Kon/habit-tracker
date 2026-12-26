/* science-notes.js: Pure, browser-free registry of peer-reviewed research backing Life OS
   techniques, locale-first resolution with honest global fallback, and smart per-note snooze/read
   tracking. Each note tracks independently so pausing one concept you already understand never
   hides discoveries in other areas of the app (treasure-hunt learning). */

export const MAX_SCIENCE_PAUSE_DAYS = 30;
export const DEFAULT_NOTE_SNOOZE_DAYS = 14;
export const READ_NOTE_SNOOZE_DAYS = 30;

export const SCIENCE_PAUSE_DURATIONS = [
    { days: 1, label: "1 day" },
    { days: 7, label: "7 days" },
    { days: 30, label: "30 days" },
];

export const SCIENCE_PAPERS = {
    methodOfLoci: {
        id: "method-of-loci",
        domain: "memory",
        shortCite: "Dresler et al., 2017 · Neuron",
        title: "Mnemonic Training Reshapes Brain Networks to Support Superior Memory",
        why: "Training with the Method of Loci reorganizes functional brain networks and drives durable gains in recall compared with unguided study.",
        url: "https://pubmed.ncbi.nlm.nih.gov/28279356/",
    },
    testingEffect: {
        id: "testing-effect",
        domain: "memory",
        shortCite: "Roediger & Karpicke, 2006 · Psychological Science",
        title: "Test-Enhanced Learning: Taking Memory Tests Improves Long-Term Retention",
        why: "Attempting to recall a fact before revealing the answer strengthens long-term retention far more than passive re-reading.",
        url: "https://pubmed.ncbi.nlm.nih.gov/16507066/",
    },
    spacingEffect: {
        id: "spacing-effect",
        domain: "memory",
        shortCite: "Cepeda et al., 2006 · Psychological Bulletin",
        title: "Distributed Practice in Verbal Recall Tasks: A Review and Quantitative Synthesis",
        why: "Spacing reviews over expanding intervals (instead of cramming) consistently improves long-term recall across 317 experiments.",
        url: "https://pubmed.ncbi.nlm.nih.gov/16719566/",
    },
    dualCoding: {
        id: "dual-coding",
        domain: "memory",
        shortCite: "Paivio, 1991 · via PMC review",
        title: "Dual Coding Theory: Retrospect and Current Status",
        why: "Pairing verbal facts with visual and sensory imagery encodes two distinct memory traces, giving your brain more routes to retrieve them.",
        url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC5366277/",
    },
    distinctiveImagery: {
        id: "distinctive-imagery",
        domain: "memory",
        shortCite: "McDaniel & Einstein, 1986 · via PMC review",
        title: "Bizarre Imagery as an Effective Memory Aid: The Importance of Distinctiveness",
        why: "Distinctive, interacting mental scenes stand out from ordinary memories, making anchor cues easier to access later.",
        url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC7490521/",
    },
    implementationIntentions: {
        id: "implementation-intentions",
        domain: "habits",
        shortCite: "Gollwitzer, 1999 · via PMC review",
        title: "Implementation Intentions: Strong Effects of Simple Plans",
        why: "Specific if–then plans linking a situational cue (when and where) to an action substantially improve follow-through over vague intentions.",
        url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC13352204/",
    },
    habitFormation: {
        id: "habit-formation",
        domain: "habits",
        shortCite: "Lally et al., 2010 · European Journal of Social Psychology",
        title: "How Are Habits Formed: Modelling Habit Formation in the Real World",
        why: "Repeating a behavior in a consistent context builds automaticity over weeks; missing one day did not materially derail habit formation.",
        url: "https://openresearch.surrey.ac.uk/esploro/outputs/journalArticle/How-are-habits-formed-Modelling-habit/99783513802346",
    },
    goalSetting: {
        id: "goal-setting",
        domain: "goals",
        shortCite: "Locke & Latham, 2002 · American Psychologist",
        title: "Building a Practically Useful Theory of Goal Setting and Task Motivation",
        why: "Specific, challenging goals paired with clear feedback consistently drive higher effort and performance than vague \"do your best\" goals.",
        url: "https://pubmed.ncbi.nlm.nih.gov/12237980/",
    },
    briefBreaks: {
        id: "brief-breaks",
        domain: "focus",
        shortCite: "Ariga & Lleras, 2011 · Cognition",
        title: "Brief and Rare Mental Breaks Keep You Focused",
        why: "Short mental breaks reactivate your task goal and help prevent attention drop-offs during sustained focus work.",
        url: "https://pubmed.ncbi.nlm.nih.gov/21211793/",
    },
    sleepConsolidation: {
        id: "sleep-consolidation",
        domain: "sleep",
        shortCite: "Walker & Stickgold, 2004 · Neuron",
        title: "Sleep-Dependent Learning and Memory Consolidation",
        why: "Sleep supports offline neural reprocessing that stabilizes and strengthens newly learned memories from the day.",
        url: "https://pubmed.ncbi.nlm.nih.gov/15450165/",
    },
    expressiveWriting: {
        id: "expressive-writing",
        domain: "reflections",
        shortCite: "Pennebaker & Beall, 1986 · via PMC review",
        title: "Effects of Expressive Writing on Psychological and Physical Health",
        why: "Putting thoughts and emotions into words during short reflection sessions helps organize stressful experiences over time.",
        url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC3830620/",
    },
};

/**
 * Verified locale-specific research overrides keyed by normalized locale tag (e.g. "bd", "bn-bd").
 * Only populate with peer-reviewed studies verified on PubMed, PMC, or an official DOI page.
 */
const BD_LOCAL_STUDIES = {
    sleepConsolidation: {
        id: "sleep-consolidation-bd",
        domain: "sleep",
        shortCite: "Chattogram, Bangladesh · n=1,000 · PMC",
        title: "Sleep Quality, Sleep Hygiene Behaviors, and Psychosocial Stressors Among University Students",
        why: "In a survey of 1,000 university students in Chattogram, Bangladesh, 49.6% were poor sleepers (PSQI > 5), strongly linked to academic stress and irregular sleep hygiene.",
        url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC13143870/",
    },
    habitFormation: {
        id: "habit-formation-bd",
        domain: "habits",
        shortCite: "Dhaka, Chattogram & Gazipur · n=400 · PMC",
        title: "Perceived Barriers to Maintain Physical Activity and Its Association to Mental Health",
        why: "Across 400 adults in Dhaka, Chattogram, and Gazipur, higher stress and anxiety were significantly tied to barriers to keeping consistent activity habits—making small, low-friction steps vital.",
        url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC10238517/",
    },
};

export const LOCALE_SCIENCE_NOTES = {
    bd: BD_LOCAL_STUDIES,
    "bn-bd": BD_LOCAL_STUDIES,
};

function normalizeLocaleTag(locale) {
    return String(locale || "").trim().toLowerCase().replace(/_/g, "-");
}

function isFutureIso(dateStr, todayIso) {
    return typeof dateStr === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) && dateStr > todayIso;
}

/**
 * Resolve a research note for a given feature key and optional locale.
 * Prefers a verified locale-specific study when available, and falls back transparently
 * to the global study labeled with `scope: "global"`.
 */
export function resolveResearchContext(key, { locale = "", localeOverrides = LOCALE_SCIENCE_NOTES } = {}) {
    const base = SCIENCE_PAPERS[key];
    if (!base) { return null; }
    const requestedLocale = normalizeLocaleTag(locale);
    const langOnly = requestedLocale.split("-")[0] || "";
    const candidates = [requestedLocale, langOnly].filter(Boolean);

    for (const tag of candidates) {
        const localPaper = localeOverrides?.[tag]?.[key];
        if (localPaper && localPaper.url && localPaper.why) {
            return {
                paper: localPaper,
                scope: "local",
                scopeLabel: "Local research",
                requestedLocale: requestedLocale || null,
                matchedLocale: tag,
            };
        }
    }

    return {
        paper: base,
        scope: "global",
        scopeLabel: "Global research",
        requestedLocale: requestedLocale || null,
        matchedLocale: null,
    };
}

/**
 * Compute a bounded future ISO date (YYYY-MM-DD) for pausing science notes.
 * Clamps duration to 1..MAX_SCIENCE_PAUSE_DAYS so notes can never be disabled permanently.
 */
export function computeSciencePauseUntil(days, nowMs = Date.now()) {
    const n = Math.min(MAX_SCIENCE_PAUSE_DAYS, Math.max(1, Math.round(Number(days) || 1)));
    const target = new Date(nowMs + n * 86_400_000);
    return target.toISOString().slice(0, 10);
}

/**
 * Return true if science notes globally are currently visible.
 */
export function areScienceNotesVisible(settings, todayIso = new Date().toISOString().slice(0, 10)) {
    return !isFutureIso(settings?.scienceNotesPausedUntil, todayIso);
}

/**
 * Read a single paper's per-note tracking state safely.
 */
export function getScienceNoteEntry(settings, paperId) {
    const raw = settings?.scienceNoteState?.[paperId];
    return {
        readPaper: Boolean(raw?.readPaper),
        ackCount: Math.max(0, Number(raw?.ackCount) || 0),
        pausedUntil: typeof raw?.pausedUntil === "string" ? raw.pausedUntil : null,
        lastReadAt: typeof raw?.lastReadAt === "string" ? raw.lastReadAt : null,
    };
}

/**
 * Return true if a specific research note should currently be shown.
 * Checks both the global temporary focus pause AND this note's own snooze window.
 */
export function isScienceNoteVisible(settings, paperId, todayIso = new Date().toISOString().slice(0, 10)) {
    if (!areScienceNotesVisible(settings, todayIso)) { return false; }
    if (!paperId) { return true; }
    const entry = getScienceNoteEntry(settings, paperId);
    return !isFutureIso(entry.pausedUntil, todayIso);
}

/**
 * Pure update marking that the user clicked through to read a research paper.
 */
export function markScienceNoteRead(noteState = {}, paperId, todayIso = new Date().toISOString().slice(0, 10)) {
    if (!paperId) { return noteState; }
    const prev = noteState[paperId] || {};
    return {
        ...noteState,
        [paperId]: {
            ...prev,
            readPaper: true,
            lastReadAt: todayIso,
        },
    };
}

/**
 * Pure update snoozing a single research note without hiding notes in other features.
 * If the user actually opened the paper (`readPaper: true`), default snooze is 30 days;
 * otherwise 14 days so concepts resurface gently until grasped.
 */
export function snoozeScienceNote(noteState = {}, paperId, { days = null, nowMs = Date.now() } = {}) {
    if (!paperId) { return { nextState: noteState, until: null, days: 0 }; }
    const prev = noteState[paperId] || {};
    const resolvedDays = days !== null && days !== undefined
        ? Math.min(MAX_SCIENCE_PAUSE_DAYS, Math.max(1, Math.round(Number(days) || DEFAULT_NOTE_SNOOZE_DAYS)))
        : (prev.readPaper ? READ_NOTE_SNOOZE_DAYS : DEFAULT_NOTE_SNOOZE_DAYS);
    const until = computeSciencePauseUntil(resolvedDays, nowMs);
    return {
        until,
        days: resolvedDays,
        nextState: {
            ...noteState,
            [paperId]: {
                ...prev,
                ackCount: (Number(prev.ackCount) || 0) + 1,
                pausedUntil: until,
            },
        },
    };
}

/**
 * Summarize exploration progress across all registered research notes.
 */
export function getScienceNoteSummary(settings, todayIso = new Date().toISOString().slice(0, 10)) {
    const papers = Object.values(SCIENCE_PAPERS);
    let explored = 0;
    let paused = 0;
    for (const p of papers) {
        const entry = getScienceNoteEntry(settings, p.id);
        if (entry.readPaper || entry.ackCount > 0) { explored += 1; }
        if (isFutureIso(entry.pausedUntil, todayIso)) { paused += 1; }
    }
    return {
        total: papers.length,
        explored,
        paused,
        active: papers.length - paused,
    };
}
