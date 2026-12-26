import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { summarizePersonalPace } from "#domain/benchmarks.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { onSwipe } from "#ui/kit/swipe.js";
import { scienceNote } from "#ui/kit/science-note.js";
import { reportResult, uiState } from "./palace-state.js";

/* palace-recall.js: Guided Walk-Through tour card, SM-2 flip-card recall deck,
   swipe stepping, and recall rating handlers for Memory Palace Studio. */

export function palaceTourCard(tourItem, totalCount) {
  if (!tourItem) { return ""; }
  const isRevealed = uiState.revealedLoci.has(tourItem.id);
  return html`
    <div class="los-card mp-tour" data-mp-tour-swipe data-mp-tour-total="${totalCount}">
      <div class="mp-head">
        <span class="los-badge los-badge-active">Walk-Through · ${uiState.tourIndex + 1} / ${totalCount}</span>
        <button type="button" class="nb" data-mp-tour="exit">Exit</button>
      </div>
      <div>
        <span class="los-badge">${tourItem.roomName}</span>
        <div class="mp-inspector-title">${tourItem.anchor}</div>
        ${tourItem.cue ? html`<p class="muted mp-cue">${tourItem.cue}</p>` : ""}
      </div>
      ${isRevealed ? html`
        <div class="mp-reveal-box">
          <div class="mp-fact-text"><b>Fact:</b> ${tourItem.fact}</div>
        </div>` : html`
        <button type="button" class="btn primary mp-full-btn" data-mp-reveal="${tourItem.id}">Reveal Fact</button>`}
      <div class="mp-head">
        <button type="button" class="btn" data-mp-tour-step="-1"${uiState.tourIndex <= 0 ? " disabled" : ""}>← Prev</button>
        <button type="button" class="btn primary" data-mp-tour-step="1"${uiState.tourIndex >= totalCount - 1 ? " disabled" : ""}>Next →</button>
      </div>
    </div>`;
}

function recallFlashcard(item, isRevealed) {
  return html`
    <article class="los-card mp-flashcard${isRevealed ? " flipped" : ""}" data-mp-recall-deck aria-live="polite">
      <div class="mp-fc-head">
        <span class="los-badge">${item.palaceName} · ${item.roomName}</span>
        <span class="mp-fc-state">${isRevealed ? "Answer" : "Cue"}</span>
      </div>
      <div class="mp-fc-body">
        <div class="mp-fc-anchor">${item.locus.anchor}</div>
        ${item.locus.cue ? html`<p class="muted mp-fc-cue">${item.locus.cue}</p>` : ""}
        ${isRevealed ? html`
          <div class="mp-fc-fact">${item.locus.fact}</div>
        ` : html`
          <button type="button" class="btn primary mp-fc-reveal" data-mp-reveal="${item.locus.id}">Tap to Reveal Fact</button>
        `}
      </div>
      ${isRevealed ? html`
        <div class="mp-rating-wrap">
          <span class="mp-rating-prompt">How well did you remember this?</span>
          <div class="mp-recall-actions" role="group" aria-label="Rate recall">
            <button type="button" class="btn" data-mp-recall-p="${item.palaceId}" data-mp-recall-r="${item.roomId}" data-mp-recall-l="${item.locus.id}" data-mp-recall-q="1">Blanked</button>
            <button type="button" class="btn" data-mp-recall-p="${item.palaceId}" data-mp-recall-r="${item.roomId}" data-mp-recall-l="${item.locus.id}" data-mp-recall-q="3">Hard</button>
            <button type="button" class="btn" data-mp-recall-p="${item.palaceId}" data-mp-recall-r="${item.roomId}" data-mp-recall-l="${item.locus.id}" data-mp-recall-q="4">Good</button>
            <button type="button" class="btn primary" data-mp-recall-p="${item.palaceId}" data-mp-recall-r="${item.roomId}" data-mp-recall-l="${item.locus.id}" data-mp-recall-q="5">Vivid</button>
          </div>
        </div>` : ""}
    </article>`;
}

function recallPaceSummary(allLoci, today) {
  const dates = (allLoci || []).map(l => l.lastReview).filter(Boolean);
  if (!dates.length) { return ""; }
  const pace = summarizePersonalPace({ completedDates: dates, todayIso: today, windowDays: 7 });
  const deltaText = pace.delta > 0 ? `+${pace.delta}` : pace.delta < 0 ? `${pace.delta}` : "same";
  return html`
    <div class="mp-pace-row" aria-label="Personal 7-day recall pace">
      <span class="mp-pace-pill mp-pace-${pace.trend}">${pace.currentCount} pin${pace.currentCount === 1 ? "" : "s"} recalled in 7d · ${deltaText} vs prior 7d</span>
    </div>`;
}

export function palaceRecallDeck(dueLoci, masteryPct, allLoci = [], today = "") {
  if (!dueLoci.length) {
    return html`
      <div class="los-card mp-empty-state mp-deck-empty">
        <div class="mp-empty-ico" aria-hidden="true">✨</div>
        <div class="mp-inspector-title">All caught up</div>
        <p class="muted">No pins are due right now. Explore your Room Map or start a guided walk-through.</p>
        ${recallPaceSummary(allLoci, today)}
        <div class="mp-controls">
          <button type="button" class="btn primary" data-mp-tab="explore">Explore Room Map</button>
          <button type="button" class="btn" data-mp-tour="start">Walk-Through</button>
        </div>
      </div>`;
  }
  const idx = Math.max(0, Math.min(dueLoci.length - 1, uiState.recallIndex));
  const item = dueLoci[idx];
  const isRevealed = uiState.revealedLoci.has(item.locus.id);
  const queueShown = uiState.showRecallList;
  return html`
    <div class="mp-deck-wrap">
      <div class="mp-deck-top">
        <div class="mp-deck-meta">
          <span class="los-badge los-badge-active">${idx + 1} / ${dueLoci.length} due</span>
          <span class="muted mp-step-count">${masteryPct}% mastered</span>
        </div>
        <div class="mp-stepper">
          <button type="button" class="nb" data-mp-recall-step="-1"${idx <= 0 ? " disabled" : ""} aria-label="Previous card">‹</button>
          <button type="button" class="nb" data-mp-recall-step="1"${idx >= dueLoci.length - 1 ? " disabled" : ""} aria-label="Next card">›</button>
        </div>
      </div>
      <div class="los-bar" aria-label="Palace mastery ${masteryPct}%"><span class="los-bar-fill" style="width:${masteryPct}%"></span></div>
      ${recallPaceSummary(allLoci, today)}
      ${recallFlashcard(item, isRevealed)}
      ${dueLoci.length > 1 ? html`
        <p class="mp-swipe-hint">Swipe left or right on the card, or use ‹ › to browse due cards.</p>
        <div class="mp-queue-toggle">
          <button type="button" class="nb" data-mp-recall-list aria-expanded="${String(queueShown)}">${queueShown ? "Hide queue" : `Up next (${dueLoci.length - 1})`}</button>
        </div>
        ${queueShown ? html`
          <div class="mp-mini-queue">
            ${dueLoci.map((d, i) => html`
              <button type="button" class="mp-mq-row${i === idx ? " on" : ""}" data-mp-recall-jump="${i}">
                <span class="mp-mq-num">${i + 1}</span>
                <span class="mp-mq-title">${d.locus.anchor}</span>
                <span class="muted mp-mq-room">${d.roomName}</span>
              </button>`)}
          </div>` : ""}
      ` : ""}
      ${scienceNote("testingEffect", { label: "Why recalling first works", compact: true })}
      ${scienceNote("spacingEffect", { label: "Why reviews are spaced", compact: true })}
    </div>`;
}

function stepRecallCard(delta) {
  const dueLen = (buildLifeOsViewModel().dueLoci || []).length;
  if (dueLen <= 1) { return; }
  uiState.recallIndex = Math.max(0, Math.min(dueLen - 1, uiState.recallIndex + delta));
  render();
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
  const locusId = el.dataset.mpRecallL;
  const res = await dispatch("palace/recall", {
    palaceId: el.dataset.mpRecallP,
    roomId: el.dataset.mpRecallR,
    locusId,
    quality: Number(el.dataset.mpRecallQ),
  });
  uiState.revealedLoci.delete(locusId);
  reportResult(res, res?.companionNote ? `Recall logged · ${res.companionNote}` : "Recall logged & next interval scheduled.");
  if (res && res.ok) { render(); }
});
