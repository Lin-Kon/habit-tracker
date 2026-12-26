import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { buildCoachPalacePrompt, getPalaceTemplate, getPalaceTemplatesForLocale } from "#domain/memory-palace.js";
import { state } from "#domain/state.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { onAction, onSubmit, pageHero, render, ring } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { palaceSceneCard } from "./palace-scene.js";
import { bindPalaceShareState, palaceShareCard } from "./palace-share-card.js";
import { palaceRecallDeck, palaceTourCard } from "./palace-recall.js";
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

/* view-memory-palace.js: Lean shell for the Interactive Spatial Memory Palace Studio (MEM-001).
   Shared UI state lives in palace-state.js; SVG scene in palace-scene*.js; guided tour & recall
   deck in palace-recall.js; zones/pins/knowledge/settings in palace-zones.js. */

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
