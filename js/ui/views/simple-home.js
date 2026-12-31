/* simple-home.js: Temporary beginner-friendly Today screen.
   Reads and writes the exact same habits, tasks, and mood slices as view-home.js.
   Users can switch to the full Today screen anytime with one tap. */

import { state, ui } from "#domain/state.js";
import { isDone } from "#domain/habits.js";
import { TODAY } from "#domain/time-math.js";
import { planToday } from "#domain/today-logic.js";
import { shouldSuggestFullView } from "#domain/ui-mode.js";
import { toggleDone } from "#application/log-commands.js";
import { dispatch } from "#application/dispatcher.js";
import { setScreenMode } from "#application/ui-mode-commands.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { adaptiveDayCard } from "./mood-card.js";
import { buildLifeOsViewModel } from "#domain/hub-logic.js";

function simpleHabitRow(h, today) {
    const done = isDone(h, today);
    return html`
      <li class="los-list-item mh" style="gap:8px;min-width:0">
        <span style="display:inline-flex;align-items:center;gap:8px;min-width:0;flex:1">
          <button type="button" class="chk" data-sh-hab="${h.id}" aria-pressed="${String(done)}" aria-label="${h.name}" style="flex:0 0 auto">${done ? "✓" : ""}</button>
          <span style="overflow-wrap:anywhere">${done ? html`<s>${h.name}</s>` : h.name}</span>
        </span>
      </li>`;
}

function simpleTaskRow(t) {
    return html`
      <li class="los-list-item mh" style="gap:8px;min-width:0">
        <span style="display:inline-flex;align-items:center;gap:8px;min-width:0;flex:1">
          <button type="button" class="chk" data-sh-task="${t.id}" aria-pressed="false" aria-label="Done: ${t.title}" style="flex:0 0 auto"></button>
          <span style="overflow-wrap:anywhere">${t.title || "Untitled"}</span>
        </span>
      </li>`;
}

export function simpleHomeView() {
    const today = TODAY();
    const plan = planToday({ sort: "smart", cat: "all", t: today });
    const dueHabits = [...(plan.pend || []), ...(plan.done || [])].slice(0, 8);
    const openTasks = (Array.isArray(state.tasks) ? state.tasks : []).filter(t => t && t.status === "open").slice(0, 5);
    const doneCount = dueHabits.filter(h => isDone(h, today)).length;
    const readyForFull = shouldSuggestFullView("home", state);
    const moodDrawer = ui.moodOpen ? adaptiveDayCard(buildLifeOsViewModel(today), { compact: true }) : "";

    return html`
      <div class="los-section-header">
        <section class="los-card" aria-label="Simple Today">
          <div class="mh" style="gap:8px;flex-wrap:wrap;margin-bottom:6px">
            <h2 class="los-sh-title" style="margin:0">Today</h2>
            <div class="row" style="gap:6px;align-items:center">
              <button type="button" class="btn-ghost" data-sh-mood="1">Check in</button>
              <button type="button" class="btn-ghost" data-sh-full="1">Full view</button>
            </div>
          </div>
          <p class="meta" style="margin:0">${dueHabits.length ? `${doneCount} of ${dueHabits.length} done today.` : "Start with one small habit or plan."}</p>
          ${readyForFull ? html`<p class="hint" style="margin:8px 0 0">Ready for timers, routine, and the full dashboard? <button type="button" class="btn-ghost" data-sh-full="1" style="padding:0 4px">Open Full view →</button></p>` : ""}
        </section>
        ${moodDrawer}
        <section class="los-card" aria-label="Today's checklist">
          ${dueHabits.length || openTasks.length
              ? html`<ul class="los-list" style="margin:0">${dueHabits.map(h => simpleHabitRow(h, today))}${openTasks.map(simpleTaskRow)}</ul>`
              : html`<div class="row wrap" style="gap:8px;align-items:center"><span class="empty" style="margin:0">Nothing due yet.</span><button type="button" class="add" data-view="plan">+ Add a plan</button></div>`}
        </section>
      </div>`;
}

onAction("data-sh-hab", el => {
    const id = el.dataset.shHab || "";
    if (!id) { return; }
    toggleDone(id, TODAY());
    render();
});

onAction("data-sh-task", el => {
    const id = el.dataset.shTask || "";
    if (!id) { return; }
    dispatch("tasks/complete", { id });
    toast("Done.", false, { tone: "ok", duration: 1200 });
    render();
});

onAction("data-sh-mood", () => {
    ui.moodOpen = !ui.moodOpen;
    render();
});

onAction("data-sh-full", () => {
    setScreenMode("home", "full");
    toast("Full Today view enabled.", false, { tone: "ok", duration: 1600 });
});
