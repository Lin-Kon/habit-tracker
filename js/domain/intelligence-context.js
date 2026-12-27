/* intelligence-context.js: shared, pure, browser-free Core Intelligence Context.
   Builds one canonical snapshot of time, rhythm, and live app state plus typed
   composable signals so every part of Life OS (Search, Today, Coach, Recall,
   Notifications) can use the intelligence type it needs without duplicating logic. */

import { TODAY } from "./time-math.js";

/**
 * Classify an hour (0–23) into a calm day-part label.
 */
export function resolveDayPart(hour) {
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) { return "unknown"; }
  if (hour >= 5 && hour < 12) { return "morning"; }
  if (hour >= 12 && hour < 18) { return "midday"; }
  if (hour >= 18 && hour < 22) { return "evening"; }
  return "night";
}

/**
 * Build the shared, normalized live app context from `state` and optional clock overrides.
 */
export function buildAppContext(appState = {}, options = {}) {
  /** @type {any} */
  const s = appState && typeof appState === "object" ? appState : {};
  /** @type {any} */
  const opts = options && typeof options === "object" ? options : {};
  const settings = s.settings && typeof s.settings === "object" ? s.settings : {};

  const now = opts.now instanceof Date ? opts.now : new Date();
  const today = typeof opts.today === "string" && opts.today ? opts.today : TODAY();
  const hour = Number.isFinite(opts.hour) ? opts.hour : now.getHours();
  const dow = Number.isFinite(opts.dow) ? opts.dow : now.getDay();
  const weekend = Array.isArray(settings.weekend) ? settings.weekend : [5, 6];
  const isWeekend = typeof opts.isWeekend === "boolean" ? opts.isWeekend : weekend.includes(dow);
  const dayPart = resolveDayPart(hour);

  const isSleep = Boolean(opts.isSleep ?? settings.sleep?.active);
  const focusOn = Boolean(opts.focusOn ?? s.focusMode?.active);
  const hasActiveTimer = Boolean(opts.hasActiveTimer ?? settings.activeTimer?.running);

  const reflVal = s.reflections && typeof s.reflections === "object" ? s.reflections[today] : null;
  const hasReflToday = typeof opts.hasReflToday === "boolean"
    ? opts.hasReflToday
    : Boolean(typeof reflVal === "string" ? reflVal.trim() : (reflVal?.text || reflVal?.note));

  const moodLogs = Array.isArray(s.moodLogs) ? s.moodLogs : [];
  const hasMoodToday = typeof opts.hasMoodToday === "boolean"
    ? opts.hasMoodToday
    : moodLogs.some(m => m && (m.date === today || String(m.at || "").startsWith(today)));

  const tasks = Array.isArray(s.tasks) ? s.tasks : [];
  const overdueTasks = Number.isFinite(opts.overdueTasks)
    ? Number(opts.overdueTasks)
    : tasks.filter(t => t && t.status !== "completed" && t.due && t.due < today).length;

  const palaces = Array.isArray(s.memoryPalaces) ? s.memoryPalaces : [];
  const dueRecall = Number.isFinite(opts.dueRecall)
    ? Number(opts.dueRecall)
    : palaces.reduce((sum, p) => {
      const rooms = Array.isArray(p?.rooms) ? p.rooms : [];
      return sum + rooms.reduce((rSum, r) => {
        const loci = Array.isArray(r?.loci) ? r.loci : [];
        return rSum + loci.filter(l => l && l.nextReview && l.nextReview <= today).length;
      }, 0);
    }, 0);

  return {
    today,
    hour,
    dayPart,
    isWeekend,
    isSleep,
    focusOn,
    hasActiveTimer,
    hasReflToday,
    hasMoodToday,
    overdueTasks,
    dueRecall,
  };
}

/**
 * Derive typed, prioritized signals from a context snapshot.
 * Consumers can filter by `category` ("state" | "urgency" | "learning" | "checkin" | "rhythm")
 * or read the highest-priority signals directly.
 */
export function getContextSignals(context = {}) {
  /** @type {any} */
  const c = context && typeof context === "object" ? context : {};
  const signals = [];

  if (c.isSleep) {
    signals.push({ id: "sleep-active", category: "state", priority: 100, reason: "Sleep session active · tap to wake" });
  }
  if (c.focusOn) {
    signals.push({ id: "focus-active", category: "state", priority: 90, reason: "Focus Mode is currently on" });
  }
  if (c.hasActiveTimer) {
    signals.push({ id: "timer-running", category: "state", priority: 88, reason: "Timer currently running" });
  }
  if ((Number(c.overdueTasks) || 0) > 0) {
    const n = Number(c.overdueTasks);
    signals.push({
      id: "tasks-overdue",
      category: "urgency",
      priority: 82,
      count: n,
      reason: `${n} overdue task${n === 1 ? "" : "s"} need attention`,
    });
  }
  if ((Number(c.dueRecall) || 0) > 0) {
    const n = Number(c.dueRecall);
    signals.push({
      id: "recall-due",
      category: "learning",
      priority: 76,
      count: n,
      reason: `${n} memory ${n === 1 ? "locus" : "loci"} due for recall`,
    });
  }
  if ((c.dayPart === "evening" || c.dayPart === "night") && c.hasReflToday === false) {
    signals.push({
      id: "reflection-missing",
      category: "checkin",
      priority: 70,
      reason: `${c.dayPart === "night" ? "Late night" : "Evening"} · no reflection logged yet today`,
    });
  }
  if (c.hasMoodToday === false) {
    signals.push({
      id: "mood-missing",
      category: "checkin",
      priority: 52,
      reason: "No mood check-in logged today",
    });
  }
  if (c.isWeekend) {
    signals.push({
      id: "weekend-rhythm",
      category: "rhythm",
      priority: 40,
      reason: "Weekend · good time to plan ahead or unwind",
    });
  } else if (c.dayPart === "morning") {
    signals.push({
      id: "morning-rhythm",
      category: "rhythm",
      priority: 38,
      reason: "Morning · set your focus for today",
    });
  }

  return signals.sort((a, b) => b.priority - a.priority);
}
