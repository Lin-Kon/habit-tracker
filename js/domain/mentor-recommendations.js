/* mentor-recommendations.js: Mentor-shaped interest and learning recommendations (MENTOR-009).
   Suggests hobbies, films, sports, books, and techniques shaped by the active mentor's
   perspective plus user-stated interests, life phase, and habit topics. Explains why each
   suggestion fits, supports saving, dismissal, and topic corrections, and never invents
   user knowledge or availability. Pure, browser-free domain module. */

export const RECOMMENDATION_CATEGORIES = [
    { id: "hobbies", label: "Hobbies", emoji: "🎨" },
    { id: "films", label: "Films", emoji: "🎬" },
    { id: "sports", label: "Sports", emoji: "🏃" },
    { id: "books", label: "Books", emoji: "📚" },
    { id: "techniques", label: "Techniques", emoji: "🧭" },
];

export const CORRECTION_TOPICS = [
    "focus", "rest", "movement", "reading", "craft", "mindfulness", "systems", "creativity", "resilience", "nature", "writing", "sleep",
];

export const RECOMMENDATION_CATALOG = [
    // ---- Hobbies (6)
    {
        id: "hobby-sketching",
        category: "hobbies",
        title: "5-minute observational sketching",
        creatorOrType: "Analog hobby",
        effortLevel: "gentle",
        tags: ["creativity", "mindfulness", "rest", "craft"],
        summary: "Draw one ordinary object near you with a cheap pen — zero erasing, no goal to impress.",
        mentorNotes: {
            companion: "A gentle way to slow your eyes down without needing fancy supplies.",
            kael: "Bad lines still train focus. Put pen on paper and stop judging.",
            aris: "Sketching shifts attention from verbal rumination to visual encoding.",
            lila: "Let your hand wander while your mind puts its tools down for a minute.",
            silas: "Seeing clearly is the first half of making anything well.",
        },
    },
    {
        id: "hobby-bread",
        category: "hobbies",
        title: "Simple no-knead baking",
        creatorOrType: "Kitchen craft",
        effortLevel: "moderate",
        tags: ["craft", "rest", "patience", "systems"],
        summary: "Flour, water, salt, yeast, and waiting. A tactile weekend process with an edible reward.",
        mentorNotes: {
            companion: "Low effort up front and a warm reason to enjoy the result.",
            kael: "Four ingredients. Measure accurately and respect the clock.",
            aris: "Predictable multi-step workflows build steady procedural confidence.",
            lila: "Dough rises on its own schedule — a good reminder that forcing rarely helps.",
            silas: "Good crust teaches you more about patience than a lecture ever could.",
        },
    },
    {
        id: "hobby-field-notes",
        category: "hobbies",
        title: "Pocket notebook field notes",
        creatorOrType: "Writing hobby",
        effortLevel: "gentle",
        tags: ["writing", "focus", "mindfulness", "creativity"],
        summary: "Jot down one overheard line, small observation, or question whenever you pause.",
        mentorNotes: {
            companion: "Turns blank moments into a small archive of things you actually noticed.",
            kael: "Write short. One true observation beats three pages of drift.",
            aris: "Externalizing thoughts lowers working-memory load across the day.",
            lila: "Keep it private and messy — paper doesn't ask for polished prose.",
            silas: "A worn notebook remembers details your tired mind drops.",
        },
    },
    {
        id: "hobby-wood-carving",
        category: "hobbies",
        title: "Spoon carving or whittling",
        creatorOrType: "Hand craft",
        effortLevel: "deep",
        tags: ["craft", "focus", "nature", "patience"],
        summary: "Shape a single piece of soft wood slowly by hand with basic safety gloves and a small knife.",
        mentorNotes: {
            companion: "Something steady to do with your hands when you want time away from screens.",
            kael: "Careful strokes, full attention. Sloppy cuts show immediately.",
            aris: "Repetitive bilateral handwork supports calm, sustained attention.",
            lila: "Shavings on the floor, quiet room, nowhere urgent to be.",
            silas: "Take off a little at a time. You can always cut more later.",
        },
    },
    {
        id: "hobby-bird-log",
        category: "hobbies",
        title: "Neighborhood nature & bird log",
        creatorOrType: "Outdoor observation",
        effortLevel: "gentle",
        tags: ["nature", "movement", "mindfulness", "rest"],
        summary: "Notice and name the plants, clouds, or birds you already pass outside.",
        mentorNotes: {
            companion: "Makes an ordinary walk feel a bit more curious and unhurried.",
            kael: "Pay attention to your own block before chasing distant views.",
            aris: "Novel micro-patterns outdoors help restore directed attention fatigue.",
            lila: "Fresh air and looking up are often enough to reset a heavy afternoon.",
            silas: "Every neighborhood has its own quiet calendar if you watch closely.",
        },
    },
    {
        id: "hobby-chess-puzzles",
        category: "hobbies",
        title: "Slow tactical chess puzzles",
        creatorOrType: "Strategy hobby",
        effortLevel: "moderate",
        tags: ["focus", "systems", "discipline", "resilience"],
        summary: "Solve one or two untimed positions without guessing — focus on spotting the forcing idea.",
        mentorNotes: {
            companion: "A playful brain stretch you can drop the moment you've had enough.",
            kael: "Calculate before you touch a piece. Hope isn't a plan.",
            aris: "Deliberate look-ahead exercises executive inhibition under mild complexity.",
            lila: "No ticking clock needed — treat each board like a quiet riddle.",
            silas: "Patience over the board translates easily to patience off it.",
        },
    },

    // ---- Films (6)
    {
        id: "film-jiro",
        category: "films",
        title: "Jiro Dreams of Sushi (2011)",
        creatorOrType: "Documentary · David Gelb",
        effortLevel: "gentle",
        tags: ["craft", "focus", "discipline", "systems"],
        summary: "A calm portrait of a sushi chef refining simple daily repetitions over decades.",
        mentorNotes: {
            companion: "Quietly inspiring without demanding you become extreme.",
            kael: "Standards aren't built in a weekend. Watch the repetition.",
            aris: "Shows how feedback loops and environmental consistency drive mastery.",
            lila: "Notice the care in the rice, not just the pressure of the reputation.",
            silas: "Decades of doing the small step cleanly leave no room for shortcuts.",
        },
    },
    {
        id: "film-paterson",
        category: "films",
        title: "Paterson (2016)",
        creatorOrType: "Drama · Jim Jarmusch",
        effortLevel: "gentle",
        tags: ["writing", "mindfulness", "rest", "creativity"],
        summary: "A week in the life of a bus driver who writes quiet poems in a small notebook every morning.",
        mentorNotes: {
            companion: "Celebrates ordinary routines as a gentle home for creativity.",
            kael: "No drama, no excuses — he writes because it's his habit.",
            aris: "An ideal depiction of cue-stable routines anchoring intrinsic motivation.",
            lila: "Proof that a meaningful life can move at a soft, steady hum.",
            silas: "Routine isn't a cage when you build something honest inside it.",
        },
    },
    {
        id: "film-free-solo",
        category: "films",
        title: "Free Solo (2018)",
        creatorOrType: "Documentary · Chai Vasarhelyi & Jimmy Chin",
        effortLevel: "moderate",
        tags: ["discipline", "resilience", "movement", "focus"],
        summary: "Inside the meticulous preparation and rehearsal behind climbing El Capitan without ropes.",
        mentorNotes: {
            companion: "A striking look at preparation, though you never need that kind of risk.",
            kael: "Fear shrinks under rehearsal. Study the prep, not the highlight reel.",
            aris: "Demonstrates systematic desensitization and error-rehearsal planning.",
            lila: "Also notice the human cost — ambition needs room for connection and care.",
            silas: "Every hard move looked calm only because it was logged a hundred times first.",
        },
    },
    {
        id: "film-perfect-days",
        category: "films",
        title: "Perfect Days (2023)",
        creatorOrType: "Drama · Wim Wenders",
        effortLevel: "gentle",
        tags: ["mindfulness", "rest", "nature", "craft"],
        summary: "A Tokyo cleaner finds quiet dignity and joy in cassette tapes, books, trees, and morning light.",
        mentorNotes: {
            companion: "A warm reminder that small rituals can carry an entire week.",
            kael: "He shows up clean, on time, and does the job right. Respect.",
            aris: "Highlights attentional framing and sensory grounding during routine work.",
            lila: "One of the kindest films ever made about staying present in a quiet life.",
            silas: "Sunlight through leaves costs nothing and still improves the day.",
        },
    },
    {
        id: "film-october-sky",
        category: "films",
        title: "October Sky (1999)",
        creatorOrType: "Drama · Joe Johnston",
        effortLevel: "moderate",
        tags: ["resilience", "systems", "creativity", "learning"],
        summary: "A teenager in a coal town teaches himself rocketry through trial, error, and steady teamwork.",
        mentorNotes: {
            companion: "Encouraging if you're trying something new that feels far from your starting point.",
            kael: "Failed launches, new calculations, launch again. That's the loop.",
            aris: "Captures iterative hypothesis testing in the face of social skepticism.",
            lila: "Remember how much easier hard curiosity becomes when someone shares it.",
            silas: "Keep your calculations honest and the trajectory sorts itself out.",
        },
    },
    {
        id: "film-whiplash",
        category: "films",
        title: "Whiplash (2014)",
        creatorOrType: "Drama · Damien Chazelle",
        effortLevel: "deep",
        tags: ["discipline", "focus", "craft", "resilience"],
        summary: "An intense, cautionary story about jazz drumming, obsession, and extreme coaching.",
        mentorNotes: {
            companion: "Worth watching as a mirror for where healthy effort ends and burnout begins.",
            kael: "Greatness costs effort — just make sure you choose the price with your eyes open.",
            aris: "A textbook case study in maladaptive perfectionism and high-threat feedback.",
            lila: "A sharp reminder that cruelty is not a requirement for becoming good.",
            silas: "Heat tempers steel, but too much of it ruins the blade.",
        },
    },

    // ---- Sports (6)
    {
        id: "sport-brisk-walk",
        category: "sports",
        title: "Easy outdoor walking",
        creatorOrType: "Low-impact movement",
        effortLevel: "gentle",
        tags: ["movement", "nature", "rest", "sleep"],
        summary: "Steady, unhurried walking — solo or with music — with zero gear or tracking required.",
        mentorNotes: {
            companion: "Reliable on low-energy days and easy to keep going year-round.",
            kael: "Just get out the door. Ten minutes beats sitting still.",
            aris: "Light aerobic movement supports circadian alignment and mood regulation.",
            lila: "Let your shoulders drop and walk at whatever pace lets you breathe easily.",
            silas: "A clear head is often just twenty minutes down the road.",
        },
    },
    {
        id: "sport-bouldering",
        category: "sports",
        title: "Indoor bouldering",
        creatorOrType: "Problem-solving sport",
        effortLevel: "moderate",
        tags: ["movement", "focus", "resilience", "systems"],
        summary: "Short climbing routes over crash pads that feel like physical puzzles.",
        mentorNotes: {
            companion: "Fun if straight cardio bores you — every route has a fresh problem to try.",
            kael: "Grip, balance, fall, reset. Instant honesty.",
            aris: "Combines proprioceptive load with concrete, immediate problem feedback.",
            lila: "Sitting on the mat between attempts is half the sport.",
            silas: "Footwork matters more than brute strength. Place each step cleanly.",
        },
    },
    {
        id: "sport-swimming",
        category: "sports",
        title: "Unrushed lap swimming",
        creatorOrType: "Rhythmic cardio",
        effortLevel: "moderate",
        tags: ["movement", "rest", "sleep", "mindfulness"],
        summary: "Low-impact, repetitive strokes where breathing sets the entire pace.",
        mentorNotes: {
            companion: "Great for unplugging completely — no phone notifications in the water.",
            kael: "Keep your stroke long and earn every breath.",
            aris: "Rhythmic breath-paced motion dampens sympathetic stress arousal.",
            lila: "Weightless silence can reset a week better than almost anything else.",
            silas: "Fight the water and you tire fast; glide with it and you last.",
        },
    },
    {
        id: "sport-table-tennis",
        category: "sports",
        title: "Casual table tennis or badminton",
        creatorOrType: "Racket sport",
        effortLevel: "gentle",
        tags: ["movement", "focus", "creativity"],
        summary: "Fast, playful rallies with another person that sharpen reflexes without heavy strain.",
        mentorNotes: {
            companion: "An easy way to blend movement with lighthearted company.",
            kael: "Watch the ball, stay on your toes, return one more shot.",
            aris: "High-speed visual tracking keeps attention anchored in the present.",
            lila: "Laughing through missed shots counts as a good workout.",
            silas: "Quick hands come from a calm stance.",
        },
    },
    {
        id: "sport-mobility",
        category: "sports",
        title: "Floor mobility & stretching flow",
        creatorOrType: "Recovery practice",
        effortLevel: "gentle",
        tags: ["movement", "rest", "sleep", "mindfulness"],
        summary: "Gentle joint circles, hip openers, and slow breathing for stiff desk-bound days.",
        mentorNotes: {
            companion: "Easy to keep tiny — even a few minutes before bed helps.",
            kael: "Maintenance keeps you in the game. Don't wait until something hurts.",
            aris: "Slow diaphragmatic exhalation paired with lengthening improves perceived tension.",
            lila: "Think of it as thanking your body for carrying you through today.",
            silas: "Oil the hinges before they squeak.",
        },
    },
    {
        id: "sport-trail-run",
        category: "sports",
        title: "Run-walk interval outings",
        creatorOrType: "Endurance sport",
        effortLevel: "deep",
        tags: ["movement", "resilience", "nature", "discipline"],
        summary: "Alternate short easy jogs with brisk walks so endurance grows without burnout.",
        mentorNotes: {
            companion: "Lets you build stamina gradually instead of burning out on day one.",
            kael: "Keep the intervals honest. Walk when scheduled, run when scheduled.",
            aris: "Structured pacing reduces perceived exertion and improves adherence.",
            lila: "Walking isn't failing the run — it's how you make it sustainable.",
            silas: "Steady pacing carries you farther than fast starts.",
        },
    },

    // ---- Books (6)
    {
        id: "book-atomic-habits",
        category: "books",
        title: "Atomic Habits",
        creatorOrType: "Book · James Clear",
        effortLevel: "gentle",
        tags: ["systems", "focus", "discipline", "reading"],
        summary: "A practical framework linking cues, friction, identity, and small repeatable improvements.",
        mentorNotes: {
            companion: "Great starter map if you want simple, concrete habit tweaks.",
            kael: "Cut the friction on good habits and stop relying on willpower.",
            aris: "Accessible synthesis of behavioral cues, reinforcement schedules, and environment design.",
            lila: "Borrow the two-minute rule and leave any guilt behind.",
            silas: "Small tolerances compound into strong structures.",
        },
    },
    {
        id: "book-four-thousand-weeks",
        category: "books",
        title: "Four Thousand Weeks",
        creatorOrType: "Book · Oliver Burkeman",
        effortLevel: "moderate",
        tags: ["rest", "mindfulness", "reading", "resilience"],
        summary: "A witty, grounded take on time management that embraces human limits instead of fighting them.",
        mentorNotes: {
            companion: "Relieving to read whenever your to-do list feels impossible.",
            kael: "You can't do everything. Pick what matters and let the rest go.",
            aris: "Reframes productivity anxiety through realistic constraint acceptance.",
            lila: "Feels like a deep exhale for anyone tired of optimizing every minute.",
            silas: "Knowing what to leave undone is the quietest form of wisdom.",
        },
    },
    {
        id: "book-deep-work",
        category: "books",
        title: "Deep Work",
        creatorOrType: "Book · Cal Newport",
        effortLevel: "moderate",
        tags: ["focus", "systems", "discipline", "reading"],
        summary: "Explores how protected, distraction-free blocks produce rare, satisfying work.",
        mentorNotes: {
            companion: "Helpful for carving out even one quiet stretch without overhauling your life.",
            kael: "Close the tabs. Protect your attention like it matters.",
            aris: "Addresses attention residue and context-switching costs directly.",
            lila: "Take the calm boundaries you need — leave the rigid hustle framing.",
            silas: "One uninterrupted hour beats four scattered ones.",
        },
    },
    {
        id: "book-meditations",
        category: "books",
        title: "Meditations",
        creatorOrType: "Book · Marcus Aurelius",
        effortLevel: "deep",
        tags: ["resilience", "mindfulness", "writing", "reading"],
        summary: "Short private journal entries written by a Roman emperor reminding himself to stay steady.",
        mentorNotes: {
            companion: "Easy to dip into a single paragraph at a time — no need to read cover to cover.",
            kael: "Stop complaining about what you can't control. Do your duty today.",
            aris: "Early example of cognitive reframing and deliberate self-interrogation.",
            lila: "Remarkably gentle once you notice he was comforting himself on hard nights.",
            silas: "Old notebooks still hold good advice when the ink is honest.",
        },
    },
    {
        id: "book-why-we-sleep",
        category: "books",
        title: "Why We Sleep",
        creatorOrType: "Book · Matthew Walker",
        effortLevel: "moderate",
        tags: ["sleep", "rest", "reading", "movement"],
        summary: "An accessible tour of how sleep supports memory, mood, and physical recovery.",
        mentorNotes: {
            companion: "Useful if you've been treating rest as an afterthought.",
            kael: "Recovery is part of the training plan. Protect your sleep.",
            aris: "Summarizes the cognitive and emotional effects of circadian consistency.",
            lila: "Permission, backed by science, to turn the lights down earlier.",
            silas: "A rested worker fixes in ten minutes what a tired one breaks all afternoon.",
        },
    },
    {
        id: "book-steal-like-artist",
        category: "books",
        title: "Steal Like an Artist",
        creatorOrType: "Book · Austin Kleon",
        effortLevel: "gentle",
        tags: ["creativity", "craft", "reading", "writing"],
        summary: "A short, visual guide to starting creative projects by collecting influences openly.",
        mentorNotes: {
            companion: "Light, quick read whenever you're waiting for perfect originality.",
            kael: "Stop waiting for genius. Copy the masters until your own hand wakes up.",
            aris: "Lowers perfectionistic entry barriers by reframing creativity as recombination.",
            lila: "Playful and encouraging on days when making anything feels intimidating.",
            silas: "Every craftsperson learned their first joints by watching someone older.",
        },
    },

    // ---- Techniques (6)
    {
        id: "tech-implementation-intentions",
        category: "techniques",
        title: "If–Then implementation cue",
        creatorOrType: "Habit technique",
        effortLevel: "gentle",
        tags: ["systems", "focus", "discipline"],
        summary: "Pair one habit with one existing moment: 'After I pour morning tea, I read two pages.'",
        mentorNotes: {
            companion: "Takes thirty seconds to write and saves tons of mental debate later.",
            kael: "Remove the decision. Cue fires, you move.",
            aris: "Pre-committed situational cues significantly improve follow-through rates.",
            lila: "Pick a cue that already feels pleasant so the habit rides along softly.",
            silas: "Anchor new work to something already solid.",
        },
    },
    {
        id: "tech-60s-entry",
        category: "techniques",
        title: "60-second entry threshold",
        creatorOrType: "Momentum technique",
        effortLevel: "gentle",
        tags: ["focus", "rest", "resilience", "systems"],
        summary: "Commit only to starting for one minute — you can stop cleanly once the minute is up.",
        mentorNotes: {
            companion: "Perfect on low-bandwidth days when a full session feels too heavy.",
            kael: "Start the clock. Most resistance dies in the first sixty seconds.",
            aris: "Reduces initiation friction without requiring full-task commitment upfront.",
            lila: "If sixty seconds is genuinely all you have today, honor it and rest.",
            silas: "The hardest swing of the hammer is always the first one.",
        },
    },
    {
        id: "tech-brain-dump",
        category: "techniques",
        title: "5-minute evening brain dump",
        creatorOrType: "Clarity technique",
        effortLevel: "gentle",
        tags: ["writing", "sleep", "rest", "mindfulness"],
        summary: "List lingering tasks and worries on paper before winding down, then close the notebook.",
        mentorNotes: {
            companion: "Helps quiet racing thoughts without turning journaling into a chore.",
            kael: "Write tomorrow's top line and shut the book. Done.",
            aris: "Writing concrete next-steps reduces pre-sleep cognitive arousal.",
            lila: "Hand your unfinished thoughts to the paper so you don't have to hold them overnight.",
            silas: "Clear the workbench before you turn out the lamp.",
        },
    },
    {
        id: "tech-box-breathing",
        category: "techniques",
        title: "Box breathing (4–4–4–4)",
        creatorOrType: "Regulation technique",
        effortLevel: "gentle",
        tags: ["mindfulness", "rest", "resilience", "sleep"],
        summary: "Inhale 4 counts, hold 4, exhale 4, hold 4 for two to four slow rounds.",
        mentorNotes: {
            companion: "Simple reset you can do anywhere — no app or quiet room required.",
            kael: "Slow the breath, steady the hands, move on.",
            aris: "Paced respiration engages parasympathetic recovery pathways rapidly.",
            lila: "If holding feels tight, soften it to a gentle 4-in, 6-out exhale.",
            silas: "Steady breath makes steady judgment.",
        },
    },
    {
        id: "tech-weekly-review",
        category: "techniques",
        title: "10-minute weekly reset",
        creatorOrType: "Reflection technique",
        effortLevel: "moderate",
        tags: ["systems", "focus", "writing", "discipline"],
        summary: "Review what worked, drop one unnecessary commitment, and pick one clear focus.",
        mentorNotes: {
            companion: "Keeps your week intentional instead of running on autopilot.",
            kael: "Audit the week honestly. Keep what delivered; cut what drifted.",
            aris: "Periodic retrospective review improves cue calibration and prevents drift.",
            lila: "Start by naming one thing you're proud of surviving before looking at fixes.",
            silas: "Check your compass once a week so small errors don't stack up.",
        },
    },
    {
        id: "tech-pomodoro-lite",
        category: "techniques",
        title: "Single 25-minute focus sprint",
        creatorOrType: "Deep-work technique",
        effortLevel: "moderate",
        tags: ["focus", "systems", "discipline", "craft"],
        summary: "Mute distractions for one 25-minute block on a single task, followed by a real break.",
        mentorNotes: {
            companion: "One clean sprint is often plenty to move a stuck project forward.",
            kael: "One tab, one timer, one output. Don't peek.",
            aris: "Bounded time horizons reduce task aversiveness and attention switching.",
            lila: "Take the break away from screens — the pause is part of the rhythm.",
            silas: "Finish one clean cut before reaching for the next board.",
        },
    },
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

export function normalizeRecommendationPrefs(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const validIds = new Set(RECOMMENDATION_CATALOG.map(r => r.id));
    const dedupeValid = list => [...new Set((Array.isArray(list) ? list : []).filter(id => validIds.has(id)))];
    const dedupeWords = list => [...new Set((Array.isArray(list) ? list : []).map(w => String(w || "").trim().toLowerCase()).filter(Boolean))];
    return {
        interestsText: String(src.interestsText || "").trim().slice(0, 200),
        dismissedIds: dedupeValid(src.dismissedIds),
        savedIds: dedupeValid(src.savedIds),
        boostedTopics: dedupeWords(src.boostedTopics),
        mutedTopics: dedupeWords(src.mutedTopics),
    };
}

function scoreAndExplain(item, { interestTokens, habitTokens, lifePhaseTokens, boostedSet, mutedSet, mentorLabel }) {
    const matchedInterests = item.tags.filter(t => interestTokens.includes(t))
        .concat(interestTokens.filter(tok => item.title.toLowerCase().includes(tok) || item.summary.toLowerCase().includes(tok)));
    const matchedHabits = item.tags.filter(t => habitTokens.some(h => h.includes(t) || t.includes(h)));
    const matchedPhase = item.tags.filter(t => lifePhaseTokens.some(p => p.includes(t) || t.includes(p)));
    const matchedBoost = item.tags.filter(t => boostedSet.has(t));
    const matchedMute = item.tags.filter(t => mutedSet.has(t));

    const uniq = arr => [...new Set(arr)];
    const uInt = uniq(matchedInterests);
    const uHab = uniq(matchedHabits);
    const uPh = uniq(matchedPhase);

    const score = (uInt.length * 4) + (matchedBoost.length * 3) + (uHab.length * 2) + uPh.length - (matchedMute.length * 5);

    const parts = [];
    if (uInt.length) { parts.push(`matches your stated interest in ${uInt.slice(0, 2).join(" & ")}`); }
    if (matchedBoost.length) { parts.push(`boosted by your preference for ${matchedBoost.slice(0, 2).join(" & ")}`); }
    if (uHab.length) { parts.push(`lines up with your habit focus (${uHab.slice(0, 2).join(", ")})`); }
    if (uPh.length) { parts.push(`fits your current life phase (${uPh[0]})`); }

    const whyItFits = parts.length
        ? `Why it fits: ${parts.join("; ")}. No prior knowledge or schedule assumed.`
        : `Selected through ${mentorLabel}'s perspective as a low-assumption option you can dismiss or adjust anytime.`;

    return { score, whyItFits, mutedMatch: matchedMute.length > 0 };
}

const MENTOR_DISPLAY = {
    companion: "Cooperative Companion",
    kael: "Kael",
    aris: "Dr. Aris Vane",
    lila: "Lila",
    silas: "Silas",
};

export function recommendForMentor({
    mentorId = "companion",
    lifePhase = "",
    habitKeywords = [],
    category = "all",
    prefs = {},
} = {}) {
    const cleanMentor = MENTOR_DISPLAY[mentorId] ? mentorId : "companion";
    const mentorName = MENTOR_DISPLAY[cleanMentor];
    const normPrefs = normalizeRecommendationPrefs(prefs);
    const dismissedSet = new Set(normPrefs.dismissedIds);
    const savedSet = new Set(normPrefs.savedIds);
    const boostedSet = new Set(normPrefs.boostedTopics);
    const mutedSet = new Set(normPrefs.mutedTopics);

    const interestTokens = tokenize(normPrefs.interestsText);
    const habitTokens = tokenize(Array.isArray(habitKeywords) ? habitKeywords.join(" ") : "");
    const lifePhaseTokens = tokenize(lifePhase);

    const candidates = RECOMMENDATION_CATALOG.filter(item => {
        if (dismissedSet.has(item.id)) { return false; }
        if (category && category !== "all" && item.category !== category) { return false; }
        return true;
    });

    const scored = candidates
        .map(item => {
            const { score, whyItFits, mutedMatch } = scoreAndExplain(item, {
                interestTokens,
                habitTokens,
                lifePhaseTokens,
                boostedSet,
                mutedSet,
                mentorLabel: mentorName,
            });
            return {
                ...item,
                score,
                whyItFits,
                mutedMatch,
                saved: savedSet.has(item.id),
                mentorNote: item.mentorNotes[cleanMentor] || item.mentorNotes.companion,
            };
        })
        .filter(item => !item.mutedMatch)
        .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));

    const savedItems = RECOMMENDATION_CATALOG
        .filter(item => savedSet.has(item.id))
        .map(item => ({
            ...item,
            mentorNote: item.mentorNotes[cleanMentor] || item.mentorNotes.companion,
        }));

    return {
        mentorId: cleanMentor,
        mentorName,
        items: scored,
        savedItems,
        totalShown: scored.length,
        totalCatalog: RECOMMENDATION_CATALOG.length,
        dismissedCount: normPrefs.dismissedIds.length,
        hasStatedInterests: interestTokens.length > 0,
        prefs: normPrefs,
    };
}
