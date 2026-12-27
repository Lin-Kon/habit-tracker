import { STATE_VERSION, state, ui } from "#domain/state.js";
import { gl } from "#domain/goals-logic.js";
import { ICONS } from "#domain/habits.js";
import { unifiedPlanCounts } from "#domain/plan-agenda.js";
import { TODAY } from "#domain/time-math.js";
import { getAdmin } from "#application/ports.js";
import { setPalacePref, setPlanPref } from "#application/settings-commands.js";
import { segmentedTabs } from "#ui/kit/segmented-tabs.js";
import { html } from "#ui/kit/template.js";
import { onAction, onChange, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { getMaxPalaces } from "./palace-state.js";

/* view-admin.js: Developer Admin Console & Monitoring Center (lazy-loaded).
   Maintained by the app developer (not end-user settings): centralizes app limits,
   guardrails, built-in template/SVG catalog status, user usage monitoring, and runtime diagnostics.
   Before real auth exists, it runs behind a local dev-mode gate (?admin=1 or toggle). */

const ADMIN_TABS = [
    { id: "limits", label: "Limits" },
    { id: "assets", label: "Templates" },
    { id: "users", label: "Users" },
    { id: "system", label: "System" },
];
let adminTab = "limits";
let adminBound = false;

export function bindAdminView() {
    if (adminBound) { return; }
    adminBound = true;

    onAction("data-admin-enable", () => {
        getAdmin().setAdminDevMode(true);
        toast("Local dev admin mode enabled.", false, { tone: "ok", duration: 1800 });
        render();
    });

    onAction("data-admin-disable", () => {
        getAdmin().setAdminDevMode(false);
        toast("Local dev admin mode disabled.", false, { tone: "info", duration: 1800 });
        render();
    });

    onAction("data-admin-back-home", () => {
        ui.view = "home";
        render();
    });

    onAction("data-admin-tab", el => {
        const next = el.dataset.adminTab;
        if (ADMIN_TABS.some(t => t.id === next)) {
            adminTab = next;
            render();
        }
    });

    onChange("data-admin-pref", el => {
        const key = el.dataset.adminPref;
        if (key === "maxPalaces") {
            setPalacePref("maxPalaces", el.value);
            toast(`Max palaces set to ${el.value}.`, false, { tone: "ok", duration: 1600 });
            render();
        } else if (key === "statusDropdownThreshold") {
            setPlanPref("statusDropdownThreshold", el.value);
            toast(`Status dropdown threshold set to ${el.value}.`, false, { tone: "ok", duration: 1600 });
            render();
        } else if (key === "agendaPreviewLimit") {
            setPlanPref("agendaPreviewLimit", el.value);
            toast(`Upcoming agenda limit set to ${el.value}.`, false, { tone: "ok", duration: 1600 });
            render();
        }
    });
}

function adminLimitsCard(palaceCount, maxPalaces) {
    const planPrefs = state.settings?.planPrefs || {};
    const statusThreshold = Number(planPrefs.statusDropdownThreshold) || 5;
    const agendaLimit = Number(planPrefs.agendaPreviewLimit) || 4;
    return html`
      <div class="los-card">
        <div class="los-pref-copy">
          <b>Limits & Guardrails</b>
          <small>Developer-configured caps and display thresholds applied across the app</small>
        </div>
        <div class="los-prefs-panel">
          <label class="los-pref-row">
            <span class="los-pref-copy"><b>Max palaces per user</b><small style="font-variant-numeric:tabular-nums">Enforced by palace/create and palace/importPack (current: ${palaceCount}/${maxPalaces}).</small></span>
            <select data-admin-pref="maxPalaces" aria-label="Maximum number of palaces">
              <option value="3"${maxPalaces === 3 ? " selected" : ""}>3 palaces (default)</option>
              <option value="5"${maxPalaces === 5 ? " selected" : ""}>5 palaces</option>
              <option value="10"${maxPalaces === 10 ? " selected" : ""}>10 palaces</option>
            </select>
          </label>
          <label class="los-pref-row">
            <span class="los-pref-copy"><b>Status filter dropdown threshold</b><small>Switch inline status buttons to a dropdown when option count exceeds this number</small></span>
            <select data-admin-pref="statusDropdownThreshold" aria-label="Status filter dropdown threshold">
              ${[3, 4, 5, 6, 8].map(n => html`<option value="${n}"${statusThreshold === n ? " selected" : ""}>${n} options${n === 5 ? " (default)" : ""}</option>`)}
            </select>
          </label>
          <label class="los-pref-row">
            <span class="los-pref-copy"><b>Upcoming agenda preview limit</b><small>Maximum deadlines shown in the Calendar agenda strip</small></span>
            <select data-admin-pref="agendaPreviewLimit" aria-label="Upcoming agenda preview limit">
              ${[3, 4, 6, 8].map(n => html`<option value="${n}"${agendaLimit === n ? " selected" : ""}>${n} items${n === 4 ? " (default)" : ""}</option>`)}
            </select>
          </label>
        </div>
      </div>`;
}

function adminCatalogCard() {
    const iconCount = Array.isArray(ICONS) ? ICONS.length : 0;
    const rows = [
        ["Habit icon catalog", "Built-in picker icons (repo-managed)", `${iconCount} icons`],
        ["SVG & template packs", "Upload/edit UI planned with backend CMS", "Read-only (local)"],
    ];
    return html`
      <div class="los-card">
        <div class="los-pref-copy">
          <b>Templates & Assets</b>
          <small>Developer-managed catalogs (SVGs, templates, and shared assets)</small>
        </div>
        <div class="los-prefs-panel">
          ${rows.map(([title, sub, val]) => html`
            <div class="los-pref-row">
              <span class="los-pref-copy"><b>${title}</b><small>${sub}</small></span>
              <span style="font-variant-numeric:tabular-nums">${val}</span>
            </div>`)}
        </div>
      </div>`;
}

function adminUsersCard(palaceCount, maxPalaces) {
    const habits = state.habits || [];
    const tasks = state.tasks || [];
    const goals = gl();
    const promises = state.promises || [];
    const counts = unifiedPlanCounts({ habits, tasks, goals, promises, today: TODAY() });
    const users = [
        {
            name: state.profile?.name || "Local user",
            scope: "This device",
            palaces: `${palaceCount}/${maxPalaces}`,
            habits: `${counts.habits}/${habits.length}`,
            tasks: `${counts.tasks}/${tasks.length}`,
            goals: `${counts.goals}/${goals.length}`,
            promises: `${counts.promises}/${promises.length}`,
            overdue: counts.overdue,
        },
    ];
    return html`
      <div class="los-card">
        <div class="los-pref-copy">
          <b>Users & Usage</b>
          <small>Monitoring records created per user (local device only until multi-user auth ships)</small>
        </div>
        <ul class="los-list" style="margin:0">
          ${users.map(u => html`
            <li class="los-list-item" style="display:grid;gap:6px">
              <div class="row" style="justify-content:space-between;align-items:center;gap:8px">
                <b>${u.name}</b>
                <span class="los-badge">${u.scope}</span>
              </div>
              <div class="row wrap meta" style="gap:10px;font-variant-numeric:tabular-nums">
                <span>Palaces: <b>${u.palaces}</b></span>
                <span>Habits: <b>${u.habits}</b></span>
                <span>Tasks: <b>${u.tasks}</b></span>
                <span>Goals: <b>${u.goals}</b></span>
                <span>Promises: <b>${u.promises}</b></span>
                <span>Overdue: <b>${u.overdue}</b></span>
              </div>
            </li>`)}
        </ul>
      </div>`;
}

function adminSnapshotCard(maxPalaces) {
    const planPrefs = state.settings?.planPrefs || {};
    const statusThreshold = Number(planPrefs.statusDropdownThreshold) || 5;
    const agendaLimit = Number(planPrefs.agendaPreviewLimit) || 4;
    const rows = [
        ["State schema version", "Local storage data format version", `v${STATE_VERSION}`],
        ["Auth mode", "Production role claims not enabled yet", "Local dev gate"],
        ["Storage backend", "Client-side persistence layer", "IndexedDB / local fallback"],
        ["Memory palace cap", "Configured limit enforced per user", `${maxPalaces} max`],
        ["Status dropdown threshold", "Options before status filter collapses to select", `${statusThreshold} options`],
        ["Agenda preview limit", "Maximum items in Calendar upcoming strip", `${agendaLimit} items`],
    ];
    return html`
      <div class="los-card">
        <div class="los-pref-copy">
          <b>System Snapshot</b>
          <small>Read-only runtime, schema, and guardrail configuration</small>
        </div>
        <div class="los-prefs-panel">
          ${rows.map(([title, sub, val]) => html`
            <div class="los-pref-row">
              <span class="los-pref-copy"><b>${title}</b><small>${sub}</small></span>
              <span style="font-variant-numeric:tabular-nums">${val}</span>
            </div>`)}
        </div>
      </div>`;
}

export function adminView() {
    bindAdminView();
    if (!getAdmin().canAccessAdmin()) {
        return html`
          <section class="los-section-header" aria-label="Developer Admin Console">
            <div class="los-card los-section-header">
              <h2 class="los-sh-title">Developer Admin Console</h2>
              <p class="muted" style="margin:0">Developer-only monitoring center and control panel. Authentication is not enabled yet — use local dev mode to preview and adjust limits on this device.</p>
              <div class="row wrap" style="gap:8px">
                <button type="button" class="btn primary" data-admin-enable>Enable local dev admin</button>
                <button type="button" class="btn-ghost" data-admin-back-home>Back to Today</button>
              </div>
            </div>
          </section>`;
    }

    const palaceCount = (state.memoryPalaces || []).length;
    const maxPalaces = getMaxPalaces();

    const tabs = segmentedTabs({
        tabs: ADMIN_TABS,
        activeId: adminTab,
        attr: "data-admin-tab",
        label: "Developer admin sections",
    });
    const body = {
        limits: () => adminLimitsCard(palaceCount, maxPalaces),
        assets: () => adminCatalogCard(),
        users: () => adminUsersCard(palaceCount, maxPalaces),
        system: () => adminSnapshotCard(maxPalaces),
    }[adminTab] || (() => adminLimitsCard(palaceCount, maxPalaces));

    return html`
      <section class="los-section-header" aria-label="Developer Admin Console">
        <div class="los-card los-section-header">
          <div class="los-sh-top">
            <h2 class="los-sh-title">Developer Admin Console <span class="los-badge">Dev mode</span></h2>
            <div class="los-sh-actions">
              <button type="button" class="btn-ghost" data-admin-back-home>Home</button>
              <button type="button" class="btn-ghost" data-admin-disable>Lock</button>
            </div>
          </div>
          <p class="muted" style="margin:0">Internal monitoring center and developer panel for app-wide limits, templates/assets, and diagnostics. Not an end-user settings screen.</p>
        </div>
        ${tabs}
        <div role="tabpanel" aria-label="${ADMIN_TABS.find(t => t.id === adminTab)?.label || "Admin section"}">${body()}</div>
      </section>`;
}
