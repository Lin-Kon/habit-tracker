import { STATE_VERSION, state } from "#domain/state.js";
import { navigateTo } from "#ui/kit/nav.js";
import { gl } from "#domain/goals-logic.js";
import { ICONS } from "#domain/habits.js";
import {
    PLAN_LIMIT_DEFAULTS,
    PLAN_LIMIT_OPTIONS,
    RETENTION_DAY_OPTIONS,
    findExpiredRecords,
    normalizePlanPrefs,
    unifiedPlanCounts,
} from "#domain/plan-agenda.js";
import {
    CATALOG_STATUSES,
    CATALOG_TYPES,
    catalogTypeMeta,
    normalizeDiscoverCatalog,
} from "#domain/discover-catalog.js";
import {
    ALLOWED_MAX_CATALOG_PER_TYPE,
    ALLOWED_MAX_SHELVES,
    ALLOWED_MAX_ZONES_PER_PALACE,
} from "#domain/memory-palace.js";
import { TODAY } from "#domain/time-math.js";
import { getAdmin } from "#application/ports.js";
import {
    addDiscoverCatalogItem,
    getDiscoverShelfCap,
    getDiscoverTypeCap,
    getPalaceZoneCap,
    pruneExpiredRecords,
    removeDiscoverCatalogItem,
    resetDiscoverCatalog,
    setDiscoverTypeCap,
    setPalacePref,
    setPlanPref,
    updateDiscoverCatalogItem,
} from "#application/settings-commands.js";
import { segmentedTabs } from "#ui/kit/segmented-tabs.js";
import { html } from "#ui/kit/template.js";
import { onAction, onChange, onSubmit, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { getMaxPalaces } from "./palace-state.js";

/* view-admin.js: Developer Admin Console & Monitoring Center (lazy-loaded).
   Maintained by the app developer (not end-user settings): centralizes app limits,
   guardrails, retention policy defaults, built-in template/SVG catalog status,
   user usage monitoring, and runtime diagnostics.
   Before real auth exists, it runs behind a local dev-mode gate (?admin=1 or toggle). */

const ADMIN_TABS = [
    { id: "limits", label: "Limits" },
    { id: "assets", label: "Templates" },
    { id: "users", label: "Users" },
    { id: "system", label: "System" },
];
let adminTab = "limits";
let adminBound = false;
let confirmPruneArmed = false;

const ADMIN_PREF_LABELS = {
    maxActiveHabits: "Max active habits",
    maxActiveGoals: "Max active goals",
    maxOpenTasks: "Max open tasks",
    maxActivePromises: "Max active promises",
    statusDropdownThreshold: "Status filter dropdown threshold",
    agendaPreviewLimit: "Upcoming agenda preview limit",
    retentionNoiseDays: "Notifications & adjustment log retention",
    retentionClosedDays: "Closed tasks & promises retention",
};

const formatCap = n => (n && n > 0 ? String(n) : "Unlimited");
const formatRetention = days => {
    if (!days || days <= 0) { return "Never"; }
    if (days === 30) { return "1 month (30d)"; }
    if (days === 90) { return "3 months (90d)"; }
    if (days === 180) { return "6 months (180d)"; }
    if (days === 365) { return "1 year (365d)"; }
    return `${days} days`;
};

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
        confirmPruneArmed = false;
        toast("Local dev admin mode disabled.", false, { tone: "info", duration: 1800 });
        render();
    });

    onAction("data-admin-back-home", () => {
        navigateTo("home");
    });

    onAction("data-admin-tab", el => {
        const next = el.dataset.adminTab;
        if (ADMIN_TABS.some(t => t.id === next)) {
            adminTab = next;
            confirmPruneArmed = false;
            render();
        }
    });

    onChange("data-admin-pref", el => {
        const key = el.dataset.adminPref;
        if (key === "maxPalaces") {
            setPalacePref("maxPalaces", el.value);
            toast(`Max palaces set to ${el.value}.`, false, { tone: "ok", duration: 1600 });
            render();
        } else if (key === "maxZonesPerPalace") {
            const res = setPalacePref("maxZonesPerPalace", el.value);
            toast(`Max zones per palace set to ${formatCap(res.value)}.`, false, { tone: "ok", duration: 1600 });
            render();
        } else if (key === "maxShelves") {
            const res = setPalacePref("maxShelves", el.value);
            toast(`Max shelves set to ${formatCap(res.value)}.`, false, { tone: "ok", duration: 1600 });
            render();
        } else if (Object.prototype.hasOwnProperty.call(PLAN_LIMIT_DEFAULTS, key)) {
            const res = setPlanPref(key, el.value);
            if (res?.ok) {
                confirmPruneArmed = false;
                const label = key.startsWith("retention")
                    ? formatRetention(res.value)
                    : formatCap(res.value);
                toast(`${ADMIN_PREF_LABELS[key] || key} set to ${label}.`, false, { tone: "ok", duration: 1600 });
                render();
            }
        }
    });

    onChange("data-admin-type-cap", el => {
        const typeId = el.dataset.adminTypeCap || "";
        if (!typeId) { return; }
        const res = setDiscoverTypeCap(typeId, el.value);
        if (res?.ok) {
            const label = catalogTypeMeta(typeId).label;
            toast(`Max ${label} set to ${formatCap(res.value)}.`, false, { tone: "ok", duration: 1600 });
            render();
        }
    });

    onAction("data-admin-prune", () => {
        if (!confirmPruneArmed) {
            confirmPruneArmed = true;
            render();
            return;
        }
        confirmPruneArmed = false;
        const res = pruneExpiredRecords(TODAY());
        if (res?.ok) {
            toast(
                res.total > 0
                    ? `Removed ${res.total} expired record${res.total === 1 ? "" : "s"}.`
                    : "No expired records to remove.",
                false,
                { tone: res.total > 0 ? "ok" : "info", duration: 2400 }
            );
            render();
        }
    });

    onAction("data-admin-prune-cancel", () => {
        confirmPruneArmed = false;
        render();
    });

    onSubmit("admin-cat-add-form", form => {
        const fd = new FormData(form);
        const res = addDiscoverCatalogItem({
            type: String(fd.get("type") || "book"),
            title: String(fd.get("title") || ""),
            creator: String(fd.get("creator") || ""),
            summary: String(fd.get("summary") || ""),
            tags: String(fd.get("tags") || ""),
            status: String(fd.get("status") || "planned"),
            progress: String(fd.get("progress") || ""),
            source: "admin",
        });
        if (res?.ok) {
            form.reset();
            toast(`Added “${res.item.title}” to Discover library.`, false, { tone: "ok", duration: 1800 });
            render();
        } else if (res?.error) {
            toast(res.error, false, { tone: "err" });
        }
    });

    onChange("data-admin-cat-status", el => {
        const id = el.dataset.adminCatStatus;
        if (id) {
            updateDiscoverCatalogItem(id, { status: el.value });
            render();
        }
    });

    onAction("data-admin-cat-del", el => {
        const id = el.dataset.adminCatDel;
        if (id) {
            removeDiscoverCatalogItem(id);
            toast("Removed catalog item.", false, { tone: "ok", duration: 1600 });
            render();
        }
    });

    onAction("data-admin-cat-reset", () => {
        const res = resetDiscoverCatalog();
        const count = res?.count || 0;
        toast(count ? `Seeded ${count} sample items in Discover library.` : "Discover library reset to sample items.", false, { tone: "ok", duration: 1800 });
        render();
    });
}

function capSelectRow({ prefKey, title, subtitle, value, unitLabel }) {
    const options = PLAN_LIMIT_OPTIONS[prefKey] || [];
    const def = PLAN_LIMIT_DEFAULTS[prefKey];
    return html`
      <label class="los-pref-row">
        <span class="los-pref-copy"><b>${title}</b><small style="font-variant-numeric:tabular-nums">${subtitle}</small></span>
        <select data-admin-pref="${prefKey}" aria-label="${title}">
          ${options.map(n => html`<option value="${n}"${value === n ? " selected" : ""}>${n === 0 ? "Unlimited" : `${n} ${unitLabel}`}${n === def ? " (default)" : ""}</option>`)}
        </select>
      </label>`;
}

function retentionSelectRow({ prefKey, title, subtitle, value }) {
    return html`
      <label class="los-pref-row">
        <span class="los-pref-copy"><b>${title}</b><small>${subtitle}</small></span>
        <select data-admin-pref="${prefKey}" aria-label="${title}">
          ${RETENTION_DAY_OPTIONS.map(d => html`<option value="${d}"${value === d ? " selected" : ""}>${formatRetention(d)}${d === 0 ? " (default)" : ""}</option>`)}
        </select>
      </label>`;
}

function adminPalaceCapsRows(palaceCount, maxPalaces) {
    return html`
            <label class="los-pref-row">
              <span class="los-pref-copy"><b>Max palaces per user</b><small style="font-variant-numeric:tabular-nums">Enforced by palace/create and palace/importPack (current: ${palaceCount}/${maxPalaces}).</small></span>
              <select data-admin-pref="maxPalaces" aria-label="Maximum number of palaces">
                <option value="3"${maxPalaces === 3 ? " selected" : ""}>3 palaces (default)</option>
                <option value="5"${maxPalaces === 5 ? " selected" : ""}>5 palaces</option>
                <option value="10"${maxPalaces === 10 ? " selected" : ""}>10 palaces</option>
              </select>
            </label>
            <label class="los-pref-row">
              <span class="los-pref-copy"><b>Max zones / rooms per palace</b><small style="font-variant-numeric:tabular-nums">Enforced when adding zones to any palace.</small></span>
              <select data-admin-pref="maxZonesPerPalace" aria-label="Maximum zones or rooms per palace">
                ${ALLOWED_MAX_ZONES_PER_PALACE.map(opt => html`<option value="${opt}"${getPalaceZoneCap() === opt ? " selected" : ""}>${opt === 0 ? "Unlimited" : `${opt} zones${opt === 12 ? " (default)" : ""}`}</option>`)}
              </select>
            </label>
            <label class="los-pref-row">
              <span class="los-pref-copy"><b>Max shelves in Home palace</b><small style="font-variant-numeric:tabular-nums">Enforced when creating new shelves in My Shelves.</small></span>
              <select data-admin-pref="maxShelves" aria-label="Maximum number of shelves">
                ${ALLOWED_MAX_SHELVES.map(opt => html`<option value="${opt}"${getDiscoverShelfCap() === opt ? " selected" : ""}>${opt === 0 ? "Unlimited" : `${opt} shelves${opt === 10 ? " (default)" : ""}`}</option>`)}
              </select>
            </label>`;
}

function adminCapsCard(counts, prefs, palaceCount, maxPalaces) {
    return html`
        <div class="los-card">
          <div class="los-pref-copy">
            <b>Active Plan &amp; Resource Caps</b>
            <small>Developer-configured limits and display thresholds across the app (archived/completed items do not count)</small>
          </div>
          <div class="los-prefs-panel">
            ${capSelectRow({
                prefKey: "maxActiveHabits",
                title: "Max active habits",
                subtitle: `Current active: ${counts.habits}/${formatCap(prefs.maxActiveHabits)}`,
                value: prefs.maxActiveHabits,
                unitLabel: "habits",
            })}
            ${capSelectRow({
                prefKey: "maxActiveGoals",
                title: "Max active goals",
                subtitle: `Current active: ${counts.goals}/${formatCap(prefs.maxActiveGoals)}`,
                value: prefs.maxActiveGoals,
                unitLabel: "goals",
            })}
            ${capSelectRow({
                prefKey: "maxOpenTasks",
                title: "Max open tasks",
                subtitle: `Current open: ${counts.tasks}/${formatCap(prefs.maxOpenTasks)}`,
                value: prefs.maxOpenTasks,
                unitLabel: "tasks",
            })}
            ${capSelectRow({
                prefKey: "maxActivePromises",
                title: "Max active promises",
                subtitle: `Current active: ${counts.promises}/${formatCap(prefs.maxActivePromises)}`,
                value: prefs.maxActivePromises,
                unitLabel: "promises",
            })}
            ${adminPalaceCapsRows(palaceCount, maxPalaces)}
            ${capSelectRow({
                prefKey: "statusDropdownThreshold",
                title: "Status filter dropdown threshold",
                subtitle: "Switch inline status buttons to a dropdown when option count exceeds this number",
                value: prefs.statusDropdownThreshold,
                unitLabel: "options",
            })}
            ${capSelectRow({
                prefKey: "agendaPreviewLimit",
                title: "Upcoming agenda preview limit",
                subtitle: "Maximum deadlines shown before expanding on the Plan overview strip",
                value: prefs.agendaPreviewLimit,
                unitLabel: "items",
            })}
          </div>
        </div>`;
}

function adminRetentionCard(prefs, preview) {
    const hasRetention = prefs.retentionNoiseDays > 0 || prefs.retentionClosedDays > 0;
    const previewSummary = hasRetention
        ? `Eligible now: ${preview.counts.notifications} notifications, ${preview.counts.adjLog} adj logs, ${preview.counts.completedTasks} closed tasks, ${preview.counts.closedPromises} closed promises.`
        : "Set a retention window above to preview eligible records. Daily habit logs, reflections, and palaces are never auto-deleted.";
    return html`
        <div class="los-card">
          <div class="los-pref-copy">
            <b>Data Retention &amp; Cleanup</b>
            <small>Explicit opt-in removal windows. Habit logs, reflections, and memory palaces are always preserved.</small>
          </div>
          <div class="los-prefs-panel">
            ${retentionSelectRow({
                prefKey: "retentionNoiseDays",
                title: "Notifications &amp; adjustment logs",
                subtitle: "Ephemeral history safe to prune after the selected window",
                value: prefs.retentionNoiseDays,
            })}
            ${retentionSelectRow({
                prefKey: "retentionClosedDays",
                title: "Completed/cancelled tasks &amp; closed promises",
                subtitle: "Only items finished before the cutoff date are eligible",
                value: prefs.retentionClosedDays,
            })}
            <div class="los-pref-row" style="align-items:flex-start;padding-top:4px">
              <span class="los-pref-copy">
                <b>Dry-run cleanup preview</b>
                <small style="font-variant-numeric:tabular-nums">${previewSummary}</small>
              </span>
              <div class="row" style="gap:6px;flex:none">
                ${confirmPruneArmed
                    ? html`
                        <button type="button" class="btn-ghost" data-admin-prune-cancel>Cancel</button>
                        <button type="button" class="btn btn-danger" data-admin-prune>Confirm remove (${preview.total})</button>`
                    : html`<button type="button" class="btn" data-admin-prune${preview.total > 0 ? "" : " disabled"}>Prune (${preview.total})</button>`}
              </div>
            </div>
          </div>
        </div>`;
}

function adminLibraryCapsCard() {
    const catalog = normalizeDiscoverCatalog(state.settings?.discoverCatalog);
    return html`
        <div class="los-card">
          <div class="los-pref-copy">
            <b>Library Category Caps</b>
            <small>Maximum number of items allowed per Discover Library category (enforced when adding new items)</small>
          </div>
          <div class="los-prefs-panel">
            ${CATALOG_TYPES.map(t => {
                const count = catalog.filter(it => it.type === t.id).length;
                const cap = getDiscoverTypeCap(t.id);
                return html`
                  <label class="los-pref-row">
                    <span class="los-pref-copy"><b>${t.label}</b><small style="font-variant-numeric:tabular-nums">Current: ${count}/${formatCap(cap)}</small></span>
                    <select data-admin-type-cap="${t.id}" aria-label="Maximum number of ${t.label}">
                      ${ALLOWED_MAX_CATALOG_PER_TYPE.map(opt => html`<option value="${opt}"${cap === opt ? " selected" : ""}>${opt === 0 ? "Unlimited (default)" : `${opt} items`}</option>`)}
                    </select>
                  </label>`;
            })}
          </div>
        </div>`;
}

function adminLimitsCard(palaceCount, maxPalaces) {
    const prefs = normalizePlanPrefs(state.settings?.planPrefs);
    const today = TODAY();
    const counts = unifiedPlanCounts({
        habits: state.habits,
        tasks: state.tasks,
        goals: gl(),
        promises: state.promises,
        today,
    });
    const preview = findExpiredRecords(state, prefs, today);
    return html`
      <div class="los-section-header">
        ${adminCapsCard(counts, prefs, palaceCount, maxPalaces)}
        ${adminLibraryCapsCard()}
        ${adminRetentionCard(prefs, preview)}
      </div>`;
}

function adminCatalogCard() {
    const iconCount = Array.isArray(ICONS) ? ICONS.length : 0;
    const catalog = normalizeDiscoverCatalog(state.settings?.discoverCatalog);
    const rows = [
        ["Habit icon catalog", "Built-in picker icons (repo-managed)", `${iconCount} icons`],
        ["Discover library catalog", "Sample books, movies, shows, songs, hobbies, techniques & wiki", `${catalog.length} items`],
        ["SVG & template packs", "Upload/edit UI planned with backend CMS", "Read-only (local)"],
    ];
    return html`
      <div class="los-section-header">
        <div class="los-card">
          <div class="los-pref-copy">
            <b>Templates &amp; Assets</b>
            <small>Developer-managed catalogs (SVGs, templates, and shared assets)</small>
          </div>
          <div class="los-prefs-panel">
            ${rows.map(([title, sub, val]) => html`
              <div class="los-pref-row">
                <span class="los-pref-copy"><b>${title}</b><small>${sub}</small></span>
                <span style="font-variant-numeric:tabular-nums">${val}</span>
              </div>`)}
          </div>
        </div>
        <div class="los-card">
          <div class="los-sh-top">
            <div class="los-pref-copy">
              <b>Discover Library (Dev Seeder)</b>
              <small>Seed and edit books, movies, shows, songs, hobbies, techniques, and wiki items before external APIs ship.</small>
            </div>
            <button type="button" class="btn-ghost" data-admin-cat-reset>Reset samples</button>
          </div>
          <form id="admin-cat-add-form" class="los-form-panel" style="display:grid;gap:8px;margin-top:8px">
            <div class="row wrap" style="gap:6px">
              <select name="type" aria-label="Catalog item type">
                ${CATALOG_TYPES.map(t => html`<option value="${t.id}">${t.singular}</option>`)}
              </select>
              <input name="title" required placeholder="Title (e.g. Dune, Reading note…)" aria-label="Catalog item title" style="flex:2;min-width:160px">
              <input name="creator" placeholder="Author / director / artist" aria-label="Creator" style="flex:1;min-width:130px">
            </div>
            <div class="row wrap" style="gap:6px">
              <input name="summary" placeholder="Short summary or idea" aria-label="Summary" style="flex:2;min-width:160px">
              <input name="tags" placeholder="Tags (comma-separated)" aria-label="Tags" style="flex:1;min-width:120px">
              <select name="status" aria-label="Status">
                ${CATALOG_STATUSES.map(s => html`<option value="${s.id}">${s.label}</option>`)}
              </select>
              <input name="progress" placeholder="Progress (e.g. Ch. 3)" aria-label="Progress" style="width:120px">
              <button type="submit" class="btn primary">+ Add item</button>
            </div>
          </form>
          <ul class="los-list" style="margin:8px 0 0">
            ${catalog.map(it => {
                const meta = catalogTypeMeta(it.type);
                return html`
                  <li class="los-list-item" style="gap:8px;flex-wrap:wrap">
                    <div class="grow" style="min-width:180px">
                      <b>${it.title}</b> <span class="los-badge">${meta.singular}</span>${it.progress ? html` <span class="meta">${it.progress}</span>` : ""}
                      <div class="meta">${[it.creator, it.summary].filter(Boolean).join(" · ")}</div>
                    </div>
                    <div class="row" style="gap:6px;align-items:center">
                      <select data-admin-cat-status="${it.id}" aria-label="Status for ${it.title}">
                        ${CATALOG_STATUSES.map(s => html`<option value="${s.id}"${it.status === s.id ? " selected" : ""}>${s.label}</option>`)}
                      </select>
                      <button type="button" class="btn-ghost" data-admin-cat-del="${it.id}" aria-label="Remove ${it.title}">Remove</button>
                    </div>
                  </li>`;
            })}
          </ul>
        </div>
      </div>`;
}

function adminUsersCard(palaceCount, maxPalaces) {
    const prefs = normalizePlanPrefs(state.settings?.planPrefs);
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
            habits: `${counts.habits}/${formatCap(prefs.maxActiveHabits)} (${habits.length} total)`,
            tasks: `${counts.tasks}/${formatCap(prefs.maxOpenTasks)} (${tasks.length} total)`,
            goals: `${counts.goals}/${formatCap(prefs.maxActiveGoals)} (${goals.length} total)`,
            promises: `${counts.promises}/${formatCap(prefs.maxActivePromises)} (${promises.length} total)`,
            overdue: counts.overdue,
        },
    ];
    return html`
      <div class="los-card">
        <div class="los-pref-copy">
          <b>Users &amp; Usage</b>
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
    const prefs = normalizePlanPrefs(state.settings?.planPrefs);
    const rows = [
        ["State schema version", "Local storage data format version", `v${STATE_VERSION}`],
        ["Auth mode", "Production role claims not enabled yet", "Local dev gate"],
        ["Storage backend", "Client-side persistence layer", "IndexedDB / local fallback"],
        ["Memory palace cap", "Configured limit enforced per user", `${maxPalaces} max`],
        ["Active plan caps", "Habits / Goals / Tasks / Promises", `${formatCap(prefs.maxActiveHabits)} / ${formatCap(prefs.maxActiveGoals)} / ${formatCap(prefs.maxOpenTasks)} / ${formatCap(prefs.maxActivePromises)}`],
        ["Retention (noise / closed)", "Notifications & adj logs / completed tasks & promises", `${formatRetention(prefs.retentionNoiseDays)} / ${formatRetention(prefs.retentionClosedDays)}`],
        ["Status dropdown threshold", "Options before status filter collapses to select", `${prefs.statusDropdownThreshold} options`],
        ["Agenda preview limit", "Maximum items in Plan upcoming strip", `${prefs.agendaPreviewLimit} items`],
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
          <p class="muted" style="margin:0">Internal monitoring center and developer panel for app-wide limits, retention policy, templates/assets, and diagnostics. Not an end-user settings screen.</p>
        </div>
        ${tabs}
        <div role="tabpanel" aria-label="${ADMIN_TABS.find(t => t.id === adminTab)?.label || "Admin section"}">${body()}</div>
      </section>`;
}
