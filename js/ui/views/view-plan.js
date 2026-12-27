import { state, ui } from "#domain/state.js";
import { gl } from "#domain/goals-logic.js";
import { planSummary } from "#domain/habits-logic.js";
import { setRollover, setWeekStart, setWeekend } from "#application/settings-commands.js";
import { setHabitsViewMode } from "#application/habit-commands.js";

import { overlapBlock } from "#ui/insights.js";
import { itemCard, itemGrid } from "#ui/kit/item-grid.js";
import { applyListQuery, listToolbar } from "#ui/kit/list-toolbar.js";
import { overflowMenu } from "#ui/kit/overflow-menu.js";
import { segmentedTabs } from "#ui/kit/segmented-tabs.js";
import { html, markup } from "#ui/kit/template.js";
import { onAction, onChange, render } from "#ui/kit/ui-kit.js";
import { unifiedSearchView } from "#ui/kit/unified-search.js";

import { badgesView } from "./view-badges.js";
import { calSetup } from "./calendar-setup.js";
import { planManageSettings } from "./habit-manage.js";
import { promisesCard, wrappedReviewsCard } from "./plan-cards.js";
import { calView } from "./view-calendar.js";
import { goalsView } from "./view-goals.js";
import { habitsScreen, iconPicker } from "./view-habits.js";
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
export const PLAN_TABS = [["cal", "Calendar"], ["hab", "Habits"], ["tasks", "Tasks"], ["goals", "Goals"], ["promises", "Promises"]];
export const INS_TABS = [["rep", "Reports"], ["badges", "Badges"]];
export const subSwitch = (list, cur, attr) => html`<div class="rng subsw" role="group" aria-label="Section switcher">${list.map(([v, l]) => html`<button class="tab" ${markup(attr)}="${v}" aria-pressed="${String(cur === v)}">${l}</button>`)}</div>`;

const planSearchState = {
    query: "",
    scope: "all",
    viewMode: "",
    showSettings: false,
};
let planSearchTimer = null;

function planSettingsView() {
    const s = state.settings || {};
    const weekStart = Number(s.weekStart ?? 6);
    const weekend = Array.isArray(s.weekend) ? s.weekend.join(",") : "5,6";
    const rollover = Number(s.rollover ?? 4);
    const days = [
        [6, "Saturday"],
        [0, "Sunday"],
        [1, "Monday"],
    ];
    const weekends = [
        ["5,6", "Friday & Saturday"],
        ["6,0", "Saturday & Sunday"],
        ["5", "Friday only"],
        ["0", "Sunday only"],
    ];
    const hours = [0, 2, 3, 4, 5, 6];
    return html`
      <section class="los-section-header" aria-label="Plan Settings">
        <div class="los-card los-section-header">
          <div class="los-sh-top">
            <h2 class="los-sh-title">Settings</h2>
            <div class="los-sh-actions">
              <button type="button" class="btn-ghost" data-plan-toggle-settings>← Back</button>
            </div>
          </div>
          <p class="muted" style="margin:0">Configure week start, weekend days, and daily rollover for Plan and Calendar.</p>
        </div>
        <div class="los-card">
          <div class="los-prefs-panel">
            <label class="los-pref-row">
              <span class="los-pref-copy"><b>Week starts on</b><small>First day shown in weekly calendar views.</small></span>
              <select data-plan-pref="weekStart" aria-label="Week starts on">
                ${days.map(([val, lbl]) => html`<option value="${val}"${weekStart === val ? " selected" : ""}>${lbl}</option>`)}
              </select>
            </label>
            <label class="los-pref-row">
              <span class="los-pref-copy"><b>Weekend days</b><small>Off days highlighted across schedules and streaks.</small></span>
              <select data-plan-pref="weekend" aria-label="Weekend days">
                ${weekends.map(([val, lbl]) => html`<option value="${val}"${weekend === val ? " selected" : ""}>${lbl}</option>`)}
              </select>
            </label>
            <label class="los-pref-row">
              <span class="los-pref-copy"><b>Day rollover hour</b><small>Hour when a new tracking day begins.</small></span>
              <select data-plan-pref="rollover" aria-label="Day rollover hour">
                ${hours.map(h => html`<option value="${h}"${rollover === h ? " selected" : ""}>${String(h).padStart(2, "0")}:00</option>`)}
              </select>
            </label>
          </div>
        </div>
        ${planManageSettings(iconPicker)}
        ${calSetup()}
      </section>`;
}

function getPlanViewMode() {
    const saved = planSearchState.viewMode || state.settings?.hv?.mode;
    return saved === "list" || saved === "compact" ? saved : "cards";
}

function planSearchBar(showViewToggle = true) {
    const config = {
        className: "los-universal-bar",
        label: "Search and layout for Plan",
        search: {
            id: "plan-search",
            value: planSearchState.query,
            placeholder: "Search habits, tasks, goals, promises…",
            ariaLabel: "Search habits, tasks, goals, and promises",
            attr: "data-plan-search",
            clearAttr: "data-plan-search-clear",
            clearLabel: "Clear plan search",
        },
    };
    if (showViewToggle) {
        config.view = {
            value: getPlanViewMode(),
            ariaLabel: "Plan search results layout",
            attr: "data-plan-view",
            options: [
                { value: "cards", label: "Large cards (1 column)" },
                { value: "compact", label: "Medium grid (2 columns)" },
                { value: "list", label: "List view" },
            ],
        };
    }
    return listToolbar(config);
}

function renderPlanResultItems(items, { viewMode, badge, tab, getTitle, getDesc, getMeta }) {
    const isList = viewMode === "list";
    return itemGrid({
        viewMode,
        items: items.map(it => itemCard({
            viewMode,
            title: getTitle(it),
            badge: html`<span class="los-badge">${badge}</span>`,
            meta: getMeta ? getMeta(it) : "",
            description: getDesc ? getDesc(it) : "",
            actions: html`<button type="button" class="btn-ghost${isList ? "" : " los-gal-open-btn"}" data-plan-jump="${tab}">Open</button>`,
        })),
    });
}

function planSearchResults(query) {
    const viewMode = getPlanViewMode();
    const habits = applyListQuery(state.habits || [], {
        query,
        getSearchText: h => `${h?.name || ""} ${h?.title || ""} ${h?.cat || ""} ${h?.note || ""}`,
    });
    const tasks = applyListQuery(state.tasks || [], {
        query,
        getSearchText: t => `${t?.title || ""} ${t?.priority || ""} ${(t?.subtasks || []).map(s => s?.title || "").join(" ")}`,
    });
    const goals = applyListQuery(gl() || [], {
        query,
        getSearchText: g => `${g?.name || ""} ${g?.title || ""} ${g?.status || ""} ${g?.note || ""}`,
    });
    const promises = applyListQuery(state.promises || [], {
        query,
        getSearchText: p => `${p?.title || ""} ${p?.status || ""} ${p?.consequenceType || ""}`,
    });

    return unifiedSearchView({
        query,
        activeScope: planSearchState.scope,
        scopeAttr: "data-plan-scope",
        expandAttr: "data-plan-scope",
        label: "Search results across Plan",
        pillsLabel: "Filter Plan search results",
        emptyText: `No habits, tasks, goals, or promises match “${query}”.`,
        sections: [
            {
                id: "hab",
                title: "Habits",
                count: habits.length,
                previewLimit: 4,
                render: expanded => renderPlanResultItems(expanded ? habits : habits.slice(0, 4), {
                    viewMode,
                    badge: "Habit",
                    tab: "hab",
                    getTitle: h => h.name || h.title || "Untitled habit",
                    getMeta: h => h.archived ? "Archived" : (h.cat || ""),
                    getDesc: h => h.note || "",
                }),
            },
            {
                id: "tasks",
                title: "Tasks",
                count: tasks.length,
                previewLimit: 4,
                render: expanded => renderPlanResultItems(expanded ? tasks : tasks.slice(0, 4), {
                    viewMode,
                    badge: "Task",
                    tab: "tasks",
                    getTitle: t => t.title || "Untitled task",
                    getMeta: t => t.status === "completed" ? "Done" : (t.priority || "normal"),
                    getDesc: t => (t.dueAt ? `Due ${String(t.dueAt).slice(0, 10)}` : ""),
                }),
            },
            {
                id: "goals",
                title: "Goals",
                count: goals.length,
                previewLimit: 4,
                render: expanded => renderPlanResultItems(expanded ? goals : goals.slice(0, 4), {
                    viewMode,
                    badge: "Goal",
                    tab: "goals",
                    getTitle: g => g.name || g.title || "Untitled goal",
                    getMeta: g => g.status || "",
                    getDesc: g => g.note || "",
                }),
            },
            {
                id: "promises",
                title: "Promises",
                count: promises.length,
                previewLimit: 4,
                render: expanded => renderPlanResultItems(expanded ? promises : promises.slice(0, 4), {
                    viewMode,
                    badge: "Promise",
                    tab: "promises",
                    getTitle: p => p.title || "Untitled promise",
                    getMeta: p => p.status || "",
                    getDesc: p => (p.target && p.periodDays ? `${p.target}x in ${p.periodDays} days` : ""),
                }),
            },
        ],
    });
}

function planPrimaryAction(tab) {
    if (tab === "tasks") {
        return html`<button type="button" class="btn primary" data-task-new-toggle>+ New Task</button>`;
    }
    if (tab === "goals") {
        return html`<button type="button" class="btn primary" data-xgnew>+ New Goal</button>`;
    }
    if (tab === "promises") {
        return html`<button type="button" class="btn primary" data-los-promise-new-toggle>+ New Promise</button>`;
    }
    return html`<button type="button" class="btn primary" data-first-habit>+ New Habit</button>`;
}

export function planView() {
    if (planSearchState.showSettings) {
        return planSettingsView();
    }
    const hCount = planSummary().habitCount;
    const tCount = (state.tasks || []).filter(t => t && t.status === "open").length;
    const gCount = gl().filter(g => g.status === "active").length;
    const query = planSearchState.query.trim();
    const overflowItems = [
        planTab === "hab" ? { label: ui.habManage ? "Done with templates" : "Templates", attr: "data-habmanage" } : null,
        planTab === "hab" ? { label: ui.reorder ? "Done reordering" : "Reorder", attr: "data-reorder" } : null,
        { label: "Settings", attr: "data-plan-toggle-settings" },
        query ? { label: "Clear search", attr: "data-plan-search-clear" } : null,
    ];
    const header = html`
      <div class="los-card los-section-header">
        <div class="los-sh-top">
          <h2 class="los-sh-title">Plan</h2>
          <div class="los-sh-actions">
            ${planPrimaryAction(planTab)}
            ${overflowMenu({
                label: "More options for Plan",
                items: overflowItems,
            })}
          </div>
        </div>
        <p class="muted" style="margin:0;font-variant-numeric:tabular-nums">${hCount} active ${hCount === 1 ? "habit" : "habits"} · ${tCount} open ${tCount === 1 ? "task" : "tasks"} · ${gCount} active ${gCount === 1 ? "goal" : "goals"}</p>
      </div>`;
    const vm = getPlanViewMode();
    const body = {
        cal: calView,
        hab: () => habitsScreen({ viewMode: vm }),
        tasks: () => tasksSection({ viewMode: vm, showHeader: false }),
        goals: () => goalsView({ viewMode: vm, showHeaderAction: false }),
        promises: () => promisesCard(undefined, { viewMode: vm }),
    }[planTab] || calView;
    const tabs = segmentedTabs({
        tabs: PLAN_TABS.map(([id, label]) => ({ id, label })),
        activeId: planTab,
        attr: "data-ptab",
        label: "Plan sections",
    });
    const showViewToggle = Boolean(query) || planTab !== "cal";
    return html`<div class="los-section-header">${header}${tabs}${planSearchBar(showViewToggle)}${query ? planSearchResults(query) : body()}</div>`;
}
export function insightsView() {
    const tabs = segmentedTabs({
        tabs: INS_TABS.map(([id, label]) => ({ id, label })),
        activeId: insTab,
        attr: "data-itab",
        label: "Insights sections",
    });
    const body = { rep: () => html`${wrappedReviewsCard()}${loadReportsView()}${overlapBlock()}<div class="gcard row" style="justify-content:space-between;align-items:center;margin-top:12px"><div><b>🏅 Milestones & Badges</b><p class="meta" style="margin:2px 0 0">See your earned streaks and focus badges.</p></div><button class="nb" data-itab="badges">View all</button></div>`, badges: badgesView }[insTab] || loadReportsView;
    return html`<div class="los-section-header">${tabs}${body()}</div>`;
}
/* Which bottom-bar button a view belongs to. */
export const barOf = v => ({ home: "home", day: "home", cal: "plan", hab: "plan", tasks: "plan", goals: "plan", promises: "plan", plan: "plan", rep: "insights", badges: "insights", insights: "insights", guide: "guide", palace: "palace" })[v] || "";
/* ---- the two combined tabs: Plan and Insights switch between their screens */
if (typeof document !== "undefined" && !document.documentElement.dataset.planSearchBound) {
    document.documentElement.dataset.planSearchBound = "1";
    document.addEventListener("input", e => {
        const el = e.target;
        if (!el || el.id !== "plan-search") { return; }
        planSearchState.query = el.value || "";
        clearTimeout(planSearchTimer);
        planSearchTimer = setTimeout(() => {
            render();
            const next = document.getElementById("plan-search");
            if (next) {
                next.focus();
                try { next.setSelectionRange(next.value.length, next.value.length); } catch { /* noop */ }
            }
        }, 150);
    });
}
onAction("data-plan-toggle-settings", () => {
    planSearchState.showSettings = !planSearchState.showSettings;
    render();
});
onChange("data-plan-pref", el => {
    const key = el.dataset.planPref;
    if (key === "weekStart") { setWeekStart(el.value); }
    else if (key === "weekend") { setWeekend(el.value); }
    else if (key === "rollover") { setRollover(el.value); }
});
onAction("data-plan-search-clear", () => {
    planSearchState.query = "";
    planSearchState.scope = "all";
    render();
    document.getElementById("plan-search")?.focus();
});
onAction("data-plan-scope", el => {
    const next = el.dataset.planScope || "all";
    planSearchState.scope = ["all", "hab", "tasks", "goals", "promises"].includes(next) ? next : "all";
    render();
});
onAction("data-plan-view", el => {
    const v = el.dataset.planView;
    const mode = v === "list" || v === "compact" ? v : "cards";
    planSearchState.viewMode = mode;
    setHabitsViewMode(mode);
    render();
});
onAction("data-plan-jump", el => {
    const tab = el.dataset.planJump;
    if (["cal", "hab", "tasks", "goals", "promises"].includes(tab)) {
        planTab = tab;
    }
    planSearchState.query = "";
    planSearchState.scope = "all";
    planSearchState.showSettings = false;
    render();
});
onAction("data-first-habit", () => {
    const alreadyOnHabits = ui.view === "plan" && planTab === "hab" && !planSearchState.showSettings;
    planTab = "hab";
    ui.showNew = alreadyOnHabits ? !ui.showNew : true;
    ui.habManage = "";
    ui.reorder = false;
    planSearchState.showSettings = false;
    planSearchState.query = "";
    planSearchState.scope = "all";
    ui.view = "plan";
    render();
});
onAction("data-ptab", el => {
    planTab = el.dataset.ptab;
    planSearchState.query = "";
    planSearchState.scope = "all";
    render();
});
onAction("data-itab", el => { insTab = el.dataset.itab; render(); });
