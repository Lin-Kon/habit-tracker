import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { DEFAULT_DEV_LOCALE, buildCoachPalacePrompt, getPalaceTemplate, getPalaceTemplatesForLocale } from "#domain/memory-palace.js";
import { state, getViewState } from "#domain/state.js";
import { dispatch } from "#application/dispatcher.js";
import { setPalacePref } from "#application/settings-commands.js";
import { html } from "#ui/kit/template.js";
import { onAction, onInput, onSubmit, pageHero, render, ring } from "#ui/kit/ui-kit.js";
import { confirmDialog } from "#ui/kit/confirm.js";
import { toast } from "#ui/kit/toast.js";
import { onSwipe } from "#ui/kit/swipe.js";
import { scienceNote } from "#ui/kit/science-note.js";
import { summarizePersonalPace } from "#domain/benchmarks.js";
import { knowledgeGraphCard } from "./knowledge-graph-card.js";
import { palaceSceneCard } from "./palace-scene.js";
import { bindPalaceShareState, palaceShareCard } from "./palace-share-card.js";

/* view-memory-palace.js: Interactive Spatial Memory Palace & Active-Recall Studio (MEM-001).
   Uses shared .page-hero with editable subtitle (falling back to template description),
   a scalable Palace Switcher + gallery drawer for 5+ palaces, visual template picker,
   and 4 tabs: Explore (4:5 portrait SVG + Zones & Pins), Recall (flip-card deck),
   Knowledge (dedicated Knowledge Bank tab), and More (collapsible tool hub).
   Reads ONLY via buildLifeOsViewModel() and writes ONLY via dispatch(). */

const ROOM_ACCENTS = {
  indigo: "var(--indigo)",
  emerald: "var(--emerald)",
  amber: "var(--amber)",
  pink: "var(--pink)",
  moss: "var(--moss)",
};

const SENSORY_CHANNELS = ["👁️ Visual", "🔊 Sound", "👃 Smell", "✋ Touch", "⚡ Motion"];

const palaceVs = () => getViewState("palace", { selectedPalaceId: null, highlightLocusId: null });

const uiState = {
  selectedPalaceId: null,
  selectedRoomId: null,
  activeTab: "explore", // "explore" | "recall" | "knowledge" | "more"
  showCreateForm: false,
  selectedTemplate: "home",
  showMetaEdit: false,
  showPalacePicker: false,
  showAddRoomForm: false,
  openLocusRoomIds: new Set(),
  expandedLoci: new Set(),
  revealedLoci: new Set(),
  recallIndex: 0,
  showRecallList: false,
  filter: "all", // "all" | "due" | "mastered"
  searchQuery: "",
  tourActive: false,
  tourIndex: 0,
  editingLocusId: null,
  showGuide: false,
};

const MODE_DESCRIPTIONS = {
  explore: "Walk through your illustrated room, add zones, and manage your memory pins.",
  recall: "Test your memory with flip cards. Rate each recall to schedule the next review.",
  knowledge: "Turn saved notes from your Knowledge Bank into memory pins inside a palace.",
  more: "Share your palace offline, view topic connections, or manage palace settings.",
};

function reportResult(res, okMsg) {
  if (res && res.ok) {
    if (okMsg) { toast(okMsg, false, { tone: "ok" }); }
  } else if (res && res.error) {
    toast(res.error, false, { tone: "err" });
  }
}

function palaceStats(palace, today) {
  const rooms = palace?.rooms || [];
  const loci = rooms.flatMap(r => r.loci || []);
  const mastered = loci.filter(l => (l.reps || 0) >= 3).length;
  const due = loci.filter(l => !l.nextReview || l.nextReview <= today).length;
  const pct = loci.length ? Math.round((mastered / loci.length) * 100) : 0;
  return { rooms: rooms.length, loci: loci.length, mastered, due, pct };
}

function templatePreviewCard(tpl) {
  const selected = uiState.selectedTemplate === tpl.id;
  const accent = ROOM_ACCENTS[tpl.accent] || ROOM_ACCENTS.indigo;
  return html`
    <label class="mp-tpl-card${selected ? " on" : ""}" style="--c:${accent}">
      <input type="radio" name="theme" value="${tpl.id}"${selected ? " checked" : ""} data-mp-tpl-pick="${tpl.id}">
      <span class="mp-tpl-head">
        <span class="mp-tpl-ico" aria-hidden="true">${tpl.icon}</span>
        <span class="mp-tpl-name">${tpl.label}</span>
      </span>
      <span class="mp-tpl-desc">${tpl.description}</span>
      <span class="mp-tpl-zones">${tpl.starterZones.join(" · ")}</span>
    </label>`;
}

function getPalaceLocaleOpts() {
  return {
    country: state.settings?.place?.country || DEFAULT_DEV_LOCALE,
    style: state.settings?.palacePrefs?.localeStyle || "bn-roman",
  };
}

function createPalaceForm() {
  const templates = getPalaceTemplatesForLocale(getPalaceLocaleOpts());
  return html`
    <form id="mp-create-form" class="los-card mp-create-drawer">
      <div class="mp-head">
        <div>
          <h3>New Memory Palace</h3>
          <p class="muted mp-subtitle">Pick a familiar scene template. Starter zones adapt to your naming style in Palace Settings.</p>
        </div>
        <button type="button" class="nb" data-mp-toggle-create>Close</button>
      </div>
      <div class="mp-tpl-grid" role="radiogroup" aria-label="Palace scene template">
        ${templates.map(tpl => templatePreviewCard(tpl))}
      </div>
      <div class="los-inline-form">
        <input name="name" type="text" placeholder="Palace name (e.g. Chhotobelar Bari)" required>
        <input name="subtitle" type="text" placeholder="Short description (optional)">
        <button type="submit" class="btn primary">+ Create Palace</button>
      </div>
      <div class="mp-controls">
        <button type="button" class="nb" data-mp-copy-coach>Copy Coach AI prompt</button>
        <span class="meta">Need ideas? Paste this into Coach to build stops from your real home.</span>
      </div>
    </form>`;
}

function palaceHowItWorksCard({ showClose = false } = {}) {
  return html`
    <div class="los-card mp-guide-card" aria-label="How Memory Palaces work">
      <div class="mp-head">
        <div>
          <h3>How a Memory Palace works</h3>
          <p class="muted mp-subtitle">Remember facts by linking them to places you can picture in your mind.</p>
        </div>
        ${showClose ? html`<button type="button" class="nb" data-mp-toggle-guide>Hide</button>` : ""}
      </div>
      <ol class="mp-guide-steps">
        <li class="mp-guide-step">
          <span class="mp-guide-num" aria-hidden="true">1</span>
          <div><b>Pick a zone</b><small class="muted">Choose a spot inside your palace, like a doorway or study desk.</small></div>
        </li>
        <li class="mp-guide-step">
          <span class="mp-guide-num" aria-hidden="true">2</span>
          <div><b>Place a memory pin</b><small class="muted">Attach a fact to an anchor object using a vivid sensory cue.</small></div>
        </li>
        <li class="mp-guide-step">
          <span class="mp-guide-num" aria-hidden="true">3</span>
          <div><b>Review to remember</b><small class="muted">Tap pins on the Room Map or flip cards in <b>Recall</b> before facts fade.</small></div>
        </li>
      </ol>
    </div>`;
}

function palaceEmptyState(onImported) {
  return html`
    ${pageHero({
      empty: true,
      icon: "🏛️",
      titleId: "mp-empty-title",
      title: "Build your first Memory Palace",
      note: "A Memory Palace turns familiar spaces into a visual map for things you want to remember.",
      cta: html`<button type="button" class="add" data-mp-toggle-create aria-expanded="${String(uiState.showCreateForm)}">${uiState.showCreateForm ? "Close" : "+ Create Palace"}</button>`,
    })}
    ${uiState.showCreateForm ? createPalaceForm() : ""}
    ${palaceHowItWorksCard()}
    ${palaceShareCard(null, onImported)}`;
}

function palaceSwitcher(activePalace, palaces, today) {
  if (palaces.length < 2) { return ""; }
  const idx = Math.max(0, palaces.findIndex(p => p.id === activePalace.id));
  const tpl = getPalaceTemplate(activePalace.theme, getPalaceLocaleOpts());
  return html`
    <div class="mp-switcher">
      <div class="mp-switcher-bar">
        <button type="button" class="mp-switcher-btn" data-mp-toggle-picker aria-expanded="${String(uiState.showPalacePicker)}">
          <span class="mp-sw-ico" aria-hidden="true">${tpl.icon}</span>
          <span class="mp-sw-name">${activePalace.name}</span>
          <span class="mp-sw-meta">${idx + 1}/${palaces.length} ${uiState.showPalacePicker ? "▴" : "▾"}</span>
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
                  <span class="mp-pcard-ico" aria-hidden="true">${t.icon}</span>
                  ${st.due ? html`<span class="los-badge los-badge-warn">${st.due}</span>` : html`<span class="mp-pcard-pct">${st.pct}%</span>`}
                </div>
                <div class="mp-pcard-name">${p.name}</div>
                <div class="mp-pcard-sub">${st.rooms} zones · ${st.loci} pins</div>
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

function palaceCompactHeader({ activePalace, palaces, masteryPct, dueLoci, masteredCount, allLoci, today }) {
  const tpl = getPalaceTemplate(activePalace.theme, getPalaceLocaleOpts());
  const subtitle = activePalace.subtitle || tpl.description;
  const nextDue = dueLoci[0] || null;
  const doneAll = allLoci.length > 0 && masteredCount === allLoci.length && !dueLoci.length;
  const nextLine = nextDue
    ? html`<span>Next: <b>${nextDue.locus.anchor}</b></span><button type="button" class="nb home-next-btn" data-mp-tab="recall">Review</button>`
    : allLoci.length > 0 && !uiState.tourActive
      ? html`<span>${doneAll ? "All pins mastered. Rehearse anytime." : "All caught up for today."}</span><button type="button" class="nb home-next-btn" data-mp-tour="start">Walk-Through</button>`
      : html`<span>Add a memory pin inside any zone below.</span>`;

  return html`
    ${pageHero({
      visual: ring(masteryPct, doneAll ? "var(--emerald)" : "var(--indigo)", 60, "mp-mastery"),
      title: activePalace.name,
      topAction: html`<button type="button" class="nb${uiState.showCreateForm ? " on" : ""}" data-mp-toggle-create aria-expanded="${String(uiState.showCreateForm)}">${uiState.showCreateForm ? "Close" : "+ New"}</button>`,
      next: nextLine,
      note: `${subtitle} · ${masteredCount}/${allLoci.length} mastered${dueLoci.length ? ` · ${dueLoci.length} due today` : ""}`,
      doneAll,
      ariaLabel: `${activePalace.name} summary`,
    })}
    <div class="mp-hero-links">
      <button type="button" class="nb${uiState.showGuide ? " on" : ""}" data-mp-toggle-guide aria-expanded="${String(uiState.showGuide)}">? How it works</button>
      <button type="button" class="nb${uiState.showMetaEdit ? " on" : ""}" data-mp-toggle-meta aria-expanded="${String(uiState.showMetaEdit)}">Edit description</button>
      <button type="button" class="nb" data-mp-open-settings>⚙ Palace settings</button>
    </div>
    ${uiState.showGuide ? palaceHowItWorksCard({ showClose: true }) : ""}
    ${uiState.showMetaEdit ? palaceMetaEditor(activePalace, tpl) : ""}
    ${uiState.showCreateForm ? createPalaceForm() : ""}
    ${palaceSwitcher(activePalace, palaces, today)}`;
}

function palaceModeTabs({ dueCount, kbCount }) {
  const tabs = [
    { id: "explore", label: "Explore" },
    { id: "recall", label: dueCount ? `Recall (${dueCount})` : "Recall" },
    { id: "knowledge", label: kbCount ? `Knowledge (${kbCount})` : "Knowledge" },
    { id: "more", label: "More" },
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

function palaceTourCard(tourItem, totalCount) {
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

function palaceRecallDeck(dueLoci, masteryPct, allLoci = [], today = "") {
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

function palaceKnowledgeTab(knowledge, palaces) {
  const populated = palaces.filter(p => (p.rooms || []).length);
  if (!knowledge.length) {
    return html`
      <div class="los-card mp-empty-state mp-deck-empty">
        <div class="mp-empty-ico" aria-hidden="true">🧠</div>
        <div class="mp-inspector-title">No unplaced ideas yet</div>
        <p class="muted">Save ideas into your Knowledge Bank to anchor them into any palace zone for spaced recall.</p>
        <button type="button" class="btn primary" data-mp-tab="explore">Back to Explore</button>
      </div>`;
  }
  if (!populated.length) {
    return html`
      <div class="los-card mp-empty-state mp-deck-empty">
        <div class="mp-inspector-title">Add a zone first</div>
        <p class="muted">Create at least one zone inside a palace to place your ${knowledge.length} saved ideas.</p>
        <button type="button" class="btn primary" data-mp-tab="explore">Open Explore</button>
      </div>`;
  }
  return html`
    <div class="los-card mp-kb-tab">
      <div class="mp-head">
        <div>
          <h3>Knowledge Bank</h3>
          <p class="muted mp-subtitle">Place saved ideas into a palace zone to practice active recall.</p>
        </div>
        <span class="los-badge los-badge-active">${knowledge.length} ready</span>
      </div>
      <div class="mp-kb-list">
        ${knowledge.slice(0, 12).map(item => html`
          <form class="kb-place-form row wrap" data-kb-id="${item.id}">
            <b>${item.title}</b>
            <select name="target" aria-label="Choose palace and zone">${populated.map(p => html`
              <optgroup label="${p.name}">${(p.rooms || []).map(room => html`
                <option value="${p.id}::${room.id}">${p.name} · ${room.name}</option>`)}
              </optgroup>`)}
            </select>
            <button type="submit" class="btn primary">Place</button>
          </form>`)}
      </div>
    </div>`;
}

function locusEditForm(activePalace, room, l) {
  return html`
      <form class="mp-locus-form mp-locus-tile editing" data-mp-edit-locus="${l.id}" data-mp-palace-id="${activePalace.id}" data-mp-room-id="${room.id}">
        <div class="mp-form-head">
          <span class="mp-form-title">Edit Pin</span>
          <span class="meta">${room.name}</span>
        </div>
        <label class="mp-field">
          <span class="mp-field-label">Anchor</span>
          <input name="anchor" type="text" value="${l.anchor}" placeholder="e.g. Brass Doorknob" required>
        </label>
        <label class="mp-field">
          <span class="mp-field-label">Sensory Cue <span class="mp-field-opt">(optional)</span></span>
          <input name="cue" type="text" value="${l.cue || ""}" placeholder="Picture an exaggerated, moving image linking anchor &amp; fact">
        </label>
        <label class="mp-field">
          <span class="mp-field-label">Fact to Remember</span>
          <textarea name="fact" rows="2" placeholder="What do you want to recall here?" required>${l.fact}</textarea>
        </label>
        <div class="mp-form-actions">
          <button type="button" class="btn" data-mp-edit-locus-cancel>Cancel</button>
          <button type="submit" class="btn primary">Save Changes</button>
        </div>
      </form>`;
}

function locusOrderControls(activePalace, room, l, orderInfo) {
  if (!orderInfo || orderInfo.total <= 1) { return ""; }
  return html`
    <button type="button" class="nb" title="Move earlier on route" aria-label="Move ${l.anchor} earlier" data-mp-move-locus="${l.id}" data-mp-move-p="${activePalace.id}" data-mp-move-r="${room.id}" data-mp-move-dir="-1"${orderInfo.index <= 0 ? " disabled" : ""}>↑</button>
    <button type="button" class="nb" title="Move later on route" aria-label="Move ${l.anchor} later" data-mp-move-locus="${l.id}" data-mp-move-p="${activePalace.id}" data-mp-move-r="${room.id}" data-mp-move-dir="1"${orderInfo.index >= orderInfo.total - 1 ? " disabled" : ""}>↓</button>`;
}

function palaceLocusTile(activePalace, room, l, today, highlightId, orderInfo = null) {
  if (uiState.editingLocusId === l.id) {
    return locusEditForm(activePalace, room, l);
  }
  const isDue = !l.nextReview || l.nextReview <= today;
  const isMastered = (l.reps || 0) >= 3;
  const tone = isDue ? "due" : isMastered ? "mastered" : "active";
  const open = uiState.expandedLoci.has(l.id) || highlightId === l.id;
  return html`
    <div class="mp-locus-tile mp-lt-${tone}${open ? " open" : ""}"${highlightId === l.id ? ` data-highlighted="true"` : ""}>
      <button type="button" class="mp-lt-head" data-mp-toggle-locus-card="${l.id}" aria-expanded="${String(open)}">
        <span class="mp-lt-dot" aria-hidden="true"></span>
        <span class="mp-lt-title">${l.anchor}</span>
        <span class="mp-lt-chev" aria-hidden="true">${open ? "▴" : "▾"}</span>
      </button>
      ${open ? html`
        <div class="mp-lt-body">
          <div class="mp-lt-fact">${l.fact}</div>
          ${l.cue ? html`<div class="muted mp-cue">${l.cue}</div>` : ""}
          <div class="mp-head mp-lt-foot">
            <small class="meta">Reps ${l.reps || 0} · ${isMastered ? "Mastered" : isDue ? "Due" : `Next ${l.nextReview}`}</small>
            <span class="mp-controls">
              ${locusOrderControls(activePalace, room, l, orderInfo)}
              <button type="button" class="nb" data-mp-edit-locus-open="${l.id}">Edit</button>
              <button type="button" class="nb" data-mp-rm-locus="${l.id}" data-mp-rm-locus-p="${activePalace.id}" data-mp-rm-locus-r="${room.id}">Delete</button>
            </span>
          </div>
        </div>` : html`
        <div class="mp-lt-sub">${isMastered ? "Mastered" : isDue ? "Due now" : `Next ${l.nextReview}`}${l.knowledgeId ? " · Linked" : ""}</div>`}
    </div>`;
}

function palaceRoomForm(activePalace, room, accentKey) {
  return html`
      <form class="mp-locus-form mp-locus-create" data-mp-palace-id="${activePalace.id}" data-mp-room-id="${room.id}">
        <div class="mp-form-head">
          <span class="mp-form-title">New Pin</span>
          <span class="meta">${room.name}</span>
        </div>
        <label class="mp-field">
          <span class="mp-field-label">Anchor</span>
          <input name="anchor" type="text" placeholder="e.g. Brass Doorknob" required>
        </label>
        <div class="mp-field">
          <span class="mp-field-label">Sensory Cue <span class="mp-field-opt">(optional)</span></span>
          <div class="mp-locus-row">
            <select name="sensory" aria-label="Sensory channel">
              ${SENSORY_CHANNELS.map(s => html`<option value="${s}">${s}</option>`)}
            </select>
            <input name="cue" type="text" aria-label="Sensory cue detail" placeholder="Picture an exaggerated, moving image linking anchor &amp; fact">
          </div>
        </div>
        <label class="mp-field">
          <span class="mp-field-label">Fact to Remember</span>
          <textarea name="fact" rows="2" placeholder="What do you want to recall here?" required></textarea>
        </label>
        ${scienceNote("distinctiveImagery", { label: "Why vivid cues work", compact: true })}
        <div class="mp-form-actions">
          ${(room.loci || []).length > 0 ? html`<button type="button" class="btn" data-mp-toggle-locus="${room.id}">Cancel</button>` : ""}
          <button type="submit" class="btn primary">Add Pin</button>
        </div>
      </form>
      <div class="mp-swatches" aria-label="Zone accent color">
        <span class="mp-field-label">Zone color</span>
        ${Object.keys(ROOM_ACCENTS).map(c => html`
          <button type="button" class="mp-swatch" title="${c}" aria-label="Zone color ${c}" aria-pressed="${String(accentKey === c)}" data-mp-room-color="${room.id}" data-mp-palace-color="${activePalace.id}" data-mp-color-val="${c}" style="--c:${ROOM_ACCENTS[c]}"></button>`)}
      </div>`;
}

function zoneSelectorGrid(rooms, activeRoom, today) {
  if (!rooms.length) { return ""; }
  return html`
    <div class="mp-room-grid" role="tablist" aria-label="Select zone">
      ${rooms.map(r => {
        const rl = r.loci || [];
        const rDue = rl.filter(l => !l.nextReview || l.nextReview <= today).length;
        const on = activeRoom && r.id === activeRoom.id;
        return html`
          <button type="button" role="tab" aria-selected="${String(on)}" class="mp-rtile${on ? " on" : ""}" style="--c:${ROOM_ACCENTS[r.color || "indigo"] || ROOM_ACCENTS.indigo}" data-mp-select-room="${r.id}">
            <span class="mp-room-dot" aria-hidden="true"></span>
            <span class="mp-rtile-name">${r.name}</span>
            <span class="mp-rtile-cnt">${rDue ? `${rDue} due` : rl.length}</span>
          </button>`;
      })}
    </div>`;
}

function activeZonePanel(activePalace, activeRoom, today) {
  if (!activeRoom) { return ""; }
  const q = uiState.searchQuery.trim().toLowerCase();
  const highlightId = palaceVs().highlightLocusId;
  const accentKey = activeRoom.color || "indigo";
  const accentColor = ROOM_ACCENTS[accentKey] || ROOM_ACCENTS.indigo;
  const roomLoci = activeRoom.loci || [];
  const shownLoci = roomLoci.filter(l => {
    if (uiState.filter === "due" && l.nextReview && l.nextReview > today) { return false; }
    if (uiState.filter === "mastered" && (l.reps || 0) < 3) { return false; }
    if (q && !`${l.anchor} ${l.cue} ${l.fact}`.toLowerCase().includes(q)) { return false; }
    return true;
  });
  const showLocusForm = roomLoci.length === 0 || uiState.openLocusRoomIds.has(activeRoom.id);

  return html`
    <div class="mp-room" style="--c:${accentColor}">
      <div class="mp-room-head">
        <div class="mp-room-title">
          <span class="mp-room-dot" aria-hidden="true"></span>
          <h4>${activeRoom.name}</h4>
          <span class="los-badge">${roomLoci.length}</span>
        </div>
        <div class="mp-controls">
          ${roomLoci.length > 0 && !showLocusForm ? html`
            <button type="button" class="nb" data-mp-toggle-locus="${activeRoom.id}" aria-expanded="false">+ Pin</button>` : ""}
        </div>
      </div>
      ${showLocusForm ? palaceRoomForm(activePalace, activeRoom, accentKey) : ""}
      ${roomLoci.length > 3 ? html`
        <div class="mp-filter-bar">
          <input id="mp-search" class="mp-search" type="search" placeholder="Search zone..." value="${uiState.searchQuery}">
          <div class="mp-controls">
            <button type="button" class="mp-room-tab${uiState.filter === "all" ? " on" : ""}" data-mp-filter="all">All</button>
            <button type="button" class="mp-room-tab${uiState.filter === "due" ? " on" : ""}" data-mp-filter="due">Due</button>
            <button type="button" class="mp-room-tab${uiState.filter === "mastered" ? " on" : ""}" data-mp-filter="mastered">Mastered</button>
          </div>
        </div>` : ""}
      <div class="mp-locus-grid">
        ${shownLoci.map((l, i) => palaceLocusTile(activePalace, activeRoom, l, today, highlightId, (!q && uiState.filter === "all" && roomLoci.length > 1) ? { index: i, total: roomLoci.length } : null))}
      </div>
      ${roomLoci.length > 0 && shownLoci.length === 0 ? html`<p class="muted mp-empty-hint">No pins match this filter.</p>` : ""}
      <div class="mp-zone-footer">
        <button type="button" class="nb mp-zone-delete" data-mp-rm-room="${activeRoom.id}" data-mp-rm-room-p="${activePalace.id}" data-mp-rm-room-name="${activeRoom.name}">Delete zone</button>
      </div>
    </div>`;
}

function palaceZonesSection(activePalace, allLoci, today) {
  if (!activePalace) { return ""; }
  const rooms = activePalace.rooms || [];
  const showAddRoom = rooms.length === 0 || uiState.showAddRoomForm;
  const activeRoom = rooms.find(r => r.id === uiState.selectedRoomId) || rooms[0] || null;
  return html`
    <div class="los-card mp-rooms-shell">
      <div class="mp-head">
        <div>
          <h3>Zones &amp; Memory Pins</h3>
          <p class="muted mp-subtitle">Zones are areas inside this palace. Each zone holds memory pins you want to remember. (${rooms.length} zone${rooms.length === 1 ? "" : "s"} · ${allLoci.length} pin${allLoci.length === 1 ? "" : "s"})</p>
        </div>
        ${rooms.length > 0 ? html`
          <button type="button" class="btn${showAddRoom ? "" : " primary"}" data-mp-toggle-add-room aria-expanded="${String(showAddRoom)}">${showAddRoom ? "Close" : "+ Zone"}</button>` : ""}
      </div>
      ${showAddRoom ? html`
        <form id="mp-room-form" data-mp-palace-id="${activePalace.id}" class="los-inline-form">
          <input name="name" type="text" placeholder="Zone name (e.g. Window Sill, Study Desk)" aria-label="New zone name" required>
          <button type="submit" class="btn primary">+ Add Zone</button>
        </form>` : ""}
      ${rooms.length ? html`<span class="mp-section-label">1. Select a zone</span>` : ""}
      ${zoneSelectorGrid(rooms, activeRoom, today)}
      ${activeRoom ? html`<span class="mp-section-label">2. Memory pins in ${activeRoom.name}</span>` : ""}
      ${activeZonePanel(activePalace, activeRoom, today)}
    </div>`;
}

function palaceDangerCard(activePalace) {
  return html`
    <div class="los-card mp-danger-card">
      <div class="mp-head">
        <div>
          <h3>Danger Zone</h3>
          <p class="muted mp-subtitle">Permanently delete ${activePalace.name}, its zones, and all memory pins.</p>
        </div>
        <button type="button" class="btn btn-danger" data-mp-rm-palace="${activePalace.id}" data-mp-rm-palace-name="${activePalace.name}">Delete</button>
      </div>
    </div>`;
}

function palaceSettingsCard() {
  const prefs = state.settings?.palacePrefs || { showRoutePath: true, showLegend: true, recallScope: "all" };
  return html`
    <div class="mp-prefs-panel">
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Walking route path</b><small>Draw the dashed line connecting pins in order (1 → 2 → 3) on the Room Map.</small></span>
        <input type="checkbox" data-mp-pref="showRoutePath"${prefs.showRoutePath !== false ? " checked" : ""}>
      </label>
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Pin status legend</b><small>Show the Due / Learning / Mastered color key under the Room Map.</small></span>
        <input type="checkbox" data-mp-pref="showLegend"${prefs.showLegend !== false ? " checked" : ""}>
      </label>
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Recall deck scope</b><small>Keep reviews inside this palace to preserve your spatial route, or mix all palaces.</small></span>
        <select data-mp-pref="recallScope" aria-label="Recall deck scope">
          <option value="all"${prefs.recallScope !== "active" ? " selected" : ""}>All palaces</option>
          <option value="active"${prefs.recallScope === "active" ? " selected" : ""}>Active palace only</option>
        </select>
      </label>
      <label class="mp-pref-row">
        <span class="mp-pref-copy"><b>Template naming style</b><small>Choose familiar names like Uthan &amp; Bagan (Romanized Bangla), Bangla script, or English.</small></span>
        <select data-mp-pref="localeStyle" aria-label="Template naming style">
          <option value="bn-roman"${(prefs.localeStyle || "bn-roman") === "bn-roman" ? " selected" : ""}>Romanized Bangla (Uthan, Bagan)</option>
          <option value="bn"${prefs.localeStyle === "bn" ? " selected" : ""}>Bangla script (উঠান, বাগান)</option>
          <option value="en"${prefs.localeStyle === "en" ? " selected" : ""}>English (Courtyard, Garden)</option>
        </select>
      </label>
      <div class="mp-pref-row">
        <span class="mp-pref-copy"><b>Coach AI prompt</b><small>Copies only your Memory Palace context (locale, style, theme, zones) so Coach can suggest stops.</small></span>
        <button type="button" class="nb" data-mp-copy-coach>Copy prompt</button>
      </div>
    </div>`;
}

function palaceMoreTab(activePalace, onImported) {
  return html`
    <div class="mp-more-grid">
      <details class="los-card mp-tool-card" open>
        <summary class="mp-tool-sum">
          <span class="mp-tool-ico" aria-hidden="true">⚙</span>
          <span class="mp-tool-copy"><b>Palace Settings</b><small class="muted">Customize Room Map visuals and Recall deck scope for this screen</small></span>
          <span class="mp-lt-chev" aria-hidden="true">▾</span>
        </summary>
        <div class="mp-tool-body">${palaceSettingsCard()}</div>
      </details>
      <details class="los-card mp-tool-card">
        <summary class="mp-tool-sum">
          <span class="mp-tool-ico" aria-hidden="true">🔗</span>
          <span class="mp-tool-copy"><b>Share &amp; Import</b><small class="muted">Export or import a .json palace copy to share offline</small></span>
          <span class="mp-lt-chev" aria-hidden="true">▾</span>
        </summary>
        <div class="mp-tool-body">${palaceShareCard(activePalace, onImported)}</div>
      </details>
      <details class="los-card mp-tool-card">
        <summary class="mp-tool-sum">
          <span class="mp-tool-ico" aria-hidden="true">🕸️</span>
          <span class="mp-tool-copy"><b>Connected Brain</b><small class="muted">See how your saved ideas connect across topics</small></span>
          <span class="mp-lt-chev" aria-hidden="true">▾</span>
        </summary>
        <div class="mp-tool-body">${knowledgeGraphCard()}</div>
      </details>
      ${palaceDangerCard(activePalace)}
    </div>`;
}

export function memoryPalaceView() {
  const vm = buildLifeOsViewModel();
  const palaces = vm.palaces || [];
  const dueLoci = vm.dueLoci || [];

  const linkedPalaceId = palaceVs().selectedPalaceId;
  if (linkedPalaceId) {
    uiState.selectedPalaceId = linkedPalaceId;
    palaceVs().selectedPalaceId = null;
  }
  const activePalace = palaces.find(p => p.id === uiState.selectedPalaceId) || palaces[0] || null;
  const onImported = imported => {
    uiState.selectedPalaceId = imported.id;
    uiState.showPalacePicker = false;
    uiState.activeTab = "explore";
  };

  bindPalaceShareState(() => (buildLifeOsViewModel().palaces || []).find(p => p.id === uiState.selectedPalaceId) || (buildLifeOsViewModel().palaces || [])[0] || null);

  if (!activePalace) {
    return html`
      <section class="los-palace" aria-label="Memory Palace Studio">
        ${palaceEmptyState(onImported)}
      </section>`;
  }

  const rooms = activePalace.rooms || [];
  const knowledge = (state.knowledgeBank || []).filter(item => !item.palaceLink);
  const allLoci = rooms.flatMap(r => (r.loci || []).map(l => ({ ...l, roomName: r.name, roomId: r.id })));
  const masteredCount = allLoci.filter(l => (l.reps || 0) >= 3).length;
  const masteryPct = allLoci.length ? Math.round((masteredCount / allLoci.length) * 100) : 0;
  const palaceDueLoci = dueLoci.filter(d => d.palaceId === activePalace.id);
  const recallScope = state.settings?.palacePrefs?.recallScope === "active" ? "active" : "all";
  const recallDueLoci = recallScope === "active" ? palaceDueLoci : dueLoci;

  const tourItem = uiState.tourActive && allLoci.length
    ? allLoci[Math.max(0, Math.min(allLoci.length - 1, uiState.tourIndex))]
    : null;

  return html`
    <section class="los-palace" aria-label="Memory Palace Studio">
      ${palaceCompactHeader({ activePalace, palaces, masteryPct, dueLoci: palaceDueLoci, masteredCount, allLoci, today: vm.today })}
      ${palaceModeTabs({ dueCount: recallDueLoci.length, kbCount: knowledge.length })}
      ${uiState.tourActive ? palaceTourCard(tourItem, allLoci.length) : ""}

      ${uiState.activeTab === "explore" ? html`
        ${palaceSceneCard(activePalace, allLoci, vm.today)}
        ${palaceZonesSection(activePalace, allLoci, vm.today)}
      ` : ""}
      ${uiState.activeTab === "recall" ? palaceRecallDeck(recallDueLoci, masteryPct, allLoci, vm.today) : ""}
      ${uiState.activeTab === "knowledge" ? palaceKnowledgeTab(knowledge, palaces) : ""}
      ${uiState.activeTab === "more" ? palaceMoreTab(activePalace, onImported) : ""}
    </section>`;
}

export function bindMemoryPalace() {
  // Handlers are registered once via ui-kit.js global delegation below.
}

onInput("mp-search", el => {
  uiState.searchQuery = el.value || "";
  render();
});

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
  reportResult(res, "Memory Palace created.");
  if (res && res.ok && res.palace) {
    uiState.selectedPalaceId = res.palace.id;
    uiState.selectedRoomId = res.palace.rooms?.[0]?.id || null;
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

onSubmit("mp-room-form", async form => {
  const fd = new FormData(form);
  const res = await dispatch("palace/addRoom", {
    palaceId: form.dataset.mpPalaceId,
    name: String(fd.get("name") || "").trim(),
  });
  reportResult(res, "Zone added.");
  if (res && res.ok) {
    if (res.room?.id) { uiState.selectedRoomId = res.room.id; }
    uiState.showAddRoomForm = false;
    render();
  }
});

if (typeof document !== "undefined" && !document.documentElement.dataset.mpLocusBound) {
  document.documentElement.dataset.mpLocusBound = "1";
  document.addEventListener("change", e => {
    const el = e.target;
    if (el && el.dataset && el.dataset.mpTplPick) {
      uiState.selectedTemplate = el.dataset.mpTplPick;
      render();
    }
    if (el && el.dataset && el.dataset.mpPref) {
      const key = el.dataset.mpPref;
      const val = el.type === "checkbox" ? el.checked : el.value;
      setPalacePref(key, val);
      toast("Palace setting saved.", false, { tone: "ok", duration: 1400 });
    }
  });
  document.addEventListener("submit", async e => {
    const form = e.target;
    if (form && form.classList && form.classList.contains("kb-place-form")) {
      e.preventDefault();
      const fd = new FormData(form);
      const target = String(fd.get("target") || "");
      const [palaceId = "", roomId = ""] = target.split("::");
      const res = await dispatch("knowledge/placeInPalace", { id: form.dataset.kbId, palaceId, roomId });
      reportResult(res, "Saved idea placed in Memory Palace.");
      if (res && res.ok) { render(); }
      return;
    }
    if (form && form.dataset && form.dataset.mpEditLocus) {
      e.preventDefault();
      const fd = new FormData(form);
      const res = await dispatch("palace/updateLocus", {
        palaceId: form.dataset.mpPalaceId,
        roomId: form.dataset.mpRoomId,
        locusId: form.dataset.mpEditLocus,
        anchor: String(fd.get("anchor") || "").trim(),
        cue: String(fd.get("cue") || "").trim(),
        fact: String(fd.get("fact") || "").trim(),
      });
      reportResult(res, "Pin updated.");
      if (res && res.ok) { uiState.editingLocusId = null; render(); }
      return;
    }
    if (!form || !form.classList || !form.classList.contains("mp-locus-form")) { return; }
    e.preventDefault();
    const fd = new FormData(form);
    const sensory = String(fd.get("sensory") || "").trim();
    const rawCue = String(fd.get("cue") || "").trim();
    const cue = rawCue ? `${sensory} ${rawCue}` : sensory;
    const res = await dispatch("palace/addLocus", {
      palaceId: form.dataset.mpPalaceId,
      roomId: form.dataset.mpRoomId,
      anchor: String(fd.get("anchor") || "").trim(),
      cue,
      fact: String(fd.get("fact") || "").trim(),
    });
    reportResult(res, "Pin added.");
    if (res && res.ok) {
      uiState.openLocusRoomIds.delete(form.dataset.mpRoomId);
      render();
    }
  });
}

onAction("data-mp-tab", el => {
  uiState.activeTab = el.dataset.mpTab || "explore";
  render();
});

onAction("data-mp-open-settings", () => {
  uiState.activeTab = "more";
  render();
});

onAction("data-mp-copy-coach", async () => {
  const palaces = buildLifeOsViewModel().palaces || [];
  const active = palaces.find(p => p.id === uiState.selectedPalaceId) || palaces[0] || null;
  const prompt = buildCoachPalacePrompt({ palace: active, ...getPalaceLocaleOpts() });
  try {
    await navigator.clipboard.writeText(prompt);
    toast("Coach AI prompt copied! Paste it into Coach to brainstorm familiar stops.", false, { tone: "ok" });
  } catch {
    toast("Could not copy automatically — clipboard access blocked.", false, { tone: "info" });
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

onAction("data-mp-palace-step", el => {
  const palaces = buildLifeOsViewModel().palaces || [];
  if (palaces.length < 2) { return; }
  const idx = Math.max(0, palaces.findIndex(p => p.id === uiState.selectedPalaceId));
  const next = (idx + (Number(el.dataset.mpPalaceStep) || 0) + palaces.length) % palaces.length;
  uiState.selectedPalaceId = palaces[next].id;
  uiState.selectedRoomId = null;
  uiState.showMetaEdit = false;
  uiState.editingLocusId = null;
  uiState.searchQuery = "";
  uiState.filter = "all";
  uiState.tourActive = false;
  uiState.tourIndex = 0;
  render();
});

onAction("data-mp-toggle-add-room", () => {
  uiState.showAddRoomForm = !uiState.showAddRoomForm;
  render();
});

onAction("data-mp-select-room", el => {
  uiState.selectedRoomId = el.dataset.mpSelectRoom || null;
  render();
});

onAction("data-mp-toggle-locus", el => {
  const roomId = el.dataset.mpToggleLocus;
  if (!roomId) { return; }
  if (uiState.openLocusRoomIds.has(roomId)) {
    uiState.openLocusRoomIds.delete(roomId);
  } else {
    uiState.openLocusRoomIds.add(roomId);
  }
  render();
});

onAction("data-mp-toggle-locus-card", el => {
  const id = el.dataset.mpToggleLocusCard;
  if (!id) { return; }
  if (uiState.expandedLoci.has(id)) {
    uiState.expandedLoci.delete(id);
  } else {
    uiState.expandedLoci.add(id);
  }
  render();
});

onAction("data-mp-select-palace", el => {
  uiState.selectedPalaceId = el.dataset.mpSelectPalace;
  uiState.selectedRoomId = null;
  uiState.showPalacePicker = false;
  uiState.showMetaEdit = false;
  uiState.editingLocusId = null;
  uiState.searchQuery = "";
  uiState.filter = "all";
  uiState.tourActive = false;
  uiState.tourIndex = 0;
  render();
});

onAction("data-mp-filter", el => {
  uiState.filter = el.dataset.mpFilter || "all";
  render();
});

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

onAction("data-mp-room-color", async el => {
  const res = await dispatch("palace/setRoomColor", {
    palaceId: el.dataset.mpPalaceColor,
    roomId: el.dataset.mpRoomColor,
    color: el.dataset.mpColorVal,
  });
  if (res && res.ok) { render(); }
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

onAction("data-mp-move-locus", async el => {
  const res = await dispatch("palace/reorderLocus", {
    palaceId: el.dataset.mpMoveP,
    roomId: el.dataset.mpMoveR,
    locusId: el.dataset.mpMoveLocus,
    direction: Number(el.dataset.mpMoveDir) || 0,
  });
  reportResult(res, "Route order updated.");
  if (res && res.ok) { render(); }
});

onAction("data-mp-edit-locus-open", el => {
  uiState.editingLocusId = el.dataset.mpEditLocusOpen || null;
  render();
});

onAction("data-mp-edit-locus-cancel", () => {
  uiState.editingLocusId = null;
  render();
});

onAction("data-mp-rm-locus", async el => {
  const ok = await confirmDialog("Delete this pin? Any linked Knowledge Bank item will be unlinked.", {
    title: "Delete pin?",
    confirmLabel: "Delete",
    tone: "danger",
  });
  if (!ok) { return; }
  const res = await dispatch("palace/removeLocus", {
    palaceId: el.dataset.mpRmLocusP,
    roomId: el.dataset.mpRmLocusR,
    locusId: el.dataset.mpRmLocus,
  });
  reportResult(res, "Pin removed.");
  if (res && res.ok) { render(); }
});

onAction("data-mp-rm-room", async el => {
  const name = el.dataset.mpRmRoomName || "this zone";
  const ok = await confirmDialog(`Delete "${name}" and its pins?`, {
    title: "Delete zone?",
    confirmLabel: "Delete",
    tone: "danger",
  });
  if (!ok) { return; }
  const res = await dispatch("palace/removeRoom", {
    palaceId: el.dataset.mpRmRoomP,
    roomId: el.dataset.mpRmRoom,
  });
  reportResult(res, "Zone removed.");
  if (res && res.ok) {
    if (uiState.selectedRoomId === el.dataset.mpRmRoom) { uiState.selectedRoomId = null; }
    render();
  }
});

onAction("data-mp-rm-palace", async el => {
  const name = el.dataset.mpRmPalaceName || "this palace";
  const ok = await confirmDialog(`Delete "${name}" and all its zones and pins?`, {
    title: "Delete palace?",
    confirmLabel: "Delete",
    tone: "danger",
  });
  if (!ok) { return; }
  const res = await dispatch("palace/removePalace", { palaceId: el.dataset.mpRmPalace });
  reportResult(res, "Palace removed.");
  if (res && res.ok) {
    if (uiState.selectedPalaceId === el.dataset.mpRmPalace) { uiState.selectedPalaceId = null; }
    render();
  }
});
