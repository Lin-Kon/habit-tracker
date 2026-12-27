import {
    TEMPLATE_CATEGORIES,
    TEMPLATE_STYLES,
    buildCustomSvgTemplate,
    getSvgTemplateById,
    searchSvgTemplates,
} from "#domain/palace-template-catalog.js";
import { state } from "#domain/state.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { itemCard, itemGrid } from "#ui/kit/item-grid.js";
import { listToolbar } from "#ui/kit/list-toolbar.js";
import { paginationBar } from "#ui/kit/pagination.js";
import { onAction, onSubmit, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { renderTemplateSvg } from "./palace-scene-art.js";
import { sceneUi } from "./palace-scene-interactions.js";
import { openTargetPickerDialog, uiState } from "./palace-state.js";

/* palace-template-browser.js: Scalable, paginated browser & custom template creator
   for 180+ parametric SVG close-up templates across 12 categories. */

const browserState = {
    category: "all",
    style: "all",
    query: "",
    page: 1,
    pageSize: 12,
    showCreator: false,
};

let searchTimer = null;

function customTemplatesList() {
    return Array.isArray(state.settings?.customSvgTemplates) ? state.settings.customSvgTemplates : [];
}

function templateCreatorForm() {
    if (!browserState.showCreator) { return ""; }
    return html`
      <form id="mp-custom-tpl-form" class="mp-add-zone-drawer">
        <div class="mp-head">
          <div>
            <b>Create Reusable SVG Template</b>
            <p class="muted mp-subtitle">Saved locally and immediately usable in any palace zone.</p>
          </div>
          <button type="button" class="nb" data-mpt-toggle-creator>Close</button>
        </div>
        <div class="mp-tpl-creator-grid">
          <input name="name" type="text" placeholder="Template name (e.g. Anatomy Specimen Rack)" required>
          <select name="category" aria-label="Category">
            ${TEMPLATE_CATEGORIES.map(c => html`<option value="${c.id}">${c.label}</option>`)}
          </select>
          <select name="style" aria-label="Style finish">
            ${TEMPLATE_STYLES.map(s => html`<option value="${s.id}">${s.label}</option>`)}
          </select>
          <label class="mp-inline-field">Rows <input name="rows" type="number" min="1" max="6" value="3" class="mp-num-input"></label>
          <label class="mp-inline-field">Cols <input name="cols" type="number" min="1" max="7" value="4" class="mp-num-input"></label>
          <button type="submit" class="btn primary">+ Save Template</button>
        </div>
      </form>`;
}

function templateItem(t, hasPalaces, viewMode = "cards", showDomainBadge = false) {
    const isList = viewMode === "list";
    return itemCard({
        viewMode,
        media: isList ? "" : html`<svg viewBox="0 0 360 450" class="mp-gal-svg" aria-hidden="true">${renderTemplateSvg(t)}</svg>`,
        title: t.shortName,
        badge: showDomainBadge ? html`<span class="los-badge">SVG Template</span>` : "",
        description: `${t.categoryLabel} · ${t.styleLabel}${t.isCustom ? " · Custom" : ""}`,
        actions: html`
          <button type="button" class="btn-ghost${isList ? "" : " los-gal-open-btn"}" data-mpt-add-tpl="${t.id}"${hasPalaces ? "" : " disabled"}>+ Add to Zone</button>
          ${t.isCustom ? html`<button type="button" class="btn-ghost" data-mpt-del-tpl="${t.id}" aria-label="Delete ${t.name}">×</button>` : ""}`,
    });
}

function templateBrowserPager(res) {
    return paginationBar({
        page: res.page,
        totalPages: res.totalPages,
        total: res.total,
        summary: `Showing ${res.items.length} of ${res.total} matching templates`,
        attr: "data-mpt-page",
        label: "SVG template pagination",
        pageSize: browserState.pageSize,
        pageSizeOptions: [12, 24, 48, 96],
        pageSizeAttr: "data-mpt-page-size",
        pageSizeLabel: "Templates per page",
    });
}

function templateFilterBar(totalAll) {
    const activeCatCount = browserState.category !== "all" ? 1 : 0;
    const catItems = [
        { value: "all", label: "All categories", count: totalAll, active: browserState.category === "all" },
        ...TEMPLATE_CATEGORIES.map(c => ({
            value: c.id,
            label: c.label,
            active: browserState.category === c.id,
        })),
    ];
    return listToolbar({
        className: "mp-gal-toolbar",
        label: "Filter SVG templates by category and style",
        filter: {
            label: "Filter by category",
            title: "Category filter",
            activeCount: activeCatCount,
            attr: "data-mpt-cat",
            resetAttr: "data-mpt-cat-reset",
            resetLabel: "All categories",
            items: catItems,
        },
        sort: {
            id: "mpt-style-select",
            value: browserState.style,
            ariaLabel: "Filter by style",
            attr: "data-mpt-style",
            options: [
                ["all", "All styles"],
                ...TEMPLATE_STYLES.map(s => [s.id, s.label]),
            ],
        },
        extra: html`<button type="button" class="btn-ghost" data-mpt-toggle-creator>${browserState.showCreator ? "Close" : "+ New SVG"}</button>`,
    });
}

export function countSvgTemplateMatches(query = "") {
    const res = searchSvgTemplates({
        category: browserState.category,
        style: browserState.style,
        query,
        page: 1,
        pageSize: 1,
        customTemplates: customTemplatesList(),
    });
    return res.total;
}

export function searchSvgTemplatePreview(query = "", limit = 6) {
    const res = searchSvgTemplates({
        category: "all",
        style: "all",
        query,
        page: 1,
        pageSize: limit,
        customTemplates: customTemplatesList(),
    });
    return { items: res.items, total: res.total };
}

export function renderSvgTemplateItems(items, { hasPalaces = true, viewMode = "cards", showDomainBadge = true } = {}) {
    return itemGrid({
        viewMode,
        items: items.map(t => templateItem(t, hasPalaces, viewMode, showDomainBadge)),
    });
}

export function svgTemplateBrowser({ hasPalaces = true, query = "", isList = false, viewMode = "" } = {}) {
    const mode = viewMode || (isList ? "list" : "cards");
    const effectiveQuery = query !== undefined ? String(query) : browserState.query;
    const showDomainBadge = Boolean(effectiveQuery.trim());
    const res = searchSvgTemplates({
        category: browserState.category,
        style: browserState.style,
        query: effectiveQuery,
        page: browserState.page,
        pageSize: browserState.pageSize,
        customTemplates: customTemplatesList(),
    });

    return html`
      <div class="mp-tpl-library">
        ${templateCreatorForm()}
        ${templateFilterBar(res.totalAll)}
        ${res.items.length
            ? itemGrid({ viewMode: mode, items: res.items.map(t => templateItem(t, hasPalaces, mode, showDomainBadge)) })
            : html`<p class="muted mp-empty-hint">No SVG templates match your search or filter.</p>`}
        ${templateBrowserPager(res)}
      </div>`;
}

if (typeof document !== "undefined" && !document.documentElement.dataset.mptBrowserBound) {
    document.documentElement.dataset.mptBrowserBound = "1";
    document.addEventListener("input", e => {
        const el = e.target;
        if (el && el.id === "mpt-search") {
            browserState.query = el.value;
            browserState.page = 1;
            clearTimeout(searchTimer);
            searchTimer = setTimeout(() => {
                render();
                const next = document.getElementById("mpt-search");
                if (next) {
                    next.focus();
                    try { next.setSelectionRange(next.value.length, next.value.length); } catch { /* noop */ }
                }
            }, 150);
        }
    });
    document.addEventListener("change", e => {
        const el = e.target;
        if (el && el.id === "mpt-style-select") {
            browserState.style = el.value || "all";
            browserState.page = 1;
            render();
            return;
        }
        if (el && el.hasAttribute && el.hasAttribute("data-mpt-page-size")) {
            const nextSize = Number(el.value);
            if ([12, 24, 48, 96].includes(nextSize)) {
                browserState.pageSize = nextSize;
                browserState.page = 1;
                render();
            }
        }
    });
}

onAction("data-mpt-clear-search", () => {
    browserState.query = "";
    browserState.page = 1;
    render();
    document.getElementById("mpt-search")?.focus();
});

onAction("data-mpt-cat", el => {
    browserState.category = el.dataset.mptCat || "all";
    browserState.page = 1;
    render();
});

onAction("data-mpt-cat-reset", () => {
    browserState.category = "all";
    browserState.page = 1;
    render();
});

onAction("data-mpt-page", el => {
    browserState.page = Math.max(1, Number(el.dataset.mptPage) || 1);
    render();
});

onAction("data-mpt-toggle-creator", () => {
    browserState.showCreator = !browserState.showCreator;
    render();
});

onSubmit("mp-custom-tpl-form", form => {
    const fd = new FormData(form);
    const res = buildCustomSvgTemplate({
        name: String(fd.get("name") || ""),
        category: String(fd.get("category") || "bookshelf"),
        style: String(fd.get("style") || "warm"),
        rows: Number(fd.get("rows") || 3),
        cols: Number(fd.get("cols") || 4),
    });
    if (!res.ok) {
        toast(res.error || "Could not create template.", false, { tone: "err" });
        return;
    }
    dispatch("settings/addCustomSvgTemplate", { template: res.template });
    browserState.category = "all";
    browserState.style = "all";
    browserState.query = "";
    browserState.page = 1;
    browserState.showCreator = false;
    toast(`Saved custom template "${res.template.name}".`, false, { tone: "ok" });
    render();
});

onAction("data-mpt-del-tpl", el => {
    const id = el.dataset.mptDelTpl;
    dispatch("settings/removeCustomSvgTemplate", { id });
    toast("Custom template removed.", false, { tone: "ok" });
    render();
});

onAction("data-mpt-add-tpl", el => {
    const tplId = el.dataset.mptAddTpl;
    const tpl = getSvgTemplateById(tplId, customTemplatesList());
    if (!tpl) { return; }
    const palaces = state.memoryPalaces || [];
    if (!palaces.length) {
        toast("Create a palace first to add an SVG template.", false, { tone: "info" });
        return;
    }
    openTargetPickerDialog({
        title: `Add SVG: ${tpl.shortName || tpl.name}`,
        description: "Choose which palace and zone to place this close-up SVG prop into.",
        confirmLabel: "Add to Zone",
        palaces,
        requireZone: true,
        onConfirm: async ({ palaceId, roomId }) => {
            const targetPalace = palaces.find(p => p.id === palaceId);
            const targetRoom = (targetPalace?.rooms || []).find(r => r.id === roomId);
            if (!targetPalace || !targetRoom) {
                toast("Please select a valid palace and zone.", false, { tone: "err" });
                return;
            }
            const res = await dispatch("palace/addProp", {
                palaceId: targetPalace.id,
                roomId: targetRoom.id,
                kind: tpl.propKind || "bookshelf",
                label: tpl.shortName || tpl.name,
                templateId: tpl.id,
            });
            if (res?.ok && res.prop?.id) {
                uiState.selectedPalaceId = targetPalace.id;
                uiState.selectedRoomId = targetRoom.id;
                uiState.viewMode = "palace";
                uiState.activeTab = "explore";
                uiState.mobileExplorePane = "map";
                const vs = sceneUi();
                vs.roomFilter = targetRoom.id;
                vs.selectedPropId = res.prop.id;
                vs.focusedPropId = res.prop.id;
                vs.selectedLocusId = null;
                toast(`Added "${tpl.shortName}" to ${targetRoom.name}.`, false, { tone: "ok" });
                render();
            } else if (res?.error) {
                toast(res.error, false, { tone: "err" });
            }
        },
    });
});
