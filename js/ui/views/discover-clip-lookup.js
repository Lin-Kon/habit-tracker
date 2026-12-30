/* discover-clip-lookup.js: Live API lookup panel, quick-launch search chips,
   URL clip composer, YouTube/IMDb/Goodreads preview loaders, and their handlers. */

import { state } from "#domain/state.js";
import {
  catalogTypeMeta,
  detectPlatform,
  detectPlatformFromUrl,
  normalizeDiscoverCatalog,
} from "#domain/discover-catalog.js";
import { addDiscoverCatalogItem } from "#application/settings-commands.js";
import { getDiscover } from "#application/ports.js";
import { toast } from "#ui/kit/toast.js";
import { html } from "#ui/kit/template.js";
import { onAction, onSubmit, render, runBusy } from "#ui/kit/ui-kit.js";
import { discoverState, discoverTypeIcon, extractDomain } from "./discover-state.js";

let clipPreviewTimer = null;

export async function loadYouTubeOEmbed(vid) {
  if (!vid) { return; }
  const discoverPort = getDiscover();
  discoverPort.syncDiscoverAdapterFromSettings(state.settings);
  const res = await discoverPort.fetchYouTubeOEmbed(vid);
  if (discoverState.previewVideoId !== vid || !res?.ok) { return; }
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

export async function loadImdbOrGoodreadsPreview(rawUrl) {
  const discoverPort = getDiscover();
  discoverPort.syncDiscoverAdapterFromSettings(state.settings);
  const liveEnabled = Boolean(state.settings?.discoverPrefs?.liveLookupEnabled);
  const imdbId = discoverPort.extractImdbId(rawUrl);
  if (imdbId) {
    discoverState.clipMeta = { url: `https://www.imdb.com/title/${imdbId}/`, siteName: "IMDb", imdbId };
    if (!liveEnabled) { return; }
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
    if (!liveEnabled) { return; }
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

export function detectClipTypeFromUrl(rawUrl) {
  const raw = String(rawUrl || "").trim();
  if (!raw) { return "wiki"; }
  if (getDiscover().extractYouTubeVideoId(raw)) { return "show"; }
  if (getDiscover().extractImdbId(raw)) { return "movie"; }
  const domain = extractDomain(raw).toLowerCase();
  if (domain.includes("wikipedia.org")) { return "wiki"; }
  if (domain.includes("goodreads.com") || domain.includes("openlibrary.org")) { return "book"; }
  return "wiki";
}

export function handleClipUrlInput(el) {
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
    clearTimeout(clipPreviewTimer);
    if (getDiscover().extractImdbId(rawUrl) || getDiscover().extractGoodreadsTitle(rawUrl)) {
      clipPreviewTimer = setTimeout(() => loadImdbOrGoodreadsPreview(rawUrl), 350);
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
  const detectedPlatform = meta?.siteName ? { label: meta.siteName } : detectPlatformFromUrl(url);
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

export function discoverLiveLookupCard(catalog = []) {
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
        ${discoverState.liveNote ? html`<p class="meta" style="margin:6px 0 0">${discoverState.liveNote}</p>` : ""}
        ${discoverState.liveError ? html`<p class="meta" style="margin:6px 0 0">${discoverState.liveError}</p>` : ""}
        ${discoverLiveResultsList(discoverState.liveResults || [], existingKeys)}
        ${discoverClipForm(hasOgProxy, { primarySubmit: false })}
      </section>`;
}

onSubmit("disc-live-form", form => {
  const fd = new FormData(form);
  const kind = String(fd.get("kind") || "book");
  const q = String(fd.get("q") || "").trim();
  const validKinds = ["book", "media", "wiki", "wikidata", "all"];
  discoverState.liveKind = validKinds.includes(kind) ? kind : "book";
  discoverState.liveQuery = q;
  discoverState.liveNote = "";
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
    const notes = [];
    if (res.cached && res.stale) { notes.push("Showing saved offline copy (upstream unreachable or stale)."); }
    else if (res.cached) { notes.push("Loaded from local cache."); }
    if (res.partial && res.degradedProviders?.length) { notes.push(`Temporarily skipped: ${res.degradedProviders.join(", ")}.`); }
    if (res.rateLimited) { notes.push("Rate limit reached — please wait a moment before retrying."); }
    if (res.circuitOpen) { notes.push("Source temporarily paused after repeated errors."); }
    discoverState.liveNote = notes.join(" ");
    discoverState.liveError = res.error && !res.partial ? `${res.error} Showing local library matches.` : "";
    render();
  });
});

onSubmit("disc-url-clip-form", form => {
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
  if (!title && meta?.title) { title = meta.title; }
  else if (!title && ytId) { title = `YouTube video (${ytId})`; }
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
  const summary = desc ? (url ? `${desc} — ${url}` : desc) : (url ? `Saved link: ${url}` : "Saved from web search.");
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
    if (discoverState.libraryType !== "all" && discoverState.libraryType !== type) { discoverState.libraryType = "all"; }
    if (discoverState.libraryStatus !== "all" && discoverState.libraryStatus !== "planned") { discoverState.libraryStatus = "all"; }
    if (discoverState.libraryPlatform !== "all" && discoverState.libraryPlatform !== detectPlatform(res.item).id) { discoverState.libraryPlatform = "all"; }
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
  discoverState.liveNote = "";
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
