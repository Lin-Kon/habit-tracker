import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { planStatusCounts } from "#domain/plan-agenda.js";
import { state } from "#domain/state.js";
import { dispatch } from "#application/dispatcher.js";
import { burstConfetti } from "#ui/kit/celebrate.js";
import { itemCard, itemGrid } from "#ui/kit/item-grid.js";
import { paginationBar } from "#ui/kit/pagination.js";
import { html } from "#ui/kit/template.js";
import { onAction, onChange, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { openPlanCreator } from "./plan-creator.js";
import { planStatusBadge, planStatusBar } from "./plan-fields.js";
import { planIcon } from "./plan-icons.js";

/* promises-card.js: Unified Promises list/card collection matching Habits, Tasks, and Goals.
   No outer wrapper card; uses planStatusBar + itemGrid/itemCard directly inside Plan. */
const PROMISE_STATUS_OPTIONS = [
    ["active", "Active"],
    ["kept", "Kept"],
    ["forgiven", "Forgiven"],
    ["missed", "Missed"],
    ["cancelled", "Cancelled"],
    ["archived", "Archived"],
    ["all", "All"],
];
const PROMISE_STATUS_KEYS = ["active", "kept", "forgiven", "missed", "cancelled", "archived"];
const PROMISE_STATUS_META = {
    active: ["Active", "active"],
    kept: ["Kept", "active"],
    forgiven: ["Forgiven", ""],
    missed: ["Missed", "warn"],
    cancelled: ["Cancelled", ""],
    archived: ["Archived", ""],
};

let promiseStatusFilter = "active";
let promiseFilter = "all";

export function setPromiseStatusFilter(status) {
    promiseStatusFilter = PROMISE_STATUS_KEYS.includes(status) || status === "all" ? status : "active";
}

function reportResult(res, okMsg) {
    if (res && res.ok) {
        if (okMsg) { toast(okMsg, false, { tone: "ok" }); }
    } else if (res && res.error) {
        toast(res.error, false, { tone: "err" });
    }
}

function promiseRow(p, vm, viewMode) {
    const status = p.status || "active";
    const [statusLabel, statusTone] = PROMISE_STATUS_META[status] || [status, ""];
    const progress = Number(p.progress || 0);
    const target = Math.max(1, Number(p.target || 1));
    const pct = Math.min(100, Math.round((progress / target) * 100));
    const cLabel = p.consequenceType === "timer_freeze" ? "1d timer freeze" : "7d habit cooldown";
    const isActive = status === "active";

    let meta = `${progress}/${target} completed`;
    if (isActive) {
        const ms = p.endDate && vm.today ? new Date(p.endDate + "T00:00:00Z") - new Date(vm.today + "T00:00:00Z") : null;
        const rem = ms === null ? null : Math.ceil(ms / 86400000);
        const remLabel = rem === null ? `due ${p.endDate}` : rem <= 0 ? "due today" : `${rem}d left`;
        meta = `${progress}/${target} · ${remLabel} · ${cLabel}`;
    } else if (p.endDate) {
        meta = `${progress}/${target} · ended ${p.endDate} · ${cLabel}`;
    }

    const isFull = progress >= target;
    const loggedToday = Number(p.periodDays || 1) > 1 && target <= Number(p.periodDays || 1) && p.lastLoggedDate === vm.today;
    const logDisabled = isFull || loggedToday;
    const logLabel = isFull ? "Full" : loggedToday ? "Logged today" : "+1 Log";

    const actions = isActive
        ? html`<button type="button" class="btn-ghost" data-los-log-promise="${p.id}"${logDisabled ? " disabled" : ""}>${logLabel}</button>`
        : "";

    return itemCard({
        viewMode,
        title: html`${planIcon("promises")}${p.title}`,
        badge: status !== "active" ? planStatusBadge(statusLabel, statusTone) : planStatusBadge(`${progress}/${target}`, ""),
        description: meta,
        hitAttrs: `data-plan-detail="promises" data-plan-item="${p.id}"`,
        ariaLabel: `Open promise ${p.title}`,
        extra: html`<div class="los-bar"><div class="los-bar-fill" style="width:${pct}%"></div></div>`,
        actions,
    });
}

export function promisesCard(vm = buildLifeOsViewModel(), { viewMode = "list" } = {}) {
    const allPromises = (Array.isArray(state.promises) ? state.promises : []).filter(Boolean);
    const counts = planStatusCounts(allPromises, p => p.status || "active", PROMISE_STATUS_KEYS);

    const filteredByStatus = promiseStatusFilter === "all"
        ? allPromises
        : allPromises.filter(p => (p.status || "active") === promiseStatusFilter);
    const filtered = promiseFilter === "all"
        ? filteredByStatus
        : filteredByStatus.filter(p => p.consequenceType === promiseFilter);

    const cooldownNotice = (vm.habitCooldownActive || vm.timerFreezeActive)
        ? html`<div class="row wrap" style="gap:6px;margin-bottom:8px">
            ${vm.habitCooldownActive ? planStatusBadge("Habit cooldown active", "warn") : ""}
            ${vm.timerFreezeActive ? planStatusBadge("Timer freeze active", "warn") : ""}
          </div>`
        : "";

    const consequenceSelect = allPromises.length > 0
        ? html`<select data-los-pfilter-sel aria-label="Filter by consequence" style="width:auto">
            <option value="all"${promiseFilter === "all" ? " selected" : ""}>All consequences</option>
            <option value="habit_cooldown"${promiseFilter === "habit_cooldown" ? " selected" : ""}>Cooldown</option>
            <option value="timer_freeze"${promiseFilter === "timer_freeze" ? " selected" : ""}>Timer freeze</option>
          </select>`
        : "";

    const statusBar = planStatusBar({
        options: PROMISE_STATUS_OPTIONS.filter(([v]) => v === "active" || v === "all" || counts[v] > 0 || promiseStatusFilter === v),
        active: promiseStatusFilter,
        attr: "data-los-pstatus",
        counts,
        label: "Filter promises by status",
        extra: consequenceSelect,
    });

    const total = filtered.length;
    const effSize = promisePageSize > 0 ? promisePageSize : Math.max(1, total);
    const totalPages = Math.max(1, Math.ceil(total / effSize));
    promisePage = Math.max(1, Math.min(totalPages, promisePage));
    const start = (promisePage - 1) * effSize;
    const pagePromises = promisePageSize > 0 ? filtered.slice(start, start + effSize) : filtered;
    const pager = paginationBar({
        page: promisePage,
        totalPages,
        total,
        summary: total ? `${start + 1}–${Math.min(total, start + pagePromises.length)} of ${total}` : "",
        attr: "data-los-ppage",
        label: "Promises pagination",
        pageSize: promisePageSize,
        pageSizeOptions: PROMISE_PAGE_OPTIONS,
        pageSizeAttr: "data-los-ppage-size",
        pageSizeLabel: "Promises per page",
    });

    const emptyMsg = allPromises.length === 0
        ? html`No promises yet. <button type="button" class="link-btn" data-los-promise-new-toggle>Create your first promise</button>`
        : `No ${promiseStatusFilter === "all" ? "" : promiseStatusFilter + " "}promises match this filter.`;

    return html`
      <section aria-label="Evidence-Gated Promises">
        ${cooldownNotice}
        ${statusBar}
        ${pagePromises.length === 0
            ? html`<p class="empty">${emptyMsg}</p>`
            : html`${itemGrid({ viewMode, items: pagePromises.map(p => promiseRow(p, vm, viewMode)) })}${pager}`}
      </section>`;
}

let promisePage = 1;
let promisePageSize = 10;
const PROMISE_PAGE_OPTIONS = [10, 20, 50, { value: 0, label: "All" }];

onAction("data-los-ppage", el => {
    promisePage = Math.max(1, Number(el.dataset.losPpage) || 1);
    render();
});

onChange("data-los-ppage-size", el => {
    promisePageSize = Number(el.value);
    promisePage = 1;
    render();
});

onAction("data-los-log-promise", el => {
    const vm = buildLifeOsViewModel();
    const res = dispatch("promises/progress", {
        id: el.dataset.losLogPromise,
        delta: 1,
        today: vm.today,
    });
    const p = res?.promise;
    const reached = p && p.progress >= p.target;
    if (res?.ok && reached) {
        burstConfetti(el, { intensity: "normal" });
    }
    const msg = reached
        ? `Target reached (${p.progress}/${p.target})! Click Complete to finish.`
        : `Progress logged (${p?.progress ?? "?"}/${p?.target ?? "?"})`;
    reportResult(res, msg);
});

onAction("data-los-eval-promise", el => {
    const vm = buildLifeOsViewModel();
    const res = dispatch("promises/evaluate", {
        id: el.dataset.losEvalPromise,
        today: vm.today,
        context: vm.activeShock,
    });
    if (res?.ok && res?.promise?.status === "kept") {
        burstConfetti(el, { intensity: "milestone" });
    }
    reportResult(res, res.message || "Promise evaluated");
});

onAction("data-los-cancel-promise", el => {
    const res = dispatch("promises/cancel", { id: el.dataset.losCancelPromise });
    reportResult(res, "Promise cancelled.");
    if (res?.ok) { render(); }
});

onAction("data-los-arch-promise", el => {
    const res = dispatch("promises/archive", { id: el.dataset.losArchPromise });
    reportResult(res, "Promise archived.");
    if (res?.ok) { render(); }
});

onAction("data-los-pstatus", el => {
    promiseStatusFilter = el.dataset.losPstatus || "active";
    render();
});

onAction("data-los-pfilter", el => {
    promiseFilter = el.dataset.losPfilter || "all";
    render();
});

onAction("data-los-promise-new-toggle", () => {
    openPlanCreator({ kind: "promise", step: 2 });
});

if (typeof document !== "undefined" && !document.documentElement.dataset.promiseFilterBound) {
    document.documentElement.dataset.promiseFilterBound = "1";
    document.addEventListener("change", e => {
        const el = e.target;
        if (!el || !el.dataset) { return; }
        if (el.dataset.losPfilterSel !== undefined) {
            promiseFilter = el.value || "all";
            render();
        } else if (el.dataset.planStatusSel === "data-los-pstatus") {
            promiseStatusFilter = el.value || "active";
            render();
        }
    });
}
