import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { buildCoachPalacePrompt, getPalaceTemplate, getPalaceTemplatesForLocale } from "#domain/memory-palace.js";
import { SCENARIO_TEMPLATES, ZONE_TEMPLATES, getZoneTemplate } from "#domain/palace-templates.js";
import { generateLargeSamplePalace } from "#domain/sample/palace-generator.js";
import { state } from "#domain/state.js";
import { dispatch } from "#application/dispatcher.js";
import { setPalacePref } from "#application/settings-commands.js";
import { html } from "#ui/kit/template.js";
import { onAction, onSubmit, pageHero, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { palaceSceneCard } from "./palace-scene.js";
import { sceneBackdrop } from "./palace-scene-art.js";
import { sceneUi } from "./palace-scene-interactions.js";
import { svgTemplateBrowser } from "./palace-template-browser.js";
import { bindPalaceShareState, palaceShareCard } from "./palace-share-card.js";
import { palaceQueueBar, palaceRecallDeck, palaceTourCard } from "./palace-recall.js";
import { palaceKnowledgeTab, palaceMoreTab, palaceZonesSection } from "./palace-zones.js";
import {
  MODE_DESCRIPTIONS,
  ROOM_ACCENTS,
  getPalaceLocaleOpts,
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

function createPalaceForm() {
  const templates = getPalaceTemplatesForLocale(getPalaceLocaleOpts());
  return html`
    <form id="mp-create-form" class="los-card mp-create-drawer">
      <div class="mp-head">
        <div>
          <h3>New Palace</h3>
          <p class="muted mp-subtitle">Select a structural layout template. Zones can be renamed or bulk-imported immediately.</p>
        </div>
        <button type="button" class="nb" data-mp-toggle-create>Close</button>
      </div>
      <div class="mp-tpl-grid" role="radiogroup" aria-label="Palace template">
        ${templates.map(tpl => templatePreviewCard(tpl))}
      </div>
      <div class="los-inline-form">
        <input name="name" type="text" placeholder="Palace name (e.g. Cranial Nerves, Contract Law)" required>
        <input name="subtitle" type="text" placeholder="Subject / deck note (optional)">
        <button type="submit" class="btn primary">+ Create Palace</button>
      </div>
      <div class="mp-controls">
        <button type="button" class="nb" data-mp-copy-coach>Copy Coach AI prompt</button>
        <button type="button" class="nb" data-mp-quick-sample="400">Generate 400-stop sample</button>
        <span class="meta">Or generate a procedural stress-test deck in one click.</span>
      </div>
    </form>`;
}

function palaceHowItWorksCard({ showClose = false } = {}) {
  return html`
    <div class="los-card mp-guide-card" aria-label="Workflow reference">
      <div class="mp-head">
        <div>
          <h3>Workbench Workflow</h3>
          <p class="muted mp-subtitle">Built for high-volume Method of Loci decks (100s–1,000s of stops).</p>
        </div>
        ${showClose ? html`<button type="button" class="nb" data-mp-toggle-guide>Hide</button>` : ""}
      </div>
      <ol class="mp-guide-steps">
        <li class="mp-guide-step">
          <span class="mp-guide-num" aria-hidden="true">1</span>
          <div><b>Create zones</b><small class="muted">Group stops by room, chapter, organ system, or syllabus section.</small></div>
        </li>
        <li class="mp-guide-step">
          <span class="mp-guide-num" aria-hidden="true">2</span>
          <div><b>Capture in bulk or inline</b><small class="muted">Use <b>Bulk Import</b> (TSV/CSV/Markdown) or the quick-add row with Tab/Enter.</small></div>
        </li>
        <li class="mp-guide-step">
          <span class="mp-guide-num" aria-hidden="true">3</span>
          <div><b>Drill with SM-2 &amp; reverse recall</b><small class="muted">Filter by Overdue, Leeches, or Cram Zone; undo any rating with Ctrl+Z.</small></div>
        </li>
      </ol>
    </div>`;
}

function palaceEmptyState(onImported) {
  return html`
    ${pageHero({
      empty: true,
      titleId: "mp-empty-title",
      title: "Memory Palace Workbench",
      note: "Combine a sequential Method of Loci index with SM-2 spaced repetition, bulk import, and leech tracking.",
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
  return html`
    <div class="los-card mp-wb-header" role="region" aria-label="${activePalace.name} summary">
      <div class="mp-head">
        <div class="mp-wb-title-block">
          <div class="mp-wb-nav-row">
            <button type="button" class="nb mp-back-gal" data-mp-show-gallery>‹ All Palaces</button>
            <button type="button" class="nb${isHome ? " on" : ""}" data-mp-set-home="${activePalace.id}" aria-pressed="${String(isHome)}">${isHome ? "★ Home" : "Set Home"}</button>
          </div>
          <h2 class="mp-wb-title">${activePalace.name}</h2>
          <p class="muted mp-subtitle">${subtitle}</p>
        </div>
        <div class="mp-controls">
          ${dueLoci.length ? html`<button type="button" class="btn primary" data-mp-tab="recall">Review (${dueLoci.length})</button>` : ""}
          ${allLoci.length ? html`<button type="button" class="nb" data-mp-tour="start">Route Test</button>` : ""}
          <button type="button" class="nb${uiState.showCreateForm ? " on" : ""}" data-mp-toggle-create aria-expanded="${String(uiState.showCreateForm)}">${uiState.showCreateForm ? "Close" : "+ New Palace"}</button>
          <button type="button" class="nb${uiState.showMetaEdit ? " on" : ""}" data-mp-toggle-meta aria-expanded="${String(uiState.showMetaEdit)}">Edit</button>
          <button type="button" class="nb${uiState.showGuide ? " on" : ""}" data-mp-toggle-guide aria-expanded="${String(uiState.showGuide)}">?</button>
        </div>
      </div>
      <div class="mp-search-group mp-header-search">
        <input id="mp-search" class="mp-search" type="search" placeholder="Search anchor, fact, cue, or zone..." value="${uiState.searchQuery}" aria-label="Search stops">
        <button type="button" class="nb${uiState.searchScope === "all" ? " on" : ""}" data-mp-search-scope title="Toggle between active palace and global library search">${uiState.searchScope === "all" ? "All palaces" : "This palace"}</button>
      </div>
      ${palaceQueueBar(allLoci, today)}
    </div>
    ${uiState.showGuide ? palaceHowItWorksCard({ showClose: true }) : ""}
    ${uiState.showMetaEdit ? palaceMetaEditor(activePalace, tpl) : ""}
    ${uiState.showCreateForm ? createPalaceForm() : ""}
    ${palaceSwitcher(activePalace, palaces, today)}`;
}

function palaceFocusHeader({ activePalace, dueCount, tourActive }) {
  return html`
    <div class="mp-focus-bar" role="banner" aria-label="Review mode header">
      <button type="button" class="nb mp-focus-back" ${tourActive ? `data-mp-tour="exit"` : `data-mp-tab="explore"`}>← Back</button>
      <span class="mp-focus-title">${activePalace.name}</span>
      <span class="los-badge mp-tabular ${dueCount ? "los-badge-active" : ""}">${tourActive ? "Route Test" : `${dueCount} due`}</span>
    </div>`;
}

function palaceModeTabs({ dueCount, kbCount }) {
  const tabs = [
    { id: "explore", label: "Ledger" },
    { id: "recall", label: dueCount ? `Recall (${dueCount})` : "Recall" },
    { id: "knowledge", label: kbCount ? `Notes (${kbCount})` : "Notes" },
    { id: "more", label: "Settings" },
  ];
  return html`
    <div class="mp-tabs-wrap">
      <div class="mp-segmented" role="tablist" aria-label="Memory Palace workspace modes">
        ${tabs.map(t => html`
          <button type="button" role="tab" class="mp-seg-btn${uiState.activeTab === t.id ? " on" : ""}" aria-selected="${String(uiState.activeTab === t.id)}" data-mp-tab="${t.id}">${t.label}</button>`)}
      </div>
      <p class="mp-mode-hint">${MODE_DESCRIPTIONS[uiState.activeTab] || MODE_DESCRIPTIONS.explore}</p>
    </div>`;
}

function galleryPalaceCard(palace, today, homeId) {
  const st = palaceStats(palace, today);
  const tpl = getPalaceTemplate(palace.theme, getPalaceLocaleOpts());
  const accent = ROOM_ACCENTS[tpl.accent] || ROOM_ACCENTS.indigo;
  const isHome = homeId === palace.id;
  return html`
    <article class="los-card mp-gal-card${isHome ? " mp-gal-home" : ""}" style="--c:${accent}">
      <button type="button" class="mp-gal-thumb" data-mp-open-palace="${palace.id}" aria-label="Open ${palace.name}">
        <svg viewBox="0 0 360 450" class="mp-gal-svg" aria-hidden="true">${sceneBackdrop(palace.theme || "home")}</svg>
        ${isHome ? html`<span class="mp-gal-home-pill">Home</span>` : ""}
        ${st.due > 0 ? html`<span class="mp-gal-due-pill mp-tabular">${st.due} due</span>` : html`<span class="mp-gal-ok-pill">${st.pct}%</span>`}
      </button>
      <div class="mp-gal-body">
        <div class="mp-gal-title-row">
          <button type="button" class="mp-gal-name" data-mp-open-palace="${palace.id}">${palace.name}</button>
        </div>
        <p class="muted mp-gal-sub">${palace.subtitle || tpl.description}</p>
        <div class="mp-gal-stats mp-tabular">
          <span>${st.rooms} zones</span>
          <span>·</span>
          <span>${st.loci} stops</span>
          <span>·</span>
          <span>${st.pct}% mastered</span>
        </div>
        <div class="mp-gal-progress" aria-hidden="true"><span style="width:${st.pct}%;background:${accent}"></span></div>
        <div class="mp-gal-actions">
          <button type="button" class="btn primary mp-gal-open-btn" data-mp-open-palace="${palace.id}">Open</button>
          <button type="button" class="nb${isHome ? " on" : ""}" data-mp-set-home="${palace.id}" aria-pressed="${String(isHome)}">${isHome ? "★ Home" : "Set Home"}</button>
        </div>
      </div>
    </article>`;
}

function reusableTemplatesSection(hasPalaces) {
  return html`
    <section class="los-card mp-tpl-library" aria-label="Reusable templates and scenarios">
      <div class="mp-head">
        <div>
          <h3>Reusable Templates &amp; Scenarios</h3>
          <p class="muted mp-subtitle">Drop-in room backdrops, pre-furnished zone layouts, and 180+ close-up SVG templates.</p>
        </div>
      </div>

      <div class="mp-tpl-block">
        <h4 class="mp-tpl-h">Room Scenarios</h4>
        <div class="mp-tpl-mini-grid">
          ${SCENARIO_TEMPLATES.map(s => html`
            <div class="mp-mini-card">
              <div class="mp-mini-thumb">
                <svg viewBox="0 0 360 450" class="mp-gal-svg" aria-hidden="true">${sceneBackdrop(s.id)}</svg>
              </div>
              <div class="mp-mini-meta">
                <b>${s.name}</b>
                <small class="muted">${s.description}</small>
                <button type="button" class="nb mp-mini-btn" data-mp-use-scenario="${s.id}">+ New Palace</button>
              </div>
            </div>`)}
        </div>
      </div>

      <div class="mp-tpl-block">
        <h4 class="mp-tpl-h">Pre-furnished Zone Layouts</h4>
        <div class="mp-tpl-zone-grid">
          ${ZONE_TEMPLATES.map(z => html`
            <div class="mp-ztpl-card" style="--c:${ROOM_ACCENTS[z.color] || ROOM_ACCENTS.indigo}">
              <div class="mp-ztpl-head">
                <b>${z.name}</b>
                <span class="meta">${z.props.length} items</span>
              </div>
              <small class="muted">${z.description}</small>
              <div class="mp-ztpl-props">${z.props.map(p => html`<span class="mp-prop-chip">${p.label}</span>`)}</div>
              <button type="button" class="nb mp-mini-btn" data-mp-add-zone-tpl="${z.id}"${hasPalaces ? "" : " disabled"}>+ Add Zone</button>
            </div>`)}
        </div>
      </div>

      ${svgTemplateBrowser({ hasPalaces })}
    </section>`;
}

function palaceGalleryView({ palaces, today, homeId, onImported }) {
  const totalStops = palaces.reduce((sum, p) => sum + (p.rooms || []).reduce((s, r) => s + (r.loci || []).length, 0), 0);
  const totalDue = palaces.reduce((sum, p) => sum + palaceStats(p, today).due, 0);
  return html`
    <section class="los-palace" aria-label="All Memory Palaces">
      <div class="los-card mp-wb-header">
        <div class="mp-head">
          <div class="mp-wb-title-block">
            <h2 class="mp-wb-title">Memory Palaces</h2>
            <p class="muted mp-subtitle mp-tabular">${palaces.length} palace${palaces.length === 1 ? "" : "s"} · ${totalStops} stops · ${totalDue} due${homeId ? " · Home palace pinned" : " · Pick a Home palace to open it directly"}</p>
          </div>
          <div class="mp-controls">
            <button type="button" class="btn primary" data-mp-toggle-create>${uiState.showCreateForm ? "Close" : "+ New Palace"}</button>
            <button type="button" class="nb" data-mp-quick-sample="400">Generate 400-stop sample</button>
          </div>
        </div>
      </div>
      ${uiState.showCreateForm ? createPalaceForm() : ""}
      ${palaces.length
        ? html`<div class="mp-gal-grid">${palaces.map(p => galleryPalaceCard(p, today, homeId))}</div>`
        : palaceEmptyState(onImported)}
      ${reusableTemplatesSection(palaces.length > 0)}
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
    return html`<section class="los-palace" aria-label="Memory Palace Workbench">${palaceEmptyState(onImported)}${reusableTemplatesSection(false)}</section>`;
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
  const theme = String(fd.get("theme") || uiState.selectedTemplate || "home").trim();
  const tpl = getPalaceTemplate(theme, getPalaceLocaleOpts());
  const starterRooms = tpl.starterZones.map((zoneName, i) => ({
    id: `rm_${Date.now()}_${i}`,
    name: zoneName,
    color: ["indigo", "amber", "emerald"][i % 3],
    props: [],
    loci: [],
  }));
  const res = await dispatch("palace/create", {
    name: String(fd.get("name") || "").trim(),
    theme: tpl.id,
    subtitle: String(fd.get("subtitle") || "").trim(),
    rooms: starterRooms,
  });
  reportResult(res, "Palace created.");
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

if (typeof document !== "undefined" && !document.documentElement.dataset.mpShellBound) {
  document.documentElement.dataset.mpShellBound = "1";
  document.addEventListener("change", e => {
    const el = e.target;
    if (el && el.dataset && el.dataset.mpTplPick) {
      uiState.selectedTemplate = el.dataset.mpTplPick;
      render();
    }
  });
}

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
  const generated = generateLargeSamplePalace({ preset: "anatomy", zoneCount: 15, totalStops, today: vm.today });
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

onAction("data-mp-toggle-guide", () => {
  uiState.showGuide = !uiState.showGuide;
  render();
});

onAction("data-mp-toggle-create", () => {
  uiState.showCreateForm = !uiState.showCreateForm;
  if (uiState.showCreateForm) { uiState.showMetaEdit = false; }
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

onAction("data-mp-open-palace", el => {
  uiState.selectedPalaceId = el.dataset.mpOpenPalace;
  uiState.viewMode = "palace";
  uiState.activeTab = "explore";
  uiState.showPalacePicker = false;
  resetPalaceViewState();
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
  uiState.selectedTemplate = themeId;
  uiState.showCreateForm = true;
  render();
});

onAction("data-mp-add-zone-tpl", async el => {
  const tplId = el.dataset.mpAddZoneTpl;
  const tpl = getZoneTemplate(tplId);
  if (!tpl) { return; }
  const palaces = buildLifeOsViewModel().palaces || [];
  const target = palaces.find(p => p.id === uiState.selectedPalaceId) || palaces[0] || null;
  if (!target) {
    toast("Create a palace first to add a zone template.", false, { tone: "info" });
    uiState.showCreateForm = true;
    render();
    return;
  }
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
});
