import { state } from "#domain/state.js";
import { coachNote, coachOn } from "#domain/coach.js";
import { mentor } from "#application/mentor-commands.js";
import { openSec } from "#domain/core.js";
import { goalProg, objProg } from "#domain/goals-logic.js";
import { isDone } from "#domain/habits.js";
import { canTime } from "#domain/timer-logic.js";
import { TODAY, pct } from "#domain/time-math.js";
import { sortTasksByPriority } from "#domain/tasks.js";
import { TODAY_SORTS, pickNextHabit, planToday, todayCategories } from "#domain/today-logic.js";
import { dailyClosureLabel } from "#domain/engagement-cues.js";
import { evaluateOnboardingBeats, observeFirstWeekBehavior } from "#domain/onboarding-beats.js";

import { setTodayCategory, setTodaySort, skipOnboardingBeat } from "#application/settings-commands.js";

import { html } from "#ui/kit/template.js";
import { onAction, onInput, ring } from "#ui/kit/ui-kit.js";
import { ci, ic, row } from "./view-day.js";
import { tasksSection } from "./tasks-card.js";
import { momentCoachCard } from "./moment-coach-card.js";

/* view-today.js: draws the Today screen from planToday() (today-logic.js).
   Order: compact hero card (progress ring, next up, optional coach link), single-row sort/filter toolbar,
   Tasks (from tasks-card.js), Due soon, goal sections, standalone habits, done and skipped.
   Each habit row comes from row() in view-day.js, so ticking, notes, skip and timers behave as on the Log. */
export const todayPrefs = () => (state.settings.today ||= { sort: "smart", cat: "" });

function todayHeroTop(done, total, closure, m) {
    return html`<div class="home-hero-top">
                    <b>${done} of ${total} done</b>${closure ? html` <span class="meta">${closure}</span>` : ""}${m ? html`
                    <button type="button" class="link home-chat-link" data-coach-chat="1" aria-label="Chat with ${m.name}">${m.emoji} 
                        <span class="mname">${m.name}</span>
                    </button>` : ""}
                </div>`;
}

export function todayHeader(all) {
    if (!all.length) {
        const hasHabits = state.habits.some(h => h.type !== "group" && !h.archived);
        return html`<section class="home-hero home-hero-empty" aria-labelledby="today-empty-title">
            <span class="home-hero-empty-icon" aria-hidden="true">${hasHabits ? "☀️" : "＋"}</span>
            <div class="home-hero-body">
                <div class="home-hero-top"><b id="today-empty-title">${hasHabits ? "A clear day" : "Start with one small habit"}</b></div>
                <p class="meta">${hasHabits ? "Nothing is scheduled today. Rest, or review your routine." : "Choose one action you want to make easier to repeat. You can change it anytime."}</p>
            </div>
            ${hasHabits
                ? html`<button type="button" class="btn" data-view="plan">Review plan</button>`
                : html`<button type="button" class="add" data-first-habit>Create your first habit</button>`}
        </section>`;
    }
    const t = TODAY(), done = all.filter(h => isDone(h, t)).length, p = pct(done, all.length);
    const allDone = all.length > 0 && done === all.length;
    const next = pickNextHabit(t);
    const nextAction = !next
        ? ""
        : canTime(next)
            ? html`<button type="button" class="nb home-next-btn" data-xstart="${next.id}" aria-label="Start ${next.name}">▶ Start</button>`
            : next.type === "yes"
                ? html`<button type="button" class="nb home-next-btn chk" data-id="${next.id}" data-d="${t}" aria-label="Mark ${next.name} done">✓ Done</button>`
                : html`<button type="button" class="nb home-next-btn" data-nt="${next.id}" aria-label="Log ${next.name}">Log</button>`;
    const nextTask = !next
        ? sortTasksByPriority((state.tasks || []).filter(task => task && task.status === "open"))[0] || null
        : null;
    const nextLine = !next
        ? nextTask
            ? html`<span>Next task: <b>${nextTask.title}</b></span><button type="button" class="nb home-next-btn" data-task-complete="${nextTask.id}" aria-label="Complete ${nextTask.title}">✓ Done</button>`
            : "All scheduled habits are done. Rest well."
        : html`<span>Next: <b>${ic(next)}${next.name}</b></span>${nextAction}`;
    const note = coachOn() ? coachNote() : "";
    const m = coachOn() ? mentor() : null;
    const closure = dailyClosureLabel(done, all.length);
    return html`
        <section class="home-hero${allDone ? " done-all" : ""}">${ring(p, "var(--emerald)", 64, "day")}
            <div class="home-hero-body">
                ${todayHeroTop(done, all.length, closure, m)}
                <div class="meta home-hero-next">${nextLine}</div>${note ? html`
                <div class="meta home-hero-note">${note}</div>` : ""}
            </div>
        </section>`;
}

export function todayControls(plan) {
    const p = todayPrefs(), cats = todayCategories(plan.all);
    return html`<div class="today-toolbar"><select id="tsort-sel" class="today-sort" aria-label="Sort habits">${Object.entries(TODAY_SORTS).map(([val, lbl]) => html`<option value="${val}"${p.sort === val ? " selected" : ""}>${lbl}</option>`)}</select>${cats.length > 1
        ? html`<div class="today-cats" role="group" aria-label="Filter by category">${[["", "All"], ...cats.map(c => [c.id, html`${ci(c)}${c.name}`])].map(([val, lbl]) => html`<button type="button" class="nb chip" data-tcat="${val}" aria-pressed="${String(p.cat === val)}">${lbl}</button>`)}</div>`
        : ""}</div>`;
}

/* A titled block of habit rows. Nothing is drawn for an empty list. */
export function section(title, list, t, totalCount = list.length, ctx = { index: 0, nextId: "" }) {
    if (!totalCount) {
        return "";
    }
    if (!list.length) {
        return html`<div class="tsec-done"><span>✓</span><b>${title}</b><span class="meta">All ${totalCount} done</span></div>`;
    }
    return html`<h2 class="tsec">${title}</h2>${list.map(h => row(h, t, { today: 1, index: ctx.index++, nextId: ctx.nextId }))}`;
}

/* A goal, its objectives, and the habits due today under each objective. */
export function goalBlock({ goal, objectives, totalCount = 0 }, t, ctx = { index: 0, nextId: "" }) {
    const count = objectives.reduce((n, x) => n + x.habits.length, 0);
    if (!count) {
        return totalCount
            ? html`<div class="tsec-done"><span>✓</span><b>${goal.name}</b><span class="meta">Done for today (${totalCount})</span></div>`
            : "";
    }
    return html`
        <section class="tgoal">
            <div class="tgh">${ring(goalProg(goal), "var(--indigo)", 42, "g:" + goal.id)}
                <div>
                    <div class="tgt">${goal.name}</div>
                    <div class="meta">${count} to do today</div>
                </div>
            </div>
            <div class="rail">${objectives.map(({ obj, habits }) => html`
                <div class="tobj">
                    <div class="tobjh">${ring(objProg(obj).p, "var(--indigo)", 28, "o:" + obj.id)}<b>${obj.name}</b></div>
                    ${habits.map(h => row(h, t, { today: 1, index: ctx.index++, nextId: ctx.nextId }))}
                </div>`)}
            </div>
        </section>`;
}

export function todayListBody(plan, t = TODAY()) {
    if (!plan.all.length) {
        return tasksSection();
    }
    const nothingLeft = !plan.pending.length && !plan.finished.length;
    const allDone = !plan.pending.length;
    const next = pickNextHabit(t);
    const ctx = { index: 0, nextId: next ? next.id : "" };

    return html`${todayControls(plan)}${tasksSection()}${section("Due soon", plan.due, t, plan.dueTotal, ctx)}${plan.goals.map(g => goalBlock(g, t, ctx))}${section("Standalone habits", plan.standalone, t, plan.standaloneTotal, ctx)}${nothingLeft
        ? html`<p class="empty">Nothing in this category today.</p>`
        : allDone ? html`<p class="empty">Everything shown here is done. Rest well.</p>` : ""}${plan.finished.length
            ? html`<details class="rs tdone" data-sec="tdone"${openSec.tdone ? " open" : ""}><summary>Done and skipped <span class="meta">(${plan.finished.length})</span></summary>${plan.finished.map(h => row(h, t, { today: 1, index: 99, nextId: "" }))}</details>`
            : ""}`;
}

function onboardingBeatTeaser() {
    const evalRes = evaluateOnboardingBeats(observeFirstWeekBehavior(state), state.settings.onboardingNarrative);
    if (evalRes.muted || !evalRes.activeBeat) { return ""; }
    const b = evalRes.activeBeat;
    return html`<section class="los-card" aria-label="First-week story beat">
        <div class="los-card-head">
            <div class="grow">
                <span class="los-badge los-badge-active">Beat ${b.beatNumber}</span>
                <span class="meta"> · ${b.triggerLabel}</span>
                <p class="muted" style="margin:4px 0 0">${b.prompt}</p>
            </div>
            <button type="button" class="nb chip" data-today-ob-skip="${b.id}">Skip</button>
        </div>
    </section>`;
}

export function todayList() {
    const t = TODAY(), p = todayPrefs(), plan = planToday({ sort: p.sort, cat: p.cat, t });
    if (!plan.all.length) {
        return html`${todayHeader(plan.all)}${onboardingBeatTeaser()}${momentCoachCard()}${tasksSection()}`;
    }
    return html`${todayHeader(plan.all)}${onboardingBeatTeaser()}${momentCoachCard()}${todayListBody(plan, t)}`;
}

onAction("data-tsort", el => setTodaySort(el.dataset.tsort));
onInput("tsort-sel", el => setTodaySort(el.value));
onAction("data-tcat", el => setTodayCategory(el.dataset.tcat));
onAction("data-today-ob-skip", el => skipOnboardingBeat(el.dataset.todayObSkip));
