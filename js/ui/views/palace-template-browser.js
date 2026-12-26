import {
    TEMPLATE_CATEGORIES,
    TEMPLATE_STYLES,
    buildCustomSvgTemplate,
    getSvgTemplateById,
    searchSvgTemplates,
} from "#domain/palace-template-catalog.js";
import { state } from "#domain/state.js";
import { commit } from "#application/commit.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { onAction, onSubmit, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { renderTemplateSvg } from "./palace-scene-art.js";
import { sceneUi } from "./palace-scene-interactions.js";
import { uiState } from "./palace-state.js";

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

function templateCard(t, hasPalaces) {
    return html`
      <article class="mp-mini-card">
        <div class="mp-mini-thumb">
          <svg viewBox="0 0 360 450" class="mp-gal-svg" aria-hidden="true">${renderTemplateSvg(t)}</svg>
        </div>
        <div class="mp-mini-meta">
          <b>${t.shortName}</b>
          <small class="muted">${t.categoryLabel} · ${t.styleLabel}${t.isCustom ? " · Custom" : ""}</small>
          <div class="mp-controls">
            <button type="button" class="nb mp-mini-btn" data-mpt-add-tpl="${t.id}"${hasPalaces ? "" : " disabled"}>+ Add to Zone</button>
            ${t.isCustom ? html`<button type="button" class="nb mp-mini-btn" data-mpt-del-tpl="${t.id}" aria-label="Delete ${t.name}">×</button>` : ""}
          </div>
        </div>
      </article>`;
}

function templateBrowserPager(res) {
    if (res.totalPages <= 1) { return ""; }
    return html`
      <div class="mp-pager" aria-label="SVG template pagination">
        <span class="muted mp-tabular">Showing ${res.items.length} of ${res.total} matching templates</span>
        <div class="mp-stepper">
          <button type="button" class="nb" data-mpt-page="${res.page - 1}"${res.page <= 1 ? " disabled" : ""}>‹ Prev</button>
          <span class="mp-page-lbl mp-tabular">${res.page} / ${res.totalPages}</span>
          <button type="button" class="nb" data-mpt-page="${res.page + 1}"${res.page >= res.totalPages ? " disabled" : ""}>Next ›</button>
        </div>
      </div>`;
}

function templateFilterBar(totalAll) {
    return html`
      <div class="mp-tpl-filters">
        <input id="mpt-search" class="mp-search" type="search" value="${browserState.query}" placeholder="Search bookshelves, desks, lab racks, boards..." aria-label="Search SVG templates">
        <select id="mpt-style-select" class="mp-page-size" aria-label="Filter by style">
          <option value="all"${browserState.style === "all" ? " selected" : ""}>All styles</option>
          ${TEMPLATE_STYLES.map(s => html`<option value="${s.id}"${browserState.style === s.id ? " selected" : ""}>${s.label}</option>`)}
        </select>
      </div>
      <div class="mp-zone-rail" role="tablist" aria-label="SVG template categories">
        <button type="button" role="tab" aria-selected="${String(browserState.category === "all")}" class="mp-zone-pill${browserState.category === "all" ? " on" : ""}" data-mpt-cat="all">All <span class="mp-pill-cnt">${totalAll}</span></button>
        ${TEMPLATE_CATEGORIES.map(c => html`
          <button type="button" role="tab" aria-selected="${String(browserState.category === c.id)}" class="mp-zone-pill${browserState.category === c.id ? " on" : ""}" data-mpt-cat="${c.id}">${c.label}</button>`)}
      </div>`;
}

export function svgTemplateBrowser({ hasPalaces = true } = {}) {
    const res = searchSvgTemplates({
        category: browserState.category,
        style: browserState.style,
        query: browserState.query,
        page: browserState.page,
        pageSize: browserState.pageSize,
        customTemplates: customTemplatesList(),
    });
    const customCount = customTemplatesList().length;

    return html`
      <div class="mp-tpl-block mp-tpl-browser">
        <div class="mp-head">
          <div>
            <h4 class="mp-tpl-h">SVG Close-Up Template Catalog (${res.totalAll}${customCount ? ` · ${customCount} custom` : ""})</h4>
            <p class="muted mp-subtitle">Browse 12 categories with pagination, search, and custom template creation.</p>
          </div>
          <button type="button" class="btn${browserState.showCreator ? "" : " primary"}" data-mpt-toggle-creator>${browserState.showCreator ? "Close" : "+ New SVG Template"}</button>
        </div>
        ${templateCreatorForm()}
        ${templateFilterBar(res.totalAll)}
        <div class="mp-tpl-mini-grid">
          ${res.items.length ? res.items.map(t => templateCard(t, hasPalaces)) : html`<p class="muted mp-empty-hint">No templates match your filter.</p>`}
        </div>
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
        }
    });
}

onAction("data-mpt-cat", el => {
    browserState.category = el.dataset.mptCat || "all";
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
    const existing = customTemplatesList();
    state.settings.customSvgTemplates = [res.template, ...existing];
    commit();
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
    const existing = customTemplatesList();
    state.settings.customSvgTemplates = existing.filter(t => t && t.id !== id);
    commit();
    toast("Custom template removed.", false, { tone: "ok" });
    render();
});

onAction("data-mpt-add-tpl", async el => {
    const tplId = el.dataset.mptAddTpl;
    const tpl = getSvgTemplateById(tplId, customTemplatesList());
    if (!tpl) { return; }
    const palaces = state.memoryPalaces || [];
    const targetPalace = palaces.find(p => p.id === uiState.selectedPalaceId) || palaces[0] || null;
    if (!targetPalace) {
        toast("Create a palace first to add an SVG template.", false, { tone: "info" });
        return;
    }
    const targetRoom = (targetPalace.rooms || []).find(r => r.id === uiState.selectedRoomId) || targetPalace.rooms?.[0] || null;
    if (!targetRoom) {
        toast("Add a zone first before placing a template.", false, { tone: "info" });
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
});
