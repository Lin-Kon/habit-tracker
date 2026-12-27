import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { summarizePersonalPace } from "#domain/benchmarks.js";
import { buildReviewQueue, computeQueueStats, computeReviewForecast, hasCloze, isLeechLocus, normalizeSrsConfig, parseClozeSegments, recordRecall } from "#domain/memory-palace.js";
import { state } from "#domain/state.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { onSwipe } from "#ui/kit/swipe.js";
import { toast } from "#ui/kit/toast.js";
import { scienceNote } from "#ui/kit/science-note.js";
import { formatIntervalShort, reportResult, uiState } from "./palace-state.js";

/* palace-recall.js: Filtered, daily-capped SRS recall sessions, queue ordering,
   bury/suspend hotkeys (B/S), reverse testing, leech warnings, 7d/30d forecast, and undo. */

const RECALL_RATINGS = [
  { q: 1, key: "1", label: "Blanked", primary: false },
  { q: 3, key: "2", label: "Hard", primary: false },
  { q: 4, key: "3", label: "Good", primary: false },
  { q: 5, key: "4", label: "Vivid", primary: true },
];

const SESSION_MODES = [
  { id: "due", label: "Due" },
  { id: "overdue", label: "Overdue" },
  { id: "leech", label: "Weak / Leeches" },
  { id: "zone", label: "Cram Zone" },
];

export function palaceQueueBar(loci = [], today = "", { showForecastToggle = true } = {}) {
  const st = computeQueueStats(loci, today);
  const items = [
    { label: "New", value: st.newCount, cls: "mp-q-new", filter: "new", desc: "Not reviewed yet — start here to learn them for the first time." },
    { label: "Learning", value: st.learning, cls: "mp-q-learning", filter: "learning", desc: "Recently started and still settling into memory." },
    { label: "Due", value: st.due, cls: "mp-q-due", filter: "due", desc: "Ready to review today to lock it in." },
    { label: "Overdue", value: st.overdue, cls: "mp-q-overdue", filter: "overdue", desc: "Past its scheduled review date — good to catch up first." },
    { label: "Leeches", value: st.leeches, cls: "mp-q-leech", filter: "leech", desc: "Missed repeatedly — try making the mental image more vivid." },
    { label: "Mastered", value: st.mastered, cls: "mp-q-mastered", filter: "mastered", desc: "Reviewed well with long intervals between check-ins." },
  ];
  const activeItem = uiState.activeTab === "explore" ? items.find(it => it.filter === uiState.filter) : null;
  return html`
    <div class="mp-queue-bar" role="region" aria-label="Spaced repetition queue">
      <div class="mp-queue-cells">
        ${items.map(it => {
          const active = uiState.filter === it.filter && uiState.activeTab === "explore";
          const zero = !it.value;
          return html`
            <button type="button" class="mp-q-cell ${it.cls}${zero ? " is-zero" : ""}${active ? " on" : ""}" data-mp-q-jump="${it.filter}" aria-pressed="${String(active)}" title="${it.desc}">
              <span class="mp-q-val mp-tabular">${it.value}</span>
              <span class="mp-q-lbl">${it.label}</span>
            </button>`;
        })}
      </div>
      ${showForecastToggle ? html`
        <div class="mp-queue-meta">
          <button type="button" class="btn-ghost${uiState.showForecast ? " on" : ""}" data-mp-toggle-forecast aria-expanded="${String(uiState.showForecast)}">${uiState.showForecast ? "Hide forecast" : "Load forecast"}</button>
          ${st.suspended ? html`<span class="muted mp-tabular">${st.suspended} paused</span>` : ""}
        </div>` : ""}
    </div>
    ${activeItem ? html`
      <div class="mp-q-note" role="status" aria-live="polite">
        <span><b>${activeItem.value} ${activeItem.label}:</b> ${activeItem.desc}</span>
        <button type="button" class="btn-ghost" data-mp-q-jump="all">Show all</button>
      </div>` : ""}
    ${uiState.showForecast ? palaceForecastStrip(loci, today) : ""}`;
}

export function palaceForecastStrip(loci = [], today = "") {
  const days = uiState.forecastDays === 30 ? 30 : 7;
  const buckets = computeReviewForecast(loci, today, days);
  const max = Math.max(1, ...buckets.map(b => b.count));
  return html`
    <div class="los-card mp-forecast-card" aria-label="${days}-day review load forecast">
      <div class="mp-head">
        <div>
          <span class="mp-section-label">${days}-Day Review Load</span>
          <span class="muted mp-subtitle mp-tabular"> · ${buckets.reduce((s, b) => s + b.count, 0)} scheduled</span>
        </div>
        <div class="mp-controls">
          <button type="button" class="mp-room-tab${days === 7 ? " on" : ""}" data-mp-forecast-days="7">7d</button>
          <button type="button" class="mp-room-tab${days === 30 ? " on" : ""}" data-mp-forecast-days="30">30d</button>
        </div>
      </div>
      <div class="mp-fc-bars" role="img" aria-label="Bar chart of upcoming reviews for next ${days} days">
        ${buckets.map(b => {
          const pct = Math.round((b.count / max) * 100);
          const lbl = b.isToday ? "Today" : b.date.slice(5);
          return html`
            <div class="mp-fc-bar-col${b.isToday ? " today" : ""}" title="${b.date}: ${b.count} review${b.count === 1 ? "" : "s"}">
              <div class="mp-fc-bar-track">
                <div class="mp-fc-bar-fill" style="height:${b.count ? Math.max(8, pct) : 0}%"></div>
              </div>
              ${days === 7 || b.isToday ? html`<span class="mp-fc-bar-lbl mp-tabular">${days === 7 ? lbl : (b.isToday ? "T" : "")}</span>` : ""}
            </div>`;
        })}
      </div>
    </div>`;
}

export function palaceTourCard(tourItem, totalCount) {
  if (!tourItem) { return ""; }
  const isRevealed = uiState.revealedLoci.has(tourItem.id);
  const isHinted = isRevealed || uiState.hintedLoci.has(tourItem.id);
  const rev = uiState.tourReverse;
  const dots = Array.from({ length: Math.min(totalCount, 24) }, (_, i) => i);
  return html`
    <div class="los-card mp-tour" data-mp-tour-swipe data-mp-tour-total="${totalCount}">
      <div class="mp-head">
        <span class="los-badge los-badge-active mp-tabular">${rev ? "Reverse" : "Sequential"} · ${uiState.tourIndex + 1} / ${totalCount}</span>
        <span class="mp-controls">
          <button type="button" class="btn-ghost${rev ? " on" : ""}" data-mp-tour-reverse aria-pressed="${String(rev)}" title="Toggle route direction">${rev ? "N → 1" : "1 → N"}</button>
          <button type="button" class="btn-ghost" data-mp-tour="exit">Exit</button>
        </span>
      </div>
      ${totalCount > 1 && totalCount <= 24 ? html`
        <div class="mp-tour-dots" role="tablist" aria-label="Route stops">
          ${dots.map(i => html`<button type="button" class="mp-tour-dot${i === uiState.tourIndex ? " on" : i < uiState.tourIndex ? " done" : ""}" aria-label="Jump to stop ${i + 1}" aria-current="${i === uiState.tourIndex ? "step" : "false"}" data-mp-tour-jump="${i}"></button>`)}
        </div>` : ""}
      <div>
        <span class="los-badge">${tourItem.roomName}</span>
        <div class="mp-inspector-title">${tourItem.anchor}</div>
        ${tourItem.cue && isHinted ? html`<p class="muted mp-cue">${tourItem.cue}</p>` : ""}
      </div>
      ${isRevealed ? html`
        <div class="mp-reveal-box">
          <div class="mp-fact-text"><b>Fact:</b> ${tourItem.fact}</div>
        </div>` : html`
        <div class="mp-hint-actions">
          ${tourItem.cue && !isHinted ? html`<button type="button" class="btn" data-mp-hint="${tourItem.id}">Show Cue</button>` : ""}
          <button type="button" class="btn primary mp-full-btn" data-mp-reveal="${tourItem.id}">Reveal Fact</button>
        </div>`}
      <div class="mp-head">
        <button type="button" class="btn" data-mp-tour-step="-1"${uiState.tourIndex <= 0 ? " disabled" : ""}>← Prev</button>
        <span class="muted mp-subtitle">Route rehearsal (intervals unchanged)</span>
        <button type="button" class="btn primary" data-mp-tour-step="1"${uiState.tourIndex >= totalCount - 1 ? " disabled" : ""}>Next →</button>
      </div>
    </div>`;
}

function renderClozeText(text, revealed) {
  return parseClozeSegments(text).map(seg => {
    if (!seg.isCloze) { return seg.text; }
    if (revealed) { return html`<mark class="mp-cloze-ans">${seg.text}</mark>`; }
    return html`<span class="mp-cloze-blank">[${seg.hint || "…"}]</span>`;
  });
}

function recallRatingBar(item, previewToday, isCram) {
  if (isCram) {
    return html`
      <div class="mp-rating-wrap">
        <span class="mp-rating-prompt">Cram rating (does not alter SM-2 schedule)</span>
        <div class="mp-controls mp-cram-actions">
          <button type="button" class="btn" data-mp-recall-step="1">Next stop →</button>
        </div>
      </div>`;
  }
  return html`
    <div class="mp-rating-wrap">
      <span class="mp-rating-prompt">Rate recall</span>
      <div class="mp-recall-actions" role="group" aria-label="Rate recall">
        ${RECALL_RATINGS.map(r => {
          const nextInt = formatIntervalShort(recordRecall(item.locus, r.q, previewToday).intervalDays);
          return html`<button type="button" class="btn mp-rate-btn${r.primary ? " primary" : ""}" aria-label="${r.label}, next in ${nextInt} (key ${r.key})" title="Next review in ${nextInt} (key ${r.key})" data-mp-recall-p="${item.palaceId}" data-mp-recall-r="${item.roomId}" data-mp-recall-l="${item.locus.id}" data-mp-recall-q="${r.q}"><span>${r.label}</span><span class="mp-rate-int mp-tabular">${nextInt}</span></button>`;
        })}
      </div>
    </div>`;
}

function recallFlashcard(item, isRevealed, today) {
  const previewToday = today || new Date().toISOString().slice(0, 10);
  const reverse = uiState.recallReverse;
  const leech = isLeechLocus(item.locus);
  const isCram = uiState.recallFilter === "zone";
  const isCloze = !reverse && hasCloze(item.locus.fact);
  const promptKind = reverse ? "Which anchor & zone holds this fact?" : isCloze ? "Fill in the cloze deletion" : "Anchor";
  const promptNode = reverse ? item.locus.fact : isCloze ? renderClozeText(item.locus.fact, isRevealed) : item.locus.anchor;
  const answerLabel = reverse ? "Anchor & Zone" : "Fact / Target";
  const answerNode = reverse ? `${item.locus.anchor} (${item.roomName})` : isCloze ? renderClozeText(item.locus.fact, true) : item.locus.fact;

  return html`
    <article class="los-card mp-flashcard${isRevealed ? " flipped" : ""}" data-mp-recall-deck aria-live="polite">
      <div class="mp-fc-head">
        <span class="los-badge">${reverse ? "Reverse test" : isCloze ? `Cloze · ${item.roomName}` : `${item.palaceName} · ${item.roomName}`}</span>
        <span class="mp-fc-state mp-tabular">Ease ${(Number(item.locus.ease) || 2.5).toFixed(2)} · Reps ${item.locus.reps || 0}</span>
      </div>
      ${leech ? html`
        <div class="mp-leech-banner" role="alert">
          <b>Leech warning:</b> Lapsed ${item.locus.lapses || 0} times (ease ${(Number(item.locus.ease) || 2.5).toFixed(2)}). Strengthen the anchor or add a sharper contrast cue.
        </div>` : ""}
      <div class="mp-fc-body">
        <div class="mp-fc-prompt-kind">${promptKind}</div>
        <div class="mp-fc-anchor">${promptNode}</div>
        ${isCloze ? html`<div class="muted mp-fc-cue">Anchor: ${item.locus.anchor}</div>` : ""}
        ${item.locus.cue && (isRevealed || uiState.hintedLoci.has(item.locus.id)) ? html`<p class="muted mp-fc-cue">${item.locus.cue}</p>` : ""}
        ${isRevealed ? html`
          <div class="mp-fc-fact">
            <span class="mp-fc-ans-lbl">${answerLabel}</span>
            <div>${answerNode}</div>
          </div>
        ` : html`
          <div class="mp-hint-actions">
            ${item.locus.cue && !uiState.hintedLoci.has(item.locus.id) ? html`<button type="button" class="btn" data-mp-hint="${item.locus.id}">Show Cue</button>` : ""}
            <button type="button" class="btn primary mp-fc-reveal" data-mp-reveal="${item.locus.id}">Reveal ${answerLabel}</button>
          </div>
        `}
      </div>
      ${isRevealed ? recallRatingBar(item, previewToday, isCram) : ""}
    </article>`;
}

function recallPaceSummary(allLoci, today) {
  const dates = (allLoci || []).map(l => l.lastReview).filter(Boolean);
  if (!dates.length) { return ""; }
  const pace = summarizePersonalPace({ completedDates: dates, todayIso: today, windowDays: 7 });
  const deltaText = pace.delta > 0 ? `+${pace.delta}` : pace.delta < 0 ? `${pace.delta}` : "same";
  return html`
    <div class="mp-pace-row" aria-label="Personal 7-day recall pace">
      <span class="mp-pace-pill mp-pace-${pace.trend} mp-tabular">${pace.currentCount} recalled (7d) · ${deltaText} vs prior 7d</span>
    </div>`;
}

function syncDailyReviewCounters(today) {
  if (uiState.reviewedDate !== today) {
    uiState.reviewedDate = today;
    uiState.reviewedNewToday = 0;
    uiState.reviewedReviewsToday = 0;
  }
}

function buildRecallSession(dueLoci, today) {
  syncDailyReviewCounters(today);
  const vm = buildLifeOsViewModel();
  const palaces = vm.palaces || [];
  const activePalace = palaces.find(p => p.id === uiState.selectedPalaceId) || palaces[0] || null;
  const srs = normalizeSrsConfig(activePalace?.srsConfig);
  const mode = uiState.recallFilter || "due";

  let rawItems;
  if (mode === "overdue") {
    rawItems = dueLoci.filter(d => d.locus.nextReview && d.locus.nextReview < today);
  } else if (mode === "leech") {
    const recallScope = state.settings?.palacePrefs?.recallScope === "active" ? "active" : "all";
    const pool = (recallScope === "active" && activePalace) ? [activePalace] : palaces;
    rawItems = [];
    for (const p of pool) {
      for (const r of p.rooms || []) {
        for (const l of r.loci || []) {
          if (isLeechLocus(l)) {
            rawItems.push({ palaceId: p.id, palaceName: p.name, roomId: r.id, roomName: r.name, locus: l });
          }
        }
      }
    }
  } else if (mode === "zone" && activePalace) {
    const targetRoom = (activePalace.rooms || []).find(r => r.id === uiState.selectedRoomId) || activePalace.rooms?.[0] || null;
    rawItems = targetRoom
      ? (targetRoom.loci || []).filter(l => !l.suspended).map(l => ({
        palaceId: activePalace.id,
        palaceName: activePalace.name,
        roomId: targetRoom.id,
        roomName: targetRoom.name,
        locus: l,
      }))
      : [];
  } else {
    rawItems = dueLoci;
  }

  const useCaps = mode === "due" || mode === "overdue";
  const built = buildReviewQueue(rawItems, {
    today,
    newPerDay: useCaps ? srs.newPerDay : 0,
    maxReviewsPerDay: useCaps ? srs.maxReviewsPerDay : 0,
    queueOrder: mode === "zone" ? "route" : srs.queueOrder,
    buriedIds: uiState.buriedLocusIds,
    reviewedNewToday: uiState.reviewedNewToday,
    reviewedReviewsToday: uiState.reviewedReviewsToday,
    ignoreCaps: uiState.ignoreDailyCaps || !useCaps,
  });
  return { ...built, srs };
}

function recallSessionToolbar(item, srs) {
  const orderLabels = { overdue: "Overdue→Due→New", ease: "Lowest Ease", route: "Route 1→N" };
  return html`
    <div class="mp-session-bar">
      <div class="mp-controls" role="group" aria-label="Study session filter">
        ${SESSION_MODES.map(m => html`
          <button type="button" class="mp-room-tab${uiState.recallFilter === m.id ? " on" : ""}" data-mp-recall-mode="${m.id}">${m.label}</button>`)}
      </div>
      <div class="mp-controls">
        ${srs ? html`<span class="meta mp-tabular" title="Configured in Settings">${orderLabels[srs.queueOrder] || srs.queueOrder}</span>` : ""}
        <button type="button" class="btn-ghost${uiState.recallReverse ? " on" : ""}" data-mp-recall-reverse aria-pressed="${String(uiState.recallReverse)}" title="Prompt with Fact and recall Anchor/Zone">${uiState.recallReverse ? "Fact → Anchor" : "Anchor → Fact"}</button>
        ${item ? html`
          <button type="button" class="btn-ghost" data-mp-recall-bury="${item.locus.id}" title="Skip for this session (B)">Bury</button>
          <button type="button" class="btn-ghost mp-zone-delete" data-mp-recall-suspend="${item.locus.id}" data-mp-recall-p="${item.palaceId}" title="Suspend card from future queues (S)">Suspend</button>
        ` : ""}
        ${uiState.lastRecallUndo ? html`<button type="button" class="btn-ghost" data-mp-recall-undo title="Undo last rating (Ctrl+Z)">Undo</button>` : ""}
      </div>
    </div>`;
}

function recallCapBanner(session) {
  if (!session.capped && !uiState.ignoreDailyCaps && uiState.buriedLocusIds.size === 0) { return ""; }
  const parts = [];
  if (session.capped) {
    if (session.skippedNew) { parts.push(`${session.skippedNew} new`); }
    if (session.skippedReviews) { parts.push(`${session.skippedReviews} review${session.skippedReviews === 1 ? "" : "s"}`); }
  }
  const buriedCount = uiState.buriedLocusIds.size;
  return html`
    <div class="mp-cap-banner" role="status">
      <span class="mp-tabular">
        ${session.capped ? `Daily cap active (${session.srs.newPerDay || "∞"} new / ${session.srs.maxReviewsPerDay || "∞"} reviews) — deferred: ${parts.join(", ")}.` : ""}
        ${uiState.ignoreDailyCaps ? `Daily caps overridden for this session.` : ""}
        ${buriedCount ? ` ${buriedCount} buried.` : ""}
      </span>
      <div class="mp-controls">
        ${session.capped ? html`<button type="button" class="btn-ghost" data-mp-recall-override="1">Override caps</button>` : ""}
        ${uiState.ignoreDailyCaps ? html`<button type="button" class="btn-ghost" data-mp-recall-override="0">Re-apply caps</button>` : ""}
        ${buriedCount ? html`<button type="button" class="btn-ghost" data-mp-recall-unbury>Unbury all</button>` : ""}
      </div>
    </div>`;
}

function recallEmptyState(allLoci, today) {
  return html`
    <div class="los-card mp-empty-state mp-deck-empty">
      <div class="mp-inspector-title">Queue clear</div>
      <p class="muted">No stops match the current session filter (${uiState.recallFilter}). Switch filter above or run a sequential route walk-through.</p>
      ${recallPaceSummary(allLoci, today)}
      <div class="mp-controls">
        <button type="button" class="btn primary" data-mp-tab="explore">Open Route Ledger</button>
        <button type="button" class="btn" data-mp-tour="start">Sequential Route (1→N)</button>
      </div>
    </div>`;
}

function recallUpNextQueue(sessionItems, idx, queueShown) {
  if (sessionItems.length <= 1) { return ""; }
  const slice = sessionItems.slice(0, 60);
  return html`
    <div class="mp-queue-toggle">
      <button type="button" class="btn-ghost" data-mp-recall-list aria-expanded="${String(queueShown)}">${queueShown ? "Hide queue" : `Up next (${sessionItems.length - 1})`}</button>
    </div>
    ${queueShown ? html`
      <div class="mp-mini-queue">
        ${slice.map((d, i) => html`
          <button type="button" class="mp-mq-row${i === idx ? " on" : ""}" data-mp-recall-jump="${i}">
            <span class="mp-mq-num mp-tabular">${i + 1}</span>
            <span class="mp-mq-title">${d.locus.anchor}</span>
            <span class="muted mp-mq-room">${d.roomName}</span>
          </button>`)}
        ${sessionItems.length > slice.length ? html`<p class="muted mp-bulk-more">…and ${sessionItems.length - slice.length} more in queue.</p>` : ""}
      </div>` : ""}`;
}

export function palaceRecallDeck(dueLoci, masteryPct, allLoci = [], today = "") {
  const session = buildRecallSession(dueLoci, today);
  const sessionItems = session.queue;
  if (!sessionItems.length) {
    return html`
      <div class="mp-deck-wrap">
        ${recallSessionToolbar(null, session.srs)}
        ${recallCapBanner(session)}
        ${palaceQueueBar(allLoci, today)}
        ${recallEmptyState(allLoci, today)}
      </div>`;
  }
  const idx = Math.max(0, Math.min(sessionItems.length - 1, uiState.recallIndex));
  const item = sessionItems[idx];
  const isRevealed = uiState.revealedLoci.has(item.locus.id);
  const reviewedMeta = uiState.sessionReviewed > 0 ? ` · ${uiState.sessionReviewed} reviewed` : "";
  return html`
    <div class="mp-deck-wrap">
      ${recallSessionToolbar(item, session.srs)}
      ${recallCapBanner(session)}
      ${palaceQueueBar(allLoci, today)}
      <div class="mp-deck-top">
        <div class="mp-deck-meta">
          <span class="los-badge los-badge-active mp-tabular">${idx + 1} / ${sessionItems.length}</span>
          <span class="muted mp-step-count mp-tabular">${masteryPct}% mastered${reviewedMeta}</span>
        </div>
        <div class="mp-stepper">
          <button type="button" class="btn-ghost" data-mp-recall-step="-1"${idx <= 0 ? " disabled" : ""} aria-label="Previous card" title="Previous card">‹</button>
          <button type="button" class="btn-ghost" data-mp-recall-step="1"${idx >= sessionItems.length - 1 ? " disabled" : ""} aria-label="Next card" title="Next card">›</button>
        </div>
      </div>
      <div class="los-bar" aria-label="Palace mastery ${masteryPct}%"><span class="los-bar-fill" style="width:${masteryPct}%"></span></div>
      ${recallPaceSummary(allLoci, today)}
      ${recallFlashcard(item, isRevealed, today)}
      <p class="mp-kbd-hint">Keys: <kbd>H</kbd> cue · <kbd>Space</kbd> reveal · <kbd>1–4</kbd> rate · <kbd>B</kbd> bury · <kbd>S</kbd> suspend · <kbd>Ctrl+Z</kbd> undo${sessionItems.length > 1 ? html` · <kbd>←</kbd>/<kbd>→</kbd> step` : ""}</p>
      ${recallUpNextQueue(sessionItems, idx, uiState.showRecallList)}
      ${scienceNote("testingEffect", { label: "Why retrieval practice works", compact: true })}
      ${scienceNote("spacingEffect", { label: "Why intervals expand", compact: true })}
    </div>`;
}

function getScopedDueLoci() {
  const vm = buildLifeOsViewModel();
  const allDue = vm.dueLoci || [];
  const palaces = vm.palaces || [];
  const recallScope = state.settings?.palacePrefs?.recallScope === "active" ? "active" : "all";
  const activePalace = palaces.find(p => p.id === uiState.selectedPalaceId) || palaces[0] || null;
  const scoped = recallScope === "active" && activePalace
    ? allDue.filter(d => d.palaceId === activePalace.id)
    : allDue;
  return buildRecallSession(scoped, vm.today).queue;
}

function stepRecallCard(delta) {
  const len = getScopedDueLoci().length;
  if (len <= 1) { return; }
  uiState.recallIndex = Math.max(0, Math.min(len - 1, uiState.recallIndex + delta));
  render();
}

async function submitRecallRating({ palaceId, roomId, locusId, quality }) {
  const vm = buildLifeOsViewModel();
  syncDailyReviewCounters(vm.today);
  const res = await dispatch("palace/recall", { palaceId, roomId, locusId, quality });
  uiState.revealedLoci.delete(locusId);
  uiState.hintedLoci.delete(locusId);
  if (res && res.ok) {
    uiState.sessionReviewed += 1;
    if ((Number(res.previousLocus?.attempts) || 0) === 0) { uiState.reviewedNewToday += 1; }
    else { uiState.reviewedReviewsToday += 1; }
    if (quality >= 4) { uiState.sessionGood += 1; }
    if (res.previousLocus) {
      uiState.lastRecallUndo = { palaceId, roomId, snapshot: res.previousLocus };
    }
  }
  reportResult(res, res?.companionNote ? `Recall logged · ${res.companionNote}` : "Recall logged.");
  if (res && res.ok) { render(); }
}

function buryRecallCard(locusId) {
  if (!locusId) { return; }
  uiState.buriedLocusIds.add(locusId);
  uiState.revealedLoci.delete(locusId);
  uiState.hintedLoci.delete(locusId);
  toast("Card buried for this session.", false, { tone: "info", duration: 1500 });
  render();
}

async function suspendRecallCard(palaceId, locusId) {
  if (!palaceId || !locusId) { return; }
  const res = await dispatch("palace/setLociSuspended", { palaceId, locusIds: [locusId], suspended: true });
  uiState.revealedLoci.delete(locusId);
  uiState.hintedLoci.delete(locusId);
  reportResult(res, "Card suspended from future queues.");
  if (res && res.ok) { render(); }
}

async function undoLastRecall() {
  const pending = uiState.lastRecallUndo;
  if (!pending) { return; }
  const res = await dispatch("palace/restoreLocus", {
    palaceId: pending.palaceId,
    roomId: pending.roomId,
    snapshot: pending.snapshot,
  });
  if (res && res.ok) {
    uiState.lastRecallUndo = null;
    uiState.sessionReviewed = Math.max(0, uiState.sessionReviewed - 1);
    if ((Number(pending.snapshot?.attempts) || 0) === 0) {
      uiState.reviewedNewToday = Math.max(0, uiState.reviewedNewToday - 1);
    } else {
      uiState.reviewedReviewsToday = Math.max(0, uiState.reviewedReviewsToday - 1);
    }
    uiState.revealedLoci.add(pending.snapshot.id);
    reportResult(res, `Undid rating for "${pending.snapshot.anchor}".`);
    render();
  }
}

if (typeof document !== "undefined" && !document.documentElement.dataset.mpRecallKeyBound) {
  document.documentElement.dataset.mpRecallKeyBound = "1";
  document.addEventListener("keydown", e => {
    if ((e.metaKey || e.ctrlKey) && (e.key === "z" || e.key === "Z") && !e.shiftKey) {
      if (uiState.activeTab === "recall" && uiState.lastRecallUndo) {
        e.preventDefault();
        undoLastRecall();
      }
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) { return; }
    if (!document.querySelector("[data-mp-recall-deck]")) { return; }
    const tag = e.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) { return; }
    const items = getScopedDueLoci();
    if (!items.length) { return; }
    const idx = Math.max(0, Math.min(items.length - 1, uiState.recallIndex));
    const item = items[idx];
    const isRevealed = uiState.revealedLoci.has(item.locus.id);
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      stepRecallCard(-1);
      return;
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      stepRecallCard(1);
      return;
    }
    if (e.key === "b" || e.key === "B") {
      e.preventDefault();
      buryRecallCard(item.locus.id);
      return;
    }
    if (e.key === "s" || e.key === "S") {
      e.preventDefault();
      suspendRecallCard(item.palaceId, item.locus.id);
      return;
    }
    if ((e.key === "h" || e.key === "H") && !isRevealed && item.locus.cue) {
      e.preventDefault();
      uiState.hintedLoci.add(item.locus.id);
      render();
      return;
    }
    if ((e.key === " " || e.key === "Enter") && !isRevealed && tag !== "BUTTON" && tag !== "A") {
      e.preventDefault();
      uiState.revealedLoci.add(item.locus.id);
      render();
      return;
    }
    if (isRevealed && uiState.recallFilter !== "zone") {
      const rating = RECALL_RATINGS.find(r => r.key === e.key);
      if (rating) {
        e.preventDefault();
        submitRecallRating({ palaceId: item.palaceId, roomId: item.roomId, locusId: item.locus.id, quality: rating.q });
      }
    }
  });
}

onSwipe("[data-mp-recall-deck]", {
  onLeft: () => stepRecallCard(1),
  onRight: () => stepRecallCard(-1),
});

onAction("data-mp-recall-step", el => {
  stepRecallCard(Number(el.dataset.mpRecallStep) || 0);
});

onAction("data-mp-recall-jump", el => {
  uiState.recallIndex = Math.max(0, Number(el.dataset.mpRecallJump) || 0);
  render();
});

onAction("data-mp-recall-mode", el => {
  uiState.recallFilter = el.dataset.mpRecallMode || "due";
  uiState.recallIndex = 0;
  render();
});

onAction("data-mp-recall-reverse", () => {
  uiState.recallReverse = !uiState.recallReverse;
  render();
});

onAction("data-mp-recall-undo", () => {
  undoLastRecall();
});

onAction("data-mp-recall-bury", el => {
  buryRecallCard(el.dataset.mpRecallBury);
});

onAction("data-mp-recall-suspend", el => {
  suspendRecallCard(el.dataset.mpRecallP, el.dataset.mpRecallSuspend);
});

onAction("data-mp-recall-override", el => {
  uiState.ignoreDailyCaps = el.dataset.mpRecallOverride === "1";
  uiState.recallIndex = 0;
  render();
});

onAction("data-mp-recall-unbury", () => {
  uiState.buriedLocusIds.clear();
  uiState.recallIndex = 0;
  render();
});

onAction("data-mp-toggle-forecast", () => {
  uiState.showForecast = !uiState.showForecast;
  render();
});

onAction("data-mp-forecast-days", el => {
  uiState.forecastDays = Number(el.dataset.mpForecastDays) === 30 ? 30 : 7;
  render();
});

onAction("data-mp-q-jump", el => {
  const f = el.dataset.mpQJump || "all";
  const nextFilter = f !== "all" && uiState.filter === f && uiState.activeTab === "explore" ? "all" : f;
  uiState.filter = nextFilter;
  uiState.activeTab = "explore";
  uiState.mobileExplorePane = "list";
  if (nextFilter !== "all") {
    uiState.selectedRoomId = "all";
    uiState.searchQuery = "";
    uiState.page = 1;
  }
  render();
  if (nextFilter !== "all") {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.getElementById("mp-ledger-region")?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }
});

onAction("data-mp-recall-list", () => {
  uiState.showRecallList = !uiState.showRecallList;
  render();
});

onAction("data-mp-tour", el => {
  uiState.tourActive = el.dataset.mpTour === "start";
  uiState.tourIndex = 0;
  render();
});

onAction("data-mp-tour-step", el => {
  uiState.tourIndex = Math.max(0, uiState.tourIndex + (Number(el.dataset.mpTourStep) || 0));
  render();
});

onSwipe("[data-mp-tour-swipe]", {
  onLeft: el => {
    const total = Number(el.dataset.mpTourTotal) || 1;
    uiState.tourIndex = Math.min(total - 1, uiState.tourIndex + 1);
    render();
  },
  onRight: () => {
    uiState.tourIndex = Math.max(0, uiState.tourIndex - 1);
    render();
  },
});

onAction("data-mp-reveal", el => {
  uiState.revealedLoci.add(el.dataset.mpReveal);
  render();
});

onAction("data-mp-recall-q", async el => {
  await submitRecallRating({
    palaceId: el.dataset.mpRecallP,
    roomId: el.dataset.mpRecallR,
    locusId: el.dataset.mpRecallL,
    quality: Number(el.dataset.mpRecallQ),
  });
});

onAction("data-mp-hint", el => {
  if (el.dataset.mpHint) {
    uiState.hintedLoci.add(el.dataset.mpHint);
    render();
  }
});

onAction("data-mp-tour-reverse", () => {
  uiState.tourReverse = !uiState.tourReverse;
  uiState.tourIndex = 0;
  render();
});

onAction("data-mp-tour-jump", el => {
  uiState.tourIndex = Math.max(0, Number(el.dataset.mpTourJump) || 0);
  render();
});
