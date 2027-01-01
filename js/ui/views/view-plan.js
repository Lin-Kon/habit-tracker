import { state, ui } from "#domain/state.js";
import { badgeState, metrics } from "#domain/badges.js";
import { openSec } from "#domain/core.js";
import { gl, goalProg } from "#domain/goals-logic.js";
import { goalLinkedHabits, goalLinkedTasks, isoDateOf, unifiedPlanCounts, upcomingAgendaItems } from "#domain/plan-agenda.js";
import { TODAY, formatDate } from "#domain/time-math.js";
import { setRollover, setWeekStart, setWeekend } from "#application/settings-commands.js";
import { setHabitsViewMode } from "#application/habit-commands.js";

import { overlapBlock } from "#ui/insights.js";
import { navigateTo } from "#ui/kit/nav.js";
import { bottomPagerPrefRow } from "#ui/kit/bottom-pager.js";
import { itemCard, itemGrid } from "#ui/kit/item-grid.js";
import { applyListQuery, listToolbar } from "#ui/kit/list-toolbar.js";
import { segmentedTabs } from "#ui/kit/segmented-tabs.js";
import { html, markup } from "#ui/kit/template.js";
import { onAction, onChange, render } from "#ui/kit/ui-kit.js";
import { unifiedSearchView } from "#ui/kit/unified-search.js";

import { badgesView } from "./view-badges.js";
import { calSetup } from "./calendar-setup.js";
import { planManageSettings } from "./habit-manage.js";
import { promisesCard, wrappedReviewsCard } from "./plan-cards.js";
import { setPromiseStatusFilter } from "./promises-card.js";
import { openPlanCreator } from "./plan-creator.js";
import { planDetailView } from "./plan-detail.js";
import { PLAN_ICONS, planIcon } from "./plan-icons.js";
import { calView } from "./view-calendar.js";
import { goalsView, setGoalStatusFilter } from "./view-goals.js";
import { habitsScreen, iconPicker, setHabitStatusFilter } from "./view-habits.js";
import { isSimpleScreen } from "#domain/ui-mode.js"; import { simplePlanView } from "./simple-plan.js";
import { setOnTaskDeleted, setTaskStatusFilter, tasksSection } from "./tasks-card.js";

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
export let planTab = "overview", insTab = "rep";
export const PLAN_TABS = [["overview", "Overview"], ["cal", "Calendar"], ["hab", "Habits"], ["tasks", "Tasks"], ["goals", "Goals"], ["promises", "Promises"]];
export const INS_TABS = [["rep", "Reports"], ["badges", "Badges"]];
export const subSwitch = (list, cur, attr) => html`<div class="rng subsw" role="group" aria-label="Section switcher">${list.map(([v, l]) => html`<button class="tab" ${markup(attr)}="${v}" aria-pressed="${String(cur === v)}">${l}</button>`)}</div>`;

const planSearchState = {
    query: "",
    scope: "all",
    viewMode: "",
    showSettings: false,
    agendaExpanded: false,
};

let planDetail = { tab: "", id: "" };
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
        <div class="los-sh-top">
          <button type="button" class="btn-ghost" data-plan-toggle-settings>← Back</button>
        </div>
        <p class="muted" style="margin:0">Configure week start, weekend days, and daily rollover for Plan and Calendar.</p>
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
            ${bottomPagerPrefRow()}
          </div>
        </div>
        ${planManageSettings(iconPicker)}
        ${calSetup()}
      </section>`;
}

function getPlanViewMode() {
    const saved = planSearchState.viewMode || state.settings?.hv?.mode;
    return saved === "cards" || saved === "compact" ? saved : "list";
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
                { value: "cards", label: "Details (1 column)" },
                { value: "compact", label: "Grid (2 columns)" },
                { value: "list", label: "List" },
            ],
        };
    }
    const extraBtns = [];
    const isManualSort = (state.settings.hv?.sort || "manual") === "manual";
    if (showViewToggle && planTab === "hab" && !planSearchState.query.trim()) {
        const reorderLabel = ui.reorder ? "Done reordering" : "Reorder habits";
        const reorderIcon = html`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 4-3 3 3 3"/><path d="M4 7h11"/><path d="m17 14 3 3-3 3"/><path d="M20 17H9"/></svg>`;
        extraBtns.push(html`<button type="button" class="btn-ghost los-tb-icon-btn" data-reorder aria-label="${reorderLabel}" aria-pressed="${String(!!ui.reorder)}" title="${reorderLabel}">${reorderIcon}</button>`);
        if (isManualSort && !ui.reorder) {
            const anyOpen = state.cats.some(c => !state.settings.hcollapsed[c.id]);
            const label = anyOpen ? "Collapse all categories" : "Expand all categories";
            const icon = anyOpen
                ? html`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/></svg>`
                : html`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 20 5-5 5 5"/><path d="m7 4 5 5 5-5"/></svg>`;
            extraBtns.push(html`<button type="button" class="btn-ghost los-tb-icon-btn" data-hall="${anyOpen ? "collapse" : "expand"}" aria-label="${label}" title="${label}">${icon}</button>`);
        }
    }
    if (extraBtns.length) {
        config.extra = html`${extraBtns}`;
    }
    return listToolbar(config);
}

function renderPlanResultItems(items, { viewMode, badge, tab, getTitle, getDesc, getMeta }) {
    const isCompact = viewMode === "compact";
    return itemGrid({
        viewMode,
        items: items.map(it => itemCard({
            viewMode,
            title: html`${it.icon ? html`<span style="margin-right:6px" aria-hidden="true">${it.icon}</span>` : planIcon(tab)}${getTitle(it)}`,
            badge: viewMode === "list" ? html`<span class="los-badge">${badge}</span>` : "",
            meta: getMeta ? getMeta(it) : "",
            description: !isCompact && getDesc ? getDesc(it) : "",
            hitAttrs: `data-plan-detail="${tab}" data-plan-item="${it.id || ""}"`,
            ariaLabel: `Open ${getTitle(it)}`,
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
        getSearchText: t => `${t?.title || ""} ${t?.priority || ""} ${t?.notes || ""} ${(t?.subtasks || []).map(s => s?.title || "").join(" ")}`,
    });
    const goals = applyListQuery(gl() || [], {
        query,
        getSearchText: g => `${g?.name || ""} ${g?.title || ""} ${g?.status || ""} ${g?.desc || g?.note || ""}`,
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
                    getDesc: t => [t.dueAt ? `Due ${formatDate(isoDateOf(t.dueAt) || String(t.dueAt).slice(0, 10))}` : "", t.notes || ""].filter(Boolean).join(" · "),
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
                    getDesc: g => g.desc || g.note || "",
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
    if (tab === "hab") {
        return html`<button type="button" class="btn primary" data-first-habit>+ New Habit</button>`;
    }
    return html`<button type="button" class="btn primary" data-plan-new="task">+ New Plan</button>`;
}

function renderAgendaRow(it, today) {
    const isOverdue = it.due < today, isToday = it.due === today;
    const dateLabel = isOverdue ? formatDate(it.due) : (isToday ? "Today" : formatDate(it.due));
    const stripeCls = isOverdue ? "rt-event-social" : (isToday ? "rt-event-commute" : "rt-event-flex");
    const icon = PLAN_ICONS[it.tab] || it.icon;
    const lead = it.tab === "tasks"
        ? html`<button type="button" class="los-plan-check-btn" data-task-complete="${it.id}" aria-label="Complete ${it.title}" title="Complete task">${PLAN_ICONS.check}</button>`
        : html`<span class="los-plan-tile-icon" aria-hidden="true" style="width:22px;height:22px">${icon}</span>`;
    return html`<div class="rt-block-row ${stripeCls} los-plan-agenda-row">
      <div class="rt-block-top">
        <div class="los-plan-agenda-main">${lead}<button type="button" class="btn-ghost los-plan-agenda-title" data-plan-jump="${it.tab}" data-plan-item="${it.id}">${it.title}</button></div>
        <div class="los-plan-agenda-right">${it.label ? html`<span class="los-plan-kind-tag">${it.label}</span>` : ""}<span class="los-badge${isOverdue ? " los-badge-warn" : ""} rt-cat-val">${dateLabel}</span></div>
      </div>
    </div>`;
}

function upcomingAgendaStrip(items, today, { showEmpty = false } = {}) {
    if (!items.length) {
        return showEmpty ? html`<section class="los-card los-plan-card" aria-label="Upcoming plan agenda"><div class="los-plan-card-head"><span class="meta"><b>Upcoming agenda</b></span><button type="button" class="btn-ghost" data-ptab="cal">Calendar →</button></div><p class="empty" style="margin:0">Nothing due yet. Add a due date to a task, goal, or promise to see it here.</p></section>` : "";
    }
    const limit = Number(state.settings?.planPrefs?.agendaPreviewLimit) || 6;
    const expanded = planSearchState.agendaExpanded, shown = expanded ? items : items.slice(0, limit);
    const overdue = shown.filter(it => it.due < today), dueToday = shown.filter(it => it.due === today), upcoming = shown.filter(it => it.due > today);
    const nO = items.filter(it => it.due < today).length, nT = items.filter(it => it.due === today).length, nU = items.length - nO - nT;
    const pO = Math.round((nO / items.length) * 100), pT = Math.round((nT / items.length) * 100), pU = Math.max(0, 100 - pO - pT);
    const groups = [overdue.length ? { label: "Overdue", items: overdue, cls: " is-overdue" } : null, dueToday.length ? { label: "Today", items: dueToday, cls: "" } : null, upcoming.length ? { label: "Upcoming", items: upcoming, cls: "" } : null].filter(Boolean);
    const hasMore = items.length > limit;
    return html`<section class="los-card los-plan-card" aria-label="Upcoming plan agenda">
      <div class="los-plan-card-head">
        <span class="meta"><b>Upcoming agenda</b> (${items.length})</span>
        <div class="row" style="gap:4px;align-items:center">
          ${hasMore ? html`<button type="button" class="btn-ghost" data-plan-agenda-toggle>${expanded ? "Show less" : `Show all (${items.length})`}</button>` : ""}
          <button type="button" class="btn-ghost" data-ptab="cal">Calendar →</button>
        </div>
      </div>
      <div style="margin:6px 0 8px">
        <div class="rt-mini-bar" role="img" aria-label="${nO} overdue, ${nT} today, ${nU} upcoming">
          ${nO ? html`<span class="rt-seg rt-seg-social" style="width:${pO}%" title="${nO} overdue"></span>` : ""}
          ${nT ? html`<span class="rt-seg rt-seg-commute" style="width:${pT}%" title="${nT} today"></span>` : ""}
          ${nU ? html`<span class="rt-seg rt-seg-flex" style="width:${pU}%" title="${nU} upcoming"></span>` : ""}
        </div>
        <div class="rt-timeline-axis">
          <span class="rt-cat-val">${nO} overdue</span>
          <span class="rt-cat-val">${nT} today</span>
          <span class="rt-cat-val">${nU} upcoming</span>
        </div>
      </div>
      ${groups.map(g => html`<div class="los-plan-agenda-group"><div class="los-plan-agenda-label${g.cls}">${g.label} (${g.items.length})</div><div class="rt-block-list">${g.items.map(it => renderAgendaRow(it, today))}</div></div>`)}
    </section>`;
}

function planGoalSnapshotCard() {
    const activeGoals = gl().filter(g => (g.status || "active") === "active");
    if (!activeGoals.length) { return ""; }
    const shown = activeGoals.slice(0, 3);
    const tasks = state.tasks || [];
    const habits = state.habits || [];
    return html`
      <section class="los-card los-plan-card" aria-label="Active goals progress">
        <div class="los-plan-card-head">
          <span class="meta"><b>Active goals</b> (${activeGoals.length})</span>
          <button type="button" class="btn-ghost" data-ptab="goals">All goals →</button>
        </div>
        <ul class="los-list" style="margin:0">
          ${shown.map(g => {
              const p = goalProg(g);
              const linkedH = goalLinkedHabits(g, habits).filter(h => !h.archived && !h.arch).length;
              const linkedT = goalLinkedTasks(g.id, tasks).filter(t => t.status === "open").length;
              const linkParts = [
                  linkedH ? `${linkedH} ${linkedH === 1 ? "habit" : "habits"}` : "",
                  linkedT ? `${linkedT} open ${linkedT === 1 ? "task" : "tasks"}` : "",
              ].filter(Boolean);
              const linkText = linkParts.length ? linkParts.join(" · ") : "No linked habits or tasks yet";
              return html`
                <li class="los-list-item los-plan-goal-row">
                  <div class="mh" style="gap:8px">
                    <button type="button" class="btn-ghost" data-plan-jump="goals" data-plan-item="${g.id}" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;padding:2px 0">${g.name}</button>
                    <span class="meta" style="font-variant-numeric:tabular-nums">${p}%</span>
                  </div>
                  <div class="los-bar"><div class="los-bar-fill" style="width:${p}%"></div></div>
                  <span class="los-plan-goal-meta">${linkText}</span>
                </li>`;
          })}
        </ul>
      </section>`;
}

function planTile({ tab, label, icon, badge, desc, extra = "", addKind }) {
    return html`
      <article class="los-plan-tile">
        <button type="button" class="los-plan-tile-open" data-ptab="${tab}">
          <span class="los-plan-tile-head">
            <span class="los-plan-tile-label">
              <span class="los-plan-tile-icon" aria-hidden="true">${icon}</span>
              <span>${label}</span>
            </span>
          </span>
          <span class="los-plan-tile-desc">${desc}</span>
          ${extra}
          <span class="los-plan-tile-foot">${badge}</span>
        </button>
        <button type="button" class="los-plan-add-btn" data-plan-add-kind="${addKind}" aria-label="Add ${addKind}" title="New ${addKind}">${PLAN_ICONS.plus}</button>
      </article>`;
}

function planOverviewView({ counts, agendaItems, today }) {
    const archivedHabits = (state.habits || []).filter(h => h && h.type !== "group" && (h.archived || h.arch)).length;
    const activeGoals = gl().filter(g => (g.status || "active") === "active");
    const avgGoalPct = activeGoals.length
        ? Math.round(activeGoals.reduce((s, g) => s + goalProg(g), 0) / activeGoals.length)
        : 0;
    const keptPromises = (state.promises || []).filter(p => p && p.status === "kept").length;
    const overdueTasks = agendaItems.filter(it => it.tab === "tasks" && it.due < today).length;
    const todayCount = agendaItems.filter(it => it.due === today).length;
    const calSub = todayCount
        ? `${todayCount} due today · ${agendaItems.length} scheduled`
        : (agendaItems.length ? `${agendaItems.length} upcoming due dates` : "Schedule, due dates & timeline");

    const tiles = [
        planTile({
            tab: "hab",
            label: "Habits",
            icon: PLAN_ICONS.hab,
            badge: html`<span class="los-badge${counts.habits ? " los-badge-active" : ""}">${counts.habits} active</span>`,
            desc: archivedHabits ? `Routines · ${archivedHabits} archived` : "Recurring routines & 66-day cycles",
            addKind: "habit",
        }),
        planTile({
            tab: "tasks",
            label: "Tasks",
            icon: PLAN_ICONS.tasks,
            badge: overdueTasks
                ? html`<span class="los-badge los-badge-warn">${overdueTasks} overdue</span>`
                : html`<span class="los-badge${counts.tasks ? " los-badge-active" : ""}">${counts.tasks} open</span>`,
            desc: "One-off actions & checklists",
            addKind: "task",
        }),
        planTile({
            tab: "goals",
            label: "Goals",
            icon: PLAN_ICONS.goals,
            badge: html`<span class="los-badge${counts.goals ? " los-badge-active" : ""}">${counts.goals} active</span>`,
            desc: activeGoals.length ? `Avg ${avgGoalPct}% across objectives` : "Outcomes with measurable objectives",
            extra: activeGoals.length ? html`<span class="los-bar"><span class="los-bar-fill" style="width:${avgGoalPct}%"></span></span>` : "",
            addKind: "goal",
        }),
        planTile({
            tab: "promises",
            label: "Promises",
            icon: PLAN_ICONS.promises,
            badge: html`<span class="los-badge${counts.promises ? " los-badge-active" : ""}">${counts.promises} active</span>`,
            desc: keptPromises ? `Stakes · ${keptPromises} kept` : "Time-bound commitments & stakes",
            addKind: "promise",
        }),
    ];
    return html`
      <div class="los-plan-overview">
        <div class="los-plan-grid" aria-label="Plan sections">${tiles}</div>
        <button type="button" class="los-plan-cal-strip" data-ptab="cal">
          <span class="los-plan-cal-main">
            <span class="los-plan-tile-icon" aria-hidden="true">${PLAN_ICONS.cal}</span>
            <span class="los-plan-cal-copy">
              <b>Calendar</b>
              <small>${formatDate(today)} · ${calSub}</small>
            </span>
          </span>
          <span class="meta" aria-hidden="true">Open →</span>
        </button>
        <div class="los-plan-overview-split">
          ${upcomingAgendaStrip(agendaItems, today, { showEmpty: true })}
          ${planGoalSnapshotCard()}
        </div>
      </div>`;
}

const PLAN_PAGE_META = {
    cal: { title: "Calendar", desc: "Schedule, due dates, and daily timeline." },
    hab: { title: "Habits", desc: "Recurring routines and 66-day cycles." },
    tasks: { title: "Tasks", desc: "One-off actions, steps, and deadlines." },
    goals: { title: "Goals", desc: "Outcomes broken into measurable objectives." },
    promises: { title: "Promises", desc: "Time-bound commitments with clear stakes." },
};

const PLAN_SINGULAR = Object.freeze({
    hab: "Habit",
    tasks: "Task",
    goals: "Goal",
    promises: "Promise",
});

function syncPlanHeaderTitle() {
    if (typeof document === "undefined") { return; }
    const h1 = document.querySelector(".hdr-brand h1");
    if (!h1) { return; }
    let title = "Life OS";
    if (planSearchState.showSettings) {
        title = "Settings";
    } else if (planDetail.tab && planDetail.id) {
        title = PLAN_SINGULAR[planDetail.tab] || "Item";
    } else if (planTab !== "overview") {
        title = PLAN_PAGE_META[planTab]?.title || "Life OS";
    }
    if (h1.textContent !== title) { h1.textContent = title; }
}

function planHero({ overdueBadge, todaySummary }) {
    if (planTab !== "overview") {
        const meta = PLAN_PAGE_META[planTab] || PLAN_PAGE_META.cal;
        const tplBtn = planTab === "hab"
            ? html`<button type="button" class="btn-ghost" data-habmanage aria-expanded="${String(!!ui.habManage)}">${ui.habManage ? "Done" : "Templates"}</button>`
            : "";
        return html`
          <div class="los-sh-top">
            <button type="button" class="btn-ghost" data-ptab="overview" aria-label="Back to Plan overview">← Plan</button>
            <div class="los-sh-actions">
              ${tplBtn}
              ${planPrimaryAction(planTab)}
            </div>
          </div>
          <p class="meta" style="margin:0">${meta.desc}</p>`;
    }
    return html`
      <div class="los-card los-section-header">
        <div class="los-sh-top">
          <div class="row wrap" style="gap:8px;align-items:center;min-width:0">
            <h2 class="los-sh-title">Plan</h2>
            ${overdueBadge}
          </div>
          <div class="los-sh-actions">
            <button type="button" class="btn-ghost" data-chat-coach aria-label="Ask Coach to plan">✨ Coach</button>
            <button type="button" class="btn-ghost" data-plan-toggle-settings aria-label="Plan Settings">Settings</button>
            ${planPrimaryAction("overview")}
          </div>
        </div>
        <p class="meta" style="margin:0">${todaySummary}</p>
      </div>`;
}

export function planView() {
    syncPlanHeaderTitle();
    if (planSearchState.showSettings) {
        return planSettingsView();
    }
    if (planDetail.tab && planDetail.id) { return planDetailView(planDetail); }
    if (isSimpleScreen(state.settings, "plan")) { return simplePlanView(); }
    const today = TODAY();
    const agendaItems = upcomingAgendaItems({
        tasks: state.tasks,
        goals: gl(),
        promises: state.promises,
    });
    const overdueTabs = [...new Set(agendaItems.filter(it => it.due < today).map(it => it.tab))];
    const overdueTab = overdueTabs.length === 1 ? overdueTabs[0] : "cal";
    const counts = unifiedPlanCounts({
        habits: state.habits,
        tasks: state.tasks,
        goals: gl(),
        promises: state.promises,
        today,
    });
    const overdueBadge = counts.overdue > 0
        ? html`<button type="button" class="los-badge los-badge-warn los-plan-overdue-btn" data-ptab="${overdueTab}"><b>${counts.overdue}</b> overdue</button>`
        : "";
    const dueTodayTasks = (state.tasks || []).filter(t => t && t.status === "open" && isoDateOf(t.dueAt) === today);
    const estTodayMins = dueTodayTasks.reduce((s, t) => s + (Number(t.estMinutes) || 0), 0);
    const todayDueCount = agendaItems.filter(it => it.due === today).length;
    const todaySummary = todayDueCount
        ? `${todayDueCount} due today${estTodayMins ? ` · ~${estTodayMins} min planned` : ""} across habits, tasks, goals, and promises.`
        : "Habits, tasks, goals, and promises in one place.";
    const query = planSearchState.query.trim();
    const header = planHero({ overdueBadge, todaySummary });
    const vm = getPlanViewMode();
    const body = {
        overview: () => planOverviewView({ counts, agendaItems, today }),
        cal: () => calView(),
        hab: () => habitsScreen({ viewMode: vm, showHeader: false }),
        tasks: () => tasksSection({ viewMode: vm, showHeader: false, showStatusFilter: true }),
        goals: () => goalsView({ viewMode: vm, showHeaderAction: false }),
        promises: () => promisesCard(undefined, { viewMode: vm }),
    }[planTab] || (() => planOverviewView({ counts, agendaItems, today }));
    const showViewToggle = Boolean(query) || (planTab !== "cal" && planTab !== "overview");
    return html`<div class="los-section-header">${header}${planSearchBar(showViewToggle)}${query ? planSearchResults(query) : body()}</div>`;
}
function badgeSummaryStats() {
    const st = badgeState();
    const m = metrics();
    const earned = st.filter(b => b.ok || state.badges[b.id]).length;
    const total = st.length;
    const xp = m.total * 10 + earned * 50;
    let lv = 1;
    while (xp >= 100 * lv * lv) { lv++; }
    const lo = 100 * (lv - 1) * (lv - 1);
    const hi = 100 * lv * lv;
    const pctLv = hi > lo ? Math.round(((xp - lo) / (hi - lo)) * 100) : 100;
    return { earned, total, xp, lv, toNext: Math.max(0, hi - xp), pctLv };
}

function insightsMilestonesCard(bs) {
    return html`
      <section class="los-card los-plan-card" aria-label="Milestones and Badges">
        <div class="los-plan-card-head">
          <div class="row wrap" style="gap:8px;align-items:center">
            <b>Milestones &amp; Badges</b>
            <span class="los-badge los-badge-active" style="font-variant-numeric:tabular-nums">Level ${bs.lv}</span>
          </div>
          <button type="button" class="btn-ghost" data-itab="badges">View all →</button>
        </div>
        <div class="los-bar"><div class="los-bar-fill" style="width:${bs.pctLv}%"></div></div>
        <div class="row wrap meta" style="justify-content:space-between;gap:8px;font-variant-numeric:tabular-nums">
          <span>${bs.earned} of ${bs.total} badges earned</span>
          <span>${bs.xp} XP · ${bs.toNext} XP to Level ${bs.lv + 1}</span>
        </div>
      </section>`;
}

export function insightsView() {
    const bs = badgeSummaryStats();
    const hero = html`
      <div class="los-card los-section-header">
        <div class="los-sh-top">
          <h2 class="los-sh-title">Insights</h2>
          <div class="los-sh-actions">
            <button type="button" class="btn-ghost" data-chat-coach aria-label="Ask Coach about your trends">✨ Coach</button>
          </div>
        </div>
        <p class="meta" style="margin:0;font-variant-numeric:tabular-nums">Level ${bs.lv} · ${bs.earned}/${bs.total} badges · completion trends and patterns.</p>
      </div>`;
    const tabs = segmentedTabs({
        tabs: [
            { id: "rep", label: "Reports" },
            { id: "badges", label: `Badges (${bs.earned}/${bs.total})` },
        ],
        activeId: insTab,
        attr: "data-itab",
        label: "Insights sections",
    });
    const body = {
        rep: () => html`${wrappedReviewsCard()}${loadReportsView()}${overlapBlock()}${insightsMilestonesCard(bs)}`,
        badges: badgesView,
    }[insTab] || loadReportsView;
    return html`<div class="los-section-header">${hero}${tabs}${body()}</div>`;
}
/* Which bottom-bar button a view belongs to. */
export const barOf = v => ({ home: "home", day: "home", cal: "plan", hab: "plan", tasks: "plan", goals: "plan", promises: "plan", plan: "plan", discover: "discover", rep: "insights", badges: "insights", insights: "insights", guide: "guide", palace: "palace" })[v] || "";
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
    document.addEventListener("keydown", e => {
        if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || ui.view !== "plan") { return; }
        const tag = e.target?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) { return; }
        const input = document.getElementById("plan-search");
        if (input) {
            e.preventDefault();
            input.focus();
        }
    });
}
onAction("data-plan-toggle-settings", () => {
    planSearchState.showSettings = !planSearchState.showSettings;
    if (planSearchState.showSettings) { planDetail = { tab: "", id: "" }; }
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
    if (planTab === "hab" && !planSearchState.query.trim()) {
        setHabitsViewMode(mode);
    }
    render();
});
onAction("data-plan-add-kind", el => {
    const kind = el.dataset.planAddKind || "task";
    openPlanCreator({ kind, step: 2 });
});
onAction("data-plan-agenda-toggle", () => {
    planSearchState.agendaExpanded = !planSearchState.agendaExpanded;
    render();
});
export function openPlanDetail(tab, id) {
    if (!["hab", "tasks", "goals", "promises"].includes(tab) || !id) { return; }
    planTab = tab;
    planDetail = { tab, id };
    ui.editing = null;
    ui.gOpen = null;
    ui.gObjNew = null;
    ui.gObjEdit = null;
    ui.gArm = null;
    planSearchState.showSettings = false;
    ui.exploreHome = false;
    navigateTo("plan");
}
export function closePlanDetail(fallbackTab = "") {
    const nextTab = fallbackTab || planDetail.tab || planTab;
    if (["overview", "cal", "hab", "tasks", "goals", "promises"].includes(nextTab)) {
        planTab = nextTab;
    }
    planDetail = { tab: "", id: "" };
    ui.editing = null;
    navigateTo("plan");
}
setOnTaskDeleted(id => {
    if (planDetail.tab === "tasks" && planDetail.id === id) {
        planTab = "tasks";
        planDetail = { tab: "", id: "" };
        ui.editing = null;
    }
});
export function openPlanTab(tab, itemId = "") {
    if (["overview", "cal", "hab", "tasks", "goals", "promises"].includes(tab)) {
        planTab = tab;
    }
    if (itemId && ["hab", "tasks", "goals", "promises"].includes(tab)) {
        if (tab === "hab") {
            const h = (state.habits || []).find(x => x && x.id === itemId);
            if (h) { setHabitStatusFilter((h.archived || h.arch) ? "archived" : "active"); }
        } else if (tab === "goals") {
            const g = gl().find(x => x && x.id === itemId);
            if (g) { setGoalStatusFilter(g.status || "active"); }
        } else if (tab === "tasks") {
            const t = (state.tasks || []).find(x => x && x.id === itemId);
            if (t) { setTaskStatusFilter(t.status || "open"); }
            openSec[`tsk_${itemId}`] = true;
        } else if (tab === "promises") {
            const p = (state.promises || []).find(x => x && x.id === itemId);
            if (p) { setPromiseStatusFilter(p.status || "active"); }
        }
        planSearchState.query = "";
        planSearchState.scope = "all";
        openPlanDetail(tab, itemId);
        return;
    }
    planDetail = { tab: "", id: "" };
    planSearchState.query = "";
    planSearchState.scope = "all";
    planSearchState.showSettings = false;
    ui.exploreHome = false;
    navigateTo("plan");
}
export function openInsightsTab(tab) {
    if (["rep", "badges"].includes(tab)) {
        insTab = tab;
    }
    ui.exploreHome = false;
    navigateTo("insights");
}
onAction("data-plan-detail", el => {
    openPlanDetail(el.dataset.planDetail, el.dataset.planItem || "");
});
onAction("data-plan-detail-back", el => {
    closePlanDetail(el.dataset.planDetailBack || "");
});
onAction("data-plan-jump", el => {
    openPlanTab(el.dataset.planJump, el.dataset.planItem || "");
});
onAction("data-plan-new", el => {
    const tabToKind = { hab: "habit", tasks: "task", goals: "goal", promises: "promise" };
    const kind = el.dataset.planNew || tabToKind[planTab] || "task";
    openPlanCreator({ kind, step: 1 });
});
onAction("data-goal-add-task", el => {
    openPlanCreator({ kind: "task", step: 2, defaultGoalId: el.dataset.goalAddTask || "" });
});
onAction("data-cal-add-plan", el => {
    openPlanCreator({ kind: "task", step: 2, defaultDue: el.dataset.calAddPlan || "" });
});
onAction("data-first-habit", () => {
    planTab = "hab";
    planDetail = { tab: "", id: "" };
    ui.showNew = false;
    ui.habManage = "";
    ui.reorder = false;
    planSearchState.showSettings = false;
    planSearchState.query = "";
    planSearchState.scope = "all";
    navigateTo("plan");
    openPlanCreator({ kind: "habit", step: 2 });
});
onAction("data-ptab", el => {
    planTab = el.dataset.ptab;
    planDetail = { tab: "", id: "" };
    planSearchState.query = "";
    planSearchState.scope = "all";
    navigateTo("plan");
});
onAction("data-itab", el => { insTab = el.dataset.itab; render(); });
