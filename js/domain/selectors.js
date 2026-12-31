/* selectors.js: Canonical, pure, browser-free state selectors for Life OS.
   Single source of truth for reading habits, tasks, goals, promises, moods, timers,
   and garden stages across Intelligence, Coach, Discovery, Alignment, and Home modules.
   Prevents silent schema drift (e.g., h.log vs h.done, state.moods vs state.moodLogs,
   t.due vs t.dueAt, status "done" vs "completed", stage 0 coerced to 1). */

import { isDone, skipped } from "./habits.js";
import { isoDateOf } from "./plan-agenda.js";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const DONE_TASK_STATUSES = new Set(["completed", "done"]);
const CLOSED_TASK_STATUSES = new Set(["completed", "done", "cancelled", "archived"]);
const KEPT_PROMISE_STATUSES = new Set(["kept", "completed", "done"]);
const CLOSED_GOAL_STATUSES = new Set(["done", "completed", "archived"]);

/** Return active (non-group, non-archived) habits. */
export function selectActiveHabits(habits = []) {
    return (Array.isArray(habits) ? habits : [])
        .filter(h => h && h.type !== "group" && !h.archived && !h.arch);
}

/**
 * Determine whether a habit counts as completed on `dateKey`.
 * Uses canonical `h.done` via `isDone()`, with a narrow fallback to legacy `h.log`
 * only when `h.done` is absent (for older serialized payloads/fixtures).
 */
export function isHabitCompletedOn(habit, dateKey) {
    if (!habit || typeof habit !== "object") { return false; }
    if (!dateKey) {
        if (habit.done && typeof habit.done === "object") {
            return Object.keys(habit.done).some(d => ISO_DATE_RE.test(d) && isDone(habit, d));
        }
        if (habit.log && typeof habit.log === "object") {
            return Object.values(habit.log).some(v =>
                v === true || (typeof v === "number" && v > 0) || (v && typeof v === "object" && !v.skipped && v.done !== false)
            );
        }
        return false;
    }
    if (habit.done && typeof habit.done === "object") {
        if (isDone(habit, dateKey)) { return true; }
        // Guard against unit fixtures that pass bare { done: { [d]: true } } without freq/type
        const raw = habit.done[dateKey];
        if (raw === true || (typeof raw === "number" && raw > 0 && !habit.target)) { return true; }
        return false;
    }
    if (habit.log && typeof habit.log === "object") {
        const v = habit.log[dateKey];
        if (v === false || v === "miss" || v === "missed" || v === "skip" || v === "skipped") { return false; }
        if (v && typeof v === "object" && v.skipped) { return false; }
        return Boolean(v);
    }
    return false;
}

/** Determine whether a habit was skipped on `dateKey`. */
export function isHabitSkippedOn(habit, dateKey) {
    if (!habit || !dateKey) { return false; }
    if (habit.done && typeof habit.done === "object") {
        if (skipped(habit, dateKey)) { return true; }
    }
    if (habit.log && typeof habit.log === "object") {
        const v = habit.log[dateKey];
        return v === "skip" || v === "skipped" || Boolean(v && typeof v === "object" && v.skipped);
    }
    return false;
}

/** Return every ISO date key present on a habit's completion record (canonical `done`, legacy `log`). */
export function selectHabitCompletedDates(habit) {
    if (!habit || typeof habit !== "object") { return []; }
    const dates = new Set();
    const record = habit.done && typeof habit.done === "object"
        ? habit.done
        : (habit.log && typeof habit.log === "object" ? habit.log : null);
    if (!record) { return []; }
    for (const d of Object.keys(record)) {
        if (!ISO_DATE_RE.test(d)) { continue; }
        if (isHabitCompletedOn(habit, d)) { dates.add(d); }
    }
    return [...dates].sort();
}

/** Return canonical open tasks (never counting completed, deferred, or cancelled as open). */
export function selectOpenTasks(tasks = []) {
    return (Array.isArray(tasks) ? tasks : []).filter(t => {
        if (!t || typeof t !== "object") { return false; }
        if (typeof t.status === "string" && t.status) {
            return t.status === "open";
        }
        return !t.completed && !t.done;
    });
}

/** Return completed tasks (canonical `status === "completed"` plus legacy flags). */
export function selectCompletedTasks(tasks = []) {
    return (Array.isArray(tasks) ? tasks : []).filter(t => {
        if (!t || typeof t !== "object") { return false; }
        if (typeof t.status === "string" && t.status) {
            return DONE_TASK_STATUSES.has(t.status);
        }
        return Boolean(t.completed || t.done);
    });
}

/** Extract normalized YYYY-MM-DD due date from canonical `dueAt` or legacy `due`. */
export function taskDueDate(task) {
    if (!task || typeof task !== "object") { return ""; }
    const raw = task.dueAt ?? task.due ?? "";
    if (!raw) { return ""; }
    const str = String(raw).trim();
    if (ISO_DATE_RE.test(str.slice(0, 10))) { return str.slice(0, 10); }
    return isoDateOf(str) || "";
}

/** Return open tasks strictly overdue before `today` (YYYY-MM-DD). */
export function selectOverdueTasks(tasks = [], today = "") {
    if (!today) { return []; }
    return (Array.isArray(tasks) ? tasks : []).filter(t => {
        if (!t || typeof t !== "object") { return false; }
        if (typeof t.status === "string" && CLOSED_TASK_STATUSES.has(t.status)) { return false; }
        if (t.status === "deferred") { return false; }
        const due = taskDueDate(t);
        return Boolean(due && due < today);
    });
}

/** Return tasks due today or overdue among open tasks. */
export function selectDueOrOverdueTasks(tasks = [], today = "") {
    if (!today) { return []; }
    return selectOpenTasks(tasks).filter(t => {
        const due = taskDueDate(t);
        return Boolean(due && due <= today);
    });
}

/** Normalize goals from `state` (`state.settings.goals` canonical, `state.goals` legacy). */
export function selectGoals(srcState = {}) {
    if (Array.isArray(srcState?.settings?.goals)) { return srcState.settings.goals.filter(Boolean); }
    if (Array.isArray(srcState?.goals)) { return srcState.goals.filter(Boolean); }
    return [];
}

/** Return active (non-archived, non-done, non-paused) goals. */
export function selectActiveGoals(goalsOrState = []) {
    const list = Array.isArray(goalsOrState) ? goalsOrState : selectGoals(goalsOrState);
    return list.filter(g => g && !g.archived && !CLOSED_GOAL_STATUSES.has(g.status) && g.status !== "paused");
}

/** Return active promises. */
export function selectActivePromises(promises = []) {
    return (Array.isArray(promises) ? promises : []).filter(p => p && p.status === "active");
}

/** Return kept/completed promises. */
export function selectKeptPromises(promises = []) {
    return (Array.isArray(promises) ? promises : []).filter(p => p && KEPT_PROMISE_STATUSES.has(p.status));
}

/**
 * Normalize mood & energy entries from canonical `state.moodLogs[]`,
 * with narrow fallback to legacy date-keyed `moods` maps.
 * Never exposes encrypted note objects.
 * @param {any} [srcStateOrLogs]
 * @param {any} [legacyMoods]
 * @returns {Array<{ date: string, mood: number, energy: number | null, tags: string[] }>}
 */
export function selectMoodEntries(srcStateOrLogs = {}, legacyMoods = null) {
    const byDate = new Map();

    const absorbArray = arr => {
        for (const entry of arr) {
            if (!entry || typeof entry !== "object") { continue; }
            const date = ISO_DATE_RE.test(String(entry.date || "").slice(0, 10))
                ? String(entry.date).slice(0, 10)
                : (ISO_DATE_RE.test(String(entry.at || "").slice(0, 10)) ? String(entry.at).slice(0, 10) : "");
            if (!date) { continue; }
            const mood = Number(entry.mood ?? entry.score ?? entry.v);
            if (!Number.isFinite(mood) || mood <= 0) { continue; }
            const energyRaw = Number(entry.energy);
            const energy = Number.isFinite(energyRaw) && energyRaw > 0 ? Math.min(5, Math.max(1, energyRaw)) : null;
            const tags = Array.isArray(entry.tags) ? entry.tags.map(t => String(t).trim()).filter(Boolean) : [];
            byDate.set(date, { date, mood: Math.min(5, Math.max(1, mood)), energy, tags });
        }
    };

    const absorbMap = map => {
        if (!map || typeof map !== "object" || Array.isArray(map)) { return; }
        for (const [k, raw] of Object.entries(map)) {
            if (!ISO_DATE_RE.test(k)) { continue; }
            const isObj = raw && typeof raw === "object";
            const mood = Number(isObj ? (raw.mood ?? raw.score ?? raw.v) : raw);
            if (!Number.isFinite(mood) || mood <= 0) { continue; }
            const energyRaw = isObj ? Number(raw.energy) : NaN;
            const energy = Number.isFinite(energyRaw) && energyRaw > 0 ? Math.min(5, Math.max(1, energyRaw)) : null;
            const tags = isObj && Array.isArray(raw.tags) ? raw.tags.map(t => String(t).trim()).filter(Boolean) : [];
            if (!byDate.has(k)) {
                byDate.set(k, { date: k, mood: Math.min(5, Math.max(1, mood)), energy, tags });
            }
        }
    };

    if (Array.isArray(srcStateOrLogs)) {
        absorbArray(srcStateOrLogs);
    } else if (srcStateOrLogs && typeof srcStateOrLogs === "object") {
        if (Array.isArray(srcStateOrLogs.moodLogs)) {
            absorbArray(srcStateOrLogs.moodLogs);
        }
        if (srcStateOrLogs.moods && typeof srcStateOrLogs.moods === "object") {
            absorbMap(srcStateOrLogs.moods);
        }
    }
    if (legacyMoods && typeof legacyMoods === "object") {
        if (Array.isArray(legacyMoods)) { absorbArray(legacyMoods); }
        else { absorbMap(legacyMoods); }
    }

    return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Return the most recent normalized mood/energy entry, or null. */
export function selectLatestMood(srcStateOrLogs = {}, legacyMoods = null) {
    const entries = selectMoodEntries(srcStateOrLogs, legacyMoods);
    return entries.length ? entries[entries.length - 1] : null;
}

/**
 * Determine whether a timer is actively running from canonical `settings.run`,
 * with fallback to legacy `settings.activeTimer?.running`.
 * @param {any} [settings]
 */
export function selectActiveTimer(settings = {}) {
    if (!settings || typeof settings !== "object") {
        return { running: false, habitId: null, startedAt: null, backgroundHabitId: null, main: null, backgrounds: [] };
    }
    const run = settings.run;
    const rawBgs = Array.isArray(settings.bgs)
        ? settings.bgs.filter(Boolean)
        : (settings.bg && typeof settings.bg === "object" ? [settings.bg] : []);
    const backgrounds = rawBgs.map(b => {
        const target = b.target && typeof b.target === "object"
            ? b.target
            : (b.id || b.hid || b.habitId ? { kind: "habit", id: b.id || b.hid || b.habitId, label: "" } : null);
        return {
            key: b.key || (target ? `${target.kind}:${target.id ?? target.label}` : ""),
            target,
            at: Number.isFinite(Number(b.at)) ? Number(b.at) : null,
            mode: b.mode || "stopwatch",
        };
    });
    const firstHabitBg = backgrounds.find(b => b.target?.kind === "habit" && b.target?.id);
    const bgHabitId = firstHabitBg?.target?.id || settings.bg?.id || settings.bg?.hid || settings.bg?.habitId || null;

    if (run && typeof run === "object" && (run.target || run.id || run.hid || run.habitId || run.at)) {
        const mainTarget = run.target && typeof run.target === "object"
            ? run.target
            : (run.id || run.hid || run.habitId ? { kind: "habit", id: run.id || run.hid || run.habitId, label: "" } : null);
        const habitId = mainTarget
            ? (mainTarget.kind === "habit" ? mainTarget.id : null)
            : (run.id || run.hid || run.habitId || null);
        return {
            running: true,
            habitId,
            startedAt: Number.isFinite(Number(run.at)) ? Number(run.at) : null,
            backgroundHabitId: bgHabitId,
            main: {
                key: run.key || (mainTarget ? `${mainTarget.kind}:${mainTarget.id ?? mainTarget.label}` : ""),
                target: mainTarget,
                at: Number.isFinite(Number(run.at)) ? Number(run.at) : null,
                mode: run.mode || "stopwatch",
            },
            backgrounds,
        };
    }
    if (settings.activeTimer?.running) {
        return {
            running: true,
            habitId: settings.activeTimer.habitId || null,
            startedAt: Number.isFinite(Number(settings.activeTimer.startedAt)) ? Number(settings.activeTimer.startedAt) : null,
            backgroundHabitId: bgHabitId,
            main: null,
            backgrounds,
        };
    }
    return { running: false, habitId: null, startedAt: null, backgroundHabitId: bgHabitId, main: null, backgrounds };
}

/** Return the exact numeric garden stage, preserving Stage 0 (Seed). */
export function selectGardenStage(garden = {}) {
    const raw = Number(garden?.stage);
    return Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : 0;
}

/** Count Memory Palace loci due for recall on or before `today`. */
export function selectDueRecallLoci(memoryPalaces = [], today = "") {
    if (!today || !Array.isArray(memoryPalaces)) { return []; }
    const due = [];
    for (const palace of memoryPalaces) {
        for (const room of Array.isArray(palace?.rooms) ? palace.rooms : []) {
            for (const locus of Array.isArray(room?.loci) ? room.loci : []) {
                if (locus && locus.nextReview && String(locus.nextReview).slice(0, 10) <= today) {
                    due.push({ palaceId: palace.id, roomId: room.id, locus });
                }
            }
        }
    }
    return due;
}
