/**
 * Universal searchable target picker for the incubating @lin-kon/timer UI.
 * Zero host-app imports: receives targets, query, filters, and active keys via props.
 */

function esc(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

function encodeTargetRef(target) {
    return JSON.stringify({
        kind: target.kind || "custom",
        id: target.kind === "custom" ? null : (target.id ?? null),
        label: String(target.label || ""),
        ...(target.color ? { color: target.color } : {}),
        ...(target.icon ? { icon: target.icon } : {}),
    });
}

function targetKeyOf(target) {
    if (!target) { return ""; }
    if (target.kind === "custom") {
        const slug = String(target.label || "").trim().toLowerCase().replace(/\s+/g, " ");
        return slug ? `custom:${slug}` : "";
    }
    return target.id ? `${target.kind || "item"}:${target.id}` : "";
}

const FILTER_OPTIONS = [
    ["all", "All"],
    ["habit", "Habits"],
    ["task", "Tasks"],
    ["goal", "Goals"],
    ["custom", "Custom"],
];

function renderFilterBar(kindFilter) {
    const chips = FILTER_OPTIONS.map(([id, label]) => {
        const active = kindFilter === id;
        return `<button type="button" class="tm-filter-chip" data-tm-filter="${id}" aria-pressed="${String(active)}">${label}</button>`;
    }).join("");
    return `<div class="tm-filter-row" role="group" aria-label="Filter timer targets">${chips}</div>`;
}

function renderPickerRow(target, activeMainKey, activeBgSet) {
    const ref = esc(encodeTargetRef(target));
    const key = targetKeyOf(target);
    const icon = target.icon ? `${esc(target.icon)} ` : "";
    const kindLabel = target.kind === "custom" ? "Custom label" : String(target.kind || "item");
    const isMain = key && key === activeMainKey;
    const isBg = key && activeBgSet.has(key);

    let actions;
    if (isMain) {
        actions = `<span class="tm-badge">Running</span>`;
    } else if (isBg) {
        actions = `<span class="tm-badge tm-badge-bg">In bg</span><button type="button" class="nb" data-tm-bg-promote="${esc(key)}">Make main</button>`;
    } else {
        actions = `<button type="button" class="nb" data-tm-start-main="${ref}">Main</button><button type="button" class="btn-ghost" data-tm-start-bg="${ref}">+ Bg</button>`;
    }

    const metaInner = `<span class="tm-picker-label">${icon}${esc(target.label)}</span><span class="tm-picker-kind">${esc(kindLabel)}</span>`;
    const meta = target.kind === "custom"
        ? `<button type="button" class="tm-picker-open" data-tm-start-main="${ref}" title="Start ${esc(target.label)}">${metaInner}</button>`
        : `<button type="button" class="tm-picker-open" data-tm-open="${ref}" title="Open ${esc(target.label)}">${metaInner}</button>`;

    return `<div class="tm-picker-row">
        ${meta}
        <div class="tm-actions">${actions}</div>
    </div>`;
}

/**
 * Render a universal searchable target picker with kind filters, active badges, and freeform custom launch.
 * @param {{
 *   query?: string,
 *   targets?: Array<any>,
 *   kindFilter?: string,
 *   activeMainKey?: string,
 *   activeBgKeys?: string[],
 *   maxResults?: number,
 *   placeholder?: string,
 * }} [props]
 */
export function renderTimerPicker(props = {}) {
    const query = String(props.query ?? "");
    const kindFilter = props.kindFilter || "all";
    const maxResults = Number.isFinite(props.maxResults) ? props.maxResults : 24;
    const allTargets = Array.isArray(props.targets) ? props.targets : [];
    const filtered = kindFilter === "all"
        ? allTargets
        : allTargets.filter(t => t.kind === kindFilter || (query.trim() && t.kind === "custom"));
    const targets = filtered.slice(0, maxResults);
    const activeMainKey = props.activeMainKey || "";
    const activeBgSet = new Set(Array.isArray(props.activeBgKeys) ? props.activeBgKeys : []);
    const placeholder = props.placeholder || "Search habits, tasks, goals, or type a custom timer…";

    const rows = targets.length
        ? targets.map(t => renderPickerRow(t, activeMainKey, activeBgSet)).join("")
        : `<p class="meta">No matching targets. Type a label to start a custom timer.</p>`;

    return `<section class="tm-picker" aria-label="Start a timer">
        <input
            id="tm-search-input"
            class="tm-picker-input"
            type="search"
            value="${esc(query)}"
            placeholder="${esc(placeholder)}"
            aria-label="Search timer targets or enter custom label"
            autocomplete="off" />
        ${renderFilterBar(kindFilter)}
        <div class="tm-picker-results" role="list">${rows}</div>
    </section>`;
}
