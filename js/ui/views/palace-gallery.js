/* palace-gallery.js: Memory Studio gallery cards, rows, template library browser,
   unified search results, settings view, and palace gallery view.
   Accepts render callbacks (createPalaceForm, palaceEmptyState) to stay completely acyclic. */

import { getPalaceTemplate } from "#domain/memory-palace.js";
import { SCENARIO_TEMPLATES, ZONE_TEMPLATES } from "#domain/palace-templates.js";
import { html } from "#ui/kit/template.js";
import { itemCard, itemGrid } from "#ui/kit/item-grid.js";
import { applyListQuery, listToolbar } from "#ui/kit/list-toolbar.js";
import { overflowMenu } from "#ui/kit/overflow-menu.js";
import { segmentedTabs } from "#ui/kit/segmented-tabs.js";
import { unifiedSearchView } from "#ui/kit/unified-search.js";
import { sceneBackdrop } from "./palace-scene-art.js";
import { renderSvgTemplateItems, searchSvgTemplatePreview, svgTemplateBrowser } from "./palace-template-browser.js";
import { palaceSettingsCard } from "./palace-zones.js";
import { renderFeatureSlot } from "#ui/kit/feature-slots.js";
import { palaceShelvesSection } from "./palace-shelves.js";
import {
  ROOM_ACCENTS,
  getMaxPalaces,
  getPalaceLocaleOpts,
  palaceStats,
  uiState,
} from "./palace-state.js";

function galleryHomeBtn(palaceId, isHome) {
  const label = isHome ? "Clear home palace" : "Set as home palace";
  return html`<button type="button" class="btn-ghost mp-gal-home-btn${isHome ? " on" : ""}" data-mp-set-home="${palaceId}" aria-pressed="${String(isHome)}" aria-label="${label}" title="${label}">${isHome ? "★" : "☆"}</button>`;
}

function galleryStatsRow(st) {
  return html`
    <span class="mp-gal-stats mp-tabular">
      <span>${st.rooms} zones</span>
      <span>·</span>
      <span>${st.loci} stops</span>
      <span>·</span>
      <span>${st.loci > 0 && st.due === 0 ? "Up to date" : `${st.pct}% mastered`}</span>
    </span>`;
}

function galleryPalaceCard(palace, today, homeId, showDomainBadge = false, viewMode = "compact") {
  const st = palaceStats(palace, today);
  const tpl = getPalaceTemplate(palace.theme, getPalaceLocaleOpts());
  const accent = ROOM_ACCENTS[tpl.accent] || ROOM_ACCENTS.indigo;
  const isHome = homeId === palace.id;
  const isCompact = viewMode === "compact";
  const statusPill = st.due > 0
    ? html`<span class="mp-gal-due-pill mp-tabular">${st.due} due</span>`
    : (st.loci > 0 ? html`<span class="mp-gal-ok-pill mp-tabular">${st.pct}%</span>` : "");
  return html`
    <article class="los-card mp-gal-card mp-gal-owned${isHome ? " mp-gal-home" : ""}${isCompact ? " is-compact" : ""}" style="--c:${accent}">
      <button type="button" class="mp-gal-card-hit" data-mp-open-palace="${palace.id}" aria-label="Open ${palace.name}">
        <span class="mp-gal-thumb" aria-hidden="true">
          <svg viewBox="0 0 360 450" class="mp-gal-svg">${sceneBackdrop(palace.theme || "home")}</svg>
          ${statusPill}
        </span>
        <span class="mp-gal-body">
          <span class="mp-gal-title-row">
            <span class="mp-gal-name">${palace.name}</span>
            ${showDomainBadge ? html`<span class="los-badge mp-owned-badge">Palace</span>` : ""}
          </span>
          ${isCompact ? "" : html`<span class="muted mp-gal-sub">${palace.subtitle || tpl.description}</span>`}
          ${galleryStatsRow(st)}
          <span class="mp-gal-progress" aria-hidden="true"><span style="width:${st.pct}%;background:${accent}"></span></span>
        </span>
      </button>
      ${galleryHomeBtn(palace.id, isHome)}
      ${st.due > 0 ? html`
        <div class="mp-gal-actions">
          <button type="button" class="btn mp-gal-review-btn" data-mp-review-palace="${palace.id}">Review</button>
        </div>` : ""}
    </article>`;
}

function galleryPalaceRow(palace, today, homeId, showDomainBadge = false) {
  const st = palaceStats(palace, today);
  const tpl = getPalaceTemplate(palace.theme, getPalaceLocaleOpts());
  const accent = ROOM_ACCENTS[tpl.accent] || ROOM_ACCENTS.indigo;
  const isHome = homeId === palace.id;
  const statusPill = st.due > 0
    ? html`<span class="mp-gal-row-pill is-due mp-tabular">${st.due} due</span>`
    : (st.loci > 0 ? html`<span class="mp-gal-row-pill is-ok mp-tabular">${st.pct}%</span>` : "");
  return html`
    <article class="los-card mp-gal-row mp-gal-owned${isHome ? " mp-gal-home" : ""}" style="--c:${accent}">
      <button type="button" class="mp-gal-row-hit" data-mp-open-palace="${palace.id}" aria-label="Open ${palace.name}">
        <span class="mp-gal-row-thumb" aria-hidden="true">
          <svg viewBox="0 0 360 450" class="mp-gal-svg">${sceneBackdrop(palace.theme || "home")}</svg>
        </span>
        <span class="mp-gal-row-main">
          <span class="mp-gal-title-row">
            <span class="mp-gal-name">${palace.name}</span>
            ${showDomainBadge ? html`<span class="los-badge mp-owned-badge">Palace</span>` : ""}
            ${isHome ? html`<span class="mp-gal-row-meta-home">Home</span>` : ""}
          </span>
          ${galleryStatsRow(st)}
        </span>
      </button>
      ${(statusPill || st.due > 0) ? html`
        <div class="mp-gal-row-actions">
          ${statusPill}
          ${st.due > 0 ? html`<button type="button" class="btn mp-gal-review-btn" data-mp-review-palace="${palace.id}">Review</button>` : ""}
        </div>` : ""}
    </article>`;
}

const GALLERY_FILTERS = [
  { value: "all", label: "All palaces" },
  { value: "home", label: "Home palace" },
  { value: "due", label: "Has due reviews" },
  { value: "mastered", label: "Mastered (100%)" },
];

const GALLERY_SORT_OPTIONS = [
  ["name", "Name (A–Z)"],
  ["due", "Most due"],
  ["stops", "Most stops"],
  ["mastery", "Highest mastery"],
];

function tplSectionToolbar({ tab, filter, filterItems, sort }) {
  const isZones = tab === "zones";
  const options = isZones
    ? [["name", "Name (A–Z)"], ["name-desc", "Name (Z–A)"], ["items", "Most items"]]
    : [["name", "Name (A–Z)"], ["name-desc", "Name (Z–A)"]];
  return listToolbar({
    className: "mp-gal-toolbar",
    label: isZones ? "Filter and sort zone layouts" : "Filter and sort room scenarios",
    filter: {
      label: isZones ? "Filter zone layouts" : "Filter room scenarios",
      title: isZones ? "Color theme" : "Accent theme",
      activeCount: filter && filter !== "all" ? 1 : 0,
      align: "right",
      attr: "data-mp-tpl-filter",
      resetAttr: "data-mp-tpl-filter-reset",
      resetLabel: isZones ? "All colors" : "All accents",
      items: filterItems,
    },
    sort: {
      value: sort,
      options,
      ariaLabel: isZones ? "Sort zone layouts" : "Sort room scenarios",
      attr: "data-mp-tpl-sort",
    },
  });
}

function renderScenariosList(scenarios, viewMode, showDomainBadge = false) {
  if (!scenarios.length) { return html`<p class="muted mp-empty-hint">No matching room scenarios.</p>`; }
  const isList = viewMode === "list";
  return itemGrid({
    viewMode,
    items: scenarios.map(s => itemCard({
      viewMode,
      media: isList ? "" : html`<svg viewBox="0 0 360 450" class="mp-gal-svg" aria-hidden="true">${sceneBackdrop(s.id)}</svg>`,
      title: s.name,
      badge: showDomainBadge ? html`<span class="los-badge">Scenario</span>` : "",
      description: s.description,
      actions: html`<button type="button" class="btn-ghost${isList ? "" : " los-gal-open-btn"}" data-mp-use-scenario="${s.id}">Use Scenario</button>`,
    })),
  });
}

function renderZonesList(zones, hasPalaces, viewMode, showDomainBadge = false) {
  if (!zones.length) { return html`<p class="muted mp-empty-hint">No matching zone layouts.</p>`; }
  const isList = viewMode === "list";
  const isCompact = viewMode === "compact";
  return itemGrid({
    viewMode,
    items: zones.map(z => {
      const visibleProps = isCompact ? z.props.slice(0, 2) : z.props;
      const extraCount = z.props.length - visibleProps.length;
      return itemCard({
        viewMode,
        style: `--c:${ROOM_ACCENTS[z.color] || ROOM_ACCENTS.indigo}`,
        title: z.name,
        meta: `${z.props.length} items`,
        badge: showDomainBadge ? html`<span class="los-badge">Zone Layout</span>` : "",
        description: z.description,
        tags: isList ? "" : html`
          ${visibleProps.map(p => html`<span class="mp-prop-chip">${p.label}</span>`)}
          ${extraCount > 0 ? html`<span class="mp-prop-chip">+${extraCount}</span>` : ""}`,
        actions: html`<button type="button" class="btn-ghost${isList ? "" : " los-gal-open-btn"}" data-mp-add-zone-tpl="${z.id}"${hasPalaces ? "" : " disabled"}>+ Add Zone</button>`,
      });
    }),
  });
}

function buildColorFilterItems(items, getKey, activeVal, allLabel) {
  const counts = new Map();
  for (const item of items) {
    const key = getKey(item) || "indigo";
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  return [
    { value: "all", label: allLabel, count: items.length, active: !activeVal || activeVal === "all" },
    ...[...counts.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([key, count]) => ({ value: key, label: cap(key), count, active: activeVal === key })),
  ];
}

export function reusableTemplatesSection(hasPalaces, query = "", viewMode = "cards", { svgMatches = 0 } = {}) {
  const tab = uiState.tplTab || "scenarios";
  const hasQuery = Boolean(query.trim());
  const filter = uiState.tplFilter || "all";
  const sort = uiState.tplSort || "name";
  const comparators = {
    name: (a, b) => String(a.name || "").localeCompare(String(b.name || "")),
    "name-desc": (a, b) => String(b.name || "").localeCompare(String(a.name || "")),
    items: (a, b) => (b.props?.length || 0) - (a.props?.length || 0),
  };
  const scenarioFilterItems = buildColorFilterItems(SCENARIO_TEMPLATES, s => s.accent, filter, "All accents");
  const zoneFilterItems = buildColorFilterItems(ZONE_TEMPLATES, z => z.color, filter, "All colors");
  const filteredScenarios = applyListQuery(SCENARIO_TEMPLATES, {
    query,
    getSearchText: s => `${s.name} ${s.description || ""}`,
    filters: filter,
    matchFilter: (s, f) => !f || f === "all" || (s.accent || "indigo") === f,
    sort: sort === "items" ? "name" : sort,
    comparators,
  });
  const filteredZones = applyListQuery(ZONE_TEMPLATES, {
    query,
    getSearchText: z => `${z.name} ${z.description || ""} ${(z.props || []).map(p => p.label).join(" ")}`,
    filters: filter,
    matchFilter: (z, f) => !f || f === "all" || (z.color || "indigo") === f,
    sort,
    comparators,
  });
  const sections = [
    {
      id: "scenarios",
      title: `Scenarios (${hasQuery ? filteredScenarios.length : SCENARIO_TEMPLATES.length})`,
      summary: "Ready-made multi-room palace blueprints",
      body: () => html`
        ${tplSectionToolbar({ tab: "scenarios", filter, filterItems: scenarioFilterItems, sort: sort === "items" ? "name" : sort })}
        ${renderScenariosList(filteredScenarios, viewMode, hasQuery)}`,
    },
    {
      id: "zones",
      title: `Zone Layouts (${hasQuery ? filteredZones.length : ZONE_TEMPLATES.length})`,
      summary: "Room furniture and anchor layouts to add to any palace",
      body: () => html`
        ${tplSectionToolbar({ tab: "zones", filter, filterItems: zoneFilterItems, sort })}
        ${renderZonesList(filteredZones, hasPalaces, viewMode, hasQuery)}`,
    },
    {
      id: "svg",
      title: `Close-Up SVGs${hasQuery ? ` (${svgMatches})` : ""}`,
      summary: "Reusable parametric prop illustrations and custom creator",
      body: () => svgTemplateBrowser({ hasPalaces, query, viewMode }),
    },
  ];
  const active = sections.find(sec => sec.id === tab) || sections[0];
  return html`
    <div class="mp-tpl-library" role="region" aria-label="Reusable templates and scenarios">
      ${segmentedTabs({
        tabs: sections.map(sec => ({ id: sec.id, label: sec.title })),
        activeId: active.id,
        attr: "data-mp-tpl-tab",
        label: "Template library sections",
        hint: active.summary,
      })}
      ${active.body()}
    </div>`;
}

function universalStudioBar(viewMode) {
  return listToolbar({
    className: "mp-gal-toolbar los-universal-bar",
    label: "Universal search and layout for Memory Studio",
    search: {
      id: "mp-gal-search",
      value: uiState.gallerySearch,
      placeholder: "Search palaces, scenarios, zones, SVGs…",
      ariaLabel: "Search palaces, scenarios, zones, and SVG templates",
      attr: "data-mp-gal-search",
      clearAttr: "data-mp-gal-clear",
      clearLabel: "Clear studio search",
    },
    view: {
      value: viewMode,
      ariaLabel: "Memory Studio layout",
      attr: "data-mp-gal-view",
      options: [
        { value: "cards", label: "Large icons" },
        { value: "compact", label: "Medium icons" },
        { value: "list", label: "List (small icons)" },
      ],
    },
  });
}

function galleryToolbar() {
  return listToolbar({
    className: "mp-gal-toolbar",
    label: "Filter and sort palaces",
    filter: {
      label: "Filter palaces",
      title: "Filter palaces",
      activeCount: uiState.galleryFilter !== "all" ? 1 : 0,
      align: "right",
      attr: "data-mp-gal-filter",
      resetAttr: "data-mp-gal-filter-reset",
      resetLabel: "Show all palaces",
      items: GALLERY_FILTERS.map(f => ({ ...f, active: uiState.galleryFilter === f.value })),
    },
    sort: {
      value: uiState.gallerySort || "name",
      options: GALLERY_SORT_OPTIONS,
      ariaLabel: "Sort palaces",
      attr: "data-mp-gal-sort",
    },
  });
}

function unifiedSearchResults({
  query,
  palaces,
  scenarios,
  zones,
  svgPreview,
  hasPalaces,
  today,
  homeId,
  viewMode,
}) {
  const isListView = viewMode === "list";
  const gridCls = isListView ? "mp-gal-list" : (viewMode === "compact" ? "mp-gal-grid is-compact" : "mp-gal-grid");
  return unifiedSearchView({
    query,
    activeScope: uiState.searchScopeFilter || "all",
    scopeAttr: "data-mp-search-pill",
    expandAttr: "data-mp-tpl-jump",
    label: "Search results across Memory Studio",
    pillsLabel: "Filter search results by module",
    emptyText: `No palaces, scenarios, zone layouts, or SVG templates match “${query}”.`,
    sections: [
      {
        id: "palaces",
        title: "Your Palaces",
        pillLabel: "Palaces",
        count: palaces.length,
        owned: true,
        render: () => html`<div class="${gridCls}">${palaces.map(p => isListView ? galleryPalaceRow(p, today, homeId, true) : galleryPalaceCard(p, today, homeId, true, viewMode))}</div>`,
      },
      {
        id: "scenarios",
        title: "Scenarios",
        count: scenarios.length,
        dividerBefore: "Library",
        previewLimit: 4,
        render: expanded => renderScenariosList(expanded ? scenarios : scenarios.slice(0, 4), viewMode, true),
      },
      {
        id: "zones",
        title: "Zone Layouts",
        pillLabel: "Zones",
        count: zones.length,
        previewLimit: 4,
        render: expanded => renderZonesList(expanded ? zones : zones.slice(0, 4), hasPalaces, viewMode, true),
      },
      {
        id: "svg",
        title: "Close-Up SVGs",
        pillLabel: "SVGs",
        count: svgPreview.total,
        previewLimit: svgPreview.items.length,
        render: expanded => renderSvgTemplateItems(
          expanded ? searchSvgTemplatePreview(query, 24).items : svgPreview.items,
          { hasPalaces, viewMode, showDomainBadge: true },
        ),
      },
    ],
  });
}

function filterGalleryPalaces(palaces, query, hasQuery, today, homeId) {
  return applyListQuery(palaces, {
    query,
    getSearchText: p => `${p.name || ""} ${p.subtitle || ""} ${(p.rooms || []).map(r => r.name).join(" ")}`,
    filters: hasQuery ? "all" : uiState.galleryFilter,
    matchFilter: (p, f) => {
      if (!f || f === "all") { return true; }
      const st = palaceStats(p, today);
      if (f === "home") { return p.id === homeId; }
      if (f === "due") { return st.due > 0; }
      if (f === "mastered") { return st.loci > 0 && st.pct >= 100; }
      return true;
    },
    sort: uiState.gallerySort || "name",
    comparators: {
      name: (a, b) => String(a.name || "").localeCompare(String(b.name || "")),
      due: (a, b) => palaceStats(b, today).due - palaceStats(a, today).due,
      stops: (a, b) => palaceStats(b, today).loci - palaceStats(a, today).loci,
      mastery: (a, b) => palaceStats(b, today).pct - palaceStats(a, today).pct,
    },
  });
}

function gallerySettingsView() {
  return html`
    <section class="los-palace" aria-label="Settings">
      <div class="los-card mp-wb-header">
        <div class="mp-wb-top">
          <h2 class="mp-wb-title">Settings</h2>
          <div class="mp-wb-actions">
            <button type="button" class="btn-ghost" data-mp-toggle-settings>← Back</button>
          </div>
        </div>
        <p class="muted mp-subtitle">Configure schematic overlay, backdrop style, recall scope, and naming style.</p>
      </div>
      <div class="los-card mp-tool-card">
        <div class="mp-tool-body">${palaceSettingsCard()}</div>
      </div>
    </section>`;
}

function galleryHeader({ palaces, maxPalaces, atCap, totalStops, totalDue, avgMastery }) {
  const createAttrs = atCap && !uiState.showCreateForm
    ? ` disabled aria-disabled="true" title="Palace limit reached (${palaces.length}/${maxPalaces}). Raise it in Admin Console."`
    : "";
  const createLabel = uiState.showCreateForm
    ? "Close"
    : (atCap ? `Limit ${palaces.length}/${maxPalaces}` : "+ New Palace");
  const plural = maxPalaces === 1 ? "" : "s";
  return html`
    <div class="los-card mp-wb-header">
      <div class="mp-wb-top">
        <h2 class="mp-wb-title">Memory Studio</h2>
        <div class="mp-wb-actions">
          <button type="button" class="btn primary" data-mp-toggle-create${createAttrs}>${createLabel}</button>
          ${overflowMenu({
            label: "More options for Memory Studio",
            items: [
              { label: "Settings", attr: "data-mp-toggle-settings" },
              { label: "Generate 400-stop sample", attr: "data-mp-quick-sample", value: "400", disabled: atCap },
            ],
          })}
        </div>
      </div>
      <div class="mp-gal-kpi-strip mp-tabular" aria-label="Studio summary">
        <span class="mp-gal-kpi"><b>${palaces.length}/${maxPalaces}</b> palace${plural}</span>
        <span aria-hidden="true">·</span>
        <span class="mp-gal-kpi"><b>${totalStops}</b> stops</span>
        ${totalStops > 0 ? html`<span aria-hidden="true">·</span><span class="mp-gal-kpi"><b>${avgMastery}%</b> mastered</span>` : ""}
        ${totalDue > 0
          ? html`<button type="button" class="mp-gal-kpi-due mp-tabular" data-mp-gal-filter-due>${totalDue} due</button>`
          : (totalStops > 0 ? html`<span aria-hidden="true">·</span><span class="mp-gal-kpi">All caught up</span>` : "")}
      </div>
    </div>`;
}

function templateShortcutCards() {
  const cards = [
    { id: "scenarios", icon: "🏛️", title: "Scenarios", count: SCENARIO_TEMPLATES.length },
    { id: "zones", icon: "🛋️", title: "Zones", count: ZONE_TEMPLATES.length },
    { id: "svg", icon: "🎨", title: "SVGs", count: "Props" },
  ];
  return html`
    <section class="mp-tpl-shortcuts-wrap" aria-label="Browse templates">
      <div class="mp-tpl-shortcuts">
        ${cards.map(c => html`
          <button type="button" class="los-card mp-tpl-shortcut" data-mp-open-tpl-tab="${c.id}">
            <span class="mp-tpl-shortcut-icon" aria-hidden="true">${c.icon}</span>
            <span class="mp-tpl-shortcut-body">
              <b>${c.title}</b>
              <span class="meta mp-tabular">${c.count}</span>
            </span>
          </button>`)}
      </div>
    </section>`;
}

function palaceTemplatesPageView(palaces, viewMode, query = "") {
  const hasQuery = Boolean(query.trim());
  const svgMatches = hasQuery ? searchSvgTemplatePreview(query, 6).total : 0;
  return html`
    <section class="los-palace" aria-label="Templates and Scenarios">
      <div class="los-card mp-wb-header">
        <div class="mp-wb-top">
          <div class="row" style="gap:6px;align-items:center;min-width:0">
            <button type="button" class="btn-ghost" data-mp-studio-tab="palaces" aria-label="Back to Memory Studio">← Back</button>
            <h2 class="mp-wb-title">Templates &amp; Scenarios</h2>
          </div>
        </div>
        <p class="muted mp-subtitle">Pick a ready-made blueprint, reusable room layout, or close-up SVG prop.</p>
      </div>
      ${universalStudioBar(viewMode)}
      ${reusableTemplatesSection(palaces.length > 0, query, viewMode, { svgMatches })}
    </section>`;
}

function galleryTabContent({ palaces, filteredPalaces, viewMode, today, homeId, onImported, renderEmptyState }) {
  const isListView = viewMode === "list";
  const gridCls = isListView ? "mp-gal-list" : (viewMode === "compact" ? "mp-gal-grid is-compact" : "mp-gal-grid");
  const activeFilterObj = uiState.galleryFilter !== "all" ? GALLERY_FILTERS.find(f => f.value === uiState.galleryFilter) : null;
  const activeFilterChip = activeFilterObj
    ? html`<div class="row"><span class="mp-gal-active-filter">${activeFilterObj.label}<button type="button" class="mp-chip-x" data-mp-gal-filter-reset aria-label="Clear filter">×</button></span></div>`
    : "";
  const palaceItems = filteredPalaces.length
    ? html`<div class="${gridCls}">${filteredPalaces.map(p => (isListView ? galleryPalaceRow(p, today, homeId, false) : galleryPalaceCard(p, today, homeId, false, viewMode)))}</div>`
    : html`<p class="muted mp-empty-hint">No palaces match your current search or filter.</p>`;
  return html`
    ${templateShortcutCards()}
    <section class="mp-my-palaces" aria-label="My Palaces">
      <div class="mp-section-head">
        <h3 class="mp-section-label">My Palaces <span class="meta mp-tabular">(${palaces.length})</span></h3>
      </div>
      ${palaces.length ? galleryToolbar() : ""}
      ${activeFilterChip}
      ${palaces.length ? palaceItems : renderEmptyState(onImported)}
    </section>
    ${palaceShelvesSection()}
    <details class="los-card mp-tool-card">
      <summary class="mp-tool-sum">
        <span class="mp-tool-copy"><b>Connected Brain</b><small class="muted">Topic connections across all palaces or filtered by palace</small></span>
        <span class="mp-lt-chev" aria-hidden="true">▾</span>
      </summary>
      <div class="mp-tool-body">${renderFeatureSlot("knowledge-graph-card")}</div>
    </details>`;
}

export function palaceGalleryView({ palaces, today, homeId, onImported, renderCreateForm, renderEmptyState }) {
  if (uiState.showGallerySettings) { return gallerySettingsView(); }
  const viewMode = uiState.galleryView === "list" || uiState.galleryView === "cards" ? uiState.galleryView : "compact";
  const query = uiState.gallerySearch || "";
  const hasQuery = Boolean(query.trim());
  if (uiState.studioTab === "templates") {
    return palaceTemplatesPageView(palaces, viewMode, query);
  }
  const allStats = palaces.map(p => palaceStats(p, today));
  const totalStops = allStats.reduce((sum, st) => sum + st.loci, 0);
  const totalDue = allStats.reduce((sum, st) => sum + st.due, 0);
  const avgMastery = allStats.length
    ? Math.round(allStats.reduce((sum, st) => sum + (st.loci > 0 ? st.pct * st.loci : 0), 0) / Math.max(1, totalStops))
    : 0;
  const filteredPalaces = filterGalleryPalaces(palaces, query, hasQuery, today, homeId);
  const maxPalaces = getMaxPalaces();
  const atCap = palaces.length >= maxPalaces;
  const content = hasQuery
    ? unifiedSearchResults({
      query: query.trim(),
      palaces: filteredPalaces,
      scenarios: applyListQuery(SCENARIO_TEMPLATES, { query, getSearchText: s => `${s.name} ${s.description || ""}` }),
      zones: applyListQuery(ZONE_TEMPLATES, { query, getSearchText: z => `${z.name} ${z.description || ""} ${(z.props || []).map(p => p.label).join(" ")}` }),
      svgPreview: searchSvgTemplatePreview(query, 6),
      hasPalaces: palaces.length > 0,
      today,
      homeId,
      viewMode,
    })
    : galleryTabContent({
      palaces,
      filteredPalaces,
      viewMode,
      today,
      homeId,
      onImported,
      renderEmptyState,
    });
  return html`
    <section class="los-palace" aria-label="Memory Studio">
      ${galleryHeader({ palaces, maxPalaces, atCap, totalStops, totalDue, avgMastery })}
      ${universalStudioBar(viewMode)}
      ${uiState.showCreateForm ? renderCreateForm() : ""}
      ${content}
    </section>`;
}
