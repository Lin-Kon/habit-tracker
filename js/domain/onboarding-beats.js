/* onboarding-beats.js: Trigger-based first-week onboarding narrative beats (MENTOR-005).
   Grounded in docs/narrative/onboarding-script.md.
   Fires from observed first-week behavior rather than fixed calendar dates, defaults to
   the Cooperative Companion voice, keeps named persona previews optional, and allows
   muting or skipping without ever blocking habit setup. Pure, browser-free domain module. */

export const ONBOARDING_BEATS = [
    {
        id: "onboard:day1",
        beatNumber: 1,
        title: "The Question That Matters Most",
        triggerType: "onboarding_start_or_first_log",
        triggerLabel: "First habit or first log",
        triggerRule: "Triggers when you create your first habit or record your first check-in.",
        prompt: "What are you trying to build? Day 1 logged. Not a trophy — a checkpoint. What's next?",
        followUp: "Keep the first step small enough that tomorrow feels approachable.",
        cooperativeDefault: true,
        voicePreview: {
            kael: "Day 1 is just showing up. No applause yet — build the rep.",
            aris: "Treat today's log as baseline data. Notice what made starting easy or awkward.",
            lila: "You started gently, and that counts. One small mark on the page is enough today.",
            silas: "The first stone rarely looks like a wall. Set it straight and keep going.",
        },
    },
    {
        id: "onboard:day2",
        beatNumber: 2,
        title: "The First Crack in the Armor",
        triggerType: "first_missed_log",
        triggerLabel: "First missed or skipped log",
        triggerRule: "Triggers after your first missed or skipped habit log.",
        prompt: "You skipped today. Now log why — not just that it happened.",
        followUp: "Naming the friction turns a blank space into useful information.",
        cooperativeDefault: true,
        voicePreview: {
            kael: "Missed it. No excuses — just name what broke the chain so we can fix it.",
            aris: "A miss is a signal about environment, energy, or timing. Record the antecedent.",
            lila: "A skipped day doesn't undo yesterday. What was pulling on you most today?",
            silas: "Cracks show up early in honest work. Look closely before patching over it.",
        },
    },
    {
        id: "onboard:day3",
        beatNumber: 3,
        title: "The Pattern Emerges",
        triggerType: "three_days_mixed_pattern",
        triggerLabel: "3 active logged days",
        triggerRule: "Triggers once you have logged activity across at least 3 distinct days.",
        prompt: "Three days in. You're not perfect yet — and you don't need to be. What pattern are you noticing?",
        followUp: "Spot the time of day or cue that feels most natural.",
        cooperativeDefault: true,
        voicePreview: {
            kael: "Three days gives us real tape. Look at what's actually happening, not what you hoped.",
            aris: "Three data points begin revealing variance. Compare your easiest and hardest check-in.",
            lila: "Notice how your body felt on the days you showed up versus the days you paused.",
            silas: "The rhythm shows itself faster than people think. Pay attention to what repeats.",
        },
    },
    {
        id: "onboard:day4",
        beatNumber: 4,
        title: "The First Real Test",
        triggerType: "first_high_stress_day",
        triggerLabel: "High-stress or rough day",
        triggerRule: "Triggers when a low mood, high-stress note, or rough day is logged.",
        prompt: "Something heavy is in the mix today. How does that affect showing up for what you committed to?",
        followUp: "Shrinking today's version to 60 seconds still protects the habit loop.",
        cooperativeDefault: true,
        voicePreview: {
            kael: "Hard days separate plans from habits. Do the stripped-down version and hold the line.",
            aris: "Elevated stress narrows working memory. Lower the entry cost until bandwidth returns.",
            lila: "When the day is already loud, let the habit be quiet. Rest counts as maintenance.",
            silas: "Calm seas teach very little. Find the smallest move you can still stand behind.",
        },
    },
    {
        id: "onboard:day5",
        beatNumber: 5,
        title: "The Midpoint Mirror",
        triggerType: "five_logged_days",
        triggerLabel: "5 active logged days",
        triggerRule: "Triggers once you have recorded activity on 5 distinct days.",
        prompt: "Halfway through your first week. Not a celebration — just a mirror. What's one thing you've learned about yourself?",
        followUp: "Keep what helped; drop anything that only looks good on paper.",
        cooperativeDefault: true,
        voicePreview: {
            kael: "Five days of receipts. What actually works when you're tired?",
            aris: "Compare your initial assumptions with five days of observed behavior.",
            lila: "Pause for a breath. What surprised you about what felt manageable this week?",
            silas: "Halfway is where the honest check happens. Adjust the angle before continuing.",
        },
    },
    {
        id: "onboard:day6",
        beatNumber: 6,
        title: "The Slip That Could Break You (Or Build You)",
        triggerType: "skip_after_streak",
        triggerLabel: "Skip after building a streak",
        triggerRule: "Triggers when a skip or miss occurs after you've built at least a 2-day run.",
        prompt: "You can skip, but ask yourself first: are you avoiding this habit because it's actually useless — or because it's uncomfortable?",
        followUp: "If the habit still matters, pick one friction point to soften today.",
        cooperativeDefault: true,
        voicePreview: {
            kael: "Discomfort isn't a stop sign. Decide if the target is wrong or if you're stalling.",
            aris: "Differentiate task irrelevance from avoidance triggered by ambiguity or fatigue.",
            lila: "It's okay to pause — just check whether you need rest or a smaller doorway back in.",
            silas: "Most good habits feel awkward right before they feel ordinary.",
        },
    },
    {
        id: "onboard:day7",
        beatNumber: 7,
        title: "The Choice That Defines Everything",
        triggerType: "seven_logged_days",
        triggerLabel: "7 active logged days",
        triggerRule: "Triggers once you reach 7 distinct logged days of first-week behavior.",
        prompt: "Seven days done. Not a streak to protect — a pattern to understand. What will you do differently starting tomorrow?",
        followUp: "Carry forward the one habit tweak that earned its place.",
        cooperativeDefault: true,
        voicePreview: {
            kael: "One week in the books. Keep the proof, cut the fluff, raise one standard.",
            aris: "Seven days is a solid pilot. Archive what added friction and stabilize your core cue.",
            lila: "You stayed with yourself for seven days. Shape next week around what feels sustainable.",
            silas: "A week isn't the finish line — it's proof the path holds your weight.",
        },
    },
];

export const ONBOARDING_BEAT_IDS = ONBOARDING_BEATS.map(b => b.id);

export function normalizeOnboardingNarrativeState(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const valid = new Set(ONBOARDING_BEAT_IDS);
    const dedupe = list =>
        [...new Set((Array.isArray(list) ? list : []).filter(id => valid.has(id)))];
    return {
        muted: Boolean(src.muted),
        skippedBeatIds: dedupe(src.skippedBeatIds),
        seenBeatIds: dedupe(src.seenBeatIds),
    };
}

function isBeatTriggered(beat, obs) {
    switch (beat.id) {
        case "onboard:day1":
            return obs.firstHabitSet || obs.totalLogs >= 1;
        case "onboard:day2":
            return obs.missedLogs >= 1 || obs.skippedLogs >= 1;
        case "onboard:day3":
            return obs.loggedDays >= 3;
        case "onboard:day4":
            return obs.highStressDays >= 1;
        case "onboard:day5":
            return obs.loggedDays >= 5;
        case "onboard:day6":
            return (obs.maxStreak >= 2 || obs.hasStreak) && (obs.missedLogs >= 1 || obs.skippedLogs >= 1);
        case "onboard:day7":
            return obs.loggedDays >= 7;
        default:
            return false;
    }
}

function computeLongestRun(sortedDateKeys) {
    if (!sortedDateKeys.length) { return 0; }
    let best = 1;
    let cur = 1;
    for (let i = 1; i < sortedDateKeys.length; i++) {
        const prev = new Date(`${sortedDateKeys[i - 1]}T00:00:00Z`).getTime();
        const next = new Date(`${sortedDateKeys[i]}T00:00:00Z`).getTime();
        const diffDays = Math.round((next - prev) / 86400000);
        if (diffDays === 1) {
            cur += 1;
            if (cur > best) { best = cur; }
        } else if (diffDays > 1) {
            cur = 1;
        }
    }
    return best;
}

export function observeFirstWeekBehavior(appState) {
    const st = appState && typeof appState === "object" ? appState : {};
    const habits = Array.isArray(st.habits) ? st.habits : [];
    const loggedDateSet = new Set();
    let totalLogs = 0;
    let missedLogs = 0;
    let skippedLogs = 0;

    for (const h of habits) {
        const log = h && typeof h.log === "object" && h.log ? h.log : {};
        for (const [dateKey, entry] of Object.entries(log)) {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) { continue; }
            if (entry === false || entry === "miss" || entry === "missed") {
                missedLogs += 1;
            } else if (entry === "skip" || entry === "skipped" || (entry && typeof entry === "object" && entry.skipped)) {
                skippedLogs += 1;
            } else if (entry) {
                totalLogs += 1;
                loggedDateSet.add(dateKey);
            }
        }
    }

    const moods = st.moods && typeof st.moods === "object" ? st.moods : {};
    let highStressDays = 0;
    for (const val of Object.values(moods)) {
        const score = typeof val === "object" && val !== null ? Number(val.mood ?? val.score ?? val.v) : Number(val);
        const stress = typeof val === "object" && val !== null && val.stress != null ? Number(val.stress) : 0;
        if ((Number.isFinite(score) && score > 0 && score <= 2) || stress >= 4) {
            highStressDays += 1;
        }
    }

    const sortedDays = [...loggedDateSet].sort();
    const maxStreak = computeLongestRun(sortedDays);

    return {
        firstHabitSet: habits.length > 0,
        loggedDays: sortedDays.length,
        totalLogs,
        missedLogs,
        skippedLogs,
        highStressDays,
        maxStreak,
        hasStreak: maxStreak >= 2,
    };
}

export function evaluateOnboardingBeats(observed, rawNarrativeState) {
    const obs = {
        firstHabitSet: Boolean(observed?.firstHabitSet),
        loggedDays: Number(observed?.loggedDays) || 0,
        totalLogs: Number(observed?.totalLogs) || 0,
        missedLogs: Number(observed?.missedLogs) || 0,
        skippedLogs: Number(observed?.skippedLogs) || 0,
        highStressDays: Number(observed?.highStressDays) || 0,
        maxStreak: Number(observed?.maxStreak) || 0,
        hasStreak: Boolean(observed?.hasStreak) || (Number(observed?.maxStreak) || 0) >= 2,
    };
    const nav = normalizeOnboardingNarrativeState(rawNarrativeState);
    const skippedSet = new Set(nav.skippedBeatIds);
    const seenSet = new Set(nav.seenBeatIds);

    const annotated = ONBOARDING_BEATS.map(beat => {
        const unlocked = isBeatTriggered(beat, obs);
        const skipped = skippedSet.has(beat.id);
        const seen = seenSet.has(beat.id);
        return {
            ...beat,
            unlocked,
            skipped,
            seen,
            active: false,
            status: skipped ? "skipped" : unlocked ? "unlocked" : "waiting",
        };
    });

    let activeBeat = null;
    if (!nav.muted) {
        const candidates = annotated.filter(b => b.unlocked && !b.skipped);
        if (candidates.length) {
            activeBeat = candidates[candidates.length - 1];
            activeBeat.active = true;
            activeBeat.status = "active";
        }
    }

    const unlockedBeats = annotated.filter(b => b.unlocked);
    const completedCount = annotated.filter(b => b.unlocked || b.skipped).length;

    return {
        activeBeat,
        unlockedBeats,
        beats: annotated,
        muted: nav.muted,
        skippedCount: nav.skippedBeatIds.length,
        unlockedCount: unlockedBeats.length,
        completedCount,
        totalBeats: ONBOARDING_BEATS.length,
        allDone: completedCount >= ONBOARDING_BEATS.length,
        observed: obs,
    };
}
