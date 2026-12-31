/* global-search-timers.js: timer and time-log search index entries extracted from global-search.js. */

export function buildTimerEntries(appState, truncateText) {
  const out = [];
  const settings = appState.settings && typeof appState.settings === "object" ? appState.settings : {};
  const run = settings.run;
  if (run && typeof run === "object") {
    const label = run.target?.label || run.id || "Active timer";
    out.push({
      id: `timer:run:${run.key || run.id || label}`,
      scope: "actions",
      label: `Running: ${label}`,
      subtitle: "Open active main timer",
      hint: "Timer",
      keywords: ["timer", "running", "active", "main", "stop", "lap", label],
      target: { type: "view", view: "timer" },
    });
  }
  const bgs = Array.isArray(settings.bgs) ? settings.bgs : [];
  for (const bg of bgs.filter(Boolean)) {
    const label = bg.target?.label || bg.id || "Background timer";
    out.push({
      id: `timer:bg:${bg.key || bg.id || label}`,
      scope: "actions",
      label: `Background: ${label}`,
      subtitle: "Open concurrent background timer",
      hint: "Timer",
      keywords: ["timer", "background", "bg", "running", "active", label],
      target: { type: "view", view: "timer" },
    });
  }
  const logs = Array.isArray(appState.timeLogs) ? appState.timeLogs.slice(-20).reverse() : [];
  for (const row of logs.filter(Boolean)) {
    const label = row.target?.label || "Custom timer";
    const mins = Math.max(1, Math.round((Number(row.secs) || 0) / 60));
    const notesText = Array.isArray(row.notes) ? row.notes.map(n => n?.text || "").filter(Boolean).join(" ") : "";
    out.push({
      id: `timelog:${row.id || `${row.date}:${label}`}`,
      scope: "actions",
      label: `Session: ${label}`,
      subtitle: [row.date || "", `${mins} min`, row.side === "b" ? "background" : "focus"].filter(Boolean).join(" · "),
      hint: "Time log",
      keywords: ["timer", "session", "time log", row.date || "", label],
      body: truncateText(notesText),
      target: { type: "view", view: "timer" },
    });
  }
  return out;
}
