import { calView } from "./view-calendar.js";
import { habitsScreen } from "./view-habits.js";
import { goalsView } from "./view-goals.js";
import { repView } from "./view-reports.js";
import { overlapBlock } from "./insights.js";
import { badgesView } from "./view-badges.js";
import { html, markup } from "./template.js";
import { onAction, render } from "./ui-kit.js";

/* view-plan.js: the two combined tabs of the bottom bar.
   Plan = Calendar, Habits and Goals. Insights = Reports and Badges.
   Each keeps its own screens (calView, habitsView, goalsView, repView, badgesView); this file only adds the switch on top.
   The old view names (cal, hab, goals, rep) still work, so links and tests keep working. */
export let planTab = "cal", insTab = "rep";
export const PLAN_TABS = [["cal", "🗓️ Calendar"], ["hab", "✅ Habits"], ["goals", "🎯 Goals"]];
export const INS_TABS = [["rep", "📊 Reports"], ["badges", "🏅 Badges"]];
export const subSwitch = (list, cur, attr) => html`<div class="rng subsw" role="tablist">${list.map(([v, l]) => html`<button class="tab" ${markup(attr)}="${v}" aria-pressed="${String(cur === v)}">${l}</button>`)}</div>`;
export function planView() {
    const body = { cal: calView, hab: habitsScreen, goals: goalsView }[planTab] || calView;
    return html`${subSwitch(PLAN_TABS, planTab, "data-ptab")}${body()}`;
}
export function insightsView() {
    const body = { rep: () => html`${repView()}${overlapBlock()}`, badges: badgesView }[insTab] || repView;
    return html`${subSwitch(INS_TABS, insTab, "data-itab")}${body()}`;
}
/* Which bottom-bar button a view belongs to. */
export const barOf = v => ({ home: "home", day: "day", cal: "plan", hab: "plan", goals: "plan", plan: "plan", rep: "insights", badges: "insights", insights: "insights" })[v] || "more";
/* ---- the two combined tabs: Plan and Insights switch between their screens */
onAction("data-ptab", el => { planTab = el.dataset.ptab; render(); });
onAction("data-itab", el => { insTab = el.dataset.itab; render(); });
