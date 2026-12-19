/* techniques.js: Situational memory, focus, and execution methods (INTEL-004).
   Pure, browser-free domain module. Recommends contextual methods based on the
   struggle a user reports (overwhelm, distraction, forgetting, procrastination, fatigue). */

export const TECHNIQUES = [
    {
        id: "two_minute_rule",
        name: "Two-Minute Entry",
        category: "execution",
        struggles: ["procrastination", "overwhelm", "low_energy"],
        summary: "Commit only to the first 2 minutes so starting friction drops to near zero.",
    },
    {
        id: "memory_palace",
        name: "Memory Palace (Method of Loci)",
        category: "memory",
        struggles: ["forgetting", "study", "recall"],
        summary: "Place vivid mental images along a familiar room path to lock in concepts.",
    },
    {
        id: "pomodoro_sprint",
        name: "25/5 Focus Sprint",
        category: "focus",
        struggles: ["distraction", "fatigue", "procrastination"],
        summary: "Work single-task for 25 minutes, then take a real 5-minute reset away from screens.",
    },
    {
        id: "implementation_intention",
        name: "If–Then Trigger",
        category: "execution",
        struggles: ["forgetting", "inconsistency", "rush"],
        summary: "Tie the action to an existing cue: 'After [cue], I will do [tiny step].'",
    },
    {
        id: "active_recall",
        name: "Active Recall + Spacing",
        category: "memory",
        struggles: ["forgetting", "study", "recall"],
        summary: "Close the notes and retrieve the answer from memory before checking.",
    },
    {
        id: "brain_dump",
        name: "3-Minute Brain Dump",
        category: "focus",
        struggles: ["overwhelm", "anxiety", "distraction"],
        summary: "Unload every competing thought onto paper, then circle just one next step.",
    },
    {
        id: "tiny_floor",
        name: "Minimum Viable Floor",
        category: "execution",
        struggles: ["low_energy", "grief", "illness", "rush"],
        summary: "Shrink today's goal to its smallest honest version (e.g. 1–2 push-ups) to keep continuity.",
    },
];

/**
 * Recommend techniques matching a user-reported struggle or keyword query.
 */
export function recommendTechniques({ struggle = "", category = null, limit = 3 } = {}) {
    const query = String(struggle || "").trim().toLowerCase();
    const pool = category
        ? TECHNIQUES.filter(t => t.category === category)
        : TECHNIQUES;

    if (!query) {
        return pool.slice(0, Math.max(1, limit));
    }

    const scored = pool
        .map(t => {
            let score = 0;
            for (const tag of t.struggles) {
                if (query.includes(tag) || tag.includes(query)) { score += 3; }
            }
            if (t.name.toLowerCase().includes(query)) { score += 2; }
            if (t.summary.toLowerCase().includes(query)) { score += 1; }
            if (t.category.toLowerCase().includes(query)) { score += 1; }
            return { technique: t, score };
        })
        .filter(x => x.score > 0)
        .sort((a, b) => b.score - a.score);

    const results = scored.map(x => x.technique);
    return (results.length ? results : pool).slice(0, Math.max(1, limit));
}
