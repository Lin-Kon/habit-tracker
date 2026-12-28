import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { buildCoachPalacePrompt, getPalaceTemplate, getPalaceTemplatesForLocale } from "#domain/memory-palace.js";
import { parsePalaceDescription } from "#domain/palace-story-parser.js";
import { SCENARIO_TEMPLATES, ZONE_TEMPLATES, getZoneTemplate } from "#domain/palace-templates.js";
import { generateLargeSamplePalace } from "#domain/sample/palace-generator.js";
import { state } from "#domain/state.js";
import { dispatch } from "#application/dispatcher.js";
import { setPalacePref } from "#application/settings-commands.js";
import { html } from "#ui/kit/template.js";
import { itemCard, itemGrid } from "#ui/kit/item-grid.js";
import { applyListQuery, listToolbar } from "#ui/kit/list-toolbar.js";
import { overflowMenu } from "#ui/kit/overflow-menu.js";
import { segmentedTabs } from "#ui/kit/segmented-tabs.js";
import { unifiedSearchView } from "#ui/kit/unified-search.js";
import { onAction, onChange, onSubmit, pageHero, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { palaceSceneCard } from "./palace-scene.js";
import { sceneBackdrop } from "./palace-scene-art.js";
import { sceneUi } from "./palace-scene-interactions.js";
import { renderSvgTemplateItems, searchSvgTemplatePreview, svgTemplateBrowser } from "./palace-template-browser.js";
import { bindPalaceShareState, palaceShareCard } from "./palace-share-card.js";
import { palaceQueueBar, palaceRecallDeck, palaceTourCard } from "./palace-recall.js";
import { palaceKnowledgeTab, palaceMoreTab, palaceSettingsCard, palaceZonesSection } from "./palace-zones.js";
import { knowledgeGraphCard } from "./knowledge-graph-card.js";
import { palaceShelvesSection } from "./palace-shelves.js";
import {
  MODE_DESCRIPTIONS,
  ROOM_ACCENTS,
  getMaxPalaces,
  getPalaceLocaleOpts,
  openTargetPickerDialog,
  palaceStats,
  palaceVs,
  reportResult,
  uiState,
} from "./palace-state.js";

/* view-memory-palace.js: Lean shell for the Blueprint / Ledger Memory Palace Workbench.
   Shared UI state lives in palace-state.js; optional schematic SVG in palace-scene*.js;
   SRS queue/forecast/recall deck in palace-recall.js; Route Ledger/bulk import in palace-zones.js. */

function templatePreviewCard(tpl) {
  const selected = uiState.selectedTemplate === tpl.id;
  const accent = ROOM_ACCENTS[tpl.accent] || ROOM_ACCENTS.indigo;
  return html`
    <label class="mp-tpl-card${selected ? " on" : ""}" style="--c:${accent}">
      <input type="radio" name="theme" value="${tpl.id}"${selected ? " checked" : ""} data-mp-tpl-pick="${tpl.id}">
      <span class="mp-tpl-head">
        <span class="mp-tpl-name">${tpl.label}</span>
      </span>
      <span class="mp-tpl-desc">${tpl.description}</span>
      <span class="mp-tpl-zones">${tpl.starterZones.join(" · ")}</span>
    </label>`;
}

function storyPreviewCard(preview) {
  if (!preview || !preview.zones.length) { return ""; }
  const cells = ["NW", "N", "NE", "W", "C", "E", "SW", "S", "SE"];
  const byCompass = new Map();
  for (const z of preview.zones) {
    if (!z.compass) { continue; }
    if (!byCompass.has(z.compass)) { byCompass.set(z.compass, []); }
    byCompass.get(z.compass).push(z.name);
  }
  return html`
    <div class="mp-story-preview" role="region" aria-label="Parsed layout preview">
      <div class="mp-head">
        <div>
          <b>${preview.name}</b>
          <span class="meta"> · ${preview.layoutLabel ? `${preview.layoutLabel} · ` : ""}${preview.zones.length} zone${preview.zones.length === 1 ? "" : "s"}</span>
        </div>
        <button type="button" class="btn-ghost" data-mp-clear-story>Clear</button>
      </div>
      <div class="mp-compass-grid" aria-label="Compass layout preview">
        ${cells.map(c => {
          const names = byCompass.get(c) || [];
          return html`
            <div class="mp-compass-cell${names.length ? " has-zone" : ""}">
              <span class="mp-compass-lbl">${c}</span>
              ${names.length ? html`<span class="mp-compass-name">${names.join(", ")}</span>` : ""}
            </div>`;
        })}
      </div>
      <div class="mp-preview-chips">
        ${preview.zones.map((z, i) => html`
          <span class="mp-preview-chip">
            <span>${i + 1}. ${z.name}${z.compass ? ` (${z.compass})` : ""}</span>
            <button type="button" class="mp-chip-x" data-mp-drop-preview-zone="${i}" aria-label="Remove ${z.name}">×</button>
          </span>`)}
      </div>
    </div>`;
}

function createPalaceForm() {
  const templates = getPalaceTemplatesForLocale(getPalaceLocaleOpts());
  const preview = uiState.createPreview;
  return html`
    <form id="mp-create-form" class="los-card mp-create-drawer">
      <div class="mp-head">
        <div>
          <h3>New Palace</h3>
          <p class="muted mp-subtitle">Pick a layout template or describe a real place in plain English.</p>
        </div>
        <button type="button" class="btn-ghost" data-mp-toggle-create>Close</button>
      </div>
      <div class="mp-story-box">
        <label class="mp-field">
          <span class="mp-section-label">Describe your place (optional, offline)</span>
          <textarea id="mp-story-input" name="story" rows="2" placeholder="e.g. My childhood home had 4 rooms in L shape. Master bedroom was at the west north side. Main gate was east north side.">${uiState.createStoryText}</textarea>
        </label>
        <div class="mp-story-actions">
          <button type="button" class="nb" data-mp-parse-story>Preview layout</button>
          <span class="meta">Detects shape, rooms, and compass sides (NW/NE/SW/SE).</span>
        </div>
        ${storyPreviewCard(preview)}
      </div>
      <div class="mp-tpl-grid" role="radiogroup" aria-label="Palace template">
        ${templates.map(tpl => templatePreviewCard(tpl))}
      </div>
      <div class="los-inline-form">
        <input id="mp-create-name" name="name" type="text" value="${uiState.createNameText}" placeholder="Palace name (e.g. Childhood Home, Cranial Nerves)" required>
        <input id="mp-create-subtitle" name="subtitle" type="text" value="${uiState.createSubtitleText}" placeholder="Subject / deck note (optional)">
        <button type="submit" class="btn primary">+ Create Palace</button>
      </div>
      <div class="mp-controls">
        <button type="button" class="btn-ghost" data-mp-copy-coach>Copy Coach AI prompt</button>
        <button type="button" class="btn-ghost" data-mp-quick-sample="400">Generate 400-stop sample</button>
        <span class="meta">Or generate a procedural stress-test deck in one click.</span>
      </div>
    </form>`;
}

function palaceHowItWorksCard({ showClose = false } = {}) {
  return html`
    <div class="los-card mp-guide-card" aria-label="Workflow reference">
      <div class="mp-head">
        <div>
          <h3>How it works</h3>
          <p class="muted mp-subtitle">Three steps to turn any familiar place into a lasting study map.</p>
        </div>
        ${showClose ? html`<button type="button" class="btn-ghost" data-mp-toggle-guide>Hide</button>` : ""}
      </div>
      <ol class="mp-guide-steps">
        <li class="mp-guide-step">
          <span class="mp-guide-num" aria-hidden="true">1</span>
          <div><b>Create zones</b><small class="muted">Group stops by room, chapter, or topic.</small></div>
        </li>
        <li class="mp-guide-step">
          <span class="mp-guide-num" aria-hidden="true">2</span>
          <div><b>Add stops</b><small class="muted">Place facts inside each zone using the quick-add row or bulk import.</small></div>
        </li>
        <li class="mp-guide-step">
          <span class="mp-guide-num" aria-hidden="true">3</span>
          <div><b>Review when due</b><small class="muted">Tap Review, test yourself from memory, and rate honestly to schedule the next check-in.</small></div>
        </li>
      </ol>
    </div>`;
}

function palaceEmptyState(onImported) {
  return html`
    ${pageHero({
      empty: true,
      titleId: "mp-empty-title",
      title: "Memory Studio",
      note: "Start with a familiar place or template, add stops inside each room, and review them over time.",
      cta: html`<button type="button" class="add" data-mp-toggle-create aria-expanded="${String(uiState.showCreateForm)}">${uiState.showCreateForm ? "Close" : "+ Create Palace"}</button>`,
    })}
    ${uiState.showCreateForm ? createPalaceForm() : ""}
    ${palaceHowItWorksCard()}
    ${palaceShareCard(null, onImported)}`;
}

function palaceSwitcher(activePalace, palaces, today) {
  if (palaces.length < 2) { return ""; }
  const idx = Math.max(0, palaces.findIndex(p => p.id === activePalace.id));
  return html`
    <div class="mp-switcher">
      <div class="mp-switcher-bar">
        <button type="button" class="mp-switcher-btn" data-mp-toggle-picker aria-expanded="${String(uiState.showPalacePicker)}">
          <span class="mp-sw-name">${activePalace.name}</span>
          <span class="mp-sw-meta mp-tabular">${idx + 1}/${palaces.length} ${uiState.showPalacePicker ? "▴" : "▾"}</span>
        </button>
        <div class="mp-stepper">
          <button type="button" class="nb" data-mp-palace-step="-1" aria-label="Previous palace">‹</button>
          <button type="button" class="nb" data-mp-palace-step="1" aria-label="Next palace">›</button>
        </div>
      </div>
      ${uiState.showPalacePicker ? html`
        <div class="mp-palace-grid" role="listbox" aria-label="Choose palace">
          ${palaces.map(p => {
            const st = palaceStats(p, today);
            const t = getPalaceTemplate(p.theme, getPalaceLocaleOpts());
            const on = p.id === activePalace.id;
            return html`
              <button type="button" role="option" aria-selected="${String(on)}" class="mp-pcard${on ? " on" : ""}" style="--c:${ROOM_ACCENTS[t.accent] || ROOM_ACCENTS.indigo}" data-mp-select-palace="${p.id}">
                <div class="mp-pcard-top">
                  <span class="mp-pcard-name">${p.name}</span>
                  ${st.due ? html`<span class="los-badge los-badge-warn mp-tabular">${st.due} due</span>` : html`<span class="mp-pcard-pct mp-tabular">${st.pct}%</span>`}
                </div>
                <div class="mp-pcard-sub mp-tabular">${st.rooms} zones · ${st.loci} stops</div>
                <div class="los-bar mp-mini-bar"><span class="los-bar-fill" style="width:${st.pct}%"></span></div>
              </button>`;
          })}
        </div>` : ""}
    </div>`;
}

function palaceMetaEditor(activePalace, tpl) {
  return html`
    <form id="mp-meta-form" data-mp-palace-id="${activePalace.id}" class="los-card los-inline-form mp-meta-drawer">
      <input name="subtitle" type="text" value="${activePalace.subtitle || ""}" placeholder="${tpl.description}" aria-label="Palace description">
      <button type="submit" class="btn primary">Save</button>
      <button type="button" class="btn" data-mp-toggle-meta>Cancel</button>
    </form>`;
}

function palaceWorkbenchHeader({ activePalace, palaces, dueLoci, allLoci, today }) {
  const tpl = getPalaceTemplate(activePalace.theme, getPalaceLocaleOpts());
  const subtitle = activePalace.subtitle || tpl.description;
  const isHome = (state.settings?.palacePrefs?.homePalaceId || null) === activePalace.id;
  const primaryCta = dueLoci.length
    ? html`<button type="button" class="btn primary" data-mp-tab="recall">Review (${dueLoci.length})</button>`
    : (allLoci.length ? html`<button type="button" class="btn primary" data-mp-tour="start">Route Test</button>` : "");
  return html`
    <div class="mp-wb-nav-row">
      <button type="button" class="btn-ghost mp-back-gal" data-mp-show-gallery>‹ All Palaces</button>
    </div>
    <div class="los-card mp-wb-header" role="region" aria-label="${activePalace.name} summary">
      <div class="mp-wb-top">
        <div class="mp-wb-title-row">
          <h2 class="mp-wb-title">${activePalace.name}</h2>
          ${isHome ? html`<span class="los-badge mp-home-badge">★ Home</span>` : ""}
        </div>
        <div class="mp-wb-actions">
          ${primaryCta}
          ${overflowMenu({
            label: `More options for ${activePalace.name}`,
            items: [
              { label: isHome ? "★ Home Palace" : "Set as Home", attr: "data-mp-set-home", value: activePalace.id, active: isHome, pressed: isHome },
              { label: "Edit details", attr: "data-mp-toggle-meta", active: uiState.showMetaEdit, expanded: uiState.showMetaEdit },
              dueLoci.length && allLoci.length ? { label: "Route Test", attr: "data-mp-tour", value: "start" } : null,
              { label: "How it works", attr: "data-mp-toggle-guide", active: uiState.showGuide, expanded: uiState.showGuide },
            ],
          })}
        </div>
      </div>
      <div class="mp-wb-title-block">
        <p class="muted mp-subtitle">${subtitle}</p>
      </div>
      ${palaceQueueBar(allLoci, today)}
    </div>
    ${uiState.showGuide ? palaceHowItWorksCard({ showClose: true }) : ""}
    ${uiState.showMetaEdit ? palaceMetaEditor(activePalace, tpl) : ""}
    ${palaceSwitcher(activePalace, palaces, today)}`;
}

function palaceFocusHeader({ activePalace, dueCount, tourActive }) {
  return html`
    <div class="mp-focus-bar" role="banner" aria-label="Review mode header">
      <button type="button" class="btn-ghost mp-focus-back" ${tourActive ? `data-mp-tour="exit"` : `data-mp-tab="explore"`}>← Back</button>
      <span class="mp-focus-title">${activePalace.name}</span>
      <span class="los-badge mp-tabular ${dueCount ? "los-badge-active" : ""}">${tourActive ? "Route Test" : `${dueCount} due`}</span>
    </div>`;
}

function palaceModeTabs({ dueCount, kbCount }) {
  const shelfCount = Array.isArray(state.settings?.discoverShelfItemIds) ? state.settings.discoverShelfItemIds.length : 0;
  const tabs = [
    { id: "explore", label: "Ledger" },
    { id: "recall", label: dueCount ? `Recall (${dueCount})` : "Recall" },
    { id: "knowledge", label: kbCount ? `Notes (${kbCount})` : "Notes" },
    { id: "shelves", label: shelfCount ? `Shelves (${shelfCount})` : "Shelves" },
    { id: "more", label: "Settings" },
  ];
  const hint = uiState.activeTab === "shelves"
    ? "Books, films, shows, and topics saved from Discover → Library."
    : (MODE_DESCRIPTIONS[uiState.activeTab] || MODE_DESCRIPTIONS.explore);
  return segmentedTabs({
    tabs,
    activeId: uiState.activeTab,
    attr: "data-mp-tab",
    label: "Memory Palace workspace modes",
    hint,
  });
}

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
  if (!scenarios.length) {
    return html`<p class="muted mp-empty-hint">No matching room scenarios.</p>`;
  }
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
  if (!zones.length) {
    return html`<p class="muted mp-empty-hint">No matching zone layouts.</p>`;
  }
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

function reusableTemplatesSection(hasPalaces, query = "", viewMode = "cards", { svgMatches = 0 } = {}) {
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
      items: GALLERY_FILTERS.map(f => ({
        ...f,
        active: uiState.galleryFilter === f.value,
      })),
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

function galleryTabContent({ palaces, filteredPalaces, viewMode, today, homeId, onImported }) {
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
      ${palaces.length ? palaceItems : palaceEmptyState(onImported)}
    </section>
    ${palaceShelvesSection()}
    <details class="los-card mp-tool-card">
      <summary class="mp-tool-sum">
        <span class="mp-tool-copy"><b>Connected Brain</b><small class="muted">Topic connections across all palaces or filtered by palace</small></span>
        <span class="mp-lt-chev" aria-hidden="true">▾</span>
      </summary>
      <div class="mp-tool-body">${knowledgeGraphCard()}</div>
    </details>`;
}

function palaceGalleryView({ palaces, today, homeId, onImported }) {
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
    });
  return html`
    <section class="los-palace" aria-label="Memory Studio">
      ${galleryHeader({ palaces, maxPalaces, atCap, totalStops, totalDue, avgMastery })}
      ${universalStudioBar(viewMode)}
      ${uiState.showCreateForm ? createPalaceForm() : ""}
      ${content}
    </section>`;
}

function resolveActivePalace(palaces, homePalace) {
  const active = (uiState.viewMode === "auto" && homePalace)
    ? homePalace
    : (palaces.find(p => p.id === uiState.selectedPalaceId) || homePalace || palaces[0] || null);
  if (active && uiState.selectedPalaceId !== active.id) {
    uiState.selectedPalaceId = active.id;
  }
  return active;
}

function palaceExploreBody(activePalace, allLoci, today) {
  const mapPane = uiState.mobileExplorePane === "map";
  const switcher = uiState.showSchematic ? html`
    <div class="mp-mobile-pane-bar" role="tablist" aria-label="Switch between room map and stops list">
      <button type="button" role="tab" aria-selected="${String(mapPane)}" class="mp-seg-btn${mapPane ? " on" : ""}" data-mp-mobile-pane="map">Room Map</button>
      <button type="button" role="tab" aria-selected="${String(!mapPane)}" class="mp-seg-btn${!mapPane ? " on" : ""}" data-mp-mobile-pane="list">Stops (${allLoci.length})</button>
    </div>` : "";
  const layoutCls = uiState.showSchematic ? `mp-explore-grid mp-pane-${mapPane ? "map" : "list"}` : "mp-explore-stack";
  return html`
    ${switcher}
    <div class="${layoutCls}">
      ${uiState.showSchematic ? palaceSceneCard(activePalace, allLoci, today) : ""}
      ${palaceZonesSection(activePalace, allLoci, today)}
    </div>`;
}

function palaceActiveTabBody({ activePalace, allLoci, recallDueLoci, masteryPct, knowledge, palaces, today, onImported }) {
  if (uiState.activeTab === "explore") { return palaceExploreBody(activePalace, allLoci, today); }
  if (uiState.activeTab === "recall") { return palaceRecallDeck(recallDueLoci, masteryPct, allLoci, today); }
  if (uiState.activeTab === "knowledge") { return palaceKnowledgeTab(knowledge, palaces); }
  if (uiState.activeTab === "shelves") { return palaceShelvesSection(); }
  if (uiState.activeTab === "more") { return palaceMoreTab(activePalace, onImported); }
  return "";
}

export function memoryPalaceView() {
  const vm = buildLifeOsViewModel();
  const palaces = vm.palaces || [];
  const dueLoci = vm.dueLoci || [];
  const homeId = state.settings?.palacePrefs?.homePalaceId || null;
  const homePalace = homeId ? palaces.find(p => p.id === homeId) || null : null;

  const linkedPalaceId = palaceVs().selectedPalaceId;
  if (linkedPalaceId) {
    uiState.selectedPalaceId = linkedPalaceId;
    uiState.viewMode = "palace";
    palaceVs().selectedPalaceId = null;
  }

  const onImported = imported => {
    uiState.selectedPalaceId = imported.id;
    uiState.viewMode = "palace";
    uiState.showPalacePicker = false;
    uiState.activeTab = "explore";
  };

  bindPalaceShareState(() => (buildLifeOsViewModel().palaces || []).find(p => p.id === uiState.selectedPalaceId) || (buildLifeOsViewModel().palaces || [])[0] || null);

  if (!palaces.length) {
    return html`<section class="los-palace" aria-label="Memory Palace Workbench">${palaceEmptyState(onImported)}${palaceShelvesSection()}${reusableTemplatesSection(false)}</section>`;
  }

  if (uiState.viewMode === "gallery" || (uiState.viewMode === "auto" && !homePalace)) {
    return palaceGalleryView({ palaces, today: vm.today, homeId: homePalace?.id || null, onImported });
  }

  const activePalace = resolveActivePalace(palaces, homePalace);
  const knowledge = (state.knowledgeBank || []).filter(item => !item.palaceLink);
  const allLoci = (activePalace.rooms || []).flatMap(r => (r.loci || []).map(l => ({ ...l, roomName: r.name, roomId: r.id })));
  const activeCount = allLoci.filter(l => !l.suspended).length;
  const masteredCount = allLoci.filter(l => !l.suspended && (l.reps || 0) >= 3).length;
  const masteryPct = activeCount ? Math.round((masteredCount / activeCount) * 100) : 0;
  const palaceDueLoci = dueLoci.filter(d => d.palaceId === activePalace.id);
  const recallDueLoci = state.settings?.palacePrefs?.recallScope === "active" ? palaceDueLoci : dueLoci;
  const tourList = uiState.tourReverse ? [...allLoci].reverse() : allLoci;
  const tourItem = uiState.tourActive && tourList.length ? tourList[Math.max(0, Math.min(tourList.length - 1, uiState.tourIndex))] : null;
  const focusReview = uiState.activeTab === "recall" || uiState.tourActive;

  return html`
    <section class="los-palace${focusReview ? " mp-focus-mode" : ""}" aria-label="Memory Palace Workbench">
      ${focusReview
        ? palaceFocusHeader({ activePalace, dueCount: recallDueLoci.length, tourActive: uiState.tourActive })
        : html`${palaceWorkbenchHeader({ activePalace, palaces, dueLoci: palaceDueLoci, allLoci, today: vm.today })}${palaceModeTabs({ dueCount: recallDueLoci.length, kbCount: knowledge.length })}`}
      ${uiState.tourActive ? palaceTourCard(tourItem, allLoci.length) : palaceActiveTabBody({ activePalace, allLoci, recallDueLoci, masteryPct, knowledge, palaces, today: vm.today, onImported })}
    </section>`;
}

export function bindMemoryPalace() {
  // Handlers are registered once via ui-kit.js global delegation across split modules.
}

onSubmit("mp-create-form", async form => {
  const fd = new FormData(form);
  const preview = uiState.createPreview;
  const usePreview = Boolean(preview && preview.zones && preview.zones.length);
  const theme = String(fd.get("theme") || uiState.selectedTemplate || "home").trim();
  const tpl = getPalaceTemplate(usePreview ? (preview.theme || theme) : theme, getPalaceLocaleOpts());
  const starterRooms = usePreview
    ? preview.zones.map((z, i) => ({
      id: `rm_${Date.now()}_${i}`,
      name: z.name,
      color: z.color || ["indigo", "amber", "emerald"][i % 3],
      ...(z.compass ? { compass: z.compass } : {}),
      ...(Number.isFinite(z.gridX) ? { gridX: z.gridX } : {}),
      ...(Number.isFinite(z.gridY) ? { gridY: z.gridY } : {}),
      props: [],
      loci: [],
    }))
    : tpl.starterZones.map((zoneName, i) => ({
      id: `rm_${Date.now()}_${i}`,
      name: zoneName,
      color: ["indigo", "amber", "emerald"][i % 3],
      props: [],
      loci: [],
    }));
  const rawName = String(fd.get("name") || "").trim();
  const rawSubtitle = String(fd.get("subtitle") || "").trim();
  const rawStory = String(fd.get("story") || uiState.createStoryText || "").trim();
  const res = await dispatch("palace/create", {
    name: rawName || (usePreview ? preview.name : ""),
    theme: tpl.id,
    subtitle: rawSubtitle || (usePreview ? preview.subtitle : ""),
    story: rawStory,
    rooms: starterRooms,
  });
  reportResult(res, usePreview ? `Palace created with ${starterRooms.length} parsed zones.` : "Palace created.");
  if (res && res.ok && res.palace) {
    uiState.selectedPalaceId = res.palace.id;
    uiState.viewMode = "palace";
    uiState.selectedRoomId = res.palace.rooms?.[0]?.id || null;
    uiState.selectedLocusIds.clear();
    const vs = sceneUi();
    vs.roomFilter = "all";
    vs.selectedLocusId = null;
    vs.revealedId = null;
    vs.selectedPropId = null;
    uiState.showCreateForm = false;
    uiState.showPalacePicker = false;
    uiState.createStoryText = "";
    uiState.createNameText = "";
    uiState.createSubtitleText = "";
    uiState.createPreview = null;
    uiState.activeTab = "explore";
    render();
  }
});

onSubmit("mp-meta-form", async form => {
  const fd = new FormData(form);
  const res = await dispatch("palace/updateMeta", {
    palaceId: form.dataset.mpPalaceId,
    subtitle: String(fd.get("subtitle") || "").trim(),
  });
  reportResult(res, "Description saved.");
  if (res && res.ok) {
    uiState.showMetaEdit = false;
    render();
  }
});

let galSearchTimer = null;

if (typeof document !== "undefined" && !document.documentElement.dataset.mpShellBound) {
  document.documentElement.dataset.mpShellBound = "1";
  document.addEventListener("change", e => {
    const el = e.target;
    if (el && el.dataset && el.dataset.mpTplPick) {
      uiState.selectedTemplate = el.dataset.mpTplPick;
      render();
    }
  });
  document.addEventListener("input", e => {
    const el = e.target;
    if (!el) { return; }
    if (el.id === "mp-story-input") {
      uiState.createStoryText = el.value || "";
      return;
    }
    if (el.id === "mp-create-name") {
      uiState.createNameText = el.value || "";
      return;
    }
    if (el.id === "mp-create-subtitle") {
      uiState.createSubtitleText = el.value || "";
      return;
    }
    if (el.id === "mp-gal-search") {
      uiState.gallerySearch = el.value || "";
      clearTimeout(galSearchTimer);
      galSearchTimer = setTimeout(() => {
        render();
        const next = document.getElementById("mp-gal-search");
        if (next) {
          next.focus();
          try { next.setSelectionRange(next.value.length, next.value.length); } catch { /* noop */ }
        }
      }, 150);
    }
  });
  document.addEventListener("keydown", e => {
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) { return; }
    const tag = e.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) { return; }
    const input = document.getElementById("mp-gal-search");
    if (input) {
      e.preventDefault();
      input.focus();
    }
  });
}

onAction("data-mp-gal-clear", () => {
  uiState.gallerySearch = "";
  uiState.searchScopeFilter = "all";
  render();
  document.getElementById("mp-gal-search")?.focus();
});

onAction("data-mp-search-pill", el => {
  const next = el.dataset.mpSearchPill || "all";
  uiState.searchScopeFilter = ["all", "palaces", "scenarios", "zones", "svg"].includes(next) ? next : "all";
  render();
});

onAction("data-mp-tpl-jump", el => {
  const target = el.dataset.mpTplJump;
  if (["scenarios", "zones", "svg"].includes(target)) {
    uiState.searchScopeFilter = target;
    render();
  }
});

onAction("data-mp-gal-filter", el => {
  uiState.galleryFilter = el.dataset.mpGalFilter || "all";
  render();
});

onAction("data-mp-gal-filter-reset", () => {
  uiState.galleryFilter = "all";
  render();
});

onChange("data-mp-gal-sort", el => {
  uiState.gallerySort = el.value || "name";
  render();
});

onAction("data-mp-gal-view", el => {
  const v = el.dataset.mpGalView;
  uiState.galleryView = v === "list" || v === "compact" ? v : "cards";
  render();
});

onAction("data-mp-studio-tab", el => {
  uiState.studioTab = el.dataset.mpStudioTab === "templates" ? "templates" : "palaces";
  render();
});

onAction("data-mp-open-tpl-tab", el => {
  const next = el.dataset.mpOpenTplTab;
  uiState.studioTab = "templates";
  uiState.tplTab = next === "zones" || next === "svg" ? next : "scenarios";
  uiState.tplFilter = "all";
  render();
});

onAction("data-mp-tpl-tab", el => {
  const next = el.dataset.mpTplTab;
  uiState.tplTab = next === "zones" || next === "svg" ? next : "scenarios";
  uiState.tplFilter = "all";
  render();
});

onAction("data-mp-tpl-filter", el => {
  uiState.tplFilter = el.dataset.mpTplFilter || "all";
  render();
});

onAction("data-mp-tpl-filter-reset", () => {
  uiState.tplFilter = "all";
  render();
});

onChange("data-mp-tpl-sort", el => {
  uiState.tplSort = el.value || "name";
  render();
});

onAction("data-mp-tab", el => {
  uiState.activeTab = el.dataset.mpTab || "explore";
  render();
});

onAction("data-mp-mobile-pane", el => {
  uiState.mobileExplorePane = el.dataset.mpMobilePane === "map" ? "map" : "list";
  render();
});

onAction("data-mp-copy-coach", async () => {
  const palaces = buildLifeOsViewModel().palaces || [];
  const active = palaces.find(p => p.id === uiState.selectedPalaceId) || palaces[0] || null;
  const prompt = buildCoachPalacePrompt({ palace: active, ...getPalaceLocaleOpts() });
  try {
    await navigator.clipboard.writeText(prompt);
    toast("Coach AI prompt copied.", false, { tone: "ok" });
  } catch {
    toast("Could not copy automatically — clipboard access blocked.", false, { tone: "info" });
  }
});

onAction("data-mp-quick-sample", async el => {
  const vm = buildLifeOsViewModel();
  const totalStops = Math.max(50, Math.min(2000, Number(el.dataset.mpQuickSample) || 400));
  const generated = generateLargeSamplePalace({ preset: "dsa", zoneCount: 15, totalStops, today: vm.today });
  const res = await dispatch("palace/create", generated);
  reportResult(res, `Generated ${totalStops} stops across 15 zones.`);
  if (res && res.ok && res.palace) {
    uiState.selectedPalaceId = res.palace.id;
    uiState.viewMode = "palace";
    resetPalaceViewState();
    uiState.showCreateForm = false;
    uiState.showPalacePicker = false;
    uiState.activeTab = "explore";
    render();
  }
});

onAction("data-mp-toggle-settings", () => {
  uiState.showGallerySettings = !uiState.showGallerySettings;
  if (uiState.showGallerySettings) { uiState.showCreateForm = false; }
  render();
});

onAction("data-mp-toggle-guide", () => {
  uiState.showGuide = !uiState.showGuide;
  render();
});

onAction("data-mp-toggle-create", () => {
  if (!uiState.showCreateForm) {
    const count = (state.memoryPalaces || []).length;
    const max = getMaxPalaces();
    if (count >= max) {
      toast(`Palace limit reached (${count}/${max}). Delete a palace or raise the cap in Admin Console.`, false, { tone: "err" });
      return;
    }
  }
  uiState.showCreateForm = !uiState.showCreateForm;
  if (uiState.showCreateForm) { uiState.showMetaEdit = false; uiState.showGallerySettings = false; }
  render();
});

onAction("data-mp-parse-story", () => {
  const input = typeof document !== "undefined" ? document.getElementById("mp-story-input") : null;
  const text = String(input ? input.value : uiState.createStoryText || "").trim();
  uiState.createStoryText = text;
  if (!text) {
    toast("Describe your place first to preview its layout.", false, { tone: "info" });
    return;
  }
  const parsed = parsePalaceDescription(text);
  if (!parsed.zones.length) {
    toast("Could not spot any rooms yet — try naming rooms and sides (e.g. north-west).", false, { tone: "info" });
    return;
  }
  uiState.createPreview = parsed;
  if (!uiState.createNameText.trim() && parsed.name) {
    uiState.createNameText = parsed.name;
  }
  if (!uiState.createSubtitleText.trim() && parsed.subtitle) {
    uiState.createSubtitleText = parsed.subtitle;
  }
  uiState.selectedTemplate = parsed.theme || uiState.selectedTemplate;
  render();
});

onAction("data-mp-clear-story", () => {
  uiState.createStoryText = "";
  uiState.createPreview = null;
  render();
});

onAction("data-mp-drop-preview-zone", el => {
  const idx = Number(el.dataset.mpDropPreviewZone);
  if (!uiState.createPreview || !Number.isInteger(idx)) { return; }
  const next = uiState.createPreview.zones.filter((_, i) => i !== idx);
  uiState.createPreview = next.length ? { ...uiState.createPreview, zones: next } : null;
  render();
});

onAction("data-mp-toggle-meta", () => {
  uiState.showMetaEdit = !uiState.showMetaEdit;
  if (uiState.showMetaEdit) { uiState.showCreateForm = false; }
  render();
});

onAction("data-mp-toggle-picker", () => {
  uiState.showPalacePicker = !uiState.showPalacePicker;
  render();
});

function resetPalaceViewState() {
  uiState.selectedRoomId = null;
  uiState.showMetaEdit = false;
  uiState.editingLocusId = null;
  uiState.searchQuery = "";
  uiState.filter = "all";
  uiState.page = 1;
  uiState.selectAllMatching = false;
  uiState.focusedRowIndex = -1;
  uiState.zoneSearch = "";
  uiState.scenePinPage = 1;
  uiState.ignoreDailyCaps = false;
  uiState.tourActive = false;
  uiState.tourIndex = 0;
  uiState.selectedLocusIds.clear();
  uiState.buriedLocusIds.clear();
  const vs = sceneUi();
  vs.roomFilter = "all";
  vs.selectedLocusId = null;
  vs.revealedId = null;
  vs.selectedPropId = null;
}

onAction("data-mp-palace-step", el => {
  const palaces = buildLifeOsViewModel().palaces || [];
  if (palaces.length < 2) { return; }
  const idx = Math.max(0, palaces.findIndex(p => p.id === uiState.selectedPalaceId));
  const next = (idx + (Number(el.dataset.mpPalaceStep) || 0) + palaces.length) % palaces.length;
  uiState.selectedPalaceId = palaces[next].id;
  resetPalaceViewState();
  render();
});

onAction("data-mp-select-palace", el => {
  uiState.selectedPalaceId = el.dataset.mpSelectPalace;
  uiState.viewMode = "palace";
  uiState.showPalacePicker = false;
  resetPalaceViewState();
  render();
});

export function openPalaceById(palaceId, { roomId = "", tab = "explore", showMetaEdit = false } = {}) {
  if (!palaceId) { return; }
  uiState.selectedPalaceId = palaceId;
  uiState.viewMode = "palace";
  uiState.activeTab = ["explore", "recall", "knowledge", "more"].includes(tab) ? tab : "explore";
  uiState.showPalacePicker = false;
  uiState.showCreateForm = false;
  uiState.showMetaEdit = Boolean(showMetaEdit);
  resetPalaceViewState();
  if (roomId) { uiState.selectedRoomId = roomId; }
  render();
}

export function openPalaceTab(tab = "explore") {
  uiState.activeTab = ["explore", "recall", "knowledge", "more"].includes(tab) ? tab : "explore";
  uiState.viewMode = "palace";
  uiState.showPalacePicker = false;
  uiState.showCreateForm = false;
  uiState.showMetaEdit = false;
  render();
}

export function openCreatePalaceForm() {
  uiState.viewMode = "gallery";
  uiState.showCreateForm = true;
  uiState.showMetaEdit = false;
  uiState.showGallerySettings = false;
  uiState.showPalacePicker = false;
  render();
}

onAction("data-mp-open-palace", el => {
  openPalaceById(el.dataset.mpOpenPalace);
});

onAction("data-mp-review-palace", el => {
  openPalaceById(el.dataset.mpReviewPalace, { tab: "recall" });
});

onAction("data-mp-gal-filter-due", () => {
  uiState.studioTab = "palaces";
  uiState.galleryFilter = uiState.galleryFilter === "due" ? "all" : "due";
  render();
});

onAction("data-mp-show-gallery", () => {
  uiState.viewMode = "gallery";
  uiState.showCreateForm = false;
  uiState.showMetaEdit = false;
  uiState.showPalacePicker = false;
  render();
});

onAction("data-mp-set-home", el => {
  const id = el.dataset.mpSetHome || "";
  const curHome = state.settings?.palacePrefs?.homePalaceId || null;
  const next = curHome === id ? null : id;
  setPalacePref("homePalaceId", next);
  toast(next ? "Set as Home palace — opens directly next time." : "Home palace cleared — All Palaces gallery will open first.", false, { tone: "ok" });
  render();
});

onAction("data-mp-use-scenario", el => {
  const themeId = el.dataset.mpUseScenario || "home";
  const scenario = SCENARIO_TEMPLATES.find(s => s.id === themeId);
  const palaces = buildLifeOsViewModel().palaces || [];
  if (!palaces.length) {
    uiState.selectedTemplate = themeId;
    uiState.showCreateForm = true;
    render();
    return;
  }
  openTargetPickerDialog({
    title: `Use scenario: ${scenario?.name || themeId}`,
    description: "Apply this room scenario to an existing palace or use it to create a new one.",
    confirmLabel: "Apply",
    palaces,
    allowNewPalace: true,
    onConfirm: async ({ isNewPalace, palaceId }) => {
      if (isNewPalace) {
        const max = getMaxPalaces();
        if (palaces.length >= max) {
          toast(`Palace limit reached (${palaces.length}/${max}). Delete a palace or raise the cap in Admin Console.`, false, { tone: "err" });
          return;
        }
        uiState.selectedTemplate = themeId;
        uiState.showCreateForm = true;
        render();
        return;
      }
      if (!palaceId) { return; }
      const target = palaces.find(p => p.id === palaceId);
      const res = await dispatch("palace/updateMeta", { palaceId, theme: themeId });
      reportResult(res, `Applied "${scenario?.name || themeId}" to ${target?.name || "palace"}.`);
      if (res?.ok) {
        uiState.selectedPalaceId = palaceId;
        uiState.viewMode = "palace";
        uiState.activeTab = "explore";
        render();
      }
    },
  });
});

onAction("data-mp-add-zone-tpl", async el => {
  const tplId = el.dataset.mpAddZoneTpl;
  const tpl = getZoneTemplate(tplId);
  if (!tpl) { return; }
  const palaces = buildLifeOsViewModel().palaces || [];
  if (!palaces.length) {
    toast("Create a palace first to add a zone template.", false, { tone: "info" });
    uiState.showCreateForm = true;
    render();
    return;
  }
  const addZoneToPalace = async target => {
    const res = await dispatch("palace/addRoom", {
      palaceId: target.id,
      name: tpl.name,
      color: tpl.color || "indigo",
    });
    if (!res?.ok || !res.room?.id) {
      reportResult(res, "");
      return;
    }
    for (const prop of (tpl.props || [])) {
      await dispatch("palace/addProp", {
        palaceId: target.id,
        roomId: res.room.id,
        kind: prop.kind,
        label: prop.label,
        variant: prop.variant,
        x: prop.x,
        y: prop.y,
      });
    }
    uiState.selectedPalaceId = target.id;
    uiState.viewMode = "palace";
    uiState.selectedRoomId = res.room.id;
    uiState.showAddRoomForm = false;
    uiState.activeTab = "explore";
    const vs = sceneUi();
    vs.roomFilter = res.room.id;
    vs.focusedPropId = null;
    vs.selectedPropId = null;
    vs.selectedLocusId = null;
    toast(`Added "${tpl.name}" with ${tpl.props.length} furniture items to ${target.name}.`, false, { tone: "ok" });
    render();
  };
  openTargetPickerDialog({
    title: `Add zone: ${tpl.name}`,
    description: "Choose which palace to add this pre-furnished zone layout into.",
    confirmLabel: "Add Zone",
    palaces,
    onConfirm: ({ palaceId }) => {
      const target = palaces.find(p => p.id === palaceId);
      if (target) { addZoneToPalace(target); }
    },
  });
});
