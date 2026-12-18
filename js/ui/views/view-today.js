import { state } from "#domain/state.js";
import { openSec } from "#domain/core.js";
import { goalProg, objProg } from "#domain/goals-logic.js";
import { isDone } from "#domain/habits.js";
import { TODAY, fmt, pct } from "#domain/time-math.js";
import { TODAY_SORTS, planToday, todayCategories } from "#domain/today-logic.js";

import { setTodayCategory, setTodaySort } from "#application/settings-commands.js";

import { mentorCard } from "#ui/mentor.js";
import { html } from "#ui/kit/template.js";
import { chipRow, onAction, ring } from "#ui/kit/ui-kit.js";
import { ci, row } from "./view-day.js";

/* view-today.js: draws the Today screen from planToday() (today-logic.js).
   Order: mentor, day ring, sort and category chips, Due soon, goal sections, standalone habits, done and skipped.
   Each habit row comes from row() in view-day.js, so ticking, notes, skip and timers behave as on the Log. */
export const todayPrefs = () => (state.settings.today ||= { sort: "smart", cat: "" });

export function todayHeader(all) {
    const t = TODAY(), done = all.filter(h => isDone(h, t)).length, p = pct(done, all.length);
    return html`<section class="tday">${ring(p, "var(--emerald)", 76, "day")}<div class="tdaytxt"><b>${all.length ? done + " of " + all.length + " done" : "Nothing scheduled"}</b><span class="meta">${fmt(t, { weekday: "long", day: "numeric", month: "short" })}</span></div></section>`;
}

export function todayControls(plan) {
    const p = todayPrefs(), cats = todayCategories(plan.all);
    return html`${chipRow("data-tsort", Object.entries(TODAY_SORTS), p.sort, "Sort habits")}${cats.length > 1
        ? chipRow("data-tcat", [["", "All"], ...cats.map(c => [c.id, html`${ci(c)}${c.name}`])], p.cat, "Filter by category")
        : ""}`;
}

/* A titled block of habit rows. Nothing is drawn for an empty list. */
export function section(title, list, t) {
    if (!list.length) {return "";}
    const allDone = list.every(h => isDone(h, t));
    if (allDone) {
        return html`<details class="tsec-wrap"><summary class="tsec">${title} · ✓ All ${list.length} done</summary>${list.map(h => row(h, t, { today: 1 }))}</details>`;
    }
    return html`<h2 class="tsec">${title}</h2>${list.map(h => row(h, t, { today: 1 }))}`;
}

/* A goal, its objectives, and the habits due today under each objective. */
export function goalBlock({ goal, objectives }, t) {
    const count = objectives.reduce((n, x) => n + x.habits.length, 0);
    return html`<section class="tgoal"><div class="tgh">${ring(goalProg(goal), "var(--indigo)", 48, "g:" + goal.id)}<div><div class="tgt">${goal.name}</div><div class="meta">${count} to do today</div></div></div><div class="rail">${objectives.map(({ obj, habits }) => html`<div class="tobj"><div class="tobjh">${ring(objProg(obj).p, "var(--indigo)", 32, "o:" + obj.id)}<b>${obj.name}</b></div>${habits.map(h => row(h, t, { today: 1 }))}</div>`)}</div></section>`;
}

export function todayList() {
    const t = TODAY(), p = todayPrefs(), plan = planToday({ sort: p.sort, cat: p.cat, t });
    if (!plan.all.length)
        {return html`${mentorCard()}${todayHeader(plan.all)}<p class="empty">Nothing is scheduled for today. Add habits in the Habits tab, or enjoy the free day.</p>`;}
    const nothingLeft = !plan.pending.length && !plan.finished.length, allDone = !plan.pending.length;
    return html`${mentorCard()}${todayHeader(plan.all)}${todayControls(plan)}${section("Due soon", plan.due, t)}${plan.goals.map(g => goalBlock(g, t))}${section("Standalone habits", plan.standalone, t)}${nothingLeft
        ? html`<p class="empty">Nothing in this category today.</p>`
        : allDone ? html`<p class="empty">Everything shown here is done. Rest well.</p>` : ""}${plan.finished.length
        ? html`<details class="rs tdone" data-sec="tdone"${openSec.tdone ? " open" : ""}><summary>Done and skipped <span class="meta">(${plan.finished.length})</span></summary>${plan.finished.map(h => row(h, t, { today: 1 }))}</details>`
        : ""}`;
}

onAction("data-tsort", el => setTodaySort(el.dataset.tsort));
onAction("data-tcat", el => setTodayCategory(el.dataset.tcat));
