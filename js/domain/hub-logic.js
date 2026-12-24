import { state } from "./state.js";
import { buildAdaptiveSchedule } from "./scheduler.js";
import { routineToBaseline, suggestHabitPlacements } from "./routine.js";
import { isCooldownActive } from "./promises.js";
import { summarizeMood } from "./mood.js";
import { getDueLoci } from "./memory-palace.js";
import { recommendTechniques } from "./techniques.js";
import { isFocusActive } from "./focus.js";
import { composeMentorLine, MENTOR_TONES, normalizeMentorState } from "./mentor-engine.js";
import { BASE_UPGRADES, FEATURE_UNLOCKS, getUnlockedFeatures, levelFromXp } from "./base.js";

/* hub-logic.js: pure view-model selector for hub card modules.
   Transforms state slices into screen-ready props without any DOM or core.js imports. */

export function buildLifeOsViewModel(today = new Date().toISOString().slice(0, 10)) {
    const moodLogs = Array.isArray(state.moodLogs) ? state.moodLogs : [];
    const todayMood = moodLogs.find(e => e && e.date === today) || null;
    const latestMood = todayMood || { date: today, mood: 3, energy: 3, tags: [], shock: "none" };
    const moodSummary = summarizeMood(moodLogs, 7);
    const activeShock = (latestMood.tags || []).find(t => ["rush", "free_day", "breakup", "grief", "illness"].includes(t)) || "none";
    const dayOfWeek = new Date(`${today}T12:00:00Z`).getUTCDay();
    const routineBaseline = state.routine && Array.isArray(state.routine.blocks) && state.routine.blocks.length
        ? routineToBaseline(state.routine, state.settings?.sleep, dayOfWeek)
        : null;

    const schedule = buildAdaptiveSchedule({
        habits: state.habits,
        tasks: state.tasks,
        routineBaseline,
        mood: latestMood.mood,
        energy: latestMood.energy,
        shock: activeShock,
    });
    const routineSuggestions = routineBaseline
        ? suggestHabitPlacements({
            habits: state.habits,
            tasks: state.tasks,
            freeWindows: schedule.windows,
            bufferPct: routineBaseline.bufferPct,
            envTags: latestMood.tags || [],
        })
        : [];

    const promises = Array.isArray(state.promises) ? state.promises : [];
    const cooldowns = Array.isArray(state.cooldowns) ? state.cooldowns : [];
    const habitCooldownActive = isCooldownActive(cooldowns, "habit_cooldown", today);
    const timerFreezeActive = isCooldownActive(cooldowns, "timer_freeze", today);

    const palaces = Array.isArray(state.memoryPalaces) ? state.memoryPalaces : [];
    const dueLoci = palaces.flatMap(p => getDueLoci(p, today));

    const reviews = Array.isArray(state.reviews) ? state.reviews : [];
    const latestReview = reviews.length ? reviews[reviews.length - 1] : null;

    const notifications = Array.isArray(state.notifications) ? state.notifications : [];
    const deferredCount = notifications.filter(n => n && n.status === "deferred").length;
    const focusActive = isFocusActive(state.focusMode);

    const mentorState = normalizeMentorState(state.mentorState || {});
    const mentorSample = composeMentorLine(mentorState, "missed");

    const base = state.baseProgression || { xp: 0, level: 1, upgrades: [], unlocks: [] };
    const unlockedIds = getUnlockedFeatures(base);
    const unlocks = FEATURE_UNLOCKS.map(f => ({ ...f, unlocked: unlockedIds.includes(f.id) }));
    const upgrades = BASE_UPGRADES.map(u => ({
        ...u,
        owned: Array.isArray(base.upgrades) && base.upgrades.includes(u.id),
        canAfford: (base.xp || 0) >= u.cost,
    }));

    const recentMoods = moodLogs
        .flatMap(e => Array.isArray(e?.checkIns)
            ? e.checkIns.map(c => ({ ...c, date: e.date }))
            : (e ? [{ date: e.date, at: e.at || e.date, mood: e.mood, energy: e.energy, tags: e.tags || [] }] : []))
        .slice(-10)
        .reverse();

    return {
        today,
        latestMood,
        recentMoods,
        activeShock,
        moodSummary,
        schedule,
        routineSuggestions,
        promises,
        activePromises: promises.filter(p => p && p.status === "active"),
        pastPromises: promises.filter(p => p && p.status !== "active"),
        habitCooldownActive,
        timerFreezeActive,
        palaces,
        dueLoci,
        reviews,
        latestReview,
        techniques: recommendTechniques({ struggle: latestMood.mood <= 2 ? "low_energy" : "" }),
        focusActive,
        focusLabel: state.focusMode?.label || "",
        deferredCount,
        notificationsCount: notifications.length,
        mentorState,
        mentorTones: MENTOR_TONES,
        mentorSample,
        base: {
            ...base,
            level: levelFromXp(base.xp || 0),
        },
        unlocks,
        upgrades,
    };
}
