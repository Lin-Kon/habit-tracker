/* life-phase-workspace.js: Reuse generic Life OS capabilities across life phases (PHASE-002).
   Connects the user's optional lifePhase label to the existing shared goals, habits, tasks,
   knowledgeBank notes, and reflections/experiments — never maintaining duplicate per-phase
   trackers or hiding history when a phase changes. Pure, browser-free domain module. */

export const PHASE_PRESETS = [
    { id: "exam_prep", label: "Exam prep", keywords: ["study", "read", "exam", "focus", "review", "notes"] },
    { id: "new_job", label: "New job", keywords: ["work", "plan", "learn", "routine", "sleep", "focus"] },
    { id: "slow_season", label: "Slow season", keywords: ["rest", "walk", "stretch", "journal", "calm", "sleep"] },
    { id: "health_reset", label: "Health reset", keywords: ["walk", "run", "water", "sleep", "stretch", "cook"] },
    { id: "creative_project", label: "Creative project", keywords: ["write", "sketch", "draft", "create", "build", "focus"] },
];

export const SHARED_CAPABILITIES = [
    { id: "goals", label: "Goals", key: "goals" },
    { id: "habits", label: "Routines & habits", key: "habits" },
    { id: "tasks", label: "Tasks", key: "tasks" },
    { id: "notes", label: "Notes & Knowledge", key: "knowledgeBank" },
    { id: "reviews", label: "Reflections & experiments", key: "reflections" },
];

function tokenize(text) {
    return [...new Set(
        String(text || "")
            .toLowerCase()
            .replace(/[^a-z0-9\s-]/g, " ")
            .split(/\s+/)
            .filter(w => w.length >= 3)
    )];
}

function phaseKeywordsFor(lifePhase) {
    const clean = String(lifePhase || "").trim();
    if (!clean) { return []; }
    const lower = clean.toLowerCase();
    const preset = PHASE_PRESETS.find(p => p.label.toLowerCase() === lower || p.id === lower);
    if (preset) { return [...new Set([...preset.keywords, ...tokenize(clean)])]; }
    return tokenize(clean);
}

function matchesAny(text, keywords) {
    if (!keywords.length) { return false; }
    const hay = String(text || "").toLowerCase();
    return keywords.some(k => hay.includes(k));
}

/** @param {any} [appState] */
export function buildPhaseWorkspaceSummary(appState = {}) {
    const st = appState && typeof appState === "object" ? appState : {};
    const lifePhase = String(st.settings?.lifePhase || "").trim();
    const keywords = phaseKeywordsFor(lifePhase);

    const goals = (Array.isArray(st.goals) ? st.goals : []).filter(g => g && g.status !== "archived");
    const habits = (Array.isArray(st.habits) ? st.habits : []).filter(h => h && h.type !== "group" && !h.archived);
    const tasks = (Array.isArray(st.tasks) ? st.tasks : []).filter(t => t && t.status === "open");
    const notes = Array.isArray(st.knowledgeBank) ? st.knowledgeBank : [];
    const reflections = Array.isArray(st.periodReflections) ? st.periodReflections : [];
    const experiments = Array.isArray(st.experiments) ? st.experiments : [];

    const matchedGoals = goals.filter(g => matchesAny(`${g.title || ""} ${g.name || ""}`, keywords));
    const matchedHabits = habits.filter(h => matchesAny(`${h.name || ""} ${h.cue || ""}`, keywords));
    const matchedTasks = tasks.filter(t => matchesAny(`${t.title || ""} ${t.note || ""}`, keywords));
    const matchedNotes = notes.filter(n => matchesAny(`${n.title || ""} ${n.summary || ""}`, keywords));

    const capabilities = [
        { id: "goals", label: "Goals", total: goals.length, phaseMatched: matchedGoals.length },
        { id: "habits", label: "Routines & habits", total: habits.length, phaseMatched: matchedHabits.length },
        { id: "tasks", label: "Tasks", total: tasks.length, phaseMatched: matchedTasks.length },
        { id: "notes", label: "Notes & Knowledge", total: notes.length, phaseMatched: matchedNotes.length },
        { id: "reviews", label: "Reflections & experiments", total: reflections.length + experiments.length, phaseMatched: experiments.length },
    ];

    return {
        lifePhase,
        hasPhase: lifePhase.length > 0,
        keywords,
        usesDuplicateTrackers: false,
        reusedCapabilities: SHARED_CAPABILITIES.map(c => c.id),
        capabilities,
        totalSharedItems: capabilities.reduce((sum, c) => sum + c.total, 0),
        phaseMatchedCount: capabilities.reduce((sum, c) => sum + c.phaseMatched, 0),
    };
}
