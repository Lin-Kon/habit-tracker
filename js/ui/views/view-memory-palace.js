import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { state, getViewState } from "#domain/state.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { onAction, onInput, onSubmit, render, ring } from "#ui/kit/ui-kit.js";
import { confirmDialog } from "#ui/kit/confirm.js";
import { toast } from "#ui/kit/toast.js";
import { knowledgeGraphCard } from "./knowledge-graph-card.js";
import { palaceSceneCard } from "./palace-scene.js";
import { bindPalaceShareState, palaceShareCard } from "./palace-share-card.js";

/* view-memory-palace.js: Interactive Spatial Memory Palace & Active-Recall Studio (MEM-001).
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
  revealedLoci: new Set(),
  filter: "all", // "all" | "due" | "mastered"
  searchQuery: "",
  tourActive: false,
  tourIndex: 0,
  editingLocusId: null,
  showAllDue: false,
};

function reportResult(res, okMsg) {
  if (res && res.ok) {
    if (okMsg) { toast(okMsg, false, { tone: "ok" }); }
  } else if (res && res.error) {
    toast(res.error, false, { tone: "err" });
  }
}

function palaceHeroCard({ masteryPct, palaces, dueLoci, masteredCount, allLoci }) {
  return html`
      <div class="los-card mp-hero">
        <div class="mp-head">
          <div class="mp-head-id">
            ${ring(masteryPct, "var(--indigo)", 56, "mp-mastery")}
            <div>
              <h3>Memory Palace Studio</h3>
              <p class="muted">Spatial loci, sensory cues &amp; effort-first SM-2 recall</p>
            </div>
          </div>
          <div class="los-stats-row">
            <span class="los-badge">Palaces: <b>${palaces.length}</b></span>
            <span class="los-badge${dueLoci.length ? " los-badge-active" : ""}">Due Now: <b>${dueLoci.length}</b></span>
            <span class="los-badge">Mastered: <b>${masteredCount}/${allLoci.length}</b></span>
          </div>
        </div>

        <form id="mp-create-form" class="los-inline-form">
          <input name="name" type="text" placeholder="New palace (e.g. Childhood Home)" required>
          <select name="theme" aria-label="Palace theme">
            <option value="home">🏠 Home</option>
            <option value="childhood">🏡 Childhood Home</option>
            <option value="kitchen">🍲 Vintage Kitchen</option>
            <option value="library">📚 Library</option>
            <option value="garden">🌿 Garden</option>
            <option value="observatory">🔭 Observatory</option>
          </select>
          <button type="submit" class="btn primary">+ Create Palace</button>
        </form>
      </div>`;
}

function palaceTourCard(tourItem, totalCount) {
  if (!tourItem) { return ""; }
  return html`
        <div class="los-card mp-tour">
          <div class="mp-head">
            <span class="los-badge los-badge-active">🚶 Guided Walk-Through · Stop ${uiState.tourIndex + 1} of ${totalCount}</span>
            <button type="button" class="btn" data-mp-tour="exit">Exit Tour</button>
          </div>
          <div><b>Room:</b> ${tourItem.roomName} · <b>Anchor:</b> ${tourItem.anchor}</div>
          ${tourItem.cue ? html`<div class="muted"><i>Cue: ${tourItem.cue}</i></div>` : ""}
          ${uiState.revealedLoci.has(tourItem.id) ? html`
            <div class="mp-reveal-box">
              <div><b>Fact:</b> ${tourItem.fact}</div>
            </div>` : html`
            <div><button type="button" class="btn primary" data-mp-reveal="${tourItem.id}">Reveal Fact</button></div>`}
          <div class="mp-head">
            <button type="button" class="btn" data-mp-tour-step="-1"${uiState.tourIndex <= 0 ? " disabled" : ""}>← Prev Stop</button>
            <button type="button" class="btn primary" data-mp-tour-step="1"${uiState.tourIndex >= totalCount - 1 ? " disabled" : ""}>Next Stop →</button>
          </div>
        </div>`;
}

function palaceRecallQueue(dueLoci) {
  if (!dueLoci.length) { return ""; }
  const hasMore = dueLoci.length > 3;
  const shown = uiState.showAllDue || !hasMore ? dueLoci : dueLoci.slice(0, 3);
  return html`
        <div class="los-card mp-queue">
          <div class="mp-head">
            <h3>Active Recall Queue (${dueLoci.length})</h3>
            <div class="mp-controls">
              <small class="meta">Tap to reveal, then rate recall</small>
              ${hasMore ? html`<button type="button" class="nb" data-mp-due-all aria-pressed="${String(Boolean(uiState.showAllDue))}">${uiState.showAllDue ? "Show top 3" : `Show all (${dueLoci.length})`}</button>` : ""}
            </div>
          </div>
          ${shown.map(item => {
    const isRevealed = uiState.revealedLoci.has(item.locus.id);
    return html`
              <div class="mp-queue-item">
                <div class="mp-head">
                  <div>
                    <span class="los-badge">${item.palaceName} · ${item.roomName}</span>
                    <div class="name">Anchor: ${item.locus.anchor}</div>
                    ${item.locus.cue ? html`<div class="muted"><i>Cue: ${item.locus.cue}</i></div>` : ""}
                  </div>
                  ${!isRevealed ? html`
                    <button type="button" class="btn primary" data-mp-reveal="${item.locus.id}">Reveal Fact</button>
                  ` : ""}
                </div>
                ${isRevealed ? html`
                  <div class="mp-reveal-box">
                    <div><b>Fact:</b> ${item.locus.fact}</div>
                    <div class="mp-controls">
                      <small class="meta">Rate recall:</small>
                      <button type="button" class="btn" data-mp-recall-p="${item.palaceId}" data-mp-recall-r="${item.roomId}" data-mp-recall-l="${item.locus.id}" data-mp-recall-q="1">Blanked (1d)</button>
                      <button type="button" class="btn" data-mp-recall-p="${item.palaceId}" data-mp-recall-r="${item.roomId}" data-mp-recall-l="${item.locus.id}" data-mp-recall-q="3">Hard</button>
                      <button type="button" class="btn" data-mp-recall-p="${item.palaceId}" data-mp-recall-r="${item.roomId}" data-mp-recall-l="${item.locus.id}" data-mp-recall-q="4">Good</button>
                      <button type="button" class="btn primary" data-mp-recall-p="${item.palaceId}" data-mp-recall-r="${item.roomId}" data-mp-recall-l="${item.locus.id}" data-mp-recall-q="5">Vivid</button>
                    </div>
                  </div>` : ""}
              </div>`;
  })}
        </div>`;
}

function palaceKnowledgeCard(knowledge, palaces) {
  const populated = palaces.filter(p => (p.rooms || []).length);
  if (!knowledge.length || !populated.length) { return ""; }
  return html`
        <div class="los-card">
          <div class="mp-head">
            <div>
              <h3>Knowledge Bank</h3>
              <p class="muted">Place a saved idea into a room to practice active recall.</p>
            </div>
            <span class="los-badge">${knowledge.length} available</span>
          </div>
          ${knowledge.slice(0, 8).map(item => html`
          <form class="kb-place-form row wrap" data-kb-id="${item.id}">
            <b>${item.title}</b>
            <select name="target" aria-label="Choose palace and room">${populated.map(p => html`
              <optgroup label="${p.name}">${(p.rooms || []).map(room => html`
                <option value="${p.id}::${room.id}">${p.name} · ${room.name}</option>`)}
              </optgroup>`)}
            </select>
            <button type="submit" class="btn primary">Place for recall</button>
          </form>`)}
        </div>`;
}

function palaceLocusRow(activePalace, room, l, highlightId) {
  if (uiState.editingLocusId === l.id) {
    return html`
                    <form class="mp-locus-form mp-locus-item" data-mp-edit-locus="${l.id}" data-mp-palace-id="${activePalace.id}" data-mp-room-id="${room.id}">
                      <input name="anchor" type="text" value="${l.anchor}" aria-label="Edit anchor" required>
                      <input name="cue" type="text" value="${l.cue || ""}" placeholder="Vivid sensory cue" aria-label="Edit cue">
                      <input name="fact" type="text" value="${l.fact}" aria-label="Edit fact" required>
                      <div class="mp-controls">
                        <button type="submit" class="btn primary">Save</button>
                        <button type="button" class="btn" data-mp-edit-locus-cancel>Cancel</button>
                      </div>
                    </form>`;
  }
  return html`
                    <div class="mp-locus-item"${highlightId === l.id ? ` data-highlighted="true"` : ""}>
                      <div><b>${l.anchor}:</b> ${l.fact}${l.knowledgeId ? html` <span class="los-badge">Linked idea</span>` : ""}</div>
                      ${l.cue ? html`<div class="muted"><i>${l.cue}</i></div>` : ""}
                      <div class="mp-head">
                        <small class="meta">Reps: ${l.reps || 0} · Ease: ${l.ease || 2.5} · Next: ${l.nextReview || "today"}</small>
                        <span class="mp-controls">
                          <button type="button" class="nb" data-mp-edit-locus-open="${l.id}">Edit</button>
                          <button type="button" class="nb" data-mp-rm-locus="${l.id}" data-mp-rm-locus-p="${activePalace.id}" data-mp-rm-locus-r="${room.id}">Delete</button>
                        </span>
                      </div>
                    </div>`;
}

function palaceRoomCard(activePalace, room, today) {
  const q = uiState.searchQuery.trim().toLowerCase();
  const accentKey = room.color || "indigo";
  const accentColor = ROOM_ACCENTS[accentKey] || ROOM_ACCENTS.indigo;
  const highlightId = palaceVs().highlightLocusId;
  const loci = (room.loci || []).filter(l => {
    if (uiState.filter === "due" && l.nextReview && l.nextReview > today) { return false; }
    if (uiState.filter === "mastered" && (l.reps || 0) < 3) { return false; }
    if (q && !`${l.anchor} ${l.cue} ${l.fact}`.toLowerCase().includes(q)) { return false; }
    return true;
  });
  return html`
                <div class="mp-room" style="--c:${accentColor}">
                  <div class="mp-room-head">
                    <h4>${room.name}</h4>
                    <div class="mp-swatches">
                      ${Object.keys(ROOM_ACCENTS).map(c => html`
                        <button type="button" class="mp-swatch" title="${c}" aria-label="Room color ${c}" aria-pressed="${String(accentKey === c)}" data-mp-room-color="${room.id}" data-mp-palace-color="${activePalace.id}" data-mp-color-val="${c}" style="--c:${ROOM_ACCENTS[c]}"></button>`)}
                      <span class="los-badge">${(room.loci || []).length}</span>
                      <button type="button" class="nb" title="Delete ${room.name}" aria-label="Delete room ${room.name}" data-mp-rm-room="${room.id}" data-mp-rm-room-p="${activePalace.id}" data-mp-rm-room-name="${room.name}">×</button>
                    </div>
                  </div>
                  <form class="mp-locus-form" data-mp-palace-id="${activePalace.id}" data-mp-room-id="${room.id}">
                    <input name="anchor" type="text" placeholder="Anchor (e.g. Brass Doorknob)" required>
                    <div class="mp-locus-row">
                      <select name="sensory" aria-label="Sensory channel">
                        ${SENSORY_CHANNELS.map(s => html`<option value="${s}">${s}</option>`)}
                      </select>
                      <input name="cue" type="text" placeholder="Vivid sensory cue">
                    </div>
                    <input name="fact" type="text" placeholder="Fact to remember" required>
                    <button type="submit" class="btn primary">Attach Locus</button>
                  </form>
                  ${loci.map(l => palaceLocusRow(activePalace, room, l, highlightId))}
                </div>`;
}

function activePalaceCard(activePalace, allLoci, masteredCount, today) {
  if (!activePalace) { return ""; }
  return html`
        <div class="los-card">
          <div class="mp-head">
            <div>
              <h3>${activePalace.name} <small class="meta">(${activePalace.theme})</small></h3>
              <p class="muted">${allLoci.length} total loci · ${masteredCount} mastered</p>
            </div>
            <div class="mp-controls">
              <input id="mp-search" class="mp-search" type="search" placeholder="Search loci..." value="${uiState.searchQuery}">
              <button type="button" class="btn${uiState.filter === "all" ? " primary" : ""}" data-mp-filter="all">All</button>
              <button type="button" class="btn${uiState.filter === "due" ? " primary" : ""}" data-mp-filter="due">Due</button>
              <button type="button" class="btn${uiState.filter === "mastered" ? " primary" : ""}" data-mp-filter="mastered">Mastered</button>
              <button type="button" class="btn btn-danger" data-mp-rm-palace="${activePalace.id}" data-mp-rm-palace-name="${activePalace.name}">Delete Palace</button>
            </div>
          </div>

          <form id="mp-room-form" data-mp-palace-id="${activePalace.id}" class="los-inline-form">
            <input name="name" type="text" placeholder="Add spatial room (e.g. Front Door, Study)" required>
            <button type="submit" class="btn">+ Add Room</button>
          </form>

          <div class="mp-rooms">
            ${(activePalace.rooms || []).map(room => palaceRoomCard(activePalace, room, today))}
          </div>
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
  const knowledge = (state.knowledgeBank || []).filter(item => !item.palaceLink);
  const allLoci = activePalace
    ? (activePalace.rooms || []).flatMap(r => (r.loci || []).map(l => ({ ...l, roomName: r.name, roomId: r.id })))
    : [];
  const masteredCount = allLoci.filter(l => (l.reps || 0) >= 3).length;
  const masteryPct = allLoci.length ? Math.round((masteredCount / allLoci.length) * 100) : 0;

  const tourItem = uiState.tourActive && allLoci.length
    ? allLoci[Math.max(0, Math.min(allLoci.length - 1, uiState.tourIndex))]
    : null;

  const palaceBar = palaces.length > 0 ? html`
        <div class="mp-palace-bar">
          <div class="mp-controls">
            ${palaces.map(p => html`
              <button type="button" class="btn${activePalace && activePalace.id === p.id ? " primary" : ""}" data-mp-select-palace="${p.id}">
                ${p.name} (${(p.rooms || []).length})${p.attribution?.isSharedCopy ? " · shared" : ""}
              </button>`)}
          </div>
          ${allLoci.length > 0 && !uiState.tourActive ? html`
            <button type="button" class="btn primary" data-mp-tour="start">🚶 Start Walk-Through</button>
          ` : ""}
        </div>` : "";

  bindPalaceShareState(() => (buildLifeOsViewModel().palaces || []).find(p => p.id === uiState.selectedPalaceId) || (buildLifeOsViewModel().palaces || [])[0] || null);

  return html`
    <section class="los-palace" aria-label="Memory Palace Studio">
      ${palaceHeroCard({ masteryPct, palaces, dueLoci, masteredCount, allLoci })}
      ${palaceTourCard(tourItem, allLoci.length)}
      ${palaceRecallQueue(dueLoci)}
      ${palaceBar}
      ${palaceSceneCard(activePalace, allLoci, vm.today)}
      ${palaceShareCard(activePalace, imported => { uiState.selectedPalaceId = imported.id; })}
      ${knowledgeGraphCard()}
      ${palaceKnowledgeCard(knowledge, palaces)}
      ${activePalaceCard(activePalace, allLoci, masteredCount, vm.today)}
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
  const res = await dispatch("palace/create", {
    name: String(fd.get("name") || "").trim(),
    theme: String(fd.get("theme") || "home").trim(),
  });
  reportResult(res, "Memory Palace created.");
  if (res && res.ok && res.palace) {
    uiState.selectedPalaceId = res.palace.id;
    render();
  }
});

onSubmit("mp-room-form", async form => {
  const fd = new FormData(form);
  const res = await dispatch("palace/addRoom", {
    palaceId: form.dataset.mpPalaceId,
    name: String(fd.get("name") || "").trim(),
  });
  reportResult(res, "Room added.");
  if (res && res.ok) { render(); }
});

if (typeof document !== "undefined" && !document.documentElement.dataset.mpLocusBound) {
  document.documentElement.dataset.mpLocusBound = "1";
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
      reportResult(res, "Locus updated.");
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
    reportResult(res, "Locus attached.");
    if (res && res.ok) { render(); }
  });
}

onAction("data-mp-select-palace", el => {
  uiState.selectedPalaceId = el.dataset.mpSelectPalace;
  uiState.tourActive = false;
  uiState.tourIndex = 0;
  render();
});

onAction("data-mp-filter", el => {
  uiState.filter = el.dataset.mpFilter || "all";
  render();
});

onAction("data-mp-due-all", () => {
  uiState.showAllDue = !uiState.showAllDue;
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
  reportResult(res, "Recall logged & next interval scheduled.");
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
  const ok = await confirmDialog("Delete this locus? Any linked Knowledge Bank item will be unlinked.", {
    title: "Delete locus?",
    confirmLabel: "Delete",
    tone: "danger",
  });
  if (!ok) { return; }
  const locusId = el.dataset.mpRmLocus;
  const res = await dispatch("palace/deleteLocus", {
    palaceId: el.dataset.mpRmLocusP,
    roomId: el.dataset.mpRmLocusR,
    locusId,
  });
  reportResult(res, "Locus deleted.");
  if (res && res.ok) {
    if (uiState.editingLocusId === locusId) { uiState.editingLocusId = null; }
    uiState.revealedLoci.delete(locusId);
    render();
  }
});

onAction("data-mp-rm-room", async el => {
  const name = el.dataset.mpRmRoomName || "this room";
  const ok = await confirmDialog(`Delete ${name} and all its props and loci?`, {
    title: "Delete room?",
    confirmLabel: "Delete",
    tone: "danger",
  });
  if (!ok) { return; }
  const res = await dispatch("palace/deleteRoom", {
    palaceId: el.dataset.mpRmRoomP,
    roomId: el.dataset.mpRmRoom,
  });
  reportResult(res, "Room deleted.");
  if (res && res.ok) { uiState.editingLocusId = null; render(); }
});

onAction("data-mp-rm-palace", async el => {
  const name = el.dataset.mpRmPalaceName || "this palace";
  const ok = await confirmDialog(`Delete ${name} and all its rooms, props, and loci?`, {
    title: "Delete palace?",
    confirmLabel: "Delete",
    tone: "danger",
  });
  if (!ok) { return; }
  const palaceId = el.dataset.mpRmPalace;
  const res = await dispatch("palace/deletePalace", { palaceId });
  reportResult(res, "Palace deleted.");
  if (res && res.ok) {
    if (uiState.selectedPalaceId === palaceId) { uiState.selectedPalaceId = null; }
    uiState.editingLocusId = null;
    uiState.tourActive = false;
    render();
  }
});
