import { html, markup, raw } from "./template.js";

/* list-toolbar.js: Reusable calm, borderless toolbar for list screens matching
   docs/standards/ui-ux.md §10. Compose any combination of optional search, filter
   popover, quiet sort select, and view switcher using standard data-* attributes.
   Also exports applyListQuery() for pure client-side search/filter/sort. */

const ICON_SEARCH = raw(
    `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`
);

const ICON_FILTER = raw(
    `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h18l-7 8v6l-4-2v-4L3 5z"/></svg>`
);

const ICON_VIEW_LIST = raw(
    `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>`
);

const ICON_VIEW_CARDS = raw(
    `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/></svg>`
);

const ICON_VIEW_COMPACT = raw(
    `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h18M3 10h18M3 15h18M3 20h18"/></svg>`
);

const DEFAULT_VIEWS = [
    { value: "list", label: "List view", icon: ICON_VIEW_LIST },
    { value: "cards", label: "Card view", icon: ICON_VIEW_CARDS },
    { value: "compact", label: "Compact view", icon: ICON_VIEW_COMPACT },
];

const VIEW_ICON_BY_KEY = {
    list: ICON_VIEW_LIST,
    cards: ICON_VIEW_CARDS,
    compact: ICON_VIEW_COMPACT,
};

function renderSearchSlot(search) {
    if (!search) {
        return "";
    }
    const {
        id = "",
        value = "",
        placeholder = "Search…",
        ariaLabel = "Search items",
        attr = "data-lt-search",
        clearAttr = "data-lt-clear-search",
        clearLabel = "Clear search",
    } = search;
    const text = value == null ? "" : String(value);
    const hasValue = text.length > 0;
    return html`<div class="los-tb-search">
        <span class="los-tb-search-ic" aria-hidden="true">${ICON_SEARCH}</span>
        <input${id ? html` id="${id}"` : ""} type="search" class="los-tb-input" ${markup(attr)} placeholder="${placeholder}" value="${text}" aria-label="${ariaLabel}">
        ${hasValue ? html`<button type="button" class="btn-ghost los-tb-icon-btn los-tb-clear" ${markup(clearAttr)} aria-label="${clearLabel}" title="${clearLabel}">×</button>` : ""}
    </div>`;
}

function renderFilterSlot(filter) {
    if (!filter) {
        return "";
    }
    const {
        label = "Filter items",
        title = "Filter",
        activeCount = 0,
        items = [],
        body = null,
        open = false,
        searchable = items.length >= 8,
        searchPlaceholder = "Filter options…",
        attr = "data-lt-filter",
        resetAttr = "data-lt-filter-reset",
        resetLabel = "Reset filters",
        align = "right",
    } = filter;
    const count = Math.max(0, Number(activeCount) || 0);
    const summaryLabel = count > 0 ? `${label} (${count} active)` : label;
    const popCls = align === "left" ? "los-tb-pop is-left" : "los-tb-pop";
    const menuItems = items.map(item => {
        const itemAttr = item.attr || attr;
        const active = Boolean(item.active);
        return html`<button type="button" role="menuitemcheckbox" aria-checked="${String(active)}" class="los-tb-item${active ? " on" : ""}" ${markup(itemAttr)}="${item.value}">
            <span>${item.label}</span>
            ${item.count !== null && item.count !== undefined ? html`<span class="los-tb-count">${item.count}</span>` : ""}
        </button>`;
    });
    const showSearch = Boolean(searchable && body == null && items.length > 0);
    const showReset = count > 0 && resetAttr;
    return html`<details class="los-tb-popover"${open ? " open" : ""}>
        <summary class="btn-ghost los-tb-icon-btn los-tb-filter-btn" aria-label="${summaryLabel}" title="${title}">
            ${ICON_FILTER}
            ${count > 0 ? html`<span class="los-tb-badge" aria-hidden="true">${count}</span>` : ""}
        </summary>
        <div class="${popCls}" role="menu">
            ${showSearch ? html`<input type="search" class="los-tb-filter-search" placeholder="${searchPlaceholder}" aria-label="${searchPlaceholder}" autocomplete="off">` : ""}
            <div class="los-tb-list">
                ${body !== null && body !== undefined ? body : menuItems}
            </div>
            ${showReset ? html`<button type="button" role="menuitem" class="btn-ghost los-tb-reset" ${markup(resetAttr)}>${resetLabel}</button>` : ""}
        </div>
    </details>`;
}

function renderSortSlot(sort) {
    if (!sort || !Array.isArray(sort.options) || sort.options.length === 0) {
        return "";
    }
    const {
        id = "",
        value = "",
        options,
        ariaLabel = "Sort items",
        attr = "data-lt-sort",
    } = sort;
    const opts = options.map(opt => {
        const [optVal, optLabel] = Array.isArray(opt) ? opt : [opt.value, opt.label];
        const selected = String(value) === String(optVal);
        return html`<option value="${optVal}"${selected ? " selected" : ""}>${optLabel}</option>`;
    });
    return html`<select${id ? html` id="${id}"` : ""} class="los-tb-sort" ${markup(attr)} aria-label="${ariaLabel}">${opts}</select>`;
}

function renderViewSlot(view) {
    if (!view) {
        return "";
    }
    const {
        value = "list",
        options = DEFAULT_VIEWS,
        ariaLabel = "View layout",
        attr = "data-lt-view",
    } = view;
    if (!Array.isArray(options) || options.length === 0) {
        return "";
    }
    const buttons = options.map(opt => {
        const key = typeof opt === "string" ? opt : opt.value;
        const label = typeof opt === "string" ? `${key.charAt(0).toUpperCase()}${key.slice(1)} view` : (opt.label || key);
        const icon = (typeof opt === "object" && opt.icon) ? opt.icon : (VIEW_ICON_BY_KEY[key] || ICON_VIEW_LIST);
        const active = String(key) === String(value);
        return html`<button type="button" class="btn-ghost los-tb-icon-btn" ${markup(attr)}="${key}" aria-pressed="${String(active)}" aria-label="${label}" title="${label}">${icon}</button>`;
    });
    return html`<div class="los-tb-views" role="group" aria-label="${ariaLabel}">${buttons}</div>`;
}

/**
 * Render a calm, borderless list toolbar combining optional search, filter
 * popover, quiet sort select, and view switcher controls.
 *
 * @param {object} [config]
 * @param {string} [config.label] Accessible label for the toolbar region.
 * @param {string} [config.className] Extra class name(s) appended to `.los-toolbar`.
 * @param {object|null} [config.search] Optional search input configuration.
 * @param {object|null} [config.filter] Optional filter popover configuration.
 * @param {object|null} [config.sort] Optional sort select configuration.
 * @param {object|null} [config.view] Optional view toggle configuration.
 * @param {import("./template.js").SafeHtml|string} [config.extra] Optional trailing control slot.
 * @returns {import("./template.js").SafeHtml}
 */
export function listToolbar({
    label = "List controls",
    className = "",
    search = null,
    filter = null,
    sort = null,
    view = null,
    extra = "",
} = {}) {
    const cls = className ? `los-toolbar ${className}` : "los-toolbar";
    return html`<div class="${cls}" role="region" aria-label="${label}">
        ${renderSearchSlot(search)}
        <div class="los-tb-controls">
            ${renderFilterSlot(filter)}
            ${renderSortSlot(sort)}
            ${renderViewSlot(view)}
            ${extra}
        </div>
    </div>`;
}

/**
 * Pure client-side helper to filter, search, and sort a list without mutating it.
 *
 * @template T
 * @param {readonly T[]} items Source items.
 * @param {object} [opts]
 * @param {string} [opts.query] Search text (trimmed, case-insensitive substring match).
 * @param {(item: T) => string} [opts.getSearchText] Extracts searchable text for an item.
 * @param {*} [opts.filters] Active filter state passed to `matchFilter`.
 * @param {(item: T, filters: *) => boolean} [opts.matchFilter] Predicate returning true if item matches filters.
 * @param {string} [opts.sort] Active sort key into `comparators`.
 * @param {Record<string, (a: T, b: T) => number>} [opts.comparators] Map of sort keys to comparator functions.
 * @returns {T[]}
 */
export function applyListQuery(items, {
    query = "",
    getSearchText = null,
    filters = null,
    matchFilter = null,
    sort = "",
    comparators = null,
} = {}) {
    const source = Array.isArray(items) ? items : [];
    const q = String(query ?? "").trim().toLowerCase();
    const toText = typeof getSearchText === "function"
        ? getSearchText
        : item => String(item?.name ?? item?.title ?? item?.label ?? "");

    let result = source.filter(item => {
        if (q && !String(toText(item) ?? "").toLowerCase().includes(q)) {
            return false;
        }
        if (typeof matchFilter === "function" && filters != null && !matchFilter(item, filters)) {
            return false;
        }
        return true;
    });

    const compare = comparators && sort ? comparators[sort] : null;
    if (typeof compare === "function") {
        result = [...result].sort(compare);
    }

    return result;
}

const POPOVER_MARGIN = 12;
const POPOVER_GAP = 6;
const POPOVER_MAX_H = 340;
const POPOVER_MIN_H = 140;

/**
 * Intelligently position an open `.los-tb-popover` panel right beside its
 * `<summary>` trigger, clamping maxHeight to the available viewport space so
 * long option lists always scroll cleanly inside the screen.
 * @param {HTMLDetailsElement} details
 */
export function positionToolbarPopover(details) {
    if (!details || !details.open) { return; }
    const trigger = details.querySelector("summary");
    const pop = details.querySelector(".los-tb-pop");
    if (!trigger || !pop || typeof window === "undefined") { return; }

    pop.style.right = "auto";
    pop.style.bottom = "auto";
    pop.style.maxHeight = "";
    const vw = window.innerWidth || document.documentElement.clientWidth || 1024;
    const vh = window.innerHeight || document.documentElement.clientHeight || 768;
    const tRect = trigger.getBoundingClientRect();
    const pRect = pop.getBoundingClientRect();
    const pw = Math.min(pRect.width || 196, Math.max(120, vw - POPOVER_MARGIN * 2));
    const naturalH = pRect.height || 240;

    let left = tRect.left;
    if (left + pw > vw - POPOVER_MARGIN) {
        left = tRect.right - pw;
    }
    left = Math.max(POPOVER_MARGIN, Math.min(left, vw - pw - POPOVER_MARGIN));

    const spaceBelow = Math.max(0, vh - tRect.bottom - POPOVER_GAP - POPOVER_MARGIN);
    const spaceAbove = Math.max(0, tRect.top - POPOVER_GAP - POPOVER_MARGIN);
    const openAbove = spaceBelow < Math.min(naturalH, 220) && spaceAbove > spaceBelow;
    const availH = openAbove ? spaceAbove : spaceBelow;
    const maxH = Math.max(POPOVER_MIN_H, Math.min(POPOVER_MAX_H, availH));
    const effectiveH = Math.min(naturalH, maxH);

    let top = openAbove
        ? tRect.top - POPOVER_GAP - effectiveH
        : tRect.bottom + POPOVER_GAP;
    top = Math.max(POPOVER_MARGIN, Math.min(top, Math.max(POPOVER_MARGIN, vh - effectiveH - POPOVER_MARGIN)));

    pop.style.position = "fixed";
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
    pop.style.maxHeight = `${Math.round(maxH)}px`;
}

if (typeof document !== "undefined" && !document.documentElement.dataset.ltBound) {
    document.documentElement.dataset.ltBound = "1";
    document.addEventListener("toggle", e => {
        const el = e.target;
        if (el && el.classList && el.classList.contains("los-tb-popover") && el.open) {
            positionToolbarPopover(el);
            const activeItem = el.querySelector(".los-tb-item.on");
            if (activeItem && typeof activeItem.scrollIntoView === "function") {
                activeItem.scrollIntoView({ block: "nearest" });
            }
        }
    }, true);
    document.addEventListener("input", e => {
        const input = e.target;
        if (!input || !input.classList || !input.classList.contains("los-tb-filter-search")) { return; }
        const pop = input.closest(".los-tb-pop");
        if (!pop) { return; }
        const q = input.value.trim().toLowerCase();
        pop.querySelectorAll(".los-tb-item").forEach(btn => {
            const text = (btn.textContent || "").toLowerCase();
            btn.hidden = Boolean(q && !text.includes(q));
        });
        const details = input.closest("details.los-tb-popover");
        if (details && details.open) {
            positionToolbarPopover(details);
        }
    });
    document.addEventListener("click", e => {
        const target = e.target;
        document.querySelectorAll("details.los-tb-popover[open]").forEach(d => {
            if (!d.contains(target)) {
                d.open = false;
            }
        });
    });
    document.addEventListener("keydown", e => {
        if (e.key !== "Escape") { return; }
        document.querySelectorAll("details.los-tb-popover[open]").forEach(d => {
            d.open = false;
            d.querySelector("summary")?.focus();
        });
    });
}
