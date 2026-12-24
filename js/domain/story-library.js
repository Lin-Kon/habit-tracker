/* story-library.js: Local Story Library with 18 habit-category vignettes and 4 character journey arcs (MENTOR-004).
   Pure, browser-free domain module grounded in docs/narrative/vignettes.md and docs/narrative/engine.md.
   Works 100% offline with optional, non-blocking dark-mode story safeguards. */

export const STORY_CATEGORIES = [
    { id: "study", label: "Study", emoji: "📚" },
    { id: "health", label: "Health", emoji: "💪" },
    { id: "mental", label: "Mental", emoji: "🧘" },
    { id: "creative", label: "Creative", emoji: "🎨" },
    { id: "work", label: "Work", emoji: "💼" },
    { id: "life", label: "Life", emoji: "🌍" },
];

export const VIGNETTES = [
    // Study & Learning (3)
    {
        id: "vignette:study-highlighter",
        category: "study",
        title: "The Highlighter",
        character: "Nadia",
        summary: "Tracked 1,047 days of highlighting and reading before realizing discipline without ownership had become performance.",
        lesson: "For the first time in years, she wrote something true—and didn't log it.",
        darkMode: false,
    },
    {
        id: "vignette:study-exam-ghost",
        category: "study",
        title: "The Exam Ghost",
        character: "Raj",
        summary: "Studied 18 months straight as a shield against anxiety, then blanked on finals because he memorized patterns instead of understanding.",
        lesson: "What did this teach you about how you learn?",
        darkMode: false,
    },
    {
        id: "vignette:study-language-loop",
        category: "study",
        title: "The Language Loop",
        character: "Elena",
        summary: "Hit a B2 plateau repeating Bengali phrases daily until she started logging why she was stuck and speaking aloud.",
        lesson: "She finally treated the language like a tool instead of a task.",
        darkMode: false,
    },
    // Physical & Health (3)
    {
        id: "vignette:health-runner-quit",
        category: "health",
        title: "The Runner Who Quit",
        character: "Marcus",
        summary: "Tore his ACL after four years of morning runs and shifted to logging pain levels and rehab exercises for six months.",
        lesson: "The streak reset to zero, but his discipline didn't.",
        darkMode: true,
    },
    {
        id: "vignette:health-gym-ghost",
        category: "health",
        title: "The Gym Ghost",
        character: "Priya",
        summary: "Chased PRs for two years while stalling at a plateau until she started logging pre-session energy, fuel, and rest.",
        lesson: "She treated her body like something that needed maintenance, not punishment.",
        darkMode: false,
    },
    {
        id: "vignette:health-sleep-addict",
        category: "health",
        title: "The Sleep Addict",
        character: "David",
        summary: "Logged perfect 7-hour bedtimes for three years yet woke up exhausted because he tracked time in bed instead of actual rest.",
        lesson: "Using rough days and rest days restored his morning energy.",
        darkMode: false,
    },
    // Mental & Emotional (3)
    {
        id: "vignette:mental-journal",
        category: "mental",
        title: "The Journal That Never Ended",
        character: "Sarah",
        summary: "Journaled through grief and hard years until she hit a wall and learned to log quiet, unstructured honesty instead.",
        lesson: "Less performative, more real.",
        darkMode: true,
    },
    {
        id: "vignette:mental-meditation",
        category: "mental",
        title: "The Meditation Machine",
        character: "Kenji",
        summary: "Sat 20 minutes daily for two years treating stillness as a trophy instead of noticing what he was avoiding.",
        lesson: "When he stopped performing zen, the practice finally stuck.",
        darkMode: false,
    },
    {
        id: "vignette:mental-anxiety-loop",
        category: "mental",
        title: "The Anxiety Loop",
        character: "Maya",
        summary: "Tracked anxiety episodes like data to conquer until she practiced logging self-compassion instead.",
        lesson: "What would you say to a friend feeling this?",
        darkMode: true,
    },
    // Creative & Expression (3)
    {
        id: "vignette:creative-artist",
        category: "creative",
        title: "The Artist Who Couldn't Finish",
        character: "Leo",
        summary: "Sketched daily for 18 months but never finished a canvas until he shifted from tracking quality to tracking completion.",
        lesson: "Show up long enough to let something emerge.",
        darkMode: false,
    },
    {
        id: "vignette:creative-writer",
        category: "creative",
        title: "The Writer Who Couldn't Finish",
        character: "Amara",
        summary: "Wrote 500 words daily without finishing a story until she gave herself permission to log ugly first drafts.",
        lesson: "Discipline is the scaffold, not the art itself.",
        darkMode: false,
    },
    {
        id: "vignette:creative-music-ghost",
        category: "creative",
        title: "The Music Ghost",
        character: "Julian",
        summary: "Practiced guitar scales for three years as armor against imposter syndrome until he wrote one imperfect chord progression a day.",
        lesson: "His voice mattered more than the streak.",
        darkMode: false,
    },
    // Work & Productivity (3)
    {
        id: "vignette:work-over-optimizer",
        category: "work",
        title: "The Over-Optimizer",
        character: "Elias",
        summary: "Kept 1,460 days of flawless productivity logs before a wake-up call led him to track how tasks actually felt.",
        lesson: "Some days the habit is simply showing up—even if it's messy.",
        darkMode: false,
    },
    {
        id: "vignette:work-burnout-loop",
        category: "work",
        title: "The Burnout Loop",
        character: "Chloe",
        summary: "Logged 60+ hour weeks for six months without rest until exhaustion forced her to rebuild around real boundaries.",
        lesson: "Discipline should serve you instead of consuming you.",
        darkMode: true,
    },
    {
        id: "vignette:work-freelance-ghost",
        category: "work",
        title: "The Freelance Ghost",
        character: "Kavita",
        summary: "Logged every billable hour for seven years until she shifted from tracking minutes to tracking outcomes solved.",
        lesson: "What problem did you solve today?",
        darkMode: false,
    },
    // Life & Relationship (3)
    {
        id: "vignette:life-people-pleaser",
        category: "life",
        title: "The People-Pleaser",
        character: "Sam",
        summary: "Tracked favors and events to prove his worth until he started logging one healthy boundary he protected each day.",
        lesson: "What did you protect today?",
        darkMode: false,
    },
    {
        id: "vignette:life-relationship-ghost",
        category: "life",
        title: "The Relationship Ghost",
        character: "Tessa",
        summary: "Documented relationship milestones for five years to feel in control until she stepped back to actually connect.",
        lesson: "She traded recording for showing up.",
        darkMode: false,
    },
    {
        id: "vignette:life-travel-addict",
        category: "life",
        title: "The Travel Addict",
        character: "Omar",
        summary: "Logged trips and cities for six years until he began logging how he integrated travel curiosity into ordinary days.",
        lesson: "What did you bring back?",
        darkMode: false,
    },
];

export const CHARACTER_ARCS = [
    {
        id: "journey:architect",
        title: "The Architect",
        character: "Elias",
        startingPoint: "34-year-old engineer who built a life on optimization but felt empty logging his day.",
        conflict: "His streaks were perfect; his joy was not.",
        turningPoint: "He starts logging feelings alongside metrics after a health scare.",
        arc: "From \"I must optimize\" to \"I get to choose.\"",
        darkMode: false,
    },
    {
        id: "journey:ghost",
        title: "The Ghost",
        character: "Maya",
        startingPoint: "29-year-old designer hooked on validation loops and performative streaks.",
        conflict: "Her public trophies masked private burnout and comparison.",
        turningPoint: "She logs privately for 30 days with no audience, badges, or shares.",
        arc: "From \"I must be seen\" to \"I am enough.\"",
        darkMode: true,
    },
    {
        id: "journey:addict",
        title: "The Addict",
        character: "Raj",
        startingPoint: "31-year-old rebuilding structure in recovery where every slip felt total.",
        conflict: "Fragile fortresses turned rough days into spirals.",
        turningPoint: "He begins using rough days and rest days as legitimate recovery tools.",
        arc: "From \"I must never slip\" to \"I can survive the slip.\"",
        darkMode: true,
    },
    {
        id: "journey:ghostwriter",
        title: "The Ghostwriter",
        character: "Amara",
        startingPoint: "27-year-old writer stuck in perfectionism and self-censorship.",
        conflict: "She tracked every word but hadn't written anything truly hers in months.",
        turningPoint: "She logs one unedited, honest paragraph every day.",
        arc: "From \"I must be perfect\" to \"I get to be real.\"",
        darkMode: false,
    },
];

/**
 * Filter vignettes and character arcs locally with zero network access.
 * Dark-mode safeguard is optional and non-blocking (never hides non-dark stories).
 */
export function filterStoryLibrary({
    category = "all",
    kind = "all",
    query = "",
    includeDarkMode = true,
} = {}) {
    const cat = String(category || "all").toLowerCase();
    const k = String(kind || "all").toLowerCase();
    const q = String(query || "").trim().toLowerCase();

    const matchesQuery = text => !q || text.toLowerCase().includes(q);
    const allowDark = item => includeDarkMode || !item.darkMode;

    const vignettes = k === "arcs"
        ? []
        : VIGNETTES.filter(v =>
            (cat === "all" || v.category === cat)
            && allowDark(v)
            && matchesQuery(`${v.title} ${v.character} ${v.summary} ${v.lesson}`)
        );

    const arcs = k === "vignettes" || (cat !== "all" && k !== "all")
        ? []
        : CHARACTER_ARCS.filter(a =>
            allowDark(a)
            && matchesQuery(`${a.title} ${a.character} ${a.startingPoint} ${a.conflict} ${a.turningPoint} ${a.arc}`)
        );

    return {
        vignettes,
        arcs,
        totalCount: vignettes.length + arcs.length,
    };
}

/** Look up a single vignette or character arc by ID. */
export function findStoryById(id) {
    return VIGNETTES.find(v => v.id === id) || CHARACTER_ARCS.find(a => a.id === id) || null;
}
