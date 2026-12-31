/* global-search.js: pure, browser-free index builder, ranked token search, and
   context-aware adaptive ranking engine for Life OS Ctrl/Cmd+K search. */

import { selectGoals, taskDueDate } from "./selectors.js";
import { buildTimerEntries } from "./global-search-timers.js";

/**
 * Scrollable category filter pills shown in the global command & search palette.
 */
export const GLOBAL_SEARCH_SCOPES = [
  { id: "all", label: "All" },
  { id: "actions", label: "Actions" },
  { id: "habits", label: "Habits" },
  { id: "tasks", label: "Tasks" },
  { id: "goals", label: "Goals" },
  { id: "promises", label: "Promises" },
  { id: "knowledge", label: "Knowledge" },
  { id: "palaces", label: "Palaces" },
  { id: "reflections", label: "Reflections" },
  { id: "social", label: "People" },
];

const SCOPE_LABELS = {
  suggested: "Suggested for now",
  recent: "Recent",
  popular: "Most popular",
  ...Object.fromEntries(GLOBAL_SEARCH_SCOPES.map(s => [s.id, s.label])),
};
const VALID_SCOPES = new Set(GLOBAL_SEARCH_SCOPES.map(s => s.id));

function normText(value) {
  return String(value ?? "").toLowerCase().trim();
}

function tokenize(query) {
  return normText(query).split(/\s+/).filter(Boolean);
}

function truncateText(text, max = 90) {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) { return ""; }
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

/**
 * Score a single entry against a search query.
 * Every whitespace-separated token must match at least one field.
 * Returns 0 for non-matches; higher numbers indicate stronger relevance.
 */
export function scoreSearchMatch(query, entry = {}) {
  const q = normText(query);
  if (!q) { return 1; }

  const tokens = tokenize(q);
  if (!tokens.length) { return 1; }

  const title = normText(entry.label);
  const subtitle = normText(entry.subtitle);
  const hint = normText(entry.hint);
  const keywords = Array.isArray(entry.keywords)
    ? normText(entry.keywords.join(" "))
    : normText(entry.keywords);
  const body = normText(entry.body);

  let score = 0;

  if (title === q) { score += 120; }
  else if (title.startsWith(q)) { score += 70; }
  else if (title.includes(q)) { score += 35; }

  for (const tok of tokens) {
    let best = 0;
    if (title === tok) { best = Math.max(best, 80); }
    else if (title.startsWith(tok)) { best = Math.max(best, 48); }
    else if (new RegExp(`(^|[\\s/_\\-·])${tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(title)) {
      best = Math.max(best, 36);
    } else if (title.includes(tok)) {
      best = Math.max(best, 24);
    }

    if (keywords.includes(tok)) { best = Math.max(best, 20); }
    if (hint.includes(tok)) { best = Math.max(best, 14); }
    if (subtitle.includes(tok)) { best = Math.max(best, 12); }
    if (body.includes(tok)) { best = Math.max(best, 6); }

    if (best === 0) { return 0; }
    score += best;
  }

  return score;
}

/**
 * Compute an intelligent contextual boost from time-of-day, weekend rhythm,
 * and live app state (sleep, focus, timer, overdue tasks, recall, unlogged check-ins).
 */
export function computeContextualBoost(entry, context = {}) {
  if (!entry || entry.scope !== "actions") { return 0; }
  const hour = Number.isFinite(context.hour) ? context.hour : -1;
  const isMorning = hour >= 5 && hour < 12;
  const isMidday = hour >= 12 && hour < 18;
  const isEvening = hour >= 18 || (hour >= 0 && hour < 5);
  const isWeekend = Boolean(context.isWeekend);

  let boost = 0;
  const id = entry.id || "";

  // Live active state takes highest priority
  if (context.isSleep && id === "toggle-sleep") { boost += 65; }
  if (context.focusOn && id === "toggle-focus") { boost += 55; }
  if (context.hasActiveTimer && id === "open-qtimer") { boost += 52; }
  if ((Number(context.overdueTasks) || 0) > 0 && id === "review-overdue") { boost += 48; }
  if ((Number(context.dueRecall) || 0) > 0 && id === "practice-recall") { boost += 44; }
  if ((Number(context.unloggedHabits) || 0) > 0 && id === "open-cal") { boost += 14; }

  // Time-of-day + unlogged signals
  if (isMorning) {
    if (id === "new-plan") { boost += 28; }
    if (id === "toggle-mood") { boost += context.hasMoodToday === false ? 30 : 20; }
    if (id === "open-qtimer") { boost += 20; }
  } else if (isMidday) {
    if (id === "toggle-focus" && !context.focusOn) { boost += 28; }
    if (id === "new-idea") { boost += 22; }
    if (id === "open-qtimer") { boost += 20; }
    if (id === "create-task") { boost += 18; }
    if (id === "toggle-mood" && context.hasMoodToday === false) { boost += 24; }
  } else if (isEvening) {
    if (id === "toggle-sleep" && !context.isSleep) { boost += 30; }
    if (id === "new-refl") { boost += context.hasReflToday === false ? 36 : 20; }
    if (id === "voice-refl") { boost += context.hasReflToday === false ? 32 : 18; }
    if (id === "toggle-mood" && context.hasMoodToday === false) { boost += 22; }
  }

  // Weekend calm-planning & companion boost
  if (isWeekend) {
    if (id === "new-plan") { boost += 16; }
    if (id === "explore-home") { boost += 18; }
    if (id === "open-badges") { boost += 12; }
  }

  return boost;
}

/**
 * Return a short, human-readable "why now" label when an action is surfaced as Suggested.
 */
export function getSuggestionReason(entry, context = {}) {
  if (!entry) { return ""; }
  const id = entry.id || "";
  const hour = Number.isFinite(context.hour) ? context.hour : -1;
  const isMorning = hour >= 5 && hour < 12;
  const isEvening = hour >= 18 || (hour >= 0 && hour < 5);

  if (id === "toggle-sleep" && context.isSleep) { return "Sleep session active · tap to wake"; }
  if (id === "toggle-sleep" && isEvening) { return "Evening wind-down · track your sleep"; }
  if (id === "toggle-focus" && context.focusOn) { return "Focus Mode is currently on"; }
  if (id === "toggle-focus") { return "Good time for deep work"; }
  if (id === "open-qtimer" && context.hasActiveTimer) { return "Timer currently running"; }
  if (id === "review-overdue" && (Number(context.overdueTasks) || 0) > 0) {
    return `${context.overdueTasks} overdue task${context.overdueTasks === 1 ? "" : "s"} need attention`;
  }
  if (id === "practice-recall" && (Number(context.dueRecall) || 0) > 0) {
    return `${context.dueRecall} memory ${context.dueRecall === 1 ? "locus" : "loci"} due for recall`;
  }
  if ((id === "new-refl" || id === "voice-refl") && isEvening && context.hasReflToday === false) {
    return "Evening · no reflection logged yet today";
  }
  if (id === "toggle-mood" && context.hasMoodToday === false) {
    return "No mood check-in logged today";
  }
  if (id === "new-plan" && context.isWeekend) { return "Weekend · good time to plan ahead"; }
  if (id === "new-plan" && isMorning) { return "Morning · set your focus for today"; }
  if (id === "explore-home" && context.isWeekend) { return "Weekend · visit your companion & garden"; }
  return entry.subtitle || "";
}

/**
 * Pure helper: pick top context-aware suggestions, recent items, and popular items.
 */
export function rankAdaptiveSections(entries = [], usageMap = {}, context = {}, {
  suggestedLimit = 4,
  recentLimit = 3,
  popularLimit = 3,
  scope = "all",
} = {}) {
  const list = Array.isArray(entries) ? entries : [];
  const map = usageMap && typeof usageMap === "object" ? usageMap : {};
  const eligible = list.filter(e => e && e.id && (scope === "all" || e.scope === scope));

  const used = eligible.filter(e => (Number(map[e.id]?.count) || 0) > 0);
  const recent = used
    .slice()
    .sort((a, b) => (Number(map[b.id]?.lastUsed) || 0) - (Number(map[a.id]?.lastUsed) || 0))
    .slice(0, recentLimit);

  const recentIds = new Set(recent.map(e => e.id));
  const popular = used
    .filter(e => !recentIds.has(e.id))
    .sort((a, b) => {
      const diff = (Number(map[b.id]?.count) || 0) - (Number(map[a.id]?.count) || 0);
      if (diff !== 0) { return diff; }
      return (Number(map[b.id]?.lastUsed) || 0) - (Number(map[a.id]?.lastUsed) || 0);
    })
    .slice(0, popularLimit);

  const pinnedIds = new Set([...recentIds, ...popular.map(e => e.id)]);
  const suggested = scope === "all" || scope === "actions"
    ? eligible
      .filter(e => e.scope === "actions" && !pinnedIds.has(e.id))
      .map(e => ({ entry: e, score: computeContextualBoost(e, context) }))
      .filter(x => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, suggestedLimit)
      .map(x => {
        const reason = getSuggestionReason(x.entry, context);
        return reason ? { ...x.entry, subtitle: reason } : x.entry;
      })
    : [];

  return { suggested, recent, popular };
}

function buildActionEntries(options = {}) {
  const isSleep = Boolean(options.isSleep);
  const focusOn = Boolean(options.focusOn);
  const voiceSupported = Boolean(options.voiceSupported);
  const overdueTasks = Number(options.overdueTasks) || 0;
  const dueRecall = Number(options.dueRecall) || 0;

  const items = [
    // Contextual live-state actions (only appear when relevant!)
    ...(overdueTasks > 0 ? [{
      id: "review-overdue",
      scope: "actions",
      label: `Review ${overdueTasks} overdue task${overdueTasks === 1 ? "" : "s"}`,
      subtitle: "Jump straight to your open task list",
      hint: "Suggested",
      keywords: ["overdue", "late", "tasks", "catch up", "urgent"],
      target: { type: "plan-tab", tab: "tasks" },
    }] : []),
    ...(dueRecall > 0 ? [{
      id: "practice-recall",
      scope: "actions",
      label: `Practice recall (${dueRecall} due)`,
      subtitle: "Open Memory Palace recall deck",
      hint: "Suggested",
      keywords: ["recall", "memory", "review", "palace", "study", "spaced repetition"],
      target: { type: "palace-tab", tab: "recall" },
    }] : []),

    // High-value minor actions & toggles (the things buried deeper than a top tab)
    { id: "toggle-sleep", scope: "actions", label: isSleep ? "Log Awake (end sleep)" : "Start Sleep", subtitle: isSleep ? "Active sleep session running" : "Saves active timer and starts sleep tracking", hint: "Action", keywords: ["sleep", "bed", "rest", "nap", "wake", "night", "morning"], target: { type: "toggle-sleep" } },
    { id: "toggle-focus", scope: "actions", label: focusOn ? "Turn off Focus Mode" : "Turn on Focus Mode", subtitle: focusOn ? "Focus Mode is currently active" : "Reduce distractions for deep work", hint: "Action", keywords: ["focus", "deep work", "distraction", "quiet", "zen", "mode"], target: { type: "toggle-focus" } },
    { id: "open-timer", scope: "actions", label: "Open Timer", subtitle: "Stopwatch, countdown, Pomodoro, and background timers", hint: "Timer", keywords: ["timer", "stopwatch", "pomodoro", "countdown", "background", "laps", "time log", "focus"], target: { type: "view", view: "timer" } },
    { id: "open-qtimer", scope: "actions", label: "Open Quick Timer", subtitle: "Start a quick countdown or stopwatch", hint: "Timer", keywords: ["timer", "stopwatch", "pomodoro", "countdown", "focus timer"], target: { type: "open-qtimer" } },
    { id: "toggle-mood", scope: "actions", label: "Toggle Mood & Day Context", subtitle: "Log how you feel right now", hint: "Check-in", keywords: ["mood", "feeling", "energy", "check-in", "mood log", "context"], target: { type: "toggle-mood" } },
    { id: "explore-home", scope: "actions", label: "Explore Home & Garden", subtitle: "Visit your companion, pet, and tree", hint: "Garden", keywords: ["pet", "tree", "companion", "garden", "home", "explore"], target: { type: "explore-home" } },

    // Direct capture & create forms
    { id: "new-idea", scope: "actions", label: "Capture idea or link", subtitle: "Save a note or bookmark to Knowledge Bank", hint: "Create", keywords: ["create", "new", "add", "form", "knowledge bank", "idea", "note", "bookmark", "url", "save"], target: { type: "new-idea" } },
    { id: "new-refl", scope: "actions", label: "Write reflection", subtitle: "Open daily reflection form", hint: "Create", keywords: ["create", "new", "form", "journal", "diary", "note", "daily", "reflection", "evening"], target: { type: "new-refl" } },
    { id: "new-plan", scope: "actions", label: "Draft a plan", subtitle: "Open quick daily plan form", hint: "Create", keywords: ["create", "new", "form", "tomorrow", "weekly plan", "next", "morning"], target: { type: "new-plan" } },
    { id: "create-habit", scope: "actions", label: "Create new habit", subtitle: "Open habit composer", hint: "Create", keywords: ["create", "new", "add", "form", "habit", "routine"], target: { type: "create-plan-item", kind: "habit" } },
    { id: "create-task", scope: "actions", label: "Create new task", subtitle: "Open task composer", hint: "Create", keywords: ["create", "new", "add", "form", "task", "todo", "to-do"], target: { type: "create-plan-item", kind: "task" } },
    { id: "create-goal", scope: "actions", label: "Create new goal", subtitle: "Open goal composer", hint: "Create", keywords: ["create", "new", "add", "form", "goal", "objective"], target: { type: "create-plan-item", kind: "goal" } },
    { id: "create-promise", scope: "actions", label: "Create new promise", subtitle: "Open promise composer", hint: "Create", keywords: ["create", "new", "add", "form", "promise", "pact", "commitment"], target: { type: "create-plan-item", kind: "promise" } },
    { id: "create-palace", scope: "actions", label: "Create new Memory Palace", subtitle: "Open palace creation form", hint: "Create", keywords: ["create", "new", "add", "form", "palace", "room", "memory palace"], target: { type: "create-palace" } },

    // Deep menu / utility shortcuts (not top-bar one-tap tabs)
    { id: "go-set", scope: "actions", label: "Settings & Preferences", subtitle: "Theme, quiet hours, time format, research notes", hint: "Settings", keywords: ["settings", "preferences", "theme", "dark mode", "notifications", "quiet hours", "time format", "research notes", "export", "import", "backup"], target: { type: "view", view: "set" } },
    { id: "go-prof", scope: "actions", label: "Profile, Sync & Vault", subtitle: "Cloud sync, backups, devices, circles", hint: "Account", keywords: ["profile", "account", "cloud", "sync", "vault", "backup", "devices", "circles"], target: { type: "view", view: "prof" } },
    { id: "open-cal", scope: "actions", label: "Open Calendar", subtitle: "Weekly & monthly agenda", hint: "Jump", keywords: ["calendar", "week", "month", "agenda", "schedule"], target: { type: "plan-tab", tab: "cal" } },
    { id: "open-badges", scope: "actions", label: "Open Badges & Milestones", subtitle: "Earned streaks and achievements", hint: "Jump", keywords: ["badges", "milestones", "achievements", "trophies", "xp"], target: { type: "insights-tab", tab: "badges" } },
    { id: "open-recall", scope: "actions", label: "Memory Recall Practice", subtitle: "Jump to Memory Palace review deck", hint: "Jump", keywords: ["recall", "memory", "review", "practice", "palace"], target: { type: "palace-tab", tab: "recall" } },
  ];

  if (voiceSupported) {
    items.push(
      { id: "voice-refl", scope: "actions", label: "Dictate reflection", subtitle: "Start voice input for today's reflection", hint: "Voice", keywords: ["speak", "mic", "microphone", "journal", "dictate", "voice"], target: { type: "voice-refl" } },
      { id: "voice-idea", scope: "actions", label: "Dictate idea or link note", subtitle: "Capture a quick note by voice", hint: "Voice", keywords: ["speak", "mic", "microphone", "knowledge", "capture", "dictate", "voice"], target: { type: "voice-idea" } },
    );
  }

  return items;
}

function buildHabitEntries(habits) {
  if (!Array.isArray(habits)) { return []; }
  return habits.filter(Boolean).map(h => {
    const label = h.name || h.title || "Untitled habit";
    const archived = Boolean(h.archived || h.arch);
    const subtitle = [archived ? "Archived" : "Active", h.cat || ""].filter(Boolean).join(" · ");
    const target = { type: "plan-tab", tab: "hab", itemId: h.id || "" };
    return {
      id: `hab:${h.id || label}`,
      scope: "habits",
      label,
      subtitle,
      hint: "Habit",
      keywords: [archived ? "archived" : "active", h.cat || "", "habit"],
      body: truncateText(h.note || ""),
      target,
      editTarget: h.id ? target : null,
    };
  });
}

function buildTaskEntries(tasks) {
  if (!Array.isArray(tasks)) { return []; }
  return tasks.filter(Boolean).map(t => {
    const label = t.title || "Untitled task";
    const subtasks = Array.isArray(t.subtasks) ? t.subtasks.map(s => s?.title || "").filter(Boolean) : [];
    const statusLabel = t.status === "completed" ? "Done" : (t.priority || "Open");
    const due = taskDueDate(t);
    const subtitle = [statusLabel, due ? `Due ${due}` : ""].filter(Boolean).join(" · ");
    return {
      id: `task:${t.id || label}`,
      scope: "tasks",
      label,
      subtitle,
      hint: "Task",
      keywords: [t.status || "", t.priority || "", due, "task"],
      body: truncateText(subtasks.join(", ")),
      target: { type: "plan-tab", tab: "tasks", itemId: t.id || "" },
      editTarget: t.id ? { type: "edit-plan-item", kind: "task", itemId: t.id } : null,
    };
  });
}

function buildGoalEntries(goals) {
  if (!Array.isArray(goals)) { return []; }
  return goals.filter(Boolean).map(g => {
    const label = g.name || g.title || "Untitled goal";
    const objNames = Array.isArray(g.obj) ? g.obj.map(o => o?.name || "").filter(Boolean) : [];
    const subtitle = [g.status || "active", g.due ? `Due ${g.due}` : ""].filter(Boolean).join(" · ");
    return {
      id: `goal:${g.id || label}`,
      scope: "goals",
      label,
      subtitle,
      hint: "Goal",
      keywords: [g.status || "", g.due || "", "goal"],
      body: truncateText([g.desc || g.note || "", ...objNames].filter(Boolean).join(" · ")),
      target: { type: "plan-tab", tab: "goals", itemId: g.id || "" },
      editTarget: g.id ? { type: "edit-plan-item", kind: "goal", itemId: g.id } : null,
    };
  });
}

function buildPromiseEntries(promises) {
  if (!Array.isArray(promises)) { return []; }
  return promises.filter(Boolean).map(p => {
    const label = p.title || "Untitled promise";
    const subtitle = [p.status || "active", p.consequenceType || ""].filter(Boolean).join(" · ");
    return {
      id: `promise:${p.id || label}`,
      scope: "promises",
      label,
      subtitle,
      hint: "Promise",
      keywords: [p.status || "", p.consequenceType || "", "promise"],
      body: truncateText(p.note || ""),
      target: { type: "plan-tab", tab: "promises", itemId: p.id || "" },
    };
  });
}

function buildKnowledgeEntries(items) {
  if (!Array.isArray(items)) { return []; }
  return items.filter(Boolean).map(k => {
    const label = k.title || k.url || "Untitled idea";
    const tags = Array.isArray(k.tags) ? k.tags.filter(Boolean) : [];
    const subtitle = [k.type || "idea", tags.slice(0, 3).join(", ")].filter(Boolean).join(" · ");
    return {
      id: `kb:${k.id || label}`,
      scope: "knowledge",
      label,
      subtitle,
      hint: "Knowledge",
      keywords: [k.type || "", ...tags, k.url || "", "knowledge"],
      body: truncateText([k.summary || "", k.note || "", k.url || ""].filter(Boolean).join(" ")),
      target: { type: "knowledge", itemId: k.id || "" },
    };
  });
}

function buildPalaceEntries(palaces) {
  if (!Array.isArray(palaces)) { return []; }
  const out = [];
  for (const p of palaces.filter(Boolean)) {
    const label = p.name || "Untitled palace";
    const rooms = Array.isArray(p.rooms) ? p.rooms.filter(Boolean) : [];
    const roomNames = rooms.map(r => r.name || "").filter(Boolean);
    const lociNames = rooms.flatMap(r => Array.isArray(r.loci) ? r.loci.map(l => `${l?.name || ""} ${l?.anchor || ""} ${l?.content || ""}`) : []);
    const subtitle = [p.theme || "", `${rooms.length} room${rooms.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ");
    out.push({
      id: `palace:${p.id || label}`,
      scope: "palaces",
      label,
      subtitle,
      hint: "Palace",
      keywords: [p.theme || "", "palace", ...roomNames],
      body: truncateText([...roomNames, ...lociNames].filter(Boolean).join(" · ")),
      target: { type: "palace", palaceId: p.id || "" },
      editTarget: p.id ? { type: "edit-palace", palaceId: p.id } : null,
    });

    for (const r of rooms) {
      const rName = r.name || "Untitled room";
      const rLoci = Array.isArray(r.loci) ? r.loci : [];
      const rBody = rLoci.map(l => `${l?.name || ""} ${l?.anchor || ""} ${l?.content || ""}`).filter(Boolean).join(" · ");
      out.push({
        id: `room:${p.id || label}:${r.id || rName}`,
        scope: "palaces",
        label: rName,
        subtitle: `${label} · ${rLoci.length} loci`,
        hint: "Room",
        keywords: ["room", "palace", label, rName],
        body: truncateText(rBody),
        target: { type: "palace-room", palaceId: p.id || "", roomId: r.id || "" },
      });
    }
  }
  return out;
}

function buildReflectionEntries(appState) {
  const entries = [];
  const daily = appState.reflections && typeof appState.reflections === "object" ? appState.reflections : {};
  for (const [date, raw] of Object.entries(daily)) {
    const text = typeof raw === "string" ? raw : (raw?.text || raw?.note || "");
    if (!String(text).trim()) { continue; }
    entries.push({
      id: `refl:${date}`,
      scope: "reflections",
      label: `Reflection · ${date}`,
      subtitle: truncateText(text, 72),
      hint: "Reflection",
      keywords: ["reflection", "journal", date],
      body: String(text),
      target: { type: "open-reflection", date },
    });
  }

  if (Array.isArray(appState.periodReflections)) {
    for (const pr of appState.periodReflections.filter(Boolean)) {
      const label = pr.title || `${pr.period || "Period"} reflection${pr.date ? ` · ${pr.date}` : ""}`;
      const text = [pr.summary || "", pr.text || "", pr.note || ""].filter(Boolean).join(" ");
      entries.push({
        id: `prefl:${pr.id || label}`,
        scope: "reflections",
        label,
        subtitle: truncateText(text, 72),
        hint: "Reflection",
        keywords: ["period reflection", pr.period || "", pr.date || ""],
        body: text,
        target: { type: "open-reflection", date: pr.date || "" },
      });
    }
  }

  if (Array.isArray(appState.periodPlans)) {
    for (const pp of appState.periodPlans.filter(Boolean)) {
      const label = pp.title || `${pp.period || "Period"} plan${pp.date ? ` · ${pp.date}` : ""}`;
      const text = [pp.focus || "", pp.text || "", pp.note || ""].filter(Boolean).join(" ");
      entries.push({
        id: `pplan:${pp.id || label}`,
        scope: "reflections",
        label,
        subtitle: truncateText(text, 72),
        hint: "Plan note",
        keywords: ["period plan", pp.period || "", pp.date || ""],
        body: text,
        target: { type: "open-reflection", date: pp.date || "" },
      });
    }
  }

  if (Array.isArray(appState.experiments)) {
    for (const exp of appState.experiments.filter(Boolean)) {
      const label = exp.title || exp.name || "Untitled experiment";
      const text = [exp.hypothesis || "", exp.outcome || "", exp.note || ""].filter(Boolean).join(" ");
      entries.push({
        id: `exp:${exp.id || label}`,
        scope: "reflections",
        label,
        subtitle: exp.status || "experiment",
        hint: "Experiment",
        keywords: ["experiment", exp.status || ""],
        body: text,
        target: { type: "insights-tab", tab: "rep" },
      });
    }
  }

  if (Array.isArray(appState.reviews)) {
    for (const rev of appState.reviews.filter(Boolean)) {
      const label = rev.title || `${rev.period || "Wrapped"} review${rev.key ? ` · ${rev.key}` : ""}`;
      const text = [rev.summary || "", rev.highlight || ""].filter(Boolean).join(" ");
      entries.push({
        id: `rev:${rev.id || rev.key || label}`,
        scope: "reflections",
        label,
        subtitle: truncateText(text, 72),
        hint: "Review",
        keywords: ["review", "wrapped", rev.period || "", rev.key || ""],
        body: text,
        target: { type: "insights-tab", tab: "rep" },
      });
    }
  }

  return entries;
}

function buildSocialEntries(friends) {
  if (!Array.isArray(friends)) { return []; }
  return friends.filter(Boolean).map(f => {
    const label = f.name || f.id || "Friend";
    const subtitle = [f.role || "", f.bio || f.note || ""].filter(Boolean).join(" · ");
    return {
      id: `friend:${f.id || label}`,
      scope: "social",
      label,
      subtitle: truncateText(subtitle, 72),
      hint: "Friend",
      keywords: ["friend", "person", "circle", f.role || ""],
      body: truncateText(f.bio || f.note || ""),
      target: { type: "view", view: "prof" },
    };
  });
}

/**
 * Build a flat, normalized global search index from the current app state.
 */
export function buildGlobalSearchIndex(appState = {}, options = {}) {
  /** @type {any} */ const safeState = appState && typeof appState === "object" ? appState : {};
  /** @type {any} */ const opts = options && typeof options === "object" ? options : {};
  const settings = safeState.settings && typeof safeState.settings === "object" ? safeState.settings : {};
  const goals = selectGoals(safeState);
  return [
    ...buildActionEntries({ isSleep: Boolean(opts.isSleep ?? settings.sleep?.active), focusOn: Boolean(opts.focusOn ?? safeState.focusMode?.active), voiceSupported: Boolean(opts.voiceSupported), overdueTasks: Number(opts.overdueTasks) || 0, dueRecall: Number(opts.dueRecall) || 0 }),
    ...buildTimerEntries(safeState, truncateText),
    ...buildHabitEntries(safeState.habits),
    ...buildTaskEntries(safeState.tasks),
    ...buildGoalEntries(goals),
    ...buildPromiseEntries(safeState.promises),
    ...buildKnowledgeEntries(safeState.knowledgeBank),
    ...buildPalaceEntries(safeState.memoryPalaces),
    ...buildReflectionEntries(safeState),
    ...buildSocialEntries(safeState.friends),
  ];
}

function buildEmptyQueryResult(list, matchedAll, activeScope, map, context, totalLimit) {
  const { suggested, recent, popular } = rankAdaptiveSections(list, map, context, {
    suggestedLimit: 4,
    recentLimit: 3,
    popularLimit: 3,
    scope: activeScope,
  });
  const pinnedIds = new Set();
  const groups = [];
  const items = [];

  const sections = [
    { id: "recent", bucket: recent },
    { id: "popular", bucket: popular },
    { id: "suggested", bucket: suggested },
  ];
  for (const { id, bucket } of sections) {
    if (!bucket.length) { continue; }
    groups.push({ id, label: SCOPE_LABELS[id], total: bucket.length, items: bucket });
    items.push(...bucket);
    bucket.forEach(e => pinnedIds.add(e.id));
  }

  const restScope = activeScope === "all" ? "actions" : activeScope;
  const rest = matchedAll
    .filter(m => m.entry.scope === restScope && !pinnedIds.has(m.entry.id))
    .map(m => m.entry);
  const take = rest.slice(0, Math.max(0, totalLimit - items.length));
  if (take.length) {
    groups.push({ id: restScope, label: SCOPE_LABELS[restScope] || restScope, total: rest.length, items: take });
    items.push(...take);
  }
  return { groups, items };
}

function buildMatchedQueryResult(matchedAll, activeScope, limitPerScope, totalLimit) {
  const filtered = matchedAll
    .filter(({ entry }) => activeScope === "all" || entry.scope === activeScope)
    .sort((a, b) => {
      if (b.score !== a.score) { return b.score - a.score; }
      const diff = (b.entry.scope === "actions" ? 1 : 0) - (a.entry.scope === "actions" ? 1 : 0);
      return diff || (a.order - b.order);
    });

  const groups = [];
  const items = [];
  if (activeScope !== "all") {
    const take = filtered.slice(0, totalLimit).map(m => m.entry);
    if (take.length) {
      groups.push({ id: activeScope, label: SCOPE_LABELS[activeScope] || activeScope, total: filtered.length, items: take });
      items.push(...take);
    }
    return { groups, items };
  }

  for (const s of GLOBAL_SEARCH_SCOPES) {
    if (s.id === "all") { continue; }
    const groupMatches = filtered.filter(m => m.entry.scope === s.id);
    if (!groupMatches.length) { continue; }
    const take = groupMatches
      .slice(0, Math.min(limitPerScope, Math.max(0, totalLimit - items.length)))
      .map(m => m.entry);
    if (!take.length) { break; }
    groups.push({ id: s.id, label: SCOPE_LABELS[s.id] || s.id, total: groupMatches.length, items: take });
    items.push(...take);
  }
  return { groups, items };
}

/**
 * Query the global search index with scrollable category counts, adaptive
 * time-of-day + live-state suggestions, and usage-based ranking.
 */
export function searchGlobalIndex(entries = [], {
  query = "",
  scope = "all",
  usageMap = {},
  context = {},
  limitPerScope = 5,
  totalLimit = 50,
} = {}) {
  const list = Array.isArray(entries) ? entries : [];
  const activeScope = VALID_SCOPES.has(scope) ? scope : "all";
  const q = normText(query);
  const map = usageMap && typeof usageMap === "object" ? usageMap : {};

  /** @type {Record<string, number>} */
  const counts = {};
  for (const s of GLOBAL_SEARCH_SCOPES) {
    if (s.id !== "all") { counts[s.id] = 0; }
  }

  const matchedAll = [];
  for (let i = 0; i < list.length; i += 1) {
    const entry = list[i];
    if (!entry) { continue; }
    const baseScore = scoreSearchMatch(q, entry);
    if (baseScore <= 0) { continue; }
    if (Object.hasOwn(counts, entry.scope)) { counts[entry.scope] += 1; }
    const useCount = Number(map[entry.id]?.count) || 0;
    const boost = q ? Math.min(18, useCount * 3) + Math.round(computeContextualBoost(entry, context) * 0.25) : 0;
    matchedAll.push({ entry, score: baseScore + boost, order: i });
  }

  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const { groups, items } = q
    ? buildMatchedQueryResult(matchedAll, activeScope, limitPerScope, totalLimit)
    : buildEmptyQueryResult(list, matchedAll, activeScope, map, context, totalLimit);

  return { query: String(query ?? ""), scope: activeScope, total, counts, items, groups };
}
