import { ui } from "#domain/state.js";
import { gl } from "#domain/goals-logic.js";
import { planSummary } from "#domain/habits-logic.js";

import { overlapBlock } from "#ui/insights.js";
import { html, markup } from "#ui/kit/template.js";
import { onAction, render } from "#ui/kit/ui-kit.js";

import { badgesView } from "./view-badges.js";
import { promisesCard, wrappedReviewsCard } from "./plan-cards.js";
import { calView } from "./view-calendar.js";
import { goalsView } from "./view-goals.js";
import { habitsScreen } from "./view-habits.js";
import { tasksSection } from "./tasks-card.js";

/* Lazy-load view-reports.js so startup skips report charts until opened. */
let reportsMod = null;
let reportsLoading = false;
export function loadReportsView() {
    if (reportsMod) {
        return reportsMod.repView();
    }
    if (!reportsLoading) {
        reportsLoading = true;
        import("./view-reports.js").then(m => {
            reportsMod = m;
            render();
        }).catch(() => {
            reportsLoading = false;
        });
    }
    return html`<section class="gcard"><p class="meta">Loading reports…</p></section>`;
}

/* view-plan.js: the two combined tabs of the bottom bar.
   Plan = Calendar, Habits, Tasks, Goals and Promises. Insights = Reports and Badges.
   Each keeps its own screens (calView, habitsView, goalsView, repView, badgesView); this file only adds the switch on top.
   The old view names (cal, hab, goals, rep) still work, so links and tests keep working. */
export let planTab = "cal", insTab = "rep";
export const PLAN_TABS = [["cal", "🗓️ Calendar"], ["hab", "✅ Habits"], ["tasks", "📝 Tasks"], ["goals", "🎯 Goals"], ["promises", "🤝 Promises"]];
export const INS_TABS = [["rep", "📊 Reports"], ["badges", "🏅 Badges"]];
export const subSwitch = (list, cur, attr) => html`<div class="rng subsw" role="group" aria-label="Section switcher">${list.map(([v, l]) => html`<button class="tab" ${markup(attr)}="${v}" aria-pressed="${String(cur === v)}">${l}</button>`)}</div>`;
export function planView() {
    const hCount = planSummary().habitCount;
    const gCount = gl().filter(g => g.status === "active").length;
    const summary = html`<p class="meta" style="margin:0 0 10px">${hCount} active ${hCount === 1 ? "habit" : "habits"} · ${gCount} active ${gCount === 1 ? "goal" : "goals"}</p>`;
    const body = { cal: calView, hab: habitsScreen, tasks: tasksSection, goals: goalsView, promises: promisesCard }[planTab] || calView;
    return html`${summary}${subSwitch(PLAN_TABS, planTab, "data-ptab")}${body()}`;
}
export function insightsView() {
    const body = { rep: () => html`${wrappedReviewsCard()}${loadReportsView()}${overlapBlock()}<div class="gcard row" style="justify-content:space-between;align-items:center;margin-top:12px"><div><b>🏅 Milestones & Badges</b><p class="meta" style="margin:2px 0 0">See your earned streaks and focus badges.</p></div><button class="nb" data-itab="badges">View all</button></div>`, badges: badgesView }[insTab] || loadReportsView;
    return html`${subSwitch(INS_TABS, insTab, "data-itab")}${body()}`;
}
/* Which bottom-bar button a view belongs to. */
export const barOf = v => ({ home: "home", day: "home", cal: "plan", hab: "plan", tasks: "plan", goals: "plan", promises: "plan", plan: "plan", rep: "insights", badges: "insights", insights: "insights", guide: "guide", palace: "palace" })[v] || "";
/* ---- the two combined tabs: Plan and Insights switch between their screens */
onAction("data-first-habit", () => {
    planTab = "hab";
    ui.showNew = true;
    ui.habManage = "";
    ui.reorder = false;
    ui.view = "plan";
    render();
});
onAction("data-ptab", el => { planTab = el.dataset.ptab; render(); });
onAction("data-itab", el => { insTab = el.dataset.itab; render(); });
