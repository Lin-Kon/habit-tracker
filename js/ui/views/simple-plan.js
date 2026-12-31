/* simple-plan.js: Temporary beginner-friendly Plan screen.
   Reads and writes the exact same tasks/promises/habits slices as view-plan.js.
   Users can switch to the full 4-part Plan view anytime with one tap. */

import { state } from "#domain/state.js";
import { shouldSuggestFullView } from "#domain/ui-mode.js";
import { dispatch } from "#application/dispatcher.js";
import { setScreenMode } from "#application/ui-mode-commands.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onSubmit, render } from "#ui/kit/ui-kit.js";
import { openPlanCreator } from "./plan-creator.js";

function simplePlanRow(item) {
    const badge = item.kind === "promise" ? "Promise" : (item.kind === "habit" ? "Habit" : "");
    return html`
      <li class="los-list-item mh" style="gap:8px;min-width:0">
        <span style="display:inline-flex;align-items:center;gap:8px;min-width:0;flex:1">
          ${item.kind === "task"
              ? html`<button type="button" class="chk" data-sp-done="${item.id}" aria-pressed="false" aria-label="Done: ${item.title}" style="flex:0 0 auto"></button>`
              : html`<span aria-hidden="true" style="width:18px;text-align:center;flex:0 0 auto">${item.kind === "promise" ? "✦" : "○"}</span>`}
          <span style="overflow-wrap:anywhere">${item.title}</span>
        </span>
        ${badge ? html`<span class="los-badge" style="flex:0 0 auto">${badge}</span>` : ""}
      </li>`;
}

export function simplePlanView() {
    const openTasks = (Array.isArray(state.tasks) ? state.tasks : [])
        .filter(t => t && t.status === "open")
        .slice(0, 20)
        .map(t => ({ id: t.id, title: t.title || "Untitled", kind: "task" }));
    const activePromises = (Array.isArray(state.promises) ? state.promises : [])
        .filter(p => p && p.status === "active")
        .slice(0, 5)
        .map(p => ({ id: p.id, title: p.title || p.text || "Promise", kind: "promise" }));
    const items = [...activePromises, ...openTasks];
    const readyForFull = shouldSuggestFullView("plan", state);

    return html`
      <div class="los-section-header">
        <section class="los-card" aria-label="Simple Plan">
          <div class="mh" style="gap:8px;flex-wrap:wrap;margin-bottom:8px">
            <h2 class="los-sh-title" style="margin:0">Plan</h2>
            <div class="row" style="gap:6px;align-items:center">
              <button type="button" class="btn-ghost" data-sp-promise="1">+ Promise</button>
              <button type="button" class="btn-ghost" data-sp-full="1">Full view</button>
            </div>
          </div>
          <form id="simple-plan-form" class="row" style="gap:8px;align-items:center">
            <input type="text" name="title" placeholder="Add a simple plan…" aria-label="Add a simple plan" autocomplete="off" style="flex:1;min-width:0">
            <button type="submit" class="add">Add</button>
          </form>
          ${readyForFull ? html`<p class="hint" style="margin:8px 0 0">Ready for Habits, Tasks, Goals, and Promises? <button type="button" class="btn-ghost" data-sp-full="1" style="padding:0 4px">Open Full view →</button></p>` : ""}
        </section>

        <section class="los-card" aria-label="Your plans">
          ${items.length
              ? html`<ul class="los-list" style="margin:0">${items.map(simplePlanRow)}</ul>`
              : html`<p class="empty" style="margin:0">Nothing planned yet. Write one small thing above.</p>`}
        </section>
      </div>`;
}

onSubmit("simple-plan-form", form => {
    const title = String(new FormData(form).get("title") || "").trim();
    if (!title) { return; }
    const res = dispatch("tasks/create", { title });
    if (res && res.ok === false) {
        toast(res.error || "Could not add plan.", false, { tone: "warn" });
        return;
    }
    form.reset();
    toast("Added to Plan.", false, { tone: "ok", duration: 1500 });
    render();
});

onAction("data-sp-done", el => {
    const id = el.dataset.spDone || "";
    if (!id) { return; }
    dispatch("tasks/complete", { id });
    toast("Done.", false, { tone: "ok", duration: 1200 });
    render();
});

onAction("data-sp-promise", () => {
    openPlanCreator("promise");
});

onAction("data-sp-full", () => {
    setScreenMode("plan", "full");
    toast("Full Plan view enabled.", false, { tone: "ok", duration: 1600 });
});
