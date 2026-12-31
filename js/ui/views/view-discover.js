import { state, ui } from "#domain/state.js";
import { normalizeNarrativeState } from "#domain/narrative-mentors.js";
import { recommendForMentor } from "#domain/mentor-recommendations.js";
import { derivePatternObservations, normalizeExperiments } from "#domain/self-discovery.js";
import {
  CATALOG_TYPES,
  catalogTypeMeta,
  detectPlatform,
  normalizeDiscoverCatalog,
} from "#domain/discover-catalog.js";
import { PLAN_ICONS } from "./plan-icons.js";

import { navigateTo } from "#ui/kit/nav.js";
import { itemCard, itemGrid } from "#ui/kit/item-grid.js";
import { applyListQuery, listToolbar } from "#ui/kit/list-toolbar.js";
import { overflowMenu } from "#ui/kit/overflow-menu.js";
import { html } from "#ui/kit/template.js";
import { unifiedSearchView } from "#ui/kit/unified-search.js";

import { DISCOVER_ICONS, discoverIcon } from "./discover-icons.js";
import { discoverDetailView } from "./discover-detail.js";
import { tagDetailView } from "./tag-detail.js";
import { discoveryCard } from "./discovery-card.js";
import { mentorRecommendationsCard } from "./mentor-recommendations-card.js";
import { discoverState, getDiscoverTab, setDiscoverTab } from "./discover-state.js";
import { discoverLiveLookupCard } from "./discover-clip-lookup.js";
import { discoverLibraryView, discoverSavedView } from "./discover-library.js";
import { isSimpleScreen } from "#domain/ui-mode.js";
import { simpleDiscoverView } from "./simple-discover.js";
import { discoverPatternsView } from "./discover-patterns.js";
import "./discover-handlers.js";

export { getDiscoverTab };

const DISCOVER_VIEW_ICONS = {
  details: html`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="7" height="7" rx="1.5"/><path d="M13 6h8M13 10h6"/><rect x="3" y="13" width="7" height="7" rx="1.5"/><path d="M13 15h8M13 19h6"/></svg>`,
  grid: html`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/></svg>`,
  list: html`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>`,
};

const DISCOVER_PAGE_META = {
  library: { title: "Library", desc: "Books, movies, shows, songs, hobbies, techniques, and wiki concepts linked to your habits." },
  picks: { title: "Curated Picks", desc: "Hobbies, films, sports, books, and techniques shaped by your mentor and stated interests." },
  saved: { title: "Saved", desc: "Bookmarked recommendations and ideas saved in your Knowledge Bank." },
  experiments: { title: "Experiments", desc: "Low-pressure curiosity questions with observations and optional takeaways." },
  patterns: { title: "Patterns", desc: "Tentative evidence-backed observations you can correct or dismiss anytime." },
};

function habitKeywordsFromState() {
  const names = (state.habits || []).map(h => h.name || "");
  const cats = (state.cats || []).map(c => c.name || "");
  return [...names, ...cats].filter(Boolean);
}

function getDiscoverData() {
  const nav = normalizeNarrativeState(state.settings?.narrative);
  const recs = recommendForMentor({
    mentorId: nav.selectedPersona || "companion",
    lifePhase: state.settings?.lifePhase || "",
    habitKeywords: habitKeywordsFromState(),
    category: "all",
    prefs: state.settings?.mentorRecommendations,
  });
  const catalog = normalizeDiscoverCatalog(state.settings?.discoverCatalog);
  const ongoing = catalog.filter(it => it.status === "ongoing");
  const knowledge = Array.isArray(state.knowledgeBank) ? state.knowledgeBank.filter(Boolean) : [];
  const experiments = normalizeExperiments(state.experiments);
  const activeExperiments = experiments.filter(e => e.status === "active");
  const patterns = derivePatternObservations(state, state.settings?.observationPrefs);
  return { recs, catalog, ongoing, knowledge, experiments, activeExperiments, patterns };
}

function discoverSearchBar(showViewToggle = true) {
  const config = {
    className: "los-universal-bar",
    label: "Search and layout for Discover",
    search: {
      id: "discover-search",
      value: discoverState.query,
      placeholder: "Search library, picks, saved ideas, experiments, patterns…",
      ariaLabel: "Search library, picks, saved ideas, experiments, and patterns",
      attr: "data-disc-search",
      clearAttr: "data-disc-search-clear",
      clearLabel: "Clear discover search",
    },
  };
  if (showViewToggle) {
    config.view = {
      value: discoverState.viewMode,
      ariaLabel: "Discover layout",
      attr: "data-disc-view",
      options: [
        { value: "cards", label: "Details (1 column)", icon: DISCOVER_VIEW_ICONS.details },
        { value: "compact", label: "Grid (2 columns)", icon: DISCOVER_VIEW_ICONS.grid },
        { value: "list", label: "List", icon: DISCOVER_VIEW_ICONS.list },
      ],
    };
  }
  return listToolbar(config);
}

function renderResultItems(items, { viewMode, badge, tab, getTitle, getDesc, getMeta }) {
  const isCompact = viewMode === "compact";
  return itemGrid({
    viewMode,
    items: items.map(it => itemCard({
      viewMode,
      title: getTitle(it),
      badge: viewMode === "list" ? html`<span class="los-badge">${badge}</span>` : "",
      meta: getMeta ? getMeta(it) : "",
      description: !isCompact && getDesc ? getDesc(it) : "",
      hitAttrs: `data-dtab="${tab}"`,
      ariaLabel: `Open ${getTitle(it)}`,
    })),
  });
}

function discoverSearchResults(query, data) {
  const viewMode = discoverState.viewMode;
  const library = applyListQuery(data.catalog || [], {
    query,
    getSearchText: it => `${it?.title || ""} ${it?.type || ""} ${it?.creator || ""} ${it?.siteName || ""} ${detectPlatform(it).label} ${it?.summary || ""} ${(it?.tags || []).join(" ")}`,
  });
  const picks = applyListQuery(data.recs.items || [], {
    query,
    getSearchText: r => `${r?.title || ""} ${r?.creatorOrType || ""} ${r?.summary || ""} ${(r?.tags || []).join(" ")}`,
  });
  const savedItems = [
    ...(data.recs.savedItems || []).map(r => ({ kind: "pick", id: r.id, title: r.title, sub: r.creatorOrType || "", note: r.summary || "" })),
    ...data.knowledge.map(k => ({ kind: "note", id: k.id, title: k.title || "Untitled idea", sub: k.appliedAt ? "Applied" : "Idea", note: k.summary || "" })),
  ];
  const saved = applyListQuery(savedItems, {
    query,
    getSearchText: s => `${s.title} ${s.sub} ${s.note}`,
  });
  const experiments = applyListQuery(data.experiments || [], {
    query,
    getSearchText: e => `${e?.question || ""} ${e?.idea || ""} ${e?.learning || ""} ${e?.status || ""}`,
  });
  const patterns = applyListQuery(data.patterns.observations || [], {
    query,
    getSearchText: o => `${o?.title || ""} ${o?.hypothesis || ""} ${o?.userCorrection || ""}`,
  });

  return unifiedSearchView({
    query,
    activeScope: discoverState.scope,
    scopeAttr: "data-disc-scope",
    expandAttr: "data-disc-scope",
    label: "Search results across Discover",
    pillsLabel: "Filter Discover search results",
    emptyText: `No library items, picks, saved ideas, experiments, or patterns match “${query}”.`,
    sections: [
      {
        id: "library",
        title: "Library",
        count: library.length,
        previewLimit: 4,
        render: expanded => renderResultItems(expanded ? library : library.slice(0, 4), {
          viewMode,
          badge: "Library",
          tab: "library",
          getTitle: it => it.title,
          getMeta: it => `${catalogTypeMeta(it.type).singular}${it.status === "ongoing" ? " · Ongoing" : ""}`,
          getDesc: it => [it.creator, it.summary].filter(Boolean).join(" · "),
        }),
      },
      {
        id: "picks",
        title: "Picks",
        count: picks.length,
        previewLimit: 4,
        render: expanded => renderResultItems(expanded ? picks : picks.slice(0, 4), {
          viewMode,
          badge: "Pick",
          tab: "picks",
          getTitle: r => r.title || "Untitled pick",
          getMeta: r => r.category || r.effortLevel || "",
          getDesc: r => r.summary || r.creatorOrType || "",
        }),
      },
      {
        id: "saved",
        title: "Saved",
        count: saved.length,
        previewLimit: 4,
        render: expanded => renderResultItems(expanded ? saved : saved.slice(0, 4), {
          viewMode,
          badge: "Saved",
          tab: "saved",
          getTitle: s => s.title,
          getMeta: s => s.sub,
          getDesc: s => s.note,
        }),
      },
      {
        id: "experiments",
        title: "Experiments",
        count: experiments.length,
        previewLimit: 4,
        render: expanded => renderResultItems(expanded ? experiments : experiments.slice(0, 4), {
          viewMode,
          badge: "Experiment",
          tab: "experiments",
          getTitle: e => e.question || "Untitled experiment",
          getMeta: e => e.status || "active",
          getDesc: e => e.idea || e.learning || "",
        }),
      },
      {
        id: "patterns",
        title: "Patterns",
        count: patterns.length,
        previewLimit: 4,
        render: expanded => renderResultItems(expanded ? patterns : patterns.slice(0, 4), {
          viewMode,
          badge: "Pattern",
          tab: "patterns",
          getTitle: o => o.title || "Observation",
          getMeta: o => o.confidence ? `${o.confidence} confidence` : "",
          getDesc: o => o.hypothesis || "",
        }),
      },
    ],
  });
}

function discoverTile({ tab, label, icon, badge, desc, addLabel, addAttr }) {
  return html`
      <article class="los-plan-tile">
        <button type="button" class="los-plan-tile-open" data-dtab="${tab}">
          <span class="los-plan-tile-head">
            <span class="los-plan-tile-label">
              <span class="los-plan-tile-icon" aria-hidden="true">${icon}</span>
              <span>${label}</span>
            </span>
          </span>
          <span class="los-plan-tile-desc">${desc}</span>
          <span class="los-plan-tile-foot">${badge}</span>
        </button>
        <button type="button" class="los-plan-add-btn" data-dtab="${addAttr}" aria-label="${addLabel}" title="${addLabel}">${PLAN_ICONS.plus}</button>
      </article>`;
}

function freshPicksSnapshot(recs) {
  const shown = (recs.items || []).slice(0, 3);
  return html`
      <section class="los-card los-plan-card" aria-label="Fresh picks">
        <div class="los-plan-card-head">
          <span class="meta"><b>Fresh picks</b> (${recs.items.length})</span>
          <button type="button" class="btn-ghost" data-dtab="picks">All picks →</button>
        </div>
        ${shown.length ? html`
          <ul class="los-list" style="margin:0">
            ${shown.map(item => html`
              <li class="los-list-item" style="align-items:flex-start;flex-direction:column;gap:4px">
                <div class="row wrap" style="gap:6px;align-items:center;width:100%">
                  <b class="grow">${item.title}</b>
                  <span class="los-badge">${item.category}</span>
                </div>
                <span class="meta">${item.creatorOrType}</span>
                <div class="row wrap" style="gap:6px;margin-top:2px">
                  <button type="button" class="nb chip" data-rec-save="${item.id}" aria-pressed="${String(item.saved)}">${item.saved ? "Saved" : "Save"}</button>
                  <button type="button" class="nb chip" data-disc-to-plan="${item.title}">+ Plan</button>
                  <button type="button" class="nb chip" data-disc-to-brain="${item.title}" data-disc-summary="${item.summary || item.creatorOrType || ""}">Save note</button>
                  <button type="button" class="nb chip" data-rec-dismiss="${item.id}">Dismiss</button>
                </div>
              </li>`)}
          </ul>` : html`<p class="empty" style="margin:0">No picks match your current filters. Open Picks to tune topics or restore dismissed items.</p>`}
      </section>`;
}

function activeExperimentsSnapshot(experiments) {
  const shown = experiments.slice(0, 3);
  return html`
      <section class="los-card los-plan-card" aria-label="Active experiments">
        <div class="los-plan-card-head">
          <span class="meta"><b>Active experiments</b> (${experiments.length})</span>
          <button type="button" class="btn-ghost" data-dtab="experiments">Manage →</button>
        </div>
        ${shown.length ? html`
          <ul class="los-list" style="margin:0">
            ${shown.map(exp => html`
              <li class="los-list-item" style="align-items:flex-start;flex-direction:column;gap:2px">
                <b>${exp.question}</b>
                <span class="meta">${exp.observations.length} observation${exp.observations.length === 1 ? "" : "s"}${exp.idea ? ` · ${exp.idea}` : ""}</span>
              </li>`)}
          </ul>` : html`<p class="empty" style="margin:0">No active experiments yet. Start with any small curiosity you want to notice.</p>`}
      </section>`;
}

function discoverOverviewView(data) {
  const savedCount = data.recs.savedItems.length + data.knowledge.length;
  const interestsText = data.recs.prefs?.interestsText || "";
  const tiles = [
    discoverTile({
      tab: "picks",
      label: "Picks",
      icon: DISCOVER_ICONS.picks,
      badge: html`<span class="los-badge${data.recs.items.length ? " los-badge-active" : ""}">${data.recs.items.length} matches</span>`,
      desc: `Curated by ${data.recs.mentorName} for your topics`,
      addLabel: "Browse picks",
      addAttr: "picks",
    }),
    discoverTile({
      tab: "saved",
      label: "Saved",
      icon: DISCOVER_ICONS.saved,
      badge: html`<span class="los-badge${savedCount ? " los-badge-active" : ""}">${savedCount} saved</span>`,
      desc: `${data.recs.savedItems.length} picks · ${data.knowledge.length} notes`,
      addLabel: "View saved items",
      addAttr: "saved",
    }),
    discoverTile({
      tab: "experiments",
      label: "Experiments",
      icon: DISCOVER_ICONS.experiments,
      badge: html`<span class="los-badge${data.activeExperiments.length ? " los-badge-active" : ""}">${data.activeExperiments.length} active</span>`,
      desc: "Low-pressure curiosity questions",
      addLabel: "Start experiment",
      addAttr: "experiments",
    }),
    discoverTile({
      tab: "patterns",
      label: "Patterns",
      icon: DISCOVER_ICONS.patterns,
      badge: html`<span class="los-badge${data.patterns.observations.length ? " los-badge-active" : ""}">${data.patterns.observations.length} active</span>`,
      desc: "Tentative evidence-backed observations",
      addLabel: "Open patterns",
      addAttr: "patterns",
    }),
  ];
  return html`
      <div class="los-plan-overview">
        <div class="los-plan-grid" aria-label="Discover sections">${tiles}</div>
        ${discoverLiveLookupCard(data.catalog)}
        <button type="button" class="los-plan-cal-strip" data-dtab="library">
          <span class="los-plan-cal-main">
            <span class="los-plan-tile-icon" aria-hidden="true">${DISCOVER_ICONS.library}</span>
            <span class="los-plan-cal-copy">
              <b>Library</b>
              <small>${data.catalog.length} items · ${data.ongoing.length} ongoing · Books, movies, shows, songs, hobbies &amp; wiki</small>
            </span>
          </span>
          <span class="meta" aria-hidden="true">Open →</span>
        </button>
        <div class="row wrap" role="group" aria-label="Open dedicated media index pages" style="gap:6px">
          ${CATALOG_TYPES.map(t => {
    const count = data.catalog.filter(it => it.type === t.id).length;
    return html`<button type="button" class="nb chip" data-disc-open-type="${t.id}">${discoverIcon(t.id)}${t.label} <span class="meta">(${count})</span></button>`;
  })}
        </div>
        <button type="button" class="los-plan-cal-strip" data-dtab="picks">
          <span class="los-plan-cal-main">
            <span class="los-plan-tile-icon" aria-hidden="true">${DISCOVER_ICONS.interests}</span>
            <span class="los-plan-cal-copy">
              <b>Your interests</b>
              <small>${interestsText || "Add stated topics to shape recommendations — nothing is assumed."}</small>
            </span>
          </span>
          <span class="meta" aria-hidden="true">Edit →</span>
        </button>
        <div class="los-plan-overview-split">
          ${freshPicksSnapshot(data.recs)}
          ${activeExperimentsSnapshot(data.activeExperiments)}
        </div>
      </div>`;
}

function syncDiscoverHeaderTitle() {
  if (typeof document === "undefined") { return; }
  const h1 = document.querySelector(".hdr-brand h1");
  if (!h1) { return; }
  const tab = getDiscoverTab();
  let title = "Life OS";
  if (ui.tagDetail) {
    title = "Tag";
  } else if (ui.discoverDetailId) {
    const it = normalizeDiscoverCatalog(state.settings?.discoverCatalog).find(x => x.id === ui.discoverDetailId);
    title = it ? catalogTypeMeta(it.type).singular : "Item";
  } else if (tab === "library") {
    title = discoverState.libraryType !== "all"
      ? catalogTypeMeta(discoverState.libraryType).label
      : "Library";
  } else if (tab !== "overview") {
    title = DISCOVER_PAGE_META[tab]?.title || "Life OS";
  }
  if (h1.textContent !== title) { h1.textContent = title; }
}

function discoverHero(data, overflowItems) {
  const tab = getDiscoverTab();
  if (tab !== "overview") {
    if (tab === "library" && discoverState.libraryType !== "all") {
      const typeMeta = catalogTypeMeta(discoverState.libraryType);
      return html`
        <div class="los-sh-top">
          <button type="button" class="btn-ghost" data-disc-lib-type="all" aria-label="Back to full Library">← Library</button>
          <div class="los-sh-actions">
            ${overflowMenu({ label: `More options for ${typeMeta.label}`, items: overflowItems })}
          </div>
        </div>
        <p class="meta" style="margin:0">Dedicated ${typeMeta.singular.toLowerCase()} index with shelf, status filters, and linked habits.</p>`;
    }
    const meta = DISCOVER_PAGE_META[tab] || DISCOVER_PAGE_META.picks;
    return html`
      <div class="los-sh-top">
        <button type="button" class="btn-ghost" data-dtab="overview" aria-label="Back to Discover overview">← Discover</button>
        <div class="los-sh-actions">
          ${tab === "picks" ? html`<button type="button" class="btn primary" data-dtab="saved">Saved (${data.recs.savedItems.length})</button>` : ""}
          ${overflowMenu({ label: `More options for ${meta.title}`, items: overflowItems })}
        </div>
      </div>
      <p class="meta" style="margin:0">${meta.desc}</p>`;
  }
  const totalSaved = data.recs.savedItems.length + data.knowledge.length;
  return html`
      <div class="los-card los-section-header">
        <div class="los-sh-top">
          <div class="row wrap" style="gap:8px;align-items:center;min-width:0">
            <h2 class="los-sh-title">Discover</h2>
            ${totalSaved ? html`<span class="los-badge los-badge-active">${totalSaved} saved</span>` : ""}
          </div>
          <div class="los-sh-actions">
            <button type="button" class="btn-ghost" data-view="guide" aria-label="Open Coach">Coach →</button>
            <button type="button" class="btn primary" data-dtab="experiments">+ Experiment</button>
            ${overflowMenu({
    label: "More options for Discover",
    items: overflowItems,
  })}
          </div>
        </div>
        <p class="meta" style="margin:0">Unified library, curated interests, curiosity experiments, and patterns in one place.</p>
      </div>`;
}

export function discoverView() {
  syncDiscoverHeaderTitle();
  if (ui.tagDetail) {
    return tagDetailView(ui.tagDetail);
  }
  if (ui.discoverDetailId) {
    return discoverDetailView(ui.discoverDetailId);
  }
  if (isSimpleScreen(state.settings, "discover")) {
    return simpleDiscoverView();
  }
  const tab = getDiscoverTab();
  const data = getDiscoverData();
  const query = discoverState.query.trim();
  const overflowItems = [
    data.recs.dismissedCount > 0 ? { label: `Restore dismissed picks (${data.recs.dismissedCount})`, attr: "data-rec-restore" } : null,
    data.patterns.dismissedCount > 0 ? { label: `Restore dismissed patterns (${data.patterns.dismissedCount})`, attr: "data-obs-restore" } : null,
    query ? { label: "Clear search", attr: "data-disc-search-clear" } : null,
  ];
  const header = discoverHero(data, overflowItems);
  const showViewToggle = Boolean(query) || tab === "saved" || tab === "library";
  const body = {
    overview: () => discoverOverviewView(data),
    library: () => discoverLibraryView(data),
    picks: () => mentorRecommendationsCard(),
    saved: () => discoverSavedView(data),
    experiments: () => discoveryCard(),
    patterns: () => discoverPatternsView(data),
  }[tab] || (() => discoverOverviewView(data));

  return html`<div class="los-section-header">${header}${discoverSearchBar(showViewToggle)}${query ? discoverSearchResults(query, data) : body()}</div>`;
}

export function openDiscoverTab(tab = "overview") {
  setDiscoverTab(tab);
  ui.tagDetail = "";
  ui.discoverDetailId = "";
  discoverState.query = "";
  discoverState.scope = "all";
  ui.exploreHome = false;
  navigateTo("discover");
}
