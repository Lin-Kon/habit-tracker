import { state, ui } from "#domain/state.js";
import { normalizeNarrativeState } from "#domain/narrative-mentors.js";
import { recommendForMentor } from "#domain/mentor-recommendations.js";
import { derivePatternObservations, normalizeExperiments } from "#domain/self-discovery.js";
import {
  CATALOG_STATUSES,
  CATALOG_TYPES,
  analyzeDiscoverTaste,
  catalogTypeMeta,
  detectPlatform,
  detectPlatformFromUrl,
  normalizeDiscoverCatalog,
  resolveHabitLink,
} from "#domain/discover-catalog.js";
import { PLAN_ICONS } from "./plan-icons.js";

import { dispatch } from "#application/dispatcher.js";
import { addDiscoverCatalogItem, removeDiscoverCatalogItem, toggleDiscoverShelfItem, updateDiscoverCatalogItem } from "#application/settings-commands.js";
import { getDiscover } from "#application/ports.js";
import { closeActiveFormDialog, openFormDialog } from "#ui/kit/dialog.js";
import { navigateTo } from "#ui/kit/nav.js";
import { itemCard, itemGrid } from "#ui/kit/item-grid.js";
import { applyListQuery, listToolbar } from "#ui/kit/list-toolbar.js";
import { overflowMenu } from "#ui/kit/overflow-menu.js";
import { paginationBar } from "#ui/kit/pagination.js";
import { toast } from "#ui/kit/toast.js";
import { html } from "#ui/kit/template.js";
import { onAction, onChange, onSubmit, render, runBusy } from "#ui/kit/ui-kit.js";
import { unifiedSearchView } from "#ui/kit/unified-search.js";

import { DISCOVER_ICONS, discoverIcon } from "./discover-icons.js";
import { discoverDetailView } from "./discover-detail.js";
import { tagDetailView } from "./tag-detail.js";
import { discoveryCard } from "./discovery-card.js";
import { mentorRecommendationsCard } from "./mentor-recommendations-card.js";
import { openPlanCreator } from "./plan-creator.js";

/* view-discover.js: Discover hub built with the same universal Plan screen primitives
   (hero header, listToolbar + unifiedSearchView, itemGrid/itemCard, 2x2 overview tiles,
   feature strip, split snapshot row, and drill-in sub-pages). */

export let discoverTab = "overview";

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

const LIB_PAGE_OPTIONS = [12, 24, 48, { value: 0, label: "All" }];
const SAVED_PAGE_OPTIONS = [10, 20, 50, { value: 0, label: "All" }];

const discoverState = {
  query: "",
  scope: "all",
  viewMode: "list",
  libraryType: "all",
  libraryStatus: "all",
  libraryPlatform: "all",
  librarySort: "recent",
  libraryPage: 1,
  libraryPageSize: 12,
  savedPicksPage: 1,
  savedPicksPageSize: 10,
  savedNotesPage: 1,
  savedNotesPageSize: 10,
  activeVideoCardId: "",
  liveQuery: "",
  liveKind: "book",
  liveResults: [],
  liveSource: "",
  liveError: "",
  previewVideoId: "",
  previewIframeActive: false,
  clipMeta: null,
  clipDesc: "",
  clipUrl: "",
  clipType: "wiki",
  clipTitle: "",
  clipProgress: "",
  clipNotes: "",
};

let discoverSearchTimer = null;

async function loadYouTubeOEmbed(vid) {
  if (!vid) { return; }
  const res = await getDiscover().fetchYouTubeOEmbed(vid);
  if (discoverState.previewVideoId !== vid) { return; }
  if (!res?.ok) { return; }
  discoverState.clipMeta = {
    videoId: res.videoId || vid,
    url: res.url || `https://www.youtube.com/watch?v=${vid}`,
    title: res.title || "",
    authorName: res.authorName || "",
    siteName: res.siteName || "YouTube",
    thumbnailUrl: res.thumbnailUrl || "",
  };
  const titleInput = document.querySelector("#disc-url-clip-form input[name='title']");
  if (titleInput && res.title && (!titleInput.value.trim() || titleInput.value.trim() === `YouTube video (${vid})`)) {
    titleInput.value = res.title;
  }
  render();
}

async function loadImdbOrGoodreadsPreview(rawUrl) {
  const discoverPort = getDiscover();
  const imdbId = discoverPort.extractImdbId(rawUrl);
  if (imdbId) {
    discoverState.clipMeta = { url: `https://www.imdb.com/title/${imdbId}/`, siteName: "IMDb", imdbId };
    const res = await discoverPort.fetchImdbShowPreview(imdbId);
    if (discoverState.clipUrl.trim() !== rawUrl.trim() || !res?.ok) { return; }
    discoverState.clipType = "show";
    discoverState.clipTitle = res.title || discoverState.clipTitle;
    discoverState.clipDesc = res.summary || "";
    discoverState.clipMeta = {
      url: res.url,
      title: res.title || "",
      authorName: res.creator || "",
      siteName: res.siteName || "IMDb",
      thumbnailUrl: res.thumbnailUrl || "",
      year: res.year || "",
    };
    const titleInput = document.getElementById("disc-clip-title");
    if (titleInput && res.title && !titleInput.value.trim()) { titleInput.value = res.title; }
    render();
    return;
  }

  const grTitle = discoverPort.extractGoodreadsTitle(rawUrl);
  if (grTitle) {
    discoverState.clipType = "book";
    if (!discoverState.clipTitle.trim()) { discoverState.clipTitle = grTitle; }
    discoverState.clipMeta = { url: rawUrl, title: grTitle, siteName: "Goodreads" };
    const titleInput = document.getElementById("disc-clip-title");
    if (titleInput && !titleInput.value.trim()) { titleInput.value = grTitle; }
    const res = await discoverPort.fetchGoodreadsBookPreview(rawUrl);
    if (discoverState.clipUrl.trim() !== rawUrl.trim() || !res?.ok) { return; }
    discoverState.clipTitle = res.title || grTitle;
    discoverState.clipDesc = res.summary || "";
    discoverState.clipMeta = {
      url: rawUrl,
      title: res.title || grTitle,
      authorName: res.creator || "",
      siteName: "Goodreads",
      thumbnailUrl: res.thumbnailUrl || "",
      year: res.year || "",
    };
    const nextTitle = document.getElementById("disc-clip-title");
    if (nextTitle && res.title && (!nextTitle.value.trim() || nextTitle.value.trim() === grTitle)) {
      nextTitle.value = res.title;
    }
    render();
  }
}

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

function quickLaunchSearchChips(rawQuery) {
  const q = String(rawQuery || "").trim();
  const enc = encodeURIComponent(q);
  const links = [
    { label: "Wikipedia", url: q ? `https://en.wikipedia.org/wiki/Special:Search?search=${enc}` : "https://en.wikipedia.org" },
    { label: "YouTube", url: q ? `https://www.youtube.com/results?search_query=${enc}` : "https://www.youtube.com" },
    { label: "IMDb", url: q ? `https://www.imdb.com/find/?q=${enc}` : "https://www.imdb.com" },
    { label: "Goodreads", url: q ? `https://www.goodreads.com/search?q=${enc}` : "https://www.goodreads.com" },
    { label: "Google", url: q ? `https://www.google.com/search?q=${enc}` : "https://www.google.com" },
  ];
  return html`
      <div class="row wrap" style="gap:6px;margin-top:8px;align-items:center" role="group" aria-label="Search external sites in new tab">
        <span class="meta">Open search on:</span>
        ${links.map(l => html`<a class="nb chip" href="${l.url}" target="_blank" rel="noopener noreferrer">${l.label} ↗</a>`)}
      </div>`;
}

function extractDomain(url) {
  const raw = String(url || "").trim();
  if (!raw) { return ""; }
  try {
    return new URL(raw).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function detectClipTypeFromUrl(rawUrl) {
  const raw = String(rawUrl || "").trim();
  if (!raw) { return "wiki"; }
  if (getDiscover().extractYouTubeVideoId(raw)) { return "show"; }
  if (getDiscover().extractImdbId(raw)) { return "movie"; }
  const domain = extractDomain(raw).toLowerCase();
  if (domain.includes("wikipedia.org")) { return "wiki"; }
  if (domain.includes("goodreads.com") || domain.includes("openlibrary.org")) { return "book"; }
  return "wiki";
}

function discoverTypeIcon(typeId) {
  return DISCOVER_ICONS[String(typeId || "").toLowerCase()] || DISCOVER_ICONS.wiki;
}

function discoverYouTubeEmbed() {
  const vid = discoverState.previewVideoId;
  if (!vid) { return ""; }
  const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(vid)}`;
  const meta = discoverState.clipMeta?.videoId === vid ? discoverState.clipMeta : null;
  const thumb = meta?.thumbnailUrl || "";
  const active = Boolean(discoverState.previewIframeActive);
  return html`
      <div style="margin-top:8px">
        <div class="los-plan-card-head" style="margin-bottom:4px">
          <span class="meta"><b>${meta?.title || "YouTube preview"}</b>${meta?.authorName ? ` · ${meta.authorName}` : " (privacy-enhanced)"}</span>
          <div class="row" style="gap:8px;align-items:center">
            <a class="btn-ghost" href="${watchUrl}" target="_blank" rel="noopener noreferrer">Open on YouTube ↗</a>
            <button type="button" class="btn-ghost" data-disc-yt-close="1">Close ×</button>
          </div>
        </div>
        <div class="disc-thumb">
          ${active ? html`
            <iframe
              src="https://www.youtube-nocookie.com/embed/${vid}?rel=0&autoplay=1"
              title="${meta?.title || "YouTube video preview"}"
              referrerpolicy="strict-origin-when-cross-origin"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowfullscreen
            ></iframe>
          ` : html`
            ${thumb ? html`<img src="${thumb}" alt="" referrerpolicy="no-referrer">` : discoverTypeIcon("show")}
            <button type="button" class="disc-play-btn" data-disc-yt-play="1" aria-label="Play YouTube video ${meta?.title || vid}">
              <span class="disc-play-pill">▶ Play video</span>
            </button>
          `}
        </div>
        <p class="meta" style="margin:4px 0 0">${active ? html`If the player stays black, use <b>Open on YouTube ↗</b>.` : html`Click to load the embedded player, or use <b>Open on YouTube ↗</b>.`}</p>
      </div>`;
}

function discoverClipPreviewCard() {
  const meta = discoverState.clipMeta;
  const url = String(discoverState.clipUrl || meta?.url || "").trim();
  const title = String(discoverState.clipTitle || meta?.title || "").trim();
  if (!url && !title && !meta) { return ""; }
  const type = discoverState.clipType || "wiki";
  const typeMeta = catalogTypeMeta(type);
  const domain = meta?.siteName || extractDomain(url);
  const detectedPlatform = meta?.siteName
    ? { label: meta.siteName }
    : detectPlatformFromUrl(url);
  const thumb = meta?.thumbnailUrl || "";
  return html`
      <div class="disc-clip-preview" aria-label="Live clip preview">
        <div class="disc-clip-preview-thumb">
          ${thumb ? html`<img src="${thumb}" alt="" referrerpolicy="no-referrer">` : discoverTypeIcon(type)}
        </div>
        <div class="disc-clip-preview-body">
          <div class="row wrap" style="gap:6px;align-items:center">
            <b class="grow" style="overflow-wrap:anywhere">${title || (url ? "Ready to save link" : "Untitled clip")}</b>
            ${detectedPlatform.label ? html`<span class="los-badge">${detectedPlatform.label}</span>` : ""}
            <span class="los-badge">${typeMeta.singular}</span>
          </div>
          <span class="meta">${[meta?.authorName, domain, discoverState.clipProgress].filter(Boolean).join(" · ") || "Will save to Library as Planned"}</span>
          ${discoverState.clipNotes ? html`<span class="meta">${discoverState.clipNotes}</span>` : ""}
        </div>
      </div>`;
}

function discoverClipForm(hasOgProxy, { primarySubmit = false } = {}) {
  const type = discoverState.clipType || "wiki";
  const hasDraft = Boolean(
    String(discoverState.clipUrl || "").trim()
    || String(discoverState.clipTitle || "").trim()
    || discoverState.clipMeta
    || discoverState.previewVideoId
  );
  return html`
      <details class="los-disclosure" style="margin-top:10px"${hasDraft ? " open" : ""}>
        <summary class="meta"><b>Save any link</b> · YouTube, Wikipedia, IMDb, Goodreads &amp; more</summary>
        <form id="disc-url-clip-form" class="disc-clip-form">
          <div class="disc-clip-row">
            <input name="url" id="disc-clip-url" class="disc-clip-url" type="text" inputmode="url" value="${discoverState.clipUrl}" placeholder="Paste any link (YouTube, Wikipedia, IMDb, Goodreads…)…" aria-label="URL to save to Library">
            <select name="type" aria-label="Clip category">
              <option value="wiki"${type === "wiki" ? " selected" : ""}>Link / Wiki</option>
              <option value="book"${type === "book" ? " selected" : ""}>Book</option>
              <option value="movie"${type === "movie" ? " selected" : ""}>Movie</option>
              <option value="show"${type === "show" ? " selected" : ""}>Video / Show</option>
              <option value="song"${type === "song" ? " selected" : ""}>Song</option>
              <option value="hobby"${type === "hobby" ? " selected" : ""}>Hobby</option>
              <option value="technique"${type === "technique" ? " selected" : ""}>Technique</option>
            </select>
          </div>
          <div class="disc-clip-row">
            <input name="title" id="disc-clip-title" class="disc-clip-title" type="text" value="${discoverState.clipTitle}" placeholder="Title (auto-fills for supported links)" aria-label="Title to save from web">
            <input name="progress" id="disc-clip-progress" class="disc-progress-input" type="text" value="${discoverState.clipProgress}" placeholder="Progress (e.g. Ch. 4)" aria-label="Optional progress">
            <input name="notes" id="disc-clip-notes" class="disc-clip-title" type="text" value="${discoverState.clipNotes}" placeholder="Short takeaway or note…" aria-label="Optional note or takeaway">
          </div>
          <div class="disc-clip-row">
            ${hasOgProxy ? html`<button type="button" class="nb chip" data-disc-og-fetch="1">Fetch info</button>` : ""}
            <button type="submit" class="${primarySubmit ? "btn primary" : "btn"}">+ Save to Library</button>
          </div>
        </form>
        ${discoverState.clipDesc ? html`<p class="meta" style="margin:4px 0 0">Summary ready: ${discoverState.clipDesc}</p>` : ""}
        ${discoverClipPreviewCard()}
        ${discoverYouTubeEmbed()}
      </details>`;
}

function discoverLiveResultsList(results, existingKeys) {
  if (!results.length) {
    return discoverState.liveSource
      ? html`<p class="meta" style="margin:6px 0 0">No matches returned from ${discoverState.liveSource}.</p>`
      : "";
  }
  return html`
      <div class="los-plan-card-head" style="margin-top:10px">
        <span class="meta"><b>${results.length}</b> ${results.length === 1 ? "result" : "results"}${discoverState.liveSource ? ` from ${discoverState.liveSource}` : ""}</span>
        <button type="button" class="btn-ghost" data-disc-live-clear="1">Clear</button>
      </div>
      <ul class="los-list" style="margin:4px 0 0">
        ${results.map((it, idx) => {
    const key = `${it.type}:${String(it.title || "").trim().toLowerCase()}`;
    const saved = existingKeys.has(key);
    return html`
              <li class="los-list-item" style="align-items:flex-start;flex-direction:column;gap:4px">
                <div class="row wrap" style="gap:6px;align-items:center;width:100%">
                  <b class="grow">${it.title}</b>
                  <span class="los-badge">${catalogTypeMeta(it.type).singular}</span>
                </div>
                ${it.creator ? html`<span class="meta">${it.creator}</span>` : ""}
                ${it.summary ? html`<span class="meta">${it.summary}</span>` : ""}
                <div class="row wrap" style="gap:6px;margin-top:2px">
                  <button type="button" class="nb chip" data-disc-live-add="${idx}"${saved ? ' disabled aria-disabled="true"' : ""}>${saved ? "In Library" : "+ Add to Library"}</button>
                  <button type="button" class="nb chip" data-disc-to-brain="${it.title}" data-disc-summary="${it.summary || it.creator || ""}">Save note</button>
                </div>
              </li>`;
  })}
      </ul>`;
}

function discoverLiveLookupCard(catalog = []) {
  const enabled = Boolean(state.settings?.discoverPrefs?.liveLookupEnabled);
  const hasOgProxy = Boolean(String(state.settings?.discoverPrefs?.ogProxyUrl || "").trim());
  const chipQuery = discoverState.liveQuery || discoverState.query;
  if (!enabled) {
    return html`
          <section class="los-card los-plan-card" aria-label="Web search and lookup">
            <div class="los-plan-card-head">
              <span class="meta"><b>Web search &amp; lookup</b> · Offline mode</span>
              <button type="button" class="btn-ghost" data-view="set">Enable live APIs →</button>
            </div>
            <p class="meta" style="margin:0">Turn on zero-key Open Library, TVmaze, Wikipedia, and Wikidata lookups in Settings, or jump straight to external sites below.</p>
            ${quickLaunchSearchChips(chipQuery)}
            ${discoverClipForm(hasOgProxy, { primarySubmit: true })}
          </section>`;
  }
  const existingKeys = new Set(
    catalog.map(it => `${it.type}:${String(it.title || "").trim().toLowerCase()}`),
  );
  return html`
      <section class="los-card los-plan-card" aria-label="Web search and lookup">
        <div class="los-plan-card-head">
          <span class="meta"><b>Web search &amp; lookup</b> · Books, Shows, Wiki &amp; Wikidata</span>
          <button type="button" class="btn-ghost" data-view="set">Settings</button>
        </div>
        <form id="disc-live-form" class="row wrap" style="gap:6px;align-items:center">
          <select name="kind" aria-label="Live lookup category">
            <option value="book"${discoverState.liveKind === "book" ? " selected" : ""}>Books (Open Library)</option>
            <option value="media"${discoverState.liveKind === "media" ? " selected" : ""}>Shows (TVmaze)</option>
            <option value="wiki"${discoverState.liveKind === "wiki" ? " selected" : ""}>Concepts (Wikipedia)</option>
            <option value="wikidata"${discoverState.liveKind === "wikidata" ? " selected" : ""}>Entities (Wikidata)</option>
            <option value="all"${discoverState.liveKind === "all" ? " selected" : ""}>All live sources</option>
          </select>
          <input name="q" type="search" value="${discoverState.liveQuery}" placeholder="Search books, shows, wiki, topics…" aria-label="Search Open Library, TVmaze, Wikipedia, or Wikidata" style="flex:1;min-width:160px">
          <button type="submit" class="btn primary" id="disc-live-btn">Search</button>
        </form>
        ${quickLaunchSearchChips(chipQuery)}
        ${discoverState.liveError ? html`<p class="meta" style="margin:6px 0 0">${discoverState.liveError}</p>` : ""}
        ${discoverLiveResultsList(discoverState.liveResults || [], existingKeys)}
        ${discoverClipForm(hasOgProxy, { primarySubmit: false })}
      </section>`;
}

function thumbOverlayBadges(it, { showStatus = false, showRating = false } = {}) {
  const statusMeta = CATALOG_STATUSES.find(s => s.id === it.status) || CATALOG_STATUSES[0];
  const nextId = STATUS_CYCLE[(STATUS_CYCLE.indexOf(statusMeta.id) + 1) % STATUS_CYCLE.length];
  const nextMeta = CATALOG_STATUSES.find(s => s.id === nextId) || CATALOG_STATUSES[0];
  const statusBtn = showStatus && !it.videoId
    ? html`<button type="button" class="disc-cover-status is-${statusMeta.id}" data-disc-lib-status-cycle="${it.id}" data-next-status="${nextId}" aria-label="${statusMeta.label}. Click to mark ${nextMeta.label}" title="${statusMeta.label} (click for ${nextMeta.label})">${statusIconSvg(statusMeta.id)}</button>`
    : "";
  const ratingBadge = showRating && it.rating
    ? html`<span class="disc-cover-rating" aria-label="Rated ${it.rating} out of 5">★ ${it.rating}</span>`
    : "";
  return html`${statusBtn}${ratingBadge}`;
}

function discoverCardVisual(it, isPlaying, { showStatusOverlay = false, showRatingOverlay = false } = {}) {
  const meta = catalogTypeMeta(it.type);
  const thumbCls = it.type === "book" ? "disc-thumb is-book" : (it.videoId || it.type === "movie" || it.type === "show" ? "disc-thumb" : "disc-thumb is-tile");
  if (it.videoId && isPlaying) {
    return html`
          <div class="disc-thumb">
            <iframe
              src="https://www.youtube-nocookie.com/embed/${it.videoId}?rel=0&autoplay=1"
              title="${it.title}"
              referrerpolicy="strict-origin-when-cross-origin"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowfullscreen
            ></iframe>
          </div>`;
  }
  const baseThumb = it.videoId
    ? html`
          <div class="disc-thumb${it.thumbnailUrl ? "" : " is-fallback"}" data-disc-fallback-label="${meta.singular}">
            ${it.thumbnailUrl ? html`<img src="${it.thumbnailUrl}" alt="" loading="lazy" referrerpolicy="no-referrer">` : discoverTypeIcon(it.type)}
            <button type="button" class="disc-play-btn" data-disc-card-play="${it.id}" aria-label="Play ${it.title}">
              <span class="disc-play-pill">▶ Play</span>
            </button>
          </div>`
    : it.thumbnailUrl
      ? html`
          <button type="button" class="${thumbCls} disc-thumb-hit" data-disc-detail="${it.id}" data-disc-fallback-label="${meta.singular}" aria-label="Open ${it.title}">
            <img src="${it.thumbnailUrl}" alt="" loading="lazy" referrerpolicy="no-referrer">
          </button>`
      : html`
          <button type="button" class="${thumbCls} disc-thumb-hit is-fallback" data-disc-detail="${it.id}" aria-label="Open ${it.title}">
            ${discoverTypeIcon(it.type)}
            <span>${meta.singular}</span>
          </button>`;
  if (!showStatusOverlay && !showRatingOverlay) {
    return baseThumb;
  }
  const wrapCls = it.type === "book" ? "disc-thumb-wrap is-book" : (it.videoId || it.type === "movie" || it.type === "show" ? "disc-thumb-wrap" : "disc-thumb-wrap is-tile");
  return html`
      <div class="${wrapCls}">
        ${baseThumb}
        ${thumbOverlayBadges(it, { showStatus: showStatusOverlay, showRating: showRatingOverlay })}
      </div>`;
}

function libraryOverflowMenu(it, { onShelf, includeShelf = true } = {}) {
  const items = [
    includeShelf ? { label: onShelf ? "Remove from shelf" : "Add to shelf", attr: "data-disc-shelf-toggle", value: it.id, pressed: onShelf } : null,
    { label: "Add to Plan", attr: "data-disc-to-plan", value: it.title },
    { label: "Save note", attr: "data-disc-lib-save-note", value: it.id },
    { label: "Edit details…", attr: "data-disc-lib-edit", value: it.id },
    { label: "Delete", attr: "data-disc-lib-remove", value: it.id },
  ];
  return overflowMenu({ label: `Actions for ${it.title}`, title: "More actions", items });
}

const STATUS_CYCLE = ["planned", "ongoing", "done"];

function statusIconSvg(status) {
  if (status === "done") {
    return html`<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><path d="m6.8 10.2 2.2 2.2 4.3-4.6"/></svg>`;
  }
  if (status === "ongoing") {
    return html`<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><path d="M8.5 7.2v5.6l4.2-2.8z" fill="currentColor" stroke="none"/></svg>`;
  }
  return html`<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/></svg>`;
}

function libraryStatusSelect(it) {
  return html`
    <select class="disc-status-sel" data-disc-lib-status="${it.id}" aria-label="Status for ${it.title}">
      ${CATALOG_STATUSES.map(s => html`<option value="${s.id}"${it.status === s.id ? " selected" : ""}>${s.label}</option>`)}
    </select>`;
}

function libraryCardMeta(it, { sourceLabel, showPlatform, platform, isPlaying, watchUrl, isCompact = false, isList = false }) {
  if (isList || isCompact) {
    const parts = [sourceLabel];
    if (isList && it.progress) { parts.push(it.progress); }
    return html`
      <div class="disc-card-meta">
        <span>${parts.join(" · ")}</span>
        ${isPlaying ? html`<button type="button" class="btn-ghost" data-disc-card-stop="1">Close player</button>` : ""}
        ${watchUrl && isPlaying ? html`<a class="btn-ghost" href="${watchUrl}" target="_blank" rel="noopener noreferrer">Open on YouTube ↗</a>` : ""}
      </div>`;
  }
  const parts = [sourceLabel];
  if (showPlatform) { parts.push(platform.label); }
  if (it.progress) { parts.push(it.progress); }
  return html`
    <div class="disc-card-meta">
      <span>${parts.join(" · ")}</span>
      ${isPlaying ? html`<button type="button" class="btn-ghost" data-disc-card-stop="1">Close player</button>` : ""}
      ${watchUrl && isPlaying ? html`<a class="btn-ghost" href="${watchUrl}" target="_blank" rel="noopener noreferrer">Open on YouTube ↗</a>` : ""}
    </div>`;
}

function libraryCardActions(it, viewMode, onShelf) {
  if (viewMode !== "cards") {
    return "";
  }
  return html`
    <div class="disc-card-actions is-minimal">
      ${libraryStatusSelect(it)}
      <button type="button" class="nb chip" data-disc-shelf-toggle="${it.id}" aria-pressed="${String(onShelf)}">${onShelf ? "✓ On shelf" : "+ Shelf"}</button>
      ${libraryOverflowMenu(it, { onShelf, includeShelf: false })}
    </div>`;
}

function discoverLibraryCard(it, activeHabits, viewMode = "list") {
  const meta = catalogTypeMeta(it.type);
  const isPlaying = Boolean(it.videoId && discoverState.activeVideoCardId === it.id);
  const isDetails = viewMode === "cards";
  const isCompact = viewMode === "compact";
  const isList = viewMode === "list";
  const onShelf = Array.isArray(state.settings?.discoverShelfItemIds) && state.settings.discoverShelfItemIds.includes(it.id);
  const link = resolveHabitLink(it, activeHabits);
  const sourceLabel = it.creator || it.siteName || extractDomain(it.url) || meta.singular;
  const platform = detectPlatform(it);
  const showPlatform = platform.id !== "local" && platform.label.toLowerCase() !== String(sourceLabel).toLowerCase();
  const tags = Array.isArray(it.tags) ? it.tags.slice(0, 3) : [];
  const desc = it.notes || it.summary || "";
  const watchUrl = it.videoId ? `https://www.youtube.com/watch?v=${encodeURIComponent(it.videoId)}` : "";
  const displayTitle = it.year && !String(it.title || "").includes(`(${it.year})`) ? `${it.title} (${it.year})` : it.title;
  const textContent = html`
    <div class="disc-card-text">
      <div class="disc-card-head">
        <button type="button" class="btn-ghost disc-card-title" data-disc-detail="${it.id}" style="padding:0;text-align:left;justify-content:flex-start;border:0;min-height:0">${displayTitle}</button>
      </div>
      ${libraryCardMeta(it, { sourceLabel, showPlatform, platform, isPlaying, watchUrl, isCompact, isList })}
      ${isDetails && desc ? html`<p class="disc-card-desc">${desc}</p>` : ""}
      ${isDetails && link.habit ? html`<span class="meta">${link.explicit ? `Linked: ${link.habit.name}` : `Suggested: ${link.habit.name}`}</span>` : ""}
      ${isDetails && tags.length ? html`<div class="disc-tags">${tags.map(t => html`<button type="button" class="nb chip" data-tag-open="${t}">#${t}</button>`)}</div>` : ""}
    </div>`;
  return html`
      <article class="los-card disc-card${isPlaying ? " is-playing" : ""}">
        <div class="disc-card-main">
          ${discoverCardVisual(it, isPlaying, { showStatusOverlay: isCompact || isList, showRatingOverlay: isCompact || isList || isDetails })}
          <div class="disc-card-body${isCompact ? " is-compact-row" : ""}">
            ${textContent}
            ${isCompact ? libraryOverflowMenu(it, { onShelf, includeShelf: true }) : ""}
          </div>
          ${isList ? html`<div class="disc-list-end">${libraryOverflowMenu(it, { onShelf, includeShelf: true })}</div>` : ""}
        </div>
        ${libraryCardActions(it, viewMode, onShelf)}
      </article>`;
}

function openLibraryEditDialog(id) {
  const catalog = normalizeDiscoverCatalog(state.settings?.discoverCatalog);
  const it = catalog.find(item => item.id === id);
  if (!it) { return; }
  const activeHabits = (state.habits || []).filter(h => h && h.type !== "group" && !h.archived && !h.arch);
  const bodyHtml = html`
    <form id="disc-lib-edit-form" class="los-form-panel" data-item-id="${it.id}">
      <label class="disc-edit-field">
        <span>Status</span>
        <select name="status">
          ${CATALOG_STATUSES.map(s => html`<option value="${s.id}"${it.status === s.id ? " selected" : ""}>${s.label}</option>`)}
        </select>
      </label>
      <label class="disc-edit-field">
        <span>Rating</span>
        <select name="rating">
          <option value="">Not rated</option>
          ${[5, 4, 3, 2, 1].map(n => html`<option value="${n}"${it.rating === n ? " selected" : ""}>${n} ★</option>`)}
        </select>
      </label>
      <label class="disc-edit-field">
        <span>Progress</span>
        <input type="text" name="progress" value="${it.progress || ""}" placeholder="Ch. 4, S1 · E3, 12:40">
      </label>
      <label class="disc-edit-field">
        <span>Takeaway note</span>
        <input type="text" name="notes" value="${it.notes || ""}" placeholder="Short takeaway…">
      </label>
      ${activeHabits.length ? html`
        <label class="disc-edit-field">
          <span>Linked habit</span>
          <select name="linkedHabitId">
            <option value="">None</option>
            ${activeHabits.map(h => html`<option value="${h.id}"${it.linkedHabitId === h.id ? " selected" : ""}>${h.name}</option>`)}
          </select>
        </label>` : ""}
      <div class="row wrap" style="justify-content:flex-end;gap:8px;margin-top:6px">
        <button type="button" class="btn-ghost" data-disc-lib-edit-cancel="1">Cancel</button>
        <button type="submit" class="add">Save changes</button>
      </div>
    </form>`;
  openFormDialog({ title: `Edit ${it.title}`, bodyHtml, focusSelector: "input[name='progress']" });
}

function sortLibraryItems(items, sortMode) {
  const list = [...items];
  if (sortMode === "title") {
    return list.sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")));
  }
  if (sortMode === "ongoing") {
    const rank = { ongoing: 0, planned: 1, done: 2 };
    return list.sort((a, b) => (rank[a.status] ?? 3) - (rank[b.status] ?? 3));
  }
  if (sortMode === "most_read") {
    return list.sort((a, b) => {
      const ha = Array.isArray(a.history) ? a.history.length : 0;
      const hb = Array.isArray(b.history) ? b.history.length : 0;
      if (hb !== ha) { return hb - ha; }
      return (b.rating || 0) - (a.rating || 0) || String(a.title || "").localeCompare(String(b.title || ""));
    });
  }
  if (sortMode === "rating") {
    return list.sort((a, b) => (b.rating || 0) - (a.rating || 0) || String(a.title || "").localeCompare(String(b.title || "")));
  }
  if (sortMode === "year") {
    return list.sort((a, b) => (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0) || String(a.title || "").localeCompare(String(b.title || "")));
  }
  return list;
}

function discoverLibraryView(data) {
  const viewMode = discoverState.viewMode;
  const typeFilter = discoverState.libraryType;
  const statusFilter = discoverState.libraryStatus || "all";
  const platformFilter = discoverState.libraryPlatform || "all";
  const sortMode = discoverState.librarySort || "recent";
  const activeHabits = (state.habits || []).filter(h => h && h.type !== "group" && !h.archived && !h.arch);
  const byType = typeFilter === "all"
    ? data.catalog
    : data.catalog.filter(it => it.type === typeFilter);
  const byStatus = statusFilter === "all"
    ? byType
    : byType.filter(it => it.status === statusFilter);
  const byPlatform = platformFilter === "all"
    ? byStatus
    : byStatus.filter(it => detectPlatform(it).id === platformFilter);
  const items = sortLibraryItems(byPlatform, sortMode);
  const shelfCount = Array.isArray(state.settings?.discoverShelfItemIds) ? state.settings.discoverShelfItemIds.length : 0;
  const activeFilterCount = (statusFilter !== "all" ? 1 : 0) + (platformFilter !== "all" ? 1 : 0) + (sortMode !== "recent" ? 1 : 0);
  const pills = html`
      <div class="disc-type-strip" role="group" aria-label="Filter library by type">
        <button type="button" class="nb chip" data-disc-lib-type="all" aria-pressed="${String(typeFilter === "all")}">All (${data.catalog.length})</button>
        ${CATALOG_TYPES.map(t => {
    const count = data.catalog.filter(it => it.type === t.id).length;
    return html`<button type="button" class="nb chip" data-disc-lib-type="${t.id}" aria-pressed="${String(typeFilter === t.id)}">${t.label} (${count})</button>`;
  })}
      </div>`;
  const statusRow = html`
      <div class="disc-lib-bar">
        <button type="button" class="nb chip" data-disc-lib-filters="1" aria-label="Open filters and sort options">Filters${activeFilterCount ? ` (${activeFilterCount})` : ""}</button>
        <div class="row" style="gap:4px;align-items:center;flex:0 0 auto">
          <button type="button" class="btn-ghost" data-view="palace" aria-label="Open My Shelves in Memory Palace">Shelves${shelfCount ? ` (${shelfCount})` : ""}</button>
          <button type="button" class="btn-ghost" data-dtab="overview" aria-label="Add items via Web search and lookup on Discover">+ Add</button>
        </div>
      </div>`;
  const libTotal = items.length;
  const effLibSize = discoverState.libraryPageSize > 0 ? discoverState.libraryPageSize : Math.max(1, libTotal);
  const libTotalPages = Math.max(1, Math.ceil(libTotal / effLibSize));
  discoverState.libraryPage = Math.max(1, Math.min(libTotalPages, discoverState.libraryPage));
  const libStart = (discoverState.libraryPage - 1) * effLibSize;
  const pageItems = discoverState.libraryPageSize > 0 ? items.slice(libStart, libStart + effLibSize) : items;
  const libPager = paginationBar({
    page: discoverState.libraryPage,
    totalPages: libTotalPages,
    total: libTotal,
    summary: libTotal ? `${libStart + 1}–${Math.min(libTotal, libStart + pageItems.length)} of ${libTotal}` : "",
    attr: "data-disc-lib-page",
    label: "Library pagination",
    pageSize: discoverState.libraryPageSize,
    pageSizeOptions: LIB_PAGE_OPTIONS,
    pageSizeAttr: "data-disc-lib-page-size",
    pageSizeLabel: "Items per page",
  });
  return html`
      <div class="los-plan-overview">
        ${pills}
        ${statusRow}
        ${pageItems.length
      ? html`<div class="disc-grid${viewMode === "list" ? " is-list" : (viewMode === "compact" ? " is-compact" : " is-details")}">${pageItems.map(it => discoverLibraryCard(it, activeHabits, viewMode))}</div>${libPager}`
      : html`<section class="los-card los-plan-card"><p class="empty" style="margin:0">No items match the current filters.</p></section>`}
      </div>`;
}

function paginateDiscoverList(list, pageKey, sizeKey, attr, sizeAttr, label, sizeLabel) {
  const total = list.length;
  const size = discoverState[sizeKey];
  const effSize = size > 0 ? size : Math.max(1, total);
  const totalPages = Math.max(1, Math.ceil(total / effSize));
  discoverState[pageKey] = Math.max(1, Math.min(totalPages, discoverState[pageKey]));
  const start = (discoverState[pageKey] - 1) * effSize;
  const pageItems = size > 0 ? list.slice(start, start + effSize) : list;
  const pager = paginationBar({
    page: discoverState[pageKey],
    totalPages,
    total,
    summary: total ? `${start + 1}–${Math.min(total, start + pageItems.length)} of ${total}` : "",
    attr,
    label,
    pageSize: size,
    pageSizeOptions: SAVED_PAGE_OPTIONS,
    pageSizeAttr: sizeAttr,
    pageSizeLabel: sizeLabel,
  });
  return { pageItems, pager };
}

function discoverSavedView(data) {
  const viewMode = discoverState.viewMode;
  const savedRecs = data.recs.savedItems || [];
  const notes = data.knowledge || [];
  if (!savedRecs.length && !notes.length) {
    return html`
          <section class="los-card los-plan-card">
            <p class="empty" style="margin:0">Nothing saved yet. Save picks from Curated Picks or jot down ideas in your Knowledge Bank.</p>
          </section>`;
  }
  const recsPaged = paginateDiscoverList(savedRecs, "savedPicksPage", "savedPicksPageSize", "data-disc-sp-page", "data-disc-sp-page-size", "Saved picks pagination", "Saved picks per page");
  const notesPaged = paginateDiscoverList(notes, "savedNotesPage", "savedNotesPageSize", "data-disc-sn-page", "data-disc-sn-page-size", "Knowledge Bank pagination", "Notes per page");
  return html`
      <div class="los-plan-overview">
        ${savedRecs.length ? html`
          <section class="los-plan-overview" style="gap:8px">
            <div class="los-plan-card-head">
              <span class="meta"><b>Saved picks</b> (${savedRecs.length})</span>
              <button type="button" class="btn-ghost" data-dtab="picks">Browse more →</button>
            </div>
            ${itemGrid({
    viewMode,
    items: recsPaged.pageItems.map(s => itemCard({
      viewMode,
      title: s.title,
      meta: s.creatorOrType || "",
      badge: viewMode === "list" ? html`<span class="los-badge">Pick</span>` : "",
      description: viewMode !== "compact" ? (s.summary || "") : "",
      actions: html`<button type="button" class="nb chip" data-rec-save="${s.id}">Remove</button>`,
    })),
  })}
            ${recsPaged.pager}
          </section>` : ""}
        ${notes.length ? html`
          <section class="los-plan-overview" style="gap:8px">
            <span class="meta"><b>Knowledge Bank ideas</b> (${notes.length})</span>
            ${itemGrid({
    viewMode,
    items: notesPaged.pageItems.map(k => itemCard({
      viewMode,
      title: k.title || "Untitled idea",
      meta: k.appliedAt ? "Applied" : "Saved note",
      badge: viewMode === "list" ? html`<span class="los-badge">${k.appliedAt ? "Applied" : "Note"}</span>` : "",
      description: viewMode !== "compact" ? (k.summary || "") : "",
    })),
  })}
            ${notesPaged.pager}
          </section>` : ""}
      </div>`;
}

function discoverPatternsView(data) {
  const taste = analyzeDiscoverTaste(data.catalog, state.habits || []);
  return html`
      <div class="los-plan-overview">
        <section class="los-card los-plan-card" aria-label="Taste and theme patterns">
          <div class="los-plan-card-head">
            <span class="meta"><b>Taste &amp; theme patterns</b> · tentative</span>
            <button type="button" class="btn-ghost" data-dtab="library">Library →</button>
          </div>
          <p class="desc" style="margin:0 0 8px">${taste.summary}</p>
          ${taste.totalItems ? html`
            <div class="row wrap" style="gap:6px;margin-bottom:8px">
              <span class="los-badge">${taste.totalItems} items</span>
              ${taste.ongoingCount ? html`<span class="los-badge los-badge-active">${taste.ongoingCount} ongoing</span>` : ""}
              ${taste.doneCount ? html`<span class="los-badge">${taste.doneCount} done</span>` : ""}
              <span class="los-badge">${taste.linkedCount} linked to habits</span>
            </div>
            ${taste.topThemes.length ? html`
              <div class="row wrap" style="gap:6px;margin-bottom:8px">
                ${taste.topThemes.map(t => html`<button type="button" class="nb chip" data-tag-open="${t.tag}">#${t.tag} <span class="meta">(${t.score})</span></button>`)}
              </div>` : ""}
            ${taste.topTypes.length ? html`
              <p class="meta" style="margin:0">Most explored: ${taste.topTypes.map(t => `${t.label} (${t.count})`).join(" · ")}</p>` : ""}` : ""}
        </section>
        ${discoveryCard()}
      </div>`;
}

function syncDiscoverHeaderTitle() {
  if (typeof document === "undefined") { return; }
  const h1 = document.querySelector(".hdr-brand h1");
  if (!h1) { return; }
  let title = "Life OS";
  if (ui.tagDetail) {
    title = "Tag";
  } else if (ui.discoverDetailId) {
    const it = normalizeDiscoverCatalog(state.settings?.discoverCatalog).find(x => x.id === ui.discoverDetailId);
    title = it ? catalogTypeMeta(it.type).singular : "Item";
  } else if (discoverTab === "library") {
    title = discoverState.libraryType !== "all"
      ? catalogTypeMeta(discoverState.libraryType).label
      : "Library";
  } else if (discoverTab !== "overview") {
    title = DISCOVER_PAGE_META[discoverTab]?.title || "Life OS";
  }
  if (h1.textContent !== title) { h1.textContent = title; }
}

function openLibraryFiltersDialog() {
  const catalog = normalizeDiscoverCatalog(state.settings?.discoverCatalog);
  const platformCounts = new Map();
  for (const it of catalog) {
    const p = detectPlatform(it);
    const cur = platformCounts.get(p.id) || { id: p.id, label: p.label, count: 0 };
    cur.count++;
    platformCounts.set(p.id, cur);
  }
  const platformOptions = [...platformCounts.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const statusFilter = discoverState.libraryStatus || "all";
  const platformFilter = discoverState.libraryPlatform || "all";
  const sortMode = discoverState.librarySort || "recent";
  const bodyHtml = html`
    <form id="disc-lib-filters-form" class="los-form-panel">
      <label class="disc-edit-field">
        <span>Status</span>
        <select name="status">
          <option value="all"${statusFilter === "all" ? " selected" : ""}>All statuses</option>
          <option value="ongoing"${statusFilter === "ongoing" ? " selected" : ""}>Ongoing</option>
          <option value="planned"${statusFilter === "planned" ? " selected" : ""}>Planned</option>
          <option value="done"${statusFilter === "done" ? " selected" : ""}>Done</option>
        </select>
      </label>
      ${platformOptions.length > 1 ? html`
        <label class="disc-edit-field">
          <span>Platform</span>
          <select name="platform">
            <option value="all"${platformFilter === "all" ? " selected" : ""}>All platforms</option>
            ${platformOptions.map(p => html`<option value="${p.id}"${platformFilter === p.id ? " selected" : ""}>${p.label} (${p.count})</option>`)}
          </select>
        </label>` : ""}
      <label class="disc-edit-field">
        <span>Sort by</span>
        <select name="sort">
          <option value="recent"${sortMode === "recent" ? " selected" : ""}>Recently added</option>
          <option value="custom"${sortMode === "custom" ? " selected" : ""}>Custom order</option>
          <option value="ongoing"${sortMode === "ongoing" ? " selected" : ""}>Ongoing first</option>
          <option value="most_read"${sortMode === "most_read" ? " selected" : ""}>Most read / logged</option>
          <option value="rating"${sortMode === "rating" ? " selected" : ""}>Highest rated</option>
          <option value="year"${sortMode === "year" ? " selected" : ""}>Newest year</option>
          <option value="title"${sortMode === "title" ? " selected" : ""}>Title A–Z</option>
        </select>
      </label>
      <div class="row wrap" style="justify-content:space-between;gap:8px;margin-top:6px">
        <button type="button" class="btn-ghost" data-disc-lib-filters-reset="1">Reset</button>
        <button type="submit" class="add">Apply</button>
      </div>
    </form>`;
  openFormDialog({ title: "Filter & sort", bodyHtml });
}

function discoverHero(data, overflowItems) {
  if (discoverTab !== "overview") {
    if (discoverTab === "library" && discoverState.libraryType !== "all") {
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
    const meta = DISCOVER_PAGE_META[discoverTab] || DISCOVER_PAGE_META.picks;
    return html`
      <div class="los-sh-top">
        <button type="button" class="btn-ghost" data-dtab="overview" aria-label="Back to Discover overview">← Discover</button>
        <div class="los-sh-actions">
          ${discoverTab === "picks" ? html`<button type="button" class="btn primary" data-dtab="saved">Saved (${data.recs.savedItems.length})</button>` : ""}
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
  const data = getDiscoverData();
  const query = discoverState.query.trim();
  const overflowItems = [
    data.recs.dismissedCount > 0 ? { label: `Restore dismissed picks (${data.recs.dismissedCount})`, attr: "data-rec-restore" } : null,
    data.patterns.dismissedCount > 0 ? { label: `Restore dismissed patterns (${data.patterns.dismissedCount})`, attr: "data-obs-restore" } : null,
    query ? { label: "Clear search", attr: "data-disc-search-clear" } : null,
  ];
  const header = discoverHero(data, overflowItems);
  const showViewToggle = Boolean(query) || discoverTab === "saved" || discoverTab === "library";
  const body = {
    overview: () => discoverOverviewView(data),
    library: () => discoverLibraryView(data),
    picks: () => mentorRecommendationsCard(),
    saved: () => discoverSavedView(data),
    experiments: () => discoveryCard(),
    patterns: () => discoverPatternsView(data),
  }[discoverTab] || (() => discoverOverviewView(data));

  return html`<div class="los-section-header">${header}${discoverSearchBar(showViewToggle)}${query ? discoverSearchResults(query, data) : body()}</div>`;
}

export function openDiscoverTab(tab = "overview") {
  if (["overview", "library", "picks", "saved", "experiments", "patterns"].includes(tab)) {
    discoverTab = tab;
  }
  ui.tagDetail = "";
  ui.discoverDetailId = "";
  discoverState.query = "";
  discoverState.scope = "all";
  ui.exploreHome = false;
  navigateTo("discover");
}

if (typeof document !== "undefined" && !document.documentElement.dataset.discoverSearchBound) {
  document.documentElement.dataset.discoverSearchBound = "1";
  document.addEventListener("error", e => {
    const img = e.target;
    if (!img || img.tagName !== "IMG") { return; }
    const wrap = img.closest(".disc-thumb, .disc-clip-preview-thumb");
    if (!wrap) { return; }
    const fallbackLabel = wrap.dataset.discFallbackLabel || "";
    img.remove();
    wrap.classList.add("is-fallback");
    if (fallbackLabel && !wrap.querySelector(".disc-fallback-lbl")) {
      const span = document.createElement("span");
      span.className = "disc-fallback-lbl";
      span.textContent = fallbackLabel;
      wrap.appendChild(span);
    }
  }, true);
  document.addEventListener("input", e => {
    const el = e.target;
    if (!el) { return; }
    if (el.id === "disc-clip-url") {
      const rawUrl = el.value || "";
      discoverState.clipUrl = rawUrl;
      if (!rawUrl.trim()) {
        discoverState.clipMeta = null;
        discoverState.clipDesc = "";
        discoverState.previewVideoId = "";
        discoverState.previewIframeActive = false;
        return;
      }
      const detected = detectClipTypeFromUrl(rawUrl);
      discoverState.clipType = detected;
      const vid = getDiscover().extractYouTubeVideoId(rawUrl);
      if (!vid) {
        const typeSel = el.closest("form")?.querySelector("select[name='type']");
        if (typeSel && rawUrl.trim()) { typeSel.value = detected; }
        if (getDiscover().extractImdbId(rawUrl) || getDiscover().extractGoodreadsTitle(rawUrl)) {
          loadImdbOrGoodreadsPreview(rawUrl);
        }
        return;
      }
      if (vid === discoverState.previewVideoId) { return; }
      const form = el.closest("form");
      const titleInput = form?.querySelector("input[name='title']");
      const savedUrl = rawUrl;
      const savedTitle = titleInput && !titleInput.value.trim() ? `YouTube video (${vid})` : (titleInput?.value || "");
      discoverState.previewVideoId = vid;
      discoverState.previewIframeActive = false;
      discoverState.clipTitle = savedTitle;
      discoverState.clipMeta = { videoId: vid, url: `https://www.youtube.com/watch?v=${vid}`, siteName: "YouTube" };
      render();
      const nextUrl = document.getElementById("disc-clip-url");
      if (nextUrl) {
        nextUrl.value = savedUrl;
        nextUrl.focus();
        try { nextUrl.setSelectionRange(nextUrl.value.length, nextUrl.value.length); } catch { /* noop */ }
      }
      const nextTitle = nextUrl?.closest("form")?.querySelector("input[name='title']");
      if (nextTitle && !nextTitle.value.trim() && savedTitle) {
        nextTitle.value = savedTitle;
      }
      loadYouTubeOEmbed(vid);
      return;
    }
    if (el.id === "disc-clip-title") { discoverState.clipTitle = el.value || ""; return; }
    if (el.id === "disc-clip-progress") { discoverState.clipProgress = el.value || ""; return; }
    if (el.id === "disc-clip-notes") { discoverState.clipNotes = el.value || ""; return; }
    if (el.id !== "discover-search") { return; }
    discoverState.query = el.value || "";
    clearTimeout(discoverSearchTimer);
    discoverSearchTimer = setTimeout(() => {
      render();
      const next = document.getElementById("discover-search");
      if (next) {
        next.focus();
        try { next.setSelectionRange(next.value.length, next.value.length); } catch { /* noop */ }
      }
    }, 150);
  });
  document.addEventListener("keydown", e => {
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || ui.view !== "discover") { return; }
    const tag = e.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) { return; }
    const input = document.getElementById("discover-search");
    if (input) {
      e.preventDefault();
      input.focus();
    }
  });
}

onAction("data-dtab", el => {
  const next = el.dataset.dtab || "overview";
  discoverTab = ["overview", "library", "picks", "saved", "experiments", "patterns"].includes(next) ? next : "overview";
  ui.tagDetail = "";
  ui.discoverDetailId = "";
  discoverState.query = "";
  discoverState.scope = "all";
  navigateTo("discover");
});

onAction("data-disc-detail", el => {
  const id = el.dataset.discDetail || "";
  if (!id) { return; }
  discoverTab = "library";
  ui.tagDetail = "";
  ui.discoverDetailId = id;
  ui.exploreHome = false;
  navigateTo("discover");
});

onAction("data-disc-detail-back", () => {
  ui.tagDetail = "";
  ui.discoverDetailId = "";
  discoverTab = "library";
  navigateTo("discover");
});

onAction("data-disc-lib-type", el => {
  discoverState.libraryType = el.dataset.discLibType || "all";
  discoverState.libraryPage = 1;
  render();
});

onAction("data-disc-open-type", el => {
  const nextType = el.dataset.discOpenType || "all";
  discoverTab = "library";
  discoverState.libraryType = nextType;
  discoverState.libraryStatus = "all";
  discoverState.libraryPlatform = "all";
  discoverState.libraryPage = 1;
  discoverState.query = "";
  ui.tagDetail = "";
  ui.discoverDetailId = "";
  navigateTo("discover");
});

onAction("data-disc-shelf-toggle", el => {
  const id = el.dataset.discShelfToggle || "";
  if (!id) { return; }
  const res = toggleDiscoverShelfItem(id);
  if (!res?.ok) { return; }
  const target = res.shelfName || "Shelf 1";
  toast(res.onShelf ? `Added to ${target} in Home palace.` : "Removed from My Shelves.", false, { tone: "ok", duration: 1800 });
  render();
});

onAction("data-disc-lib-status-filter", el => {
  const next = el.dataset.discLibStatusFilter || "all";
  discoverState.libraryStatus = ["all", "ongoing", "planned", "done"].includes(next) ? next : "all";
  discoverState.libraryPage = 1;
  render();
});

onChange("data-disc-lib-sort", el => {
  const next = el.value || "recent";
  discoverState.librarySort = ["recent", "custom", "ongoing", "most_read", "rating", "year", "title"].includes(next) ? next : "recent";
  discoverState.libraryPage = 1;
  render();
});

onChange("data-disc-lib-platform", el => {
  discoverState.libraryPlatform = el.value || "all";
  discoverState.libraryPage = 1;
  render();
});

onAction("data-disc-lib-page", el => {
  discoverState.libraryPage = Math.max(1, Number(el.dataset.discLibPage) || 1);
  render();
});

onChange("data-disc-lib-page-size", el => {
  discoverState.libraryPageSize = Number(el.value);
  discoverState.libraryPage = 1;
  render();
});

onAction("data-disc-sp-page", el => {
  discoverState.savedPicksPage = Math.max(1, Number(el.dataset.discSpPage) || 1);
  render();
});

onChange("data-disc-sp-page-size", el => {
  discoverState.savedPicksPageSize = Number(el.value);
  discoverState.savedPicksPage = 1;
  render();
});

onAction("data-disc-sn-page", el => {
  discoverState.savedNotesPage = Math.max(1, Number(el.dataset.discSnPage) || 1);
  render();
});

onChange("data-disc-sn-page-size", el => {
  discoverState.savedNotesPageSize = Number(el.value);
  discoverState.savedNotesPage = 1;
  render();
});

onAction("data-disc-card-play", el => {
  const id = el.dataset.discCardPlay || "";
  if (!id) { return; }
  discoverState.activeVideoCardId = id;
  render();
});

onAction("data-disc-card-stop", () => {
  discoverState.activeVideoCardId = "";
  render();
});

onChange("data-disc-lib-status", el => {
  const id = el.dataset.discLibStatus;
  if (id) {
    updateDiscoverCatalogItem(id, { status: el.value });
    render();
  }
});

onAction("data-disc-lib-status-cycle", el => {
  const id = el.dataset.discLibStatusCycle;
  const nextStatus = el.dataset.nextStatus;
  if (id && nextStatus) {
    updateDiscoverCatalogItem(id, { status: nextStatus });
    const meta = CATALOG_STATUSES.find(s => s.id === nextStatus);
    if (meta) {
      toast(`Marked as ${meta.label}.`, false, { tone: "ok", duration: 1400 });
    }
    render();
  }
});

onChange("data-disc-lib-habit", el => {
  const id = el.dataset.discLibHabit;
  if (id) {
    updateDiscoverCatalogItem(id, { linkedHabitId: el.value || "" });
    toast(el.value ? "Linked habit updated." : "Habit unlinked.", false, { tone: "ok", duration: 1600 });
    render();
  }
});

onChange("data-disc-lib-progress", el => {
  const id = el.dataset.discLibProgress;
  if (id) {
    updateDiscoverCatalogItem(id, { progress: el.value || "" });
    toast(el.value?.trim() ? "Progress updated." : "Progress cleared.", false, { tone: "ok", duration: 1400 });
    render();
  }
});

onChange("data-disc-lib-rating", el => {
  const id = el.dataset.discLibRating;
  if (!id) { return; }
  const val = el.value === "" ? null : Number(el.value);
  updateDiscoverCatalogItem(id, { rating: val });
  toast(val ? `Rated ${val}/5.` : "Rating cleared.", false, { tone: "ok", duration: 1400 });
  render();
});

onChange("data-disc-lib-notes", el => {
  const id = el.dataset.discLibNotes;
  if (!id) { return; }
  updateDiscoverCatalogItem(id, { notes: el.value || "" });
  toast(el.value?.trim() ? "Note saved." : "Note cleared.", false, { tone: "ok", duration: 1400 });
  render();
});

onAction("data-disc-lib-remove", el => {
  const id = el.dataset.discLibRemove;
  if (!id) { return; }
  const cur = normalizeDiscoverCatalog(state.settings?.discoverCatalog);
  const removed = cur.find(it => it.id === id);
  if (!removed) { return; }
  if (discoverState.activeVideoCardId === id) {
    discoverState.activeVideoCardId = "";
  }
  removeDiscoverCatalogItem(id);
  toast(`Removed “${removed.title}”.`, true, {
    tone: "info",
    duration: 4000,
    onUndo: () => {
      addDiscoverCatalogItem(removed);
      render();
    },
  });
  render();
});

onAction("data-disc-search-clear", () => {
  discoverState.query = "";
  discoverState.scope = "all";
  render();
  document.getElementById("discover-search")?.focus();
});

onAction("data-disc-scope", el => {
  const next = el.dataset.discScope || "all";
  discoverState.scope = ["all", "library", "picks", "saved", "experiments", "patterns"].includes(next) ? next : "all";
  render();
});

onAction("data-disc-view", el => {
  const v = el.dataset.discView;
  discoverState.viewMode = v === "cards" || v === "compact" ? v : "list";
  render();
});

onAction("data-disc-to-plan", el => {
  const title = String(el.dataset.discToPlan || "").trim();
  if (!title) { return; }
  openPlanCreator({ kind: "task", step: 1, title });
});

onAction("data-disc-to-brain", el => {
  const title = String(el.dataset.discToBrain || "").trim();
  if (!title) { return; }
  const summary = String(el.dataset.discSummary || "").trim();
  const res = dispatch("knowledge/create", { title, summary });
  if (res?.ok) {
    toast(`Saved “${title}” to Knowledge Bank.`, false, { tone: "ok", duration: 2000 });
  } else if (res?.error) {
    toast(res.error, false, { tone: "err" });
  }
});

onAction("data-disc-lib-save-note", el => {
  const id = String(el.dataset.discLibSaveNote || "").trim();
  if (!id) { return; }
  const it = normalizeDiscoverCatalog(state.settings?.discoverCatalog).find(item => item.id === id);
  if (!it) { return; }
  const summary = String(it.notes || it.summary || it.creator || "").trim();
  const res = dispatch("knowledge/create", { title: it.title, summary });
  if (res?.ok) {
    toast(`Saved “${it.title}” to Knowledge Bank.`, false, { tone: "ok", duration: 2000 });
  } else if (res?.error) {
    toast(res.error, false, { tone: "err" });
  }
});

onAction("data-disc-lib-edit", el => {
  const id = String(el.dataset.discLibEdit || "").trim();
  if (!id) { return; }
  openLibraryEditDialog(id);
});

onAction("data-disc-lib-edit-cancel", () => {
  closeActiveFormDialog();
});

onAction("data-disc-lib-filters", () => {
  openLibraryFiltersDialog();
});

onAction("data-disc-lib-filters-reset", () => {
  discoverState.libraryStatus = "all";
  discoverState.libraryPlatform = "all";
  discoverState.librarySort = "recent";
  discoverState.libraryPage = 1;
  closeActiveFormDialog();
  render();
});

onSubmit("disc-lib-filters-form", form => {
  const fd = new FormData(form);
  const status = String(fd.get("status") || "all");
  const sort = String(fd.get("sort") || "recent");
  discoverState.libraryStatus = ["all", "ongoing", "planned", "done"].includes(status) ? status : "all";
  discoverState.libraryPlatform = String(fd.get("platform") || "all");
  discoverState.librarySort = ["recent", "custom", "ongoing", "most_read", "rating", "year", "title"].includes(sort) ? sort : "recent";
  discoverState.libraryPage = 1;
  closeActiveFormDialog();
  render();
});

onSubmit("disc-lib-edit-form", form => {
  const id = String(form.dataset.itemId || "").trim();
  if (!id) { return; }
  const fd = new FormData(form);
  const rawRating = String(fd.get("rating") || "").trim();
  const patch = {
    status: String(fd.get("status") || "planned").trim(),
    rating: rawRating ? Number(rawRating) : null,
    progress: String(fd.get("progress") || "").trim(),
    notes: String(fd.get("notes") || "").trim(),
    linkedHabitId: String(fd.get("linkedHabitId") || "").trim(),
  };
  const res = updateDiscoverCatalogItem(id, patch);
  if (!res?.ok) {
    toast(res?.error || "Could not update item.", false, { tone: "err" });
    return;
  }
  closeActiveFormDialog();
  toast("Item updated.", false, { tone: "ok", duration: 1600 });
  render();
});

onSubmit("disc-live-form", (form) => {
  const fd = new FormData(form);
  const kind = String(fd.get("kind") || "book");
  const q = String(fd.get("q") || "").trim();
  const validKinds = ["book", "media", "wiki", "wikidata", "all"];
  discoverState.liveKind = validKinds.includes(kind) ? kind : "book";
  discoverState.liveQuery = q;
  discoverState.liveError = "";
  if (!q) {
    discoverState.liveResults = [];
    discoverState.liveSource = "";
    render();
    return;
  }
  const discoverPort = getDiscover();
  discoverPort.syncDiscoverAdapterFromSettings(state.settings);
  const btn = form.querySelector("#disc-live-btn") || form;
  runBusy(btn, async () => {
    const res = await discoverPort.searchDiscoverRemote(discoverState.liveKind, q, {
      fallbackCatalog: normalizeDiscoverCatalog(state.settings?.discoverCatalog),
    });
    discoverState.liveResults = Array.isArray(res.items) ? res.items : [];
    discoverState.liveSource = res.source || "";
    discoverState.liveError = res.error ? `${res.error} Showing local library matches.` : "";
    render();
  });
});

onSubmit("disc-url-clip-form", (form) => {
  const fd = new FormData(form);
  const type = String(fd.get("type") || discoverState.clipType || "wiki");
  let title = String(fd.get("title") || "").trim();
  let url = String(fd.get("url") || "").trim();
  const progress = String(fd.get("progress") || "").trim();
  const notes = String(fd.get("notes") || "").trim();
  const ytId = getDiscover().extractYouTubeVideoId(url);
  const meta = discoverState.clipMeta && (!ytId || discoverState.clipMeta.videoId === ytId)
    ? discoverState.clipMeta
    : null;
  if (!title && meta?.title) {
    title = meta.title;
  } else if (!title && ytId) {
    title = `YouTube video (${ytId})`;
  }
  if (!title) {
    toast("Enter a title or paste a YouTube URL.", false, { tone: "warn" });
    return;
  }
  let creator = meta?.authorName || "Web clip";
  let siteName = meta?.siteName || "";
  if (url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        const host = parsed.hostname.replace(/^www\./, "");
        if (!meta?.authorName) { creator = host; }
        if (!siteName) { siteName = detectPlatformFromUrl(url).label || host; }
      }
    } catch {
      if (ytId) {
        url = `https://www.youtube.com/watch?v=${ytId}`;
        if (!meta?.authorName) { creator = "YouTube"; }
        if (!siteName) { siteName = "YouTube"; }
      } else {
        toast("Please enter a valid http/https URL or leave it blank.", false, { tone: "warn" });
        return;
      }
    }
  }
  const desc = String(discoverState.clipDesc || "").trim();
  const summary = desc
    ? (url ? `${desc} — ${url}` : desc)
    : (url ? `Saved link: ${url}` : "Saved from web search.");
  const res = addDiscoverCatalogItem({
    type,
    title,
    creator,
    summary,
    notes,
    progress,
    tags: [type, "clip"],
    status: "planned",
    source: "admin",
    url: url || meta?.url || "",
    thumbnailUrl: meta?.thumbnailUrl || "",
    videoId: ytId || "",
    year: meta?.year || "",
    siteName,
    addedAt: new Date().toISOString().slice(0, 10),
  });
  if (res?.ok) {
    discoverState.clipDesc = "";
    discoverState.clipMeta = null;
    discoverState.clipUrl = "";
    discoverState.clipType = "wiki";
    discoverState.clipTitle = "";
    discoverState.clipProgress = "";
    discoverState.clipNotes = "";
    discoverState.previewVideoId = "";
    discoverState.previewIframeActive = false;
    if (discoverState.libraryType !== "all" && discoverState.libraryType !== type) {
      discoverState.libraryType = "all";
    }
    if (discoverState.libraryStatus !== "all" && discoverState.libraryStatus !== "planned") {
      discoverState.libraryStatus = "all";
    }
    if (discoverState.libraryPlatform !== "all" && discoverState.libraryPlatform !== detectPlatform(res.item).id) {
      discoverState.libraryPlatform = "all";
    }
    discoverState.librarySort = "recent";
    form.reset();
    toast(`Saved “${title}” to your Library.`, false, { tone: "ok", duration: 1800 });
    render();
  } else if (res?.error) {
    toast(res.error, false, { tone: "err" });
  }
});

onAction("data-disc-live-clear", () => {
  discoverState.liveQuery = "";
  discoverState.liveResults = [];
  discoverState.liveSource = "";
  discoverState.liveError = "";
  render();
});

onAction("data-disc-yt-play", () => {
  if (!discoverState.previewVideoId) { return; }
  discoverState.previewIframeActive = true;
  render();
});

onAction("data-disc-yt-close", () => {
  discoverState.previewVideoId = "";
  discoverState.previewIframeActive = false;
  discoverState.clipMeta = null;
  render();
});

onAction("data-disc-og-fetch", el => {
  const form = el.closest("form");
  const urlInput = form?.querySelector("#disc-clip-url");
  const titleInput = form?.querySelector("input[name='title']");
  const targetUrl = String(urlInput?.value || "").trim();
  const proxyUrl = String(state.settings?.discoverPrefs?.ogProxyUrl || "").trim();
  if (!targetUrl) {
    toast("Enter a URL first to fetch metadata.", false, { tone: "warn" });
    return;
  }
  runBusy(el, async () => {
    const res = await getDiscover().fetchOpenGraphPreview(targetUrl, { proxyUrl });
    if (!res?.ok) {
      toast(res?.error || "Could not fetch metadata.", false, { tone: "warn" });
      return;
    }
    if (titleInput && res.title) {
      titleInput.value = res.title;
      discoverState.clipTitle = res.title;
    }
    discoverState.clipDesc = res.description || "";
    discoverState.clipMeta = {
      ...(discoverState.clipMeta || {}),
      url: res.url || targetUrl,
      siteName: res.siteName || "",
      title: res.title || "",
    };
    toast(res.title ? `Loaded “${res.title}”.` : "Metadata fetched.", false, { tone: "ok", duration: 1800 });
    render();
  });
});

onAction("data-disc-live-add", el => {
  const idx = Number(el.dataset.discLiveAdd);
  const item = discoverState.liveResults[idx];
  if (!item) { return; }
  const existing = normalizeDiscoverCatalog(state.settings?.discoverCatalog);
  const titleKey = String(item.title || "").trim().toLowerCase();
  if (existing.some(it => it.type === item.type && String(it.title || "").trim().toLowerCase() === titleKey)) {
    toast(`“${item.title}” is already in your Library.`, false, { tone: "info", duration: 1600 });
    return;
  }
  const res = addDiscoverCatalogItem({
    type: item.type,
    title: item.title,
    creator: item.creator,
    summary: item.summary,
    tags: item.tags,
    status: "planned",
    source: "api",
    url: item.url || "",
    thumbnailUrl: item.thumbnailUrl || "",
    videoId: item.videoId || "",
    year: item.year || "",
    siteName: item.siteName || "",
    addedAt: new Date().toISOString().slice(0, 10),
  });
  if (res?.ok) {
    toast(`Added “${item.title}” to your Library.`, false, { tone: "ok", duration: 1800 });
    render();
  } else if (res?.error) {
    toast(res.error, false, { tone: "err" });
  }
});
